import { test, expect } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.TEST_PORT || 8080;
const REVIEW_URL = `http://localhost:${PORT}/host/review.html`;
const LOGIN_URL = `http://localhost:${PORT}/host/login.html`;

test.describe('Question Review E2E', () => {
    test('Finds and repairs a damaged answer', async ({ page }) => {
        const TEST_EMAIL = process.env.TRIVIA_TEST_EMAIL;
        const TEST_PASSWORD = process.env.TRIVIA_TEST_PASSWORD;

        if (!TEST_EMAIL || !TEST_PASSWORD) {
            throw new Error('Missing TRIVIA_TEST_EMAIL or TRIVIA_TEST_PASSWORD environment variables');
        }

        await page.goto(LOGIN_URL);
        await page.fill('input[x-model="email"]', TEST_EMAIL);
        await page.fill('input[x-model="password"]', TEST_PASSWORD);
        await page.click('button[type="submit"]');

        // Wait for the dashboard, which confirms the auth session is active.
        // Without this the seeding below runs unauthenticated and is
        // rejected by the database rules with PERMISSION_DENIED.
        await expect(page.locator('h1:has-text("Welcome back!")')).toBeVisible({ timeout: 10000 });

        // Seed a question whose answer lost its decimal point to the legacy
        // normalisation, plus a healthy control question.
        const questionId = await page.evaluate(async () => {
            const ref = firebase.database().ref('questions');
            const key = ref.push().key;
            await ref.child(key).set({
                question: 'What is pi to two decimal places?',
                type: 'short',
                correctAnswer: '14',
                difficulty: 'Medium',
                tags: ['review-e2e'],
                updatedAt: Date.now(),
            });
            await ref.child('review_e2e_control').set({
                question: 'Which city is the capital of France?',
                type: 'short',
                correctAnswer: 'Paris',
                difficulty: 'Easy',
                tags: ['review-e2e'],
                updatedAt: Date.now(),
            });
            return key;
        });

        try {
            await page.goto(REVIEW_URL);

            // The review page loads and finds the damaged answer. The
            // editor panel shows the stored value, so scope to the
            // findings list to avoid matching both.
            await expect(page.locator('h2:has-text("Question Review")')).toBeVisible();
            await expect(
                page.locator('.finding-row .finding-value:has-text("14")')
            ).toBeVisible({ timeout: 10000 });

            // The healthy control question is not reported.
            await expect(page.locator('.finding-row .finding-value:has-text("Paris")')).toHaveCount(0);

            // The question itself is shown, so a reviewer can judge the
            // damaged answer without leaving the page. It appears both in
            // the editor panel and in the findings list, so scope to the
            // findings list to avoid a strict mode violation.
            await expect(
                page.locator('.finding-row .question-context:has-text("What is pi")')
            ).toBeVisible({ timeout: 10000 });
            await expect(
                page.locator('.editor-panel .question-context:has-text("What is pi")')
            ).toBeVisible({ timeout: 10000 });

            // The suggestion chips are offered, because the split point of
            // the lost decimal is unknowable.
            await expect(page.locator('.suggestion-chip').first()).toBeVisible();
            await page.locator('.suggestion-chip').first().click();
            await expect(page.locator('textarea[x-model="draftValue"]')).toHaveValue('1.4');

            // Type the intended value and save it.
            await page.locator('textarea[x-model="draftValue"]').fill('3.14');
            await page.click('button:has-text("Save")');

            // The finding clears once the fix is stored.
            await expect(
                page.locator('.finding-row .finding-value:has-text("14")')
            ).toHaveCount(0, { timeout: 10000 });

            // And the stored value really is corrected.
            const stored = await page.evaluate(async (id) => {
                const snap = await firebase.database().ref(`questions/${id}`).once('value');
                return snap.val().correctAnswer;
            }, questionId);
            expect(stored).toBe('3.14');
        } finally {
            // Clean up both seeded questions.
            await page.evaluate(async () => {
                const ref = firebase.database().ref('questions');
                await ref.child('review_e2e_control').remove();
            });
            await page.evaluate(async (id) => {
                await firebase.database().ref(`questions/${id}`).remove();
            }, questionId);
        }
    });
});
