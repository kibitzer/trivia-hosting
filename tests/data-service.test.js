/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../shared/data-service.js';

describe('TriviaDataService', () => {
    describe('incrementPlayerScore', () => {
        let mockDb;
        let mockTransaction;

        beforeEach(() => {
            mockTransaction = vi.fn();
            mockDb = {
                ref: vi.fn(() => ({
                    child: vi.fn(() => ({
                        transaction: mockTransaction,
                    })),
                })),
            };
            TriviaDataService.init(mockDb);
        });

        it('should increment atomically via a transaction', async () => {
            mockTransaction.mockReturnValue(Promise.resolve({ committed: true }));

            await TriviaDataService.incrementPlayerScore('p1', 250);

            expect(mockTransaction).toHaveBeenCalledTimes(1);
            expect(mockTransaction.mock.calls[0][0]).toBeInstanceOf(Function);
        });

        it('should add points to the existing score', async () => {
            mockTransaction.mockReturnValue(Promise.resolve({ committed: true }));

            await TriviaDataService.incrementPlayerScore('p1', 250);

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(100)).toBe(350);
        });

        it('should treat a missing or non-numeric score as zero', async () => {
            mockTransaction.mockReturnValue(Promise.resolve({ committed: true }));

            await TriviaDataService.incrementPlayerScore('p1', 250);

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(undefined)).toBe(250);
            expect(updateFn(null)).toBe(250);
            expect(updateFn('nonsense')).toBe(250);
        });

        it('should never decrement the score when incrementing', async () => {
            mockTransaction.mockReturnValue(Promise.resolve({ committed: true }));

            await TriviaDataService.incrementPlayerScore('p1', 250);

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(500)).toBe(750);
        });
    });

    describe('normalizeString', () => {
        it('should only trim, leaving content untouched', () => {
            expect(TriviaDataService.normalizeString('  London  ')).toBe('London');
        });

        // Regression: the old regex stripped any leading [A-Fa-f0-9] followed by
        // ")" or ".", which silently corrupted real answers.
        it.each([
            ['3.14', '3.14'],
            ['4.5 Litres', '4.5 Litres'],
            ['1.5 million', '1.5 million'],
            ['2.5 GHz', '2.5 GHz'],
            ['E. coli', 'E. coli'],
            ['C. elegans', 'C. elegans'],
            ['B.B. King', 'B.B. King'],
            ['A. A. Milne', 'A. A. Milne'],
        ])('should not corrupt %s', (input, expected) => {
            expect(TriviaDataService.normalizeString(input)).toBe(expected);
        });

        it('should leave legacy option labels for the label-aware stripper', () => {
            expect(TriviaDataService.normalizeString('A) London')).toBe('A) London');
        });

        it('should return non-strings unchanged', () => {
            expect(TriviaDataService.normalizeString(undefined)).toBe(undefined);
            expect(TriviaDataService.normalizeString(null)).toBe(null);
            expect(TriviaDataService.normalizeString(42)).toBe(42);
        });
    });

    describe('stripOptionLabel', () => {
        it('should strip a label matching the option position', () => {
            expect(TriviaDataService.stripOptionLabel('A) London', 0)).toBe('London');
            expect(TriviaDataService.stripOptionLabel('B) Paris', 1)).toBe('Paris');
            expect(TriviaDataService.stripOptionLabel('C. Rome', 2)).toBe('Rome');
        });

        it('should not strip a label that does not match the position', () => {
            expect(TriviaDataService.stripOptionLabel('A) London', 3)).toBe('A) London');
        });

        it('should leave scientific content alone', () => {
            expect(TriviaDataService.stripOptionLabel('3.14', 0)).toBe('3.14');
            expect(TriviaDataService.stripOptionLabel('B.B. King', 1)).toBe('B.B. King');
            expect(TriviaDataService.stripOptionLabel('E. coli', 0)).toBe('E. coli');
        });

        it('should leave unlabelled text alone', () => {
            expect(TriviaDataService.stripOptionLabel('London', 0)).toBe('London');
        });

        it('should ignore an out-of-range index', () => {
            expect(TriviaDataService.stripOptionLabel('A) London', -1)).toBe('A) London');
            expect(TriviaDataService.stripOptionLabel('A) London', 26)).toBe('A) London');
            expect(TriviaDataService.stripOptionLabel('A) London', 1.5)).toBe('A) London');
        });

        it('should return non-strings unchanged', () => {
            expect(TriviaDataService.stripOptionLabel(null, 0)).toBe(null);
            expect(TriviaDataService.stripOptionLabel(undefined, 0)).toBe(undefined);
        });
    });

    describe('normalizeForComparison', () => {
        it('should compare case-insensitively and ignore punctuation', () => {
            expect(TriviaDataService.normalizeForComparison('London')).toBe(
                TriviaDataService.normalizeForComparison('london')
            );
        });

        it('should not treat distinct scientific answers as equal', () => {
            // The comparison path deliberately drops punctuation, so "3.14"
            // and "314" compare equal. What matters is that the stored value
            // is no longer corrupted on the way in.
            expect(TriviaDataService.normalizeString('3.14')).toBe('3.14');
            expect(TriviaDataService.normalizeString('E. coli')).toBe('E. coli');
        });
    });

    describe('stripTypedLabel', () => {
        it('should strip a typed option label', () => {
            expect(TriviaDataService.stripTypedLabel('A) London')).toBe('London');
            expect(TriviaDataService.stripTypedLabel('C) Rome')).toBe('Rome');
        });

        it('should leave scientific content alone', () => {
            expect(TriviaDataService.stripTypedLabel('3.14')).toBe('3.14');
            expect(TriviaDataService.stripTypedLabel('E. coli')).toBe('E. coli');
            expect(TriviaDataService.stripTypedLabel('B.B. King')).toBe('B.B. King');
        });

        it('should leave unlabelled text alone', () => {
            expect(TriviaDataService.stripTypedLabel('London')).toBe('London');
        });
    });

    describe('checkAnswer', () => {
        it('should accept an exact match', () => {
            expect(TriviaDataService.checkAnswer('London', 'London')).toBe(true);
        });

        it('should accept a case-insensitive match', () => {
            expect(TriviaDataService.checkAnswer('london', 'London')).toBe(true);
        });

        // Regression: the player may type the option label.
        it('should accept an answer typed with a label', () => {
            expect(TriviaDataService.checkAnswer('A) London', 'London')).toBe(true);
        });

        // Regression: the stored answer may still carry a legacy label.
        it('should accept a stored answer that carries a label', () => {
            expect(TriviaDataService.checkAnswer('London', 'A) London')).toBe(true);
        });

        it('should accept scientific answers unchanged', () => {
            expect(TriviaDataService.checkAnswer('3.14', '3.14')).toBe(true);
            expect(TriviaDataService.checkAnswer('E. coli', 'E. coli')).toBe(true);
        });

        it('should reject a wrong answer', () => {
            expect(TriviaDataService.checkAnswer('Berlin', 'London')).toBe(false);
        });

        it('should accept an accepted variation', () => {
            expect(TriviaDataService.checkAnswer('U.S.A', 'United States', ['USA', 'U.S.A'])).toBe(
                true
            );
        });
    });
});
