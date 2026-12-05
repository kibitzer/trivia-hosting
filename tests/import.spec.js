import { test, expect } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.TEST_PORT || 8080;
const LOGIN_URL = `http://localhost:${PORT}/host/login.html`;

test.describe('Bulk Import E2E', () => {
    test('Import JSON questions', async ({ page }) => {
        const TEST_EMAIL = process.env.TRIVIA_TEST_EMAIL;
        const TEST_PASSWORD = process.env.TRIVIA_TEST_PASSWORD;

        if (!TEST_EMAIL || !TEST_PASSWORD) {
            throw new Error('Missing TRIVIA_TEST_EMAIL or TRIVIA_TEST_PASSWORD environment variables');
        }

        // Setup console logging with sanitization
        const secrets = [TEST_EMAIL, TEST_PASSWORD].filter(Boolean);
        const sanitize = (text) => {
            if (typeof text !== 'string') return text;
            let sanitized = text;
            secrets.forEach(secret => {
                if (secret && secret.length > 3) {
                    sanitized = sanitized.split(secret).join('[REDACTED]');
                }
            });
            return sanitized;
        };

        page.on('console', (msg) => {
            if (process.env.DEBUG) {
                console.log(`[IMPORT] ${msg.type()}: ${sanitize(msg.text())}`);
            }
        });
        page.on('pageerror', (err) => {
            console.log(`[IMPORT] ERROR: ${sanitize(err.message)}`);
        });

        // Login
        try {
                await page.goto(LOGIN_URL);
                await page.fill('input[x-model="email"]', TEST_EMAIL);
                await page.fill('input[x-model="password"]', TEST_PASSWORD);
                await page.click('button[type="submit"]');

            // Wait for the dashboard, which confirms the auth session is active.
            // Without this the import below runs unauthenticated and is rejected
            // by the database rules with PERMISSION_DENIED.
            await expect(page.locator('h1:has-text("Welcome back!")')).toBeVisible({ timeout: 10000 });

            // The "Import Questions" flow lives on the dashboard, not the editor.
            await page.click('button:has-text("Import Questions")');
            await expect(page.locator('h2:has-text("Import Questions to Bank")')).toBeVisible();

            // Paste JSON
            const importData = JSON.stringify([
                {
                    question: 'Bulk Import Q1',
                    type: 'multiple',
                    options: ['A', 'B'],
                    correctAnswer: 'A',
                    difficulty: 'Easy'
                }
            ]);
            await page.fill('textarea[x-model="importInput"]', importData);

            // The preview is debounced, so wait for the parsed question to render.
            await expect(page.locator('text=Bulk Import Q1')).toBeVisible({ timeout: 10000 });

            // Perform Import
            await page.click('button:has-text("Import Now")');

            // Wait for the modal to close
            await expect(page.locator('h2:has-text("Import Questions to Bank")')).toBeHidden({ timeout: 15000 });

            // Verify it was written to the global question bank.
            const imported = await page.evaluate(async () => {
                const db = firebase.database();
                const snap = await db.ref('questions').once('value');
                const data = snap.val() || {};
                return Object.values(data).some(
                    q => q && typeof q.question === 'string' && q.question.includes('Bulk Import Q1')
                );
            });
            expect(imported).toBe(true);

        } finally {
            // Cleanup the imported question from the bank.
            await page.evaluate(async () => {
                const db = firebase.database();
                const snap = await db.ref('questions').once('value');
                const data = snap.val() || {};
                const removals = [];
                for (const [id, q] of Object.entries(data)) {
                    if (q && typeof q.question === 'string' && q.question.includes('Bulk Import Q1')) {
                        removals.push(db.ref(`questions/${id}`).remove());
                    }
                }
                await Promise.all(removals);
            });
        }
    });
});
