/**
 * Question Bank Review
 *
 * Admin view for finding and repairing question-bank values that were
 * damaged by the historical `normalizeString` regex.
 *
 * The detector only ever reports. Nothing here rewrites the database
 * without an explicit, per-field confirmation from the reviewer.
 */
window.createReviewData = function (firebase, db, auth) {
    return {
        isAuthenticated: false,
        waitingForAuth: true,
        loading: true,
        isConnected: false,
        questions: {},

        // Review state
        scanComplete: false,
        scanning: false,
        findings: [],
        byQuestion: {},
        activeQuestionId: null,
        activeField: null,
        draftValue: '',
        saving: false,
        resolvedCount: 0,
        filter: 'all', // 'all' | 'damage' | 'review' | 'label'

        // Placeholder for Alpine magic properties
        $watch: () => {},
        $nextTick: (cb) => cb(),

        // --- Computed ---

        get activeFindings() {
            if (!this.activeQuestionId) return [];
            return this.byQuestion[this.activeQuestionId] || [];
        },

        get activeQuestion() {
            return this.questions[this.activeQuestionId] || null;
        },

        /**
         * The text of the question being edited, so the reviewer can judge
         * whether the damaged value is plausible without leaving the page.
         */
        get activeQuestionText() {
            if (this.activeFinding && this.activeFinding.questionText) {
                return this.activeFinding.questionText;
            }
            const question = this.activeQuestion;
            if (!question) return '';
            return typeof question.question === 'string' ? question.question : '';
        },

        get damageCount() {
            return this.findings.filter(
                (f) => f.reason !== 'legacy-label' && f.reason !== 'needs-review'
            ).length;
        },

        get reviewCount() {
            return this.findings.filter((f) => f.reason === 'needs-review').length;
        },

        get labelCount() {
            return this.findings.filter((f) => f.reason === 'legacy-label').length;
        },

        get visibleFindings() {
            if (this.filter === 'damage') {
                return this.findings.filter((f) => f.reason !== 'legacy-label' && f.reason !== 'needs-review');
            }
            if (this.filter === 'review') {
                return this.findings.filter((f) => f.reason === 'needs-review');
            }
            if (this.filter === 'label') {
                return this.findings.filter((f) => f.reason === 'legacy-label');
            }
            return this.findings;
        },

        get visibleQuestions() {
            const ids = new Set(this.visibleFindings.map((f) => f.id));
            return Array.from(ids);
        },

        get isClean() {
            return this.scanComplete && this.findings.length === 0;
        },

        // --- Methods ---

        init() {
            TriviaDataService.connectedRef.on('value', (snap) => {
                this.isConnected = snap.val() === true;
            });

            auth.onAuthStateChanged((user) => {
                if (user && !user.isAnonymous) {
                    this.isAuthenticated = true;
                    this.waitingForAuth = false;
                    this.loadQuestions();
                } else {
                    setTimeout(() => {
                        if (!auth.currentUser || auth.currentUser.isAnonymous) {
                            this.waitingForAuth = false;
                            window.location.href = 'login.html?redirect=review.html';
                        }
                    }, 1000);
                }
            });
        },

        loadQuestions() {
            TriviaDataService.questionsRef.on('value', (snap) => {
                this.questions = snap.val() || {};
                this.loading = false;
                if (!this.scanComplete) this.runScan();
            });
        },

        /**
         * Runs the corruption scan over the loaded question bank.
         *
         * @param {boolean} autoOpen whether to open the first finding.
         *   Only the initial scan opens a finding automatically; a rescan
         *   after a save must not reopen the item the reviewer just fixed.
         */
        runScan(autoOpen = true) {
            this.scanning = true;
            const result = window.TriviaCorruptionDetector.scanBank(this.questions);
            this.findings = result.findings;
            this.byQuestion = result.byQuestion;
            this.scanComplete = true;
            this.scanning = false;

            if (autoOpen && this.findings.length > 0 && !this.activeQuestionId) {
                this.openFinding(this.findings[0]);
            }
        },

        /**
         * Opens a finding for editing, seeding the draft with the current
         * value and, when one is available, the suggested reconstruction.
         */
        openFinding(finding) {
            this.activeQuestionId = finding.id;
            this.activeField = finding.field;
            this.activeFinding = finding;
            this.draftValue = finding.suggested !== null && finding.suggested !== undefined
                ? finding.suggested
                : String(finding.value ?? '');
        },

        /**
         * Every plausible reconstruction for the active finding, so the
         * reviewer can pick one instead of typing from scratch.
         */
        get activeSuggestions() {
            if (!this.activeFinding) return [];
            if (Array.isArray(this.activeFinding.suggestions)) {
                return this.activeFinding.suggestions;
            }
            return this.activeFinding.suggested ? [this.activeFinding.suggested] : [];
        },

        /**
         * Applies a candidate reconstruction to the draft.
         */
        useSuggestion(value) {
            this.draftValue = value;
        },

        /**
         * Applies the draft value to the question and writes it back to the
         * global pool.
         */
        async saveActive() {
            if (!this.activeQuestionId || this.activeField === null) return;

            const question = this.activeQuestion;
            if (!question) return;

            // Nothing to do if the reviewer left the value as it was.
            if (!this.hasChanges) return;

            // Work on a copy so a failed write leaves the cache intact.
            const updated = JSON.parse(JSON.stringify(question));
            const value = this.draftValue;

            if (this.activeField === 'question') {
                updated.question = value;
            } else if (this.activeField === 'correctAnswer') {
                updated.correctAnswer = value;
            } else if (this.activeField.startsWith('options[')) {
                const index = parseInt(this.activeField.match(/\[(\d+)\]/)[1], 10);
                if (!Array.isArray(updated.options)) updated.options = [];
                updated.options[index] = value;

                // Keep the correct answer pointing at the right option.
                if (updated.correctAnswer === this.activeFinding.value) {
                    updated.correctAnswer = value;
                }
            } else {
                return;
            }

            this.saving = true;
            try {
                updated.updatedAt = firebase.database.ServerValue.TIMESTAMP;
                await TriviaDataService.questionRef(this.activeQuestionId).set(updated);

                // Update the local cache too, otherwise the rescan below
                // reads the pre-fix value and reports the same damage.
                this.questions[this.activeQuestionId] = updated;

                this.resolvedCount += 1;
                TriviaUI.notifySuccess('Question updated');
                this.closeFinding();
                this.runScan(false);
            } catch (e) {
                TriviaUI.notifyError('Save failed', e.message);
            } finally {
                this.saving = false;
            }
        },

        /**
         * Marks a finding as "this is fine as it is" and moves on. The
         * stored value is left untouched.
         */
        dismissActive() {
            if (!this.activeQuestionId) return;

            const finding = this.activeFinding;
            this.resolvedCount += 1;

            // Suppress this finding so the scan does not report it again.
            if (finding) {
                this.findings = this.findings.filter((f) => f !== finding);
                if (this.byQuestion[finding.id]) {
                    this.byQuestion[finding.id] = this.byQuestion[finding.id].filter((f) => f !== finding);
                    if (this.byQuestion[finding.id].length === 0) {
                        delete this.byQuestion[finding.id];
                    }
                }
            }

            TriviaUI.notifySuccess('Marked as OK');
            this.closeFinding();
        },

        closeFinding() {
            this.activeQuestionId = null;
            this.activeField = null;
            this.activeFinding = null;
            this.draftValue = '';
        },

        /**
         * Removes a legacy label from the option at the given index, using
         * the option's position to decide whether the marker is a label.
         */
        async stripLabel(finding) {
            const question = this.questions[finding.id];
            if (!question || !Array.isArray(question.options)) return;

            const index = parseInt(finding.field.match(/\[(\d+)\]/)[1], 10);
            const updated = JSON.parse(JSON.stringify(question));
            updated.options[index] = window.TriviaDataService.stripOptionLabel(
                updated.options[index],
                index
            );

            // The correct answer may still carry the old labelled text.
            if (updated.correctAnswer === finding.value) {
                updated.correctAnswer = updated.options[index];
            }

            try {
                updated.updatedAt = firebase.database.ServerValue.TIMESTAMP;
                await TriviaDataService.questionRef(finding.id).set(updated);

                // Keep the local cache in step so the rescan does not
                // report the label we just removed.
                this.questions[finding.id] = updated;

                TriviaUI.notifySuccess('Label removed');
                this.runScan(false);
            } catch (e) {
                TriviaUI.notifyError('Update failed', e.message);
            }
        },

        /**
         * Restores the original value, discarding the draft.
         */
        resetDraft() {
            if (this.activeFinding) {
                this.draftValue = String(this.activeFinding.value ?? '');
            }
        },

        /**
         * The stored value for the active finding, for comparison against
         * the draft.
         */
        get activeOriginalValue() {
            return this.activeFinding ? String(this.activeFinding.value ?? '') : '';
        },

        get hasChanges() {
            return this.draftValue !== this.activeOriginalValue;
        },

        backToDashboard() {
            window.location.href = 'dashboard.html';
        }
    };
};
