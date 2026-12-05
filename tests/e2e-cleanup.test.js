/**
 * Guards against E2E specs leaking test data into the shared database.
 *
 * The specs run against the same live Firebase project as the real app, so
 * anything a spec creates and does not delete stays behind. A spec that
 * forgot its cleanup once left a trail of "Issue 47 Test Quiz" entries in
 * the host's quiz bank, one per CI run.
 *
 * These checks are static: they read the spec sources and require that any
 * spec which creates a quiz or a question also removes it.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const TESTS_DIR = path.join(ROOT, 'tests');

const SPEC_FILES = fs
    .readdirSync(TESTS_DIR)
    .filter((name) => name.endsWith('.spec.js'))
    .map((name) => name);

function readSpec(name) {
    return fs.readFileSync(path.join(TESTS_DIR, name), 'utf8');
}

/**
 * True when the source creates a quiz or question under the given path.
 */
function writesTo(source, collection) {
    const creates =
        new RegExp(`ref\\(\\s*['"\`]${collection}(/|['"\`])`).test(source) ||
        new RegExp(`ref\\(['"\`]${collection}/\\$\\{`).test(source) ||
        new RegExp(`['"\`]${collection}/\\$\\{`).test(source);

    const pushes = new RegExp(`['"\`]${collection}['"\`]\\s*\\.push\\(`).test(source);

    return creates || pushes;
}

/**
 * True when the source removes something under the given path.
 *
 * Rather than trying to match the exact shape of every call, this looks for
 * any line that mentions the collection and also removes something. Both
 * removal styles count: an explicit `remove()` on the path, and a bulk
 * `update()` that nulls the rows out.
 */
function removesFrom(source, collection) {
    const lines = source.split('\n');
    let mentions = false;

    for (const line of lines) {
        if (!line.includes(collection)) continue;
        mentions = true;
        if (line.includes('.remove()')) return true;
    }

    if (!mentions) return false;

    // A bulk update() that nulls rows out.
    return /\.update\(/.test(source) && /=\s*null/.test(source);
}

describe('E2E spec cleanup', () => {
    it('finds the Playwright specs', () => {
        expect(SPEC_FILES.length).toBeGreaterThan(0);
        expect(SPEC_FILES).toContain('issue-47.spec.js');
    });

    describe.each(SPEC_FILES)('%s', (name) => {
        const source = readSpec(name);

        it('does not leave quizzes behind', () => {
            if (!writesTo(source, 'quizzes')) {
                // The spec never creates a quiz, so there is nothing to leak.
                return;
            }
            expect(
                removesFrom(source, 'quizzes'),
                `${name} creates quizzes but never removes them. Test data will ` +
                    'accumulate in the live quiz bank. Add a cleanup step that ' +
                    'removes the quiz in a finally block.'
            ).toBe(true);
        });

        it('does not leave questions behind', () => {
            if (!writesTo(source, 'questions')) {
                return;
            }
            expect(
                removesFrom(source, 'questions'),
                `${name} creates questions but never removes them. Test data ` +
                    'will accumulate in the live question bank. Add a cleanup ' +
                    'step that removes the questions in a finally block.'
            ).toBe(true);
        });

        it('runs cleanup even when the test fails', () => {
            if (!writesTo(source, 'quizzes') && !writesTo(source, 'questions')) {
                return;
            }
            expect(
                /finally\s*\{/.test(source),
                `${name} creates test data but has no finally block, so a ` +
                    'failing assertion leaves the data behind.'
            ).toBe(true);
        });
    });

    it('keeps the issue-47 spec from leaking its quiz', () => {
        const source = readSpec('issue-47.spec.js');
        expect(source).toMatch(/finally\s*\{/);
        expect(source).toMatch(/quizzes\/\$\{quizId\}/);
        expect(source).toMatch(/questions\/\$\{qId\}/);
        expect(source).toMatch(/remove\(\)/);
    });
});
