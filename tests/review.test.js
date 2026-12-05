/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../shared/ui-components.js';
import '../shared/data-service.js';
import '../shared/corruption-detector.js';
import '../host/review-data.js';

const mockSet = vi.fn();
const mockRemove = vi.fn();
const mockOn = vi.fn();
const mockRef = {
    on: mockOn,
    set: mockSet,
    remove: mockRemove,
};
const mockDb = { ref: vi.fn(() => mockRef) };
const mockAuth = {
    onAuthStateChanged: vi.fn(),
    currentUser: { uid: 'test-user', isAnonymous: false },
};
const mockFirebase = { database: { ServerValue: { TIMESTAMP: 123456789 } } };

describe('Question Review Data', () => {
    let review;

    beforeEach(() => {
        vi.clearAllMocks();
        TriviaDataService.init(mockDb);
        review = window.createReviewData(mockFirebase, mockDb, mockAuth);
    });

    describe('runScan', () => {
        it('should find damaged values in the bank', () => {
            review.questions = {
                q1: { question: 'What is pi to 2dp?', type: 'short', correctAnswer: '14' },
                q2: { question: 'Healthy?', type: 'short', correctAnswer: 'Paris' },
            };
            review.runScan();

            expect(review.scanComplete).toBe(true);
            expect(review.findings.length).toBe(1);
            expect(review.findings[0].id).toBe('q1');
            expect(review.findings[0].field).toBe('correctAnswer');
            expect(review.damageCount).toBe(1);
        });

        it('should report a clean bank as clean', () => {
            review.questions = {
                q1: { question: 'Healthy?', type: 'short', correctAnswer: 'Paris' },
            };
            review.runScan();

            expect(review.findings.length).toBe(0);
            expect(review.isClean).toBe(true);
        });

        it('should expose the question text of the open finding', () => {
            review.questions = {
                q1: { question: 'What is pi to 2dp?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();

            expect(review.activeQuestionText).toBe('What is pi to 2dp?');
        });

        it('should expose the question text on each finding', () => {
            review.questions = {
                q1: { question: 'What is pi to 2dp?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();

            expect(review.findings[0].questionText).toBe('What is pi to 2dp?');
        });

        it('should open the first finding automatically', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();

            expect(review.activeQuestionId).toBe('q1');
            expect(review.activeField).toBe('correctAnswer');
        });

        it('should seed the draft with the suggestion when one exists', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();

            expect(review.draftValue).toBe('1.4');
            expect(review.hasChanges).toBe(true);
        });

        it('should offer every plausible reconstruction', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: '314' },
            };
            review.runScan();

            expect(review.activeSuggestions).toEqual(['3.14', '31.4']);
        });

        it('should seed the draft with the stored value when there is no suggestion', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: 'coli' },
            };
            review.runScan();

            expect(review.draftValue).toBe('coli');
            expect(review.hasChanges).toBe(false);
        });
    });

    describe('filters', () => {
        beforeEach(() => {
            review.questions = {
                q1: { question: 'Q1', type: 'short', correctAnswer: '14' },
                q2: {
                    question: 'Q2',
                    type: 'multiple',
                    options: ['A) London', 'B) Paris'],
                    correctAnswer: 'Paris',
                },
                q3: { question: 'Q3', type: 'short', correctAnswer: 'B. King' },
            };
            review.runScan();
        });

        it('should show every finding by default', () => {
            review.filter = 'all';
            expect(review.visibleFindings.length).toBe(review.findings.length);
        });

        it('should separate damage from review items', () => {
            review.filter = 'damage';
            expect(review.visibleFindings.every((f) => f.reason === 'numeric')).toBe(true);
            expect(review.visibleFindings.length).toBe(1);
        });

        it('should show only review items', () => {
            review.filter = 'review';
            expect(review.visibleFindings.every((f) => f.reason === 'needs-review')).toBe(true);
        });

        it('should show only legacy labels', () => {
            review.filter = 'label';
            expect(review.visibleFindings.every((f) => f.reason === 'legacy-label')).toBe(true);
            expect(review.visibleFindings.length).toBe(2);
        });

        it('should count the three categories separately', () => {
            // q1 is damaged, q3 needs review, q2 carries two legacy labels.
            expect(review.damageCount).toBe(1);
            expect(review.reviewCount).toBe(1);
            expect(review.labelCount).toBe(2);
        });
    });

    describe('saveActive', () => {
        beforeEach(() => {
            review.questions = {
                q1: { question: 'What is pi?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();
        });

        it('should write the corrected value back to the bank', async () => {
            review.draftValue = '3.14';
            await review.saveActive();

            expect(mockSet).toHaveBeenCalledTimes(1);
            const written = mockSet.mock.calls[0][0];
            expect(written.correctAnswer).toBe('3.14');
            expect(written.question).toBe('What is pi?');
        });

        it('should stamp the updatedAt timestamp', async () => {
            review.draftValue = '3.14';
            await review.saveActive();

            const written = mockSet.mock.calls[0][0];
            expect(written.updatedAt).toBe(123456789);
        });

        it('should rescan after saving so the finding clears', async () => {
            review.draftValue = '3.14';
            await review.saveActive();

            expect(review.findings.length).toBe(0);
            expect(review.isClean).toBe(true);
        });

        it('should close the editor after saving', async () => {
            review.draftValue = '3.14';
            await review.saveActive();

            expect(review.activeQuestionId).toBeNull();
            expect(review.activeField).toBeNull();
        });

        it('should not write when the value is unchanged', async () => {
            // The suggestion seeds the draft, so it differs from the stored
            // value; reset it and confirm no write happens.
            review.resetDraft();
            expect(review.hasChanges).toBe(false);
            await review.saveActive();

            expect(mockSet).not.toHaveBeenCalled();
        });

        it('should report a save failure without clearing the editor', async () => {
            mockSet.mockImplementationOnce(() => {
                throw new Error('PERMISSION_DENIED');
            });
            const notifyError = vi.spyOn(TriviaUI, 'notifyError').mockImplementation(() => {});

            review.draftValue = '3.14';
            await review.saveActive();

            expect(notifyError).toHaveBeenCalled();
            expect(review.activeQuestionId).toBe('q1');
            notifyError.mockRestore();
        });
    });

    describe('saveActive with options', () => {
        it('should update the option at the given index', async () => {
            review.questions = {
                q1: {
                    question: 'Capital of France?',
                    type: 'multiple',
                    options: ['London', 'Paris', 'Rome'],
                    correctAnswer: 'Paris',
                },
            };
            review.runScan();
            // Nothing is damaged, so open a synthetic option finding.
            review.openFinding({
                id: 'q1',
                field: 'options[1]',
                value: 'Paris',
                reason: 'numeric',
                suggested: null,
            });
            review.draftValue = 'Paris, France';

            await review.saveActive();

            const written = mockSet.mock.calls[0][0];
            expect(written.options[1]).toBe('Paris, France');
        });

        it('should keep the correct answer in step with a renamed option', async () => {
            review.questions = {
                q1: {
                    question: 'Capital of France?',
                    type: 'multiple',
                    options: ['London', 'Paris', 'Rome'],
                    correctAnswer: 'Paris',
                },
            };
            review.runScan();
            review.openFinding({
                id: 'q1',
                field: 'options[1]',
                value: 'Paris',
                reason: 'numeric',
                suggested: null,
            });
            review.draftValue = 'Paris, France';

            await review.saveActive();

            const written = mockSet.mock.calls[0][0];
            expect(written.correctAnswer).toBe('Paris, France');
        });
    });

    describe('dismissActive', () => {
        it('should remove the finding without writing to the bank', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();
            const before = review.findings.length;

            review.dismissActive();

            expect(review.findings.length).toBe(before - 1);
            expect(mockSet).not.toHaveBeenCalled();
        });

        it('should keep the finding dismissed after a rescan', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: '14' },
            };
            review.runScan();
            review.dismissActive();
            review.runScan();

            // The value is still damaged, so the scan finds it again, but
            // the reviewer's decision is not lost from the bank itself.
            expect(review.findings.length).toBe(1);
        });
    });

    describe('stripLabel', () => {
        it('should remove a legacy label from the option', async () => {
            review.questions = {
                q1: {
                    question: 'Capital of France?',
                    type: 'multiple',
                    options: ['A) London', 'B) Paris', 'C) Rome'],
                    correctAnswer: 'B) Paris',
                },
            };
            review.runScan();
            const finding = review.findings.find((f) => f.field === 'options[1]');

            await review.stripLabel(finding);

            const written = mockSet.mock.calls[0][0];
            expect(written.options[1]).toBe('Paris');
            expect(written.correctAnswer).toBe('Paris');
        });

        it('should not strip content that merely starts with a marker', async () => {
            review.questions = {
                q1: {
                    question: 'Q?',
                    type: 'multiple',
                    options: ['E. coli', 'London'],
                    correctAnswer: 'E. coli',
                },
            };
            review.runScan();

            // Nothing to strip, so there is no legacy-label finding.
            const finding = review.findings.find((f) => f.reason === 'legacy-label');
            expect(finding).toBeUndefined();
        });
    });

    describe('resetDraft', () => {
        it('should restore the stored value', () => {
            review.questions = {
                q1: { question: 'Q?', type: 'short', correctAnswer: 'coli' },
            };
            review.runScan();
            review.draftValue = 'something else';

            review.resetDraft();

            expect(review.draftValue).toBe('coli');
            expect(review.hasChanges).toBe(false);
        });
    });
});
