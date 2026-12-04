/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '../shared/ui-components.js';
import '../shared/quiz-parser.js';
import '../shared/data-service.js';
import '../host/host-data.js'; // Execute side effects (assigns to window)

// Mock Swal
global.Swal = {
    fire: vi.fn(() => Promise.resolve({ isConfirmed: true })),
};

// Mock Firebase
const mockDb = {
    ref: vi.fn(() => ({
        on: vi.fn(),
        set: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
        child: vi.fn(() => ({
            set: vi.fn(),
            on: vi.fn(),
            onDisconnect: vi.fn(() => ({ set: vi.fn() }))
        }))
    })),
};

const mockFirebase = {
    database: {
        ServerValue: {
            TIMESTAMP: 123456789,
        },
    },
};

describe('Host Logic', () => {
    let host;

    beforeEach(() => {
        TriviaDataService.init(mockDb);
        host = window.createHostData(mockFirebase, mockDb);
    });

    describe('Answer Checking', () => {
        it('should validate Multiple Choice correctly', () => {
            host.currentIndex = 0;
            host.quizData = [
                {
                    type: 'question',
                    questionType: 'MC',
                    answer: 'A) London',
                },
            ];

            expect(host.checkCorrectness('A) London')).toBe(true);
            expect(host.checkCorrectness('B) Paris')).toBe(false);
        });

        it('should validate Short Answer correctly', () => {
            host.currentIndex = 0;
            host.quizData = [
                {
                    type: 'question',
                    questionType: 'SHORT',
                    answer: 'Mars',
                    acceptedAnswers: ['mars', 'red planet'],
                },
            ];

            expect(host.checkCorrectness('Mars')).toBe(true);
            expect(host.checkCorrectness('mars')).toBe(true);
            expect(host.checkCorrectness('Red Planet')).toBe(true);
            expect(host.checkCorrectness('Venus')).toBe(false);
        });

        it('should ignore punctuation and extra spaces in Short Answer', () => {
            host.currentIndex = 0;
            host.quizData = [
                {
                    type: 'question',
                    questionType: 'SHORT',
                    answer: 'New York, NY!',
                },
            ];

            expect(host.checkCorrectness('new york ny')).toBe(true);
            expect(host.checkCorrectness('New York NY!')).toBe(true);
            expect(host.checkCorrectness('  new   york   ny  ')).toBe(true);
        });
    });

    describe('Scoring Logic', () => {
        /**
         * Builds a host wired to a mock DB whose player score can be
         * incremented transactionally, mirroring the real Firebase API.
         */
        function makeScoringHost({ score = 0, ...options } = {}) {
            const mockTransaction = vi.fn((updateFn) => {
                let current = score;
                const next = updateFn(current);
                current = next;
                return Promise.resolve({ committed: true, snapshot: { val: () => current } });
            });
            const customMockDb = {
                ref: vi.fn(() => ({
                    set: vi.fn(),
                    update: vi.fn(),
                    remove: vi.fn(),
                    on: vi.fn(),
                    child: vi.fn(() => ({
                        set: vi.fn(),
                        on: vi.fn(),
                        transaction: mockTransaction,
                    })),
                })),
            };
            TriviaDataService.init(customMockDb);
            const customHost = window.createHostData(mockFirebase, customMockDb);
            customHost.players = { p1: { name: 'Alice', score } };
            customHost.quizData = [
                {
                    type: 'question',
                    questionNumber: 1,
                    answer: 'A',
                    timer: 10, // 10 seconds (10000ms)
                    text: 'Q',
                },
            ];
            customHost.currentIndex = 0;
            Object.assign(customHost, options);
            return { host: customHost, mockTransaction };
        }

        it('should award more points for faster answers', async () => {
            const { host: customHost, mockTransaction } = makeScoringHost({
                questionStartedAt: 1000, // Question starts at 1000ms
            });

            // Scenario 1: Answered very fast (at 2000ms, so 1s into a 10s timer)
            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 2000 } },
            };

            await customHost.revealAnswer();

            // Expected: 500 base + (~90% of 500 bonus) = ~950 points
            expect(mockTransaction).toHaveBeenCalled();
            const updateFn = mockTransaction.mock.calls[0][0];
            const points = updateFn(0);
            expect(points).toBeGreaterThan(900);
            expect(points).toBeLessThan(1000);
        });

        it('should award flat 1000 points when speed scoring is disabled', async () => {
            const { host: customHost, mockTransaction } = makeScoringHost({
                speedScoringEnabled: false, // DISABLE Speed Scoring
                questionStartedAt: 1000,
            });

            // Scenario: Answered very slowly (at 10000ms)
            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 10000 } },
            };

            await customHost.revealAnswer();

            // Expected: Exactly 1000 points regardless of speed
            expect(mockTransaction).toHaveBeenCalled();
            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(0)).toBe(1000);
        });

        it('should add points to the existing score rather than replace it', async () => {
            const { host: customHost, mockTransaction } = makeScoringHost({
                speedScoringEnabled: false,
                questionStartedAt: 1000,
                score: 250,
            });

            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 10000 } },
            };

            await customHost.revealAnswer();

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(250)).toBe(1250);
        });

        it('should not award more than 1000 points when the baseline is later than the answer', async () => {
            // A stale/moved baseline makes timeTaken negative. The speed bonus
            // must be clamped so the total never exceeds 1000.
            const { host: customHost, mockTransaction } = makeScoringHost({
                questionStartedAt: 5000,
            });

            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 1000 } },
            };

            await customHost.revealAnswer();

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(0)).toBe(1000);
        });

        it('should award the minimum of 500 points when the timer has fully expired', async () => {
            const { host: customHost, mockTransaction } = makeScoringHost({
                questionStartedAt: 1000,
            });

            // Answered long after the 10s window closed.
            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 60000 } },
            };

            await customHost.revealAnswer();

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(0)).toBe(500);
        });

        it('should ignore gameState.timestamp when computing the speed bonus', async () => {
            // The baseline must come from questionStartedAt only.
            // gameState.timestamp is rewritten by every sync, so relying on it
            // lets unrelated state changes move the baseline.
            const { host: customHost, mockTransaction } = makeScoringHost({
                questionStartedAt: 1000,
                gameState: { timestamp: 999999 },
            });

            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 2000 } },
            };

            await customHost.revealAnswer();

            const updateFn = mockTransaction.mock.calls[0][0];
            // ~950 points, not the 1000 that a moved baseline would produce.
            expect(updateFn(0)).toBeGreaterThan(900);
            expect(updateFn(0)).toBeLessThan(1000);
        });

        it('should not award points twice when revealAnswer is called twice', async () => {
            const { host: customHost, mockTransaction } = makeScoringHost({
                speedScoringEnabled: false,
                questionStartedAt: 1000,
            });

            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 10000 } },
            };

            await customHost.revealAnswer();
            await customHost.revealAnswer();

            expect(mockTransaction).toHaveBeenCalledTimes(1);
        });

        it('should award the flat 1000 points when no baseline is known', async () => {
            // Without a baseline the speed bonus cannot be computed, so the
            // full 1000 points are awarded rather than a misleading 500.
            const { host: customHost, mockTransaction } = makeScoringHost({
                questionStartedAt: null,
            });

            customHost.currentAnswers = {
                1: { p1: { answer: 'A', timestamp: 2000 } },
            };

            await customHost.revealAnswer();

            const updateFn = mockTransaction.mock.calls[0][0];
            expect(updateFn(0)).toBe(1000);
        });
    });

    describe('Scoring Baseline Lifecycle', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should start with no baseline', () => {
            expect(host.questionStartedAt).toBeNull();
        });

        it('should set the baseline when the main timer starts', () => {
            vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
            host.currentIndex = 0;
            host.quizData = [{ type: 'question', questionNumber: 1, answer: 'A', timer: 10 }];

            host.startMainTimer();

            expect(host.questionStartedAt).toBe(Date.now());
        });

        it('should not move the baseline when the timer is stopped', () => {
            vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
            host.currentIndex = 0;
            host.quizData = [{ type: 'question', questionNumber: 1, answer: 'A', timer: 10 }];
            host.startMainTimer();
            const startedAt = host.questionStartedAt;

            // Time passes, then the host stops the timer.
            vi.setSystemTime(new Date('2026-01-01T00:00:05Z'));
            host.stopTimer();

            expect(host.questionStartedAt).toBe(startedAt);
        });

        it('should not move the baseline when the scoreboard is toggled', () => {
            vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
            host.currentIndex = 0;
            host.quizData = [{ type: 'question', questionNumber: 1, answer: 'A', timer: 10 }];
            host.startMainTimer();
            const startedAt = host.questionStartedAt;

            vi.setSystemTime(new Date('2026-01-01T00:00:08Z'));
            host.showScoreboard = !host.showScoreboard;

            expect(host.questionStartedAt).toBe(startedAt);
        });

        it('should clear the baseline when moving to the next question', () => {
            vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
            host.currentIndex = 0;
            host.quizData = [
                { type: 'question', questionNumber: 1, answer: 'A', timer: 10 },
                { type: 'question', questionNumber: 2, answer: 'B', timer: 10 },
            ];
            host.startMainTimer();
            expect(host.questionStartedAt).not.toBeNull();

            host.nextItem();

            expect(host.questionStartedAt).toBeNull();
        });

        it('should persist the baseline into the synced game state', async () => {
            vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
            const mockSet = vi.fn();
            const customMockDb = {
                ref: vi.fn(() => ({
                    set: mockSet,
                    update: vi.fn(),
                    on: vi.fn(),
                    child: vi.fn(() => ({ set: vi.fn(), on: vi.fn() })),
                })),
            };
            TriviaDataService.init(customMockDb);
            const customHost = window.createHostData(mockFirebase, customMockDb);
            customHost.currentIndex = 0;
            customHost.quizData = [{ type: 'question', questionNumber: 1, answer: 'A', timer: 10 }];

            customHost.startMainTimer();
            const startedAt = customHost.questionStartedAt;
            customHost.syncGameState();
            await vi.advanceTimersByTimeAsync(100);

            expect(mockSet).toHaveBeenCalled();
            const payload = mockSet.mock.calls[0][0];
            // The persisted baseline is the moment the timer started, not the
            // time of the sync.
            expect(payload.questionStartedAt).toBe(startedAt);
        });
    });

    describe('Timing & Automation', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should transition from countdown to main timer automatically', () => {
            host.currentIndex = 0;
            host.quizData = [{ type: 'question', timer: 20 }];
            host.countdownDuration = 2; // Test custom duration

            host.startCountdown();
            expect(host.timerStatus).toBe('countdown');
            expect(host.timerValue).toBe(2);

            vi.advanceTimersByTime(1000); // 2 -> 1
            vi.advanceTimersByTime(1000); // 1 -> 0
            vi.advanceTimersByTime(1000); // 0 -> triggers startMainTimer

            expect(host.timerStatus).toBe('running');
            expect(host.timerValue).toBe(20);
        });

        it('should transition directly to main timer if countdown is disabled', () => {
            host.quizData = [
                { type: 'round-title' },
                { type: 'question', timer: 15 }
            ];
            host.currentIndex = 0;
            host.enableCountdown = false;

            host.nextItem(); // Move to Q1

            expect(host.timerStatus).toBe('running');
            expect(host.timerValue).toBe(15);
        });

        it('should use the quiz defaultTimer when the question has no timer', () => {
            host.quizData = [
                { type: 'round-title' },
                { type: 'question' } // no explicit timer
            ];
            host.currentIndex = 0;
            host.enableCountdown = false;
            host.defaultTimer = 45;

            host.nextItem(); // Move to Q1

            expect(host.timerStatus).toBe('running');
            expect(host.timerValue).toBe(45);
        });

        it('should prefer an explicit question timer over the quiz defaultTimer', () => {
            host.quizData = [
                { type: 'round-title' },
                { type: 'question', timer: 15 }
            ];
            host.currentIndex = 0;
            host.enableCountdown = false;
            host.defaultTimer = 45;

            host.nextItem(); // Move to Q1

            expect(host.timerValue).toBe(15);
        });

        it('should apply the quiz defaultTimer to a parsed quiz', () => {
            // End to end: a quiz whose questions carry no timer must fall back
            // to the quiz-level defaultTimer once parsed and loaded.
            const parsed = QuizParser.toFlatSlides({
                title: 'Default Timer Quiz',
                settings: { defaultTimer: 45 },
                questions: [
                    { question: 'Q1', type: 'short', correctAnswer: 'A' },
                ],
            });

            host.quizData = parsed;
            host.currentIndex = 0; // the injected round title
            host.enableCountdown = false;
            host.defaultTimer = 45;

            host.nextItem(); // move to the question

            expect(host.timerValue).toBe(45);
        });

        it('should randomize MC options when randomizeOptions is enabled', () => {
            host.quizData = [
                { type: 'round-title' },
                { 
                    type: 'question', 
                    questionType: 'MC', 
                    options: ['A', 'B', 'C', 'D'],
                    questionNumber: 1
                }
            ];
            host.currentIndex = 0;
            host.randomizeOptions = true;

            // Mock Math.random to ensure we get a specific shuffle (reversed)
            vi.spyOn(Math, 'random').mockReturnValue(0); 

            host.nextItem();

            expect(host.currentOptions).toBeDefined();
            expect(host.currentOptions).not.toEqual(['A', 'B', 'C', 'D']);
            // With sort(() => -0.5), it should be a shuffle. 
            // Exact outcome depends on implementation, but defined/not-equal is a good check.
            
            vi.restoreAllMocks();
        });

        it('should auto-reveal after delay when all players have answered', () => {
            const revealSpy = vi.spyOn(host, 'revealAnswer');

            host.autoReveal = true;
            host.currentIndex = 0;
            host.quizData = [{ type: 'question', questionNumber: 1 }]; // Ensure currentItem works
            host.players = {
                p1: { online: true },
                p2: { online: true },
            };
            host.currentAnswers = {
                1: { p1: { answer: 'A' }, p2: { answer: 'B' } },
            };

            host.checkAutoReveal();

            // Should not reveal immediately
            expect(revealSpy).not.toHaveBeenCalled();

            // Advance 2.1 seconds
            vi.advanceTimersByTime(2100);

            expect(revealSpy).toHaveBeenCalled();
        });
    });
});
