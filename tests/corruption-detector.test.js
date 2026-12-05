/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import '../shared/corruption-detector.js';

const detector = window.TriviaCorruptionDetector;

describe('TriviaCorruptionDetector', () => {
    describe('analyseValue', () => {
        it('should not flag healthy content', () => {
            [
                'London',
                '3.14',
                'E. coli',
                'B.B. King',
                '4.5 Litres',
                'Paris',
                '2.5 GHz',
                '1.5 million',
            ].forEach((value) => {
                const result = detector.analyseValue(value);
                expect(result.corrupt, `expected "${value}" to be clean`).toBe(false);
            });
        });

        it('should ignore non-strings and empty values', () => {
            expect(detector.analyseValue(undefined).corrupt).toBe(false);
            expect(detector.analyseValue(null).corrupt).toBe(false);
            expect(detector.analyseValue(42).corrupt).toBe(false);
            expect(detector.analyseValue('').corrupt).toBe(false);
            expect(detector.analyseValue('   ').corrupt).toBe(false);
        });

        it('should flag a bare number as a lost decimal point', () => {
            const result = detector.analyseValue('14');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('numeric');
        });

        it('should suggest a plausible decimal reconstruction', () => {
            // "314" was "3.14" with the point removed; the leading digit is
            // known, the split point is a guess the reviewer confirms.
            expect(detector.analyseValue('314').suggested).toBe('3.14');
        });

        it('should offer every plausible split when the shape is unknown', () => {
            const result = detector.analyseValue('14');
            expect(result.suggested).toBe('1.4');
            expect(result.suggestions).toEqual(['1.4']);
        });

        it('should offer several splits for a longer value', () => {
            const result = detector.analyseValue('314');
            expect(result.suggested).toBe('3.14');
            expect(result.suggestions).toEqual(['3.14', '31.4']);
        });

        it('should flag a known species epithet', () => {
            const result = detector.analyseValue('coli');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('species-epithet');
        });

        it('should flag a doubled-initial survivor for review', () => {
            // "B.B. King" lost one initial to the legacy regex, leaving
            // "B. King". This is indistinguishable from a genuine name, so
            // it is reported for review rather than called damage.
            const result = detector.analyseValue('B. King');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('needs-review');
        });

        it('should flag a marker the legacy regex could not have eaten', () => {
            // "G) Rome": the legacy regex only stripped [A-Fa-f0-9], so this
            // marker was never at risk. Without positional context it is
            // still worth a look.
            const result = detector.analyseValue('G) Rome');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('surviving-marker');
        });

        it('should treat a position-matching marker as a clean legacy label', () => {
            const result = detector.analyseValue('A) London', { index: 0 });
            expect(result.corrupt).toBe(false);
            expect(result.reason).toBe('legacy-label');
        });

        it('should treat a mismatched marker as content when position is known', () => {
            // "E. coli" at position 0: the list expects "A" here, so the
            // "E." is content rather than a label.
            const result = detector.analyseValue('E. coli', { index: 0 });
            expect(result.corrupt).toBe(false);
            expect(result.reason).toBe('');
        });

        it('should not flag a mismatched marker that survived intact', () => {
            // "B) Paris" at position 0 still carries its marker, so the
            // legacy regex never damaged it. The label is wrong for the
            // list, but the text is not corrupt.
            const result = detector.analyseValue('B) Paris', { index: 0 });
            expect(result.corrupt).toBe(false);
        });

        it('should flag a lost leading number on a measure', () => {
            const result = detector.analyseValue('5 Litres');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('leading-number');
        });

        it('should flag a unit that lost its whole number', () => {
            const result = detector.analyseValue('Litres');
            expect(result.corrupt).toBe(true);
            expect(result.reason).toBe('leading-number');
        });

        it('should not flag an ordinary capitalised phrase', () => {
            expect(detector.analyseValue('New York').corrupt).toBe(false);
            expect(detector.analyseValue('The Great Gatsby').corrupt).toBe(false);
        });
    });

    describe('scanQuestion', () => {
        it('should report a corrupted correct answer', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'What is the value of pi?',
                type: 'short',
                correctAnswer: '14',
            });
            expect(findings).toHaveLength(1);
            expect(findings[0].field).toBe('correctAnswer');
            expect(findings[0].value).toBe('14');
        });

        it('should carry the question text on every finding', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'What is the value of pi?',
                type: 'multiple',
                options: ['A) 3.14', 'B) 2.71'],
                correctAnswer: '14',
            });
            expect(findings.length).toBeGreaterThan(0);
            for (const finding of findings) {
                expect(finding.questionText).toBe('What is the value of pi?');
            }
        });

        it('should report an empty question text when there is none', () => {
            const findings = detector.scanQuestion('q1', {
                type: 'short',
                correctAnswer: '14',
            });
            expect(findings[0].questionText).toBe('');
        });

        it('should report a corrupted question text', () => {
            const findings = detector.scanQuestion('q1', {
                question: '14',
                type: 'short',
                correctAnswer: 'Paris',
            });
            expect(findings.map((f) => f.field)).toContain('question');
        });

        it('should report each element of an answer array', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Which are mammals?',
                type: 'short',
                correctAnswer: ['coli', 'London'],
            });
            expect(findings).toHaveLength(1);
            expect(findings[0].value).toBe('coli');
        });

        it('should report a legacy option label as legacy-label, not damage', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Capital of France?',
                type: 'multiple',
                options: ['A) London', 'B) Paris', 'C) Rome'],
                correctAnswer: 'Paris',
            });
            expect(findings).toHaveLength(3);
            expect(findings.every((f) => f.reason === 'legacy-label')).toBe(true);
            expect(findings.map((f) => f.field)).toEqual([
                'options[0]',
                'options[1]',
                'options[2]',
            ]);
        });

        it('should not report a position-mismatched marker that survived', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Capital of France?',
                type: 'multiple',
                options: ['B) Paris', 'C) Rome'],
                correctAnswer: 'Paris',
            });
            expect(findings).toEqual([]);
        });

        it('should report a doubled-initial option for review', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Who sang "Jailhouse Rock"?',
                type: 'short',
                correctAnswer: 'B. King',
            });
            expect(findings).toHaveLength(1);
            expect(findings[0].reason).toBe('needs-review');
        });

        it('should not report an option whose content merely starts with a marker', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Which organism?',
                type: 'multiple',
                options: ['E. coli', 'London', 'Rome'],
                correctAnswer: 'E. coli',
            });
            expect(findings).toEqual([]);
        });

        it('should not report an option whose marker matches its position', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'Capital of France?',
                type: 'multiple',
                options: ['London', 'B) Paris', 'C) Rome'],
                correctAnswer: 'Paris',
            });
            const finding = findings.find((f) => f.field === 'options[1]');
            expect(finding).toBeDefined();
            expect(finding.reason).toBe('legacy-label');
        });

        it('should return nothing for a healthy question', () => {
            const findings = detector.scanQuestion('q1', {
                question: 'What is the capital of France?',
                type: 'multiple',
                options: ['London', 'Paris', 'Rome'],
                correctAnswer: 'Paris',
            });
            expect(findings).toEqual([]);
        });

        it('should tolerate a missing or malformed question', () => {
            expect(detector.scanQuestion('q1', null)).toEqual([]);
            expect(detector.scanQuestion('q1', 'not an object')).toEqual([]);
        });
    });

    describe('scanBank', () => {
        it('should group findings by question', () => {
            const { findings, byQuestion, total } = detector.scanBank({
                q1: {
                    question: 'What is the value of pi?',
                    type: 'short',
                    correctAnswer: '14',
                },
                q2: {
                    question: 'Healthy question?',
                    type: 'short',
                    correctAnswer: 'Paris',
                },
            });

            expect(total).toBe(1);
            expect(findings).toHaveLength(1);
            expect(Object.keys(byQuestion)).toEqual(['q1']);
        });

        it('should scan several questions', () => {
            const { total } = detector.scanBank({
                q1: { question: 'Q1', type: 'short', correctAnswer: '14' },
                q2: { question: 'Q2', type: 'short', correctAnswer: 'coli' },
                q3: { question: 'Q3', type: 'short', correctAnswer: 'London' },
            });
            expect(total).toBe(2);
        });

        it('should handle an empty or missing bank', () => {
            expect(detector.scanBank({}).total).toBe(0);
            expect(detector.scanBank(null).total).toBe(0);
            expect(detector.scanBank(undefined).total).toBe(0);
        });
    });

    describe('explain', () => {
        it('should produce a readable message for every reason', () => {
            [
                'numeric',
                'surviving-marker',
                'marker-mismatch',
                'needs-review',
                'species-epithet',
                'leading-number',
                'legacy-label',
            ].forEach((reason) => {
                expect(detector.explain(reason)).toBeTruthy();
            });
        });
    });
});
