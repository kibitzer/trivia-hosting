import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.join(__dirname, '..', 'config', 'database.rules.json');

// Firebase security rules support // comments, which are not valid strict JSON.
function loadRules() {
    const raw = fs.readFileSync(RULES_PATH, 'utf8');
    return JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ''));
}

const NON_ANONYMOUS =
    "auth != null && auth.token.firebase.sign_in_provider != 'anonymous'";

describe('database.rules.json', () => {
    const rules = loadRules();

    it('is valid JSON once comments are stripped', () => {
        expect(() => loadRules()).not.toThrow();
    });

    describe('questions collection', () => {
        it('requires a non-anonymous user to read', () => {
            // Anonymous players must not be able to download the answer key.
            expect(rules.rules.questions['.read']).toBe(NON_ANONYMOUS);
        });

        it('requires a non-anonymous user to write', () => {
            expect(rules.rules.questions['.write']).toBe(NON_ANONYMOUS);
        });

        it('does not grant any read access to anonymous users', () => {
            const read = rules.rules.questions['.read'];
            // Must not be the permissive "auth != null" form, and must
            // explicitly exclude the anonymous sign-in provider.
            expect(read).not.toBe('auth != null');
            expect(read).toContain("sign_in_provider != 'anonymous'");
        });
    });

    describe('answer key containment', () => {
        it('does not expose correctAnswer or options via a player-readable path', () => {
            // Only the host (non-anonymous) may read the questions collection.
            const playerReadablePaths = Object.entries(rules.rules)
                .filter(([, rule]) => {
                    const read = rule['.read'] || '';
                    return read === 'auth != null';
                })
                .map(([name]) => name);

            expect(playerReadablePaths).not.toContain('questions');
        });

        it('keeps the quiz collection host-only', () => {
            expect(rules.rules.quizzes['.read']).toBe(NON_ANONYMOUS);
        });

        it('keeps the answers collection host-only', () => {
            expect(rules.rules.answers['.read']).toBe(NON_ANONYMOUS);
        });
    });

    describe('gameState', () => {
        it('stays readable by anonymous players', () => {
            // Players need to read gameState to see the live question.
            expect(rules.rules.gameState['.read']).toBe('auth != null');
        });

        it('is host-writable', () => {
            expect(rules.rules.gameState['.write']).toBe(NON_ANONYMOUS);
        });
    });
});
