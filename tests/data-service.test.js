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
});
