/**
 * Shared Data Service
 * Abstracts direct Firebase DB references and provides semantic methods for data access.
 */
window.TriviaDataService = {
    db: null,

    init(db) {
        this.db = db;
        return this;
    },

    // --- References ---
    
    get connectedRef() { return this.db.ref('.info/connected'); },
    get gameStateRef() { return this.db.ref('gameState'); },
    get playersRef() { return this.db.ref('players'); },
    get answersRef() { return this.db.ref('answers'); },
    get quizzesRef() { return this.db.ref('quizzes'); },
    get questionsRef() { return this.db.ref('questions'); },

    // --- Specific Refs ---

    playerRef(id) { return this.db.ref(`players/${id}`); },
    quizRef(id) { return this.db.ref(`quizzes/${id}`); },
    questionRef(id) { return this.db.ref(`questions/${id}`); },
    answersForQuestionRef(qNum) { return this.db.ref(`answers/${qNum}`); },
    
    // --- Operations ---

    async setGameState(state) {
        return this.gameStateRef.set(state);
    },

    async updateGameState(updates) {
        return this.gameStateRef.update(updates);
    },

    async clearAnswers() {
        return this.answersRef.remove();
    },
    
    async removePlayer(id) {
        return this.playerRef(id).remove();
    },

    async updatePlayerScore(id, score) {
        return this.playerRef(id).child('score').set(score);
    },

    /**
     * Atomically adds points to a player's score.
     *
     * Uses a transaction rather than read-modify-write so that two reveals
     * landing at the same time cannot overwrite each other's points.
     */
    async incrementPlayerScore(id, points) {
        const ref = this.playerRef(id).child('score');
        return ref.transaction((current) => (typeof current === 'number' ? current : 0) + points);
    },

    // --- Utilities ---

    /**
     * Generates a unique ID for a quiz or question.
     */
    generateId() {
        return Date.now() + '-' + Math.random().toString(36).substring(2, 9);
    },

    /**
     * Generates a unique key for a question based on its text, answer, and images for collision detection.
     */
    getQuestionKey(q) {
        const text = (q.question || q.text || '').toLowerCase().trim().replace(/[^\w\s]/g, '');
        const ans = String(q.correctAnswer || q.answer || '').toLowerCase().trim();
        const image = q.image || '';
        const rebus = Array.isArray(q.rebusImages) ? q.rebusImages.join('|') : (q.rebusImages || '');
        return `${text}|${ans}|${image}|${rebus}`;
    },

    /**
     * Mild normalization for storage: trims surrounding whitespace.
     * Preserves casing and internal punctuation.
     *
     * Option-label prefixes ("A) ", "B. ") are NOT stripped here. They are
     * removed only by `stripOptionLabel()`, which needs the option's position
     * in the list to know that a leading marker is a label rather than
     * legitimate content. Stripping them generically corrupted real answers
     * such as "3.14" (-> "14") and "E. coli" (-> "coli").
     */
    normalizeString(s) {
        if (typeof s !== 'string') return s;
        return s.trim();
    },

    /**
     * Removes a legacy option label from an option string, using the
     * option's position in the list as the disambiguator.
     *
     * A leading marker such as "A) " or "B. " is only treated as a label
     * when it matches the letter expected at that position (A, B, C, ...).
     * That way "E. coli" at position 0 keeps its "E." (the list expects "A"
     * there) while a genuine "E) Madrid" at position 4 loses its label.
     *
     * @param {*} text the option text
     * @param {number} index the zero-based position of the option in its list
     * @returns {*} the option text without its label
     */
    stripOptionLabel(text, index) {
        if (typeof text !== 'string') return text;
        const trimmed = text.trim();
        if (!Number.isInteger(index) || index < 0 || index >= 26) return trimmed;

        const expected = String.fromCharCode(65 + index); // A, B, C ...
        const match = trimmed.match(new RegExp('^' + expected + '[).]\\s+'));
        if (!match) return trimmed;

        return trimmed.slice(match[0].length).trim();
    },

    /**
     * Aggressive normalization for comparison: lower case, remove punctuation, collapse whitespace.
     */
    normalizeForComparison(s) {
        const mild = this.normalizeString(s);
        return mild.toLowerCase()
            .replace(/[^\w\s]|_/g, '') // Remove punctuation
            .replace(/\s+/g, ' ')      // Collapse whitespace
            .trim();
    },

    /**
     * Strips a leading option label from an answer the player typed, for
     * comparison purposes only.
     *
     * A player who answers "A) London" should still be accepted when the
     * stored answer is "London". Only the unambiguous ")" form is handled
     * here: the "X. " form is indistinguishable from content such as
     * "E. coli" without knowing the option's position, and is handled by
     * `stripOptionLabel()` where that position is known.
     *
     * @param {*} s the player's answer
     * @returns {*} the answer without a leading label
     */
    stripTypedLabel(s) {
        if (typeof s !== 'string') return s;
        const trimmed = s.trim();
        const match = trimmed.match(/^([A-Z])\)\s*/);
        if (!match) return trimmed;
        return trimmed.slice(match[0].length).trim();
    },

    /**
     * Checks if a player's answer matches the correct answer, accounting for variations.
     */
    checkAnswer(playerAnswer, correctAnswer, acceptedAnswers = []) {
        const normPlayer = this.normalizeForComparison(this.stripTypedLabel(playerAnswer || ''));
        const normCorrect = this.normalizeForComparison(correctAnswer || '');

        // Direct match
        if (normPlayer === normCorrect) return true;

        // The stored answer may still carry a legacy label ("A) London").
        if (this.normalizeForComparison(this.stripTypedLabel(correctAnswer || '')) === normPlayer) {
            return true;
        }

        // Check accepted variations (for short answer)
        if (acceptedAnswers && acceptedAnswers.length > 0) {
            return acceptedAnswers.some(a => this.normalizeForComparison(a || '') === normPlayer);
        }

        return false;
    }
};
