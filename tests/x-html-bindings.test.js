/**
 * Regression test for stored XSS via Alpine's `x-html`.
 *
 * Every `x-html` binding in the app renders either:
 *   1. Author-supplied rich text (question text, options, notes, fact-checking
 *      source) - these MUST go through TriviaSanitizer.sanitize(), or
 *   2. A static template string returned by TriviaUI - these are trusted.
 *
 * This test walks the HTML templates and fails if a user-data binding is added
 * without sanitisation, which is exactly the kind of change that is easy to
 * miss in review.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();

/** Collect every .html file in the repo (excluding node_modules). */
function collectHtmlFiles(dir, acc = []) {
    for (const entry of readdirSync(dir)) {
        if (entry === 'node_modules' || entry === '.git' || entry === 'dist') continue;
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
            collectHtmlFiles(full, acc);
        } else if (entry.endsWith('.html')) {
            acc.push(full);
        }
    }
    return acc;
}

/** Extract the expression from an x-html attribute. */
function extractXhtmlExpressions(html) {
    const expressions = [];
    const pattern = /x-html\s*=\s*"([^"]*)"/g;
    let match;
    while ((match = pattern.exec(html)) !== null) {
        expressions.push({ expression: match[1], index: match.index });
    }
    return expressions;
}

/**
 * Does this expression read user/author-controlled data?
 * Conservative: anything that is not a literal TriviaUI template call is
 * treated as untrusted.
 */
function isTrustedTemplate(expression) {
    return /^TriviaUI\.[A-Za-z]+\(\s*\)$/.test(expression.trim());
}

const htmlFiles = collectHtmlFiles(ROOT);

describe('x-html bindings', () => {
    it('finds the HTML templates to check', () => {
        expect(htmlFiles.length).toBeGreaterThan(0);
        expect(htmlFiles.some((f) => f.endsWith('player.html'))).toBe(true);
        expect(htmlFiles.some((f) => f.endsWith('host/host.html'))).toBe(true);
    });

    it.each(htmlFiles)('%s sanitises all user-data x-html bindings', (file) => {
        const html = readFileSync(file, 'utf8');
        const violations = [];

        for (const { expression } of extractXhtmlExpressions(html)) {
            if (isTrustedTemplate(expression)) continue;

            // Must be wrapped in the sanitiser.
            if (!expression.includes('TriviaSanitizer.sanitize(')) {
                violations.push(expression);
            }
        }

        expect(violations).toEqual([]);
    });

    it('has no raw x-html binding of author-controlled field names', () => {
        // These are the field names that carry author-supplied rich text.
        const dangerousFields = [
            'q.question',
            'q.title',
            'q.correctAnswer',
            'currentItem.text',
            'currentItem.questionText',
            'currentItem.notes',
            'currentItem.factCheckingSource',
        ];

        const offenders = [];
        for (const file of htmlFiles) {
            const html = readFileSync(file, 'utf8');
            for (const { expression } of extractXhtmlExpressions(html)) {
                if (isTrustedTemplate(expression)) continue;
                for (const field of dangerousFields) {
                    // Match the field being passed directly to x-html, not
                    // inside a sanitise() call.
                    if (
                        expression.includes(field) &&
                        !expression.includes('TriviaSanitizer.sanitize(')
                    ) {
                        offenders.push(
                            `${relative(ROOT, file)}: ${expression}`
                        );
                    }
                }
            }
        }

        expect(offenders).toEqual([]);
    });

    it('every page using TriviaSanitizer loads the sanitizer script', () => {
        const offenders = [];
        for (const file of htmlFiles) {
            const html = readFileSync(file, 'utf8');
            if (!html.includes('TriviaSanitizer')) continue;

            const loadsDirectly = html.includes('sanitizer.js');
            const loadsViaHelper = html.includes('head-helper.js');
            if (!loadsDirectly && !loadsViaHelper) {
                offenders.push(relative(ROOT, file));
            }
        }
        expect(offenders).toEqual([]);
    });

    it('the sanitizer is injected before Alpine boots', () => {
        const helper = readFileSync(join(ROOT, 'shared/head-helper.js'), 'utf8');
        const sanitizerIdx = helper.indexOf('shared/sanitizer.js');
        const alpineIdx = helper.indexOf('alpinejs');

        expect(sanitizerIdx).toBeGreaterThan(-1);
        expect(alpineIdx).toBeGreaterThan(-1);
        expect(sanitizerIdx).toBeLessThan(alpineIdx);
    });
});
