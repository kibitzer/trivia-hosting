/**
 * Shared Corruption Detector
 *
 * Detects question-bank values that were damaged by the historical
 * `normalizeString` regex, which stripped any leading `[A-Fa-f0-9]`
 * followed by `)` or `.`.
 *
 * The regex turned legitimate content into something else:
 *   "3.14"  -> "14"      (numeric content)
 *   "E. coli" -> "coli"  (scientific names)
 *   "B.B. King" -> "B. King"
 *   "4.5 Litres" -> "5 Litres"
 *
 * Because the stripped prefix was discarded, the original text cannot be
 * reconstructed with certainty. What we CAN do is identify the values that
 * were damaged and let a host review them by hand. This module only
 * reports; it never rewrites data.
 *
 * Detection is deliberately conservative. A value is only reported when the
 * damage is detectable with high confidence, because a false positive costs
 * the reviewer time and a false negative leaves broken content in place.
 */
window.TriviaCorruptionDetector = {
    /**
     * The historical regex that caused the damage. Kept here so the
     * detector and its tests agree on exactly what "corruptible" means.
     */
    LEGACY_PATTERN: /^[A-Fa-f0-9][).]\s*/,

    /**
     * A leading marker of the legacy label shape: one alphanumeric
     * character, then ")" or ".", then whitespace.
     *
     * This matches BOTH legacy labels ("A) London") and content that merely
     * starts with an initial ("E. coli", "B.B. King"). Which one it is can
     * only be decided with positional context, so `analyseValue` takes the
     * expected option letter and only treats the marker as a label when it
     * matches. Without that context the marker alone is reported as
     * "needs review" rather than silently accepted.
     */
    MARKER: /^([A-Za-z0-9])([).])\s+/,

    /**
     * Heuristic list of lowercase Latin species epithets. Deliberately
     * short: a false positive here sends a reviewer to a perfectly fine
     * answer, which is cheap, but a long list would bury the real hits.
     */
    EPITHETS: [
        'coli', 'elegans', 'sapiens', 'aeruginosa', 'pilus', 'mori',
        'melanogaster', 'cerevisiae', 'albicans', 'lactis', 'faecalis',
        'subtilis', 'thermophilus', 'aureus', 'pyogenes', 'perfringens',
        'influenzae', 'pneumoniae', 'typhimurium', 'sonnei', 'flexneri'
    ],

    /**
     * Common unit words that can lose their numeric prefix.
     */
    UNITS: [
        'litres', 'liters', 'gigahertz', 'ghz', 'megahertz', 'mhz',
        'kilohertz', 'khz', 'million', 'billion', 'thousand', 'percent',
        'kilometres', 'kilometers', 'miles', 'degrees', 'celsius'
    ],

    /**
     * Analyses a single string value and reports what, if anything, was lost.
     *
     * @param {*} value the stored value
     * @param {object} [context]
     * @param {number} [context.index] the option's zero-based position, when
     *   the value is an option. Used to decide whether a leading marker is
     *   a legacy label (matches the expected letter) or content.
     * @param {boolean} [context.hasLegacyLabels] true when the question's
     *   options still use the legacy "A)" label format, which means the
     *   stored values are in the old format rather than damaged.
     * @returns {{corrupt: boolean, reason: string, suggested: string|null}}
     *   `reason` explains the kind of damage, `suggested` is a best-effort
     *   reconstruction offered to the reviewer (never written automatically).
     */
    analyseValue(value, context = {}) {
        if (typeof value !== 'string') {
            return { corrupt: false, reason: '', suggested: null };
        }

        const trimmed = value.trim();
        if (!trimmed) {
            return { corrupt: false, reason: '', suggested: null };
        }

        // Case 1: a bare short number is the classic signature of a lost
        // decimal point: "3.14" was stored as "14".
        if (/^\d{1,3}$/.test(trimmed)) {
            return {
                corrupt: true,
                reason: 'numeric',
                suggested: this._suggestDecimal(trimmed),
                suggestions: this.suggestDecimals(trimmed)
            };
        }

        // Case 2: the value still carries a leading marker ("A) London" or
        // "B. King").
        const marker = trimmed.match(this.MARKER);
        if (marker) {
            // A marker the legacy regex would have eaten, whose stripped
            // form is NOT what we have, means the value was never damaged:
            // "E. coli" would have become "coli", and it did not. So the
            // marker is genuine content.
            const legacyWouldEat = /^[A-Fa-f0-9]$/.test(marker[1]);
            const strippedForm = trimmed.slice(marker[0].length).trim();

            if (legacyWouldEat && strippedForm !== trimmed) {
                // The marker survived, and the legacy regex would have
                // eaten it. So this value was never damaged: "E. coli"
                // would have become "coli", and it did not.
                //
                // It may still be an un-normalised legacy label ("A) London"),
                // which is normalisable rather than damaged. Position
                // settles that, but only as a kind of finding, never as
                // damage.
                if (Number.isInteger(context.index)) {
                    const expected = String.fromCharCode(65 + context.index);
                    if (marker[1].toUpperCase() === expected) {
                        return { corrupt: false, reason: 'legacy-label', suggested: null };
                    }
                    // The marker does not match this position. It is
                    // genuine content ("E. coli" at position 0), not
                    // damage, so it is left alone. The reviewer can still
                    // see the original text in the bank browser.
                    return { corrupt: false, reason: '', suggested: null };
                }

                // No positional context and the marker survived the legacy
                // regex, so the value was not damaged by it. But a marker
                // followed by a capitalised word may be a stripped doubled
                // initial ("B. King" from "B.B. King"), which is
                // indistinguishable from a genuine name. Let the reviewer
                // decide.
                if (/^[A-Za-z]\.\s+[A-Z][a-z]/.test(trimmed)) {
                    return { corrupt: true, reason: 'needs-review', suggested: null };
                }
                return { corrupt: false, reason: '', suggested: null };
            }

            // A marker the legacy regex could NOT eat (e.g. "G) Rome", or
            // "Z. Smith"), so it is either an un-normalised label or
            // content. Without positional context, report it for review.
            if (!Number.isInteger(context.index)) {
                return { corrupt: true, reason: 'surviving-marker', suggested: null };
            }

            const expected = String.fromCharCode(65 + context.index);
            if (marker[1].toUpperCase() === expected) {
                return { corrupt: false, reason: 'legacy-label', suggested: null };
            }
            return { corrupt: false, reason: '', suggested: null };
        }

        // Case 2b: a marker followed by a capitalised word, e.g. "B. King".
        // This is ambiguous: it could be a genuine name, or the legacy
        // regex having stripped one initial from a doubled value
        // ("B.B. King" -> "B. King"). There is no way to tell the two
        // apart, so it is reported for review rather than called damage.
        if (/^[A-Za-z]\.\s+[A-Z][a-z]/.test(trimmed)) {
            return {
                corrupt: true,
                reason: 'needs-review',
                suggested: null
            };
        }

        // Case 3: a lone lowercase species epithet, e.g. "coli" (was
        // "E. coli"). A genus-less binomial is meaningless, so the genus
        // was almost certainly eaten.
        if (/^[a-z]+$/.test(trimmed) && this._isLikelyEpithet(trimmed)) {
            return {
                corrupt: true,
                reason: 'species-epithet',
                suggested: null
            };
        }

        // Case 4: a measure whose leading number lost its decimal point,
        // e.g. "5 Litres" (was "4.5 Litres").
        if (/^\d+\s+[A-Za-z]/.test(trimmed)) {
            return {
                corrupt: true,
                reason: 'leading-number',
                suggested: null
            };
        }

        // Case 5: a measure whose leading number was removed entirely,
        // e.g. "Litres" (was "4.5 Litres") or "GHz" (was "2.5 GHz").
        if (/^[A-Za-z]+$/.test(trimmed) && this._isLikelyUnit(trimmed)) {
            return {
                corrupt: true,
                reason: 'leading-number',
                suggested: null
            };
        }

        return { corrupt: false, reason: '', suggested: null };
    },

    /**
     * Offers a plausible reconstruction for a value that lost a decimal
     * point. The original digits are unknowable, so this is only a
     * starting point for the reviewer, never a silent fix.
     */
    _suggestDecimal(value) {
        const digits = value;
        if (digits.length < 2) return null;

        // The legacy regex ate exactly one character plus the dot, so the
        // original was "<head>.<tail>" where head + tail is the stored
        // digits. The split point is unknowable, so every plausible split
        // is offered and the reviewer picks. For "14" that means "1.4" and
        // "0.14"; for "314" it means "3.14" and "31.4" and so on.
        const candidates = [];
        for (let split = 1; split < digits.length; split += 1) {
            const head = digits.slice(0, split);
            const tail = digits.slice(split);
            candidates.push(`${head}.${tail}`);
        }
        return candidates.length > 0 ? candidates[0] : null;
    },

    /**
     * Every plausible reconstruction for a value that lost a decimal point.
     * The split point is unknowable, so all candidates are offered and the
     * reviewer picks.
     */
    suggestDecimals(value) {
        const digits = typeof value === 'string' ? value.trim() : '';
        if (!/^\d{2,}$/.test(digits)) return [];

        const candidates = [];
        for (let split = 1; split < digits.length; split += 1) {
            candidates.push(`${digits.slice(0, split)}.${digits.slice(split)}`);
        }
        return candidates;
    },

    _isLikelyEpithet(value) {
        return this.EPITHETS.includes(value.toLowerCase());
    },

    _isLikelyUnit(value) {
        return this.UNITS.includes(value.toLowerCase());
    },

    /**
     * Scans one question and reports every field that looks damaged.
     *
     * @param {string} id the question id
     * @param {object} question the stored question
     * @returns {Array<{id: string, field: string, value: string, questionText: string, reason: string, suggested: string|null}>}
     */
    scanQuestion(id, question) {
        if (!question || typeof question !== 'object') return [];

        const findings = [];

        // Every finding carries the question it came from. Without it a
        // reviewer cannot tell whether the damaged value is plausible: an
        // answer of "14" is meaningless until you see the question asked.
        const questionText =
            typeof question.question === 'string' ? question.question.trim() : '';

        // The question text itself.
        const textAnalysis = this.analyseValue(question.question);
        if (textAnalysis.corrupt) {
            findings.push({
                id,
                field: 'question',
                value: question.question,
                questionText,
                reason: textAnalysis.reason,
                suggested: textAnalysis.suggested,
                suggestions: textAnalysis.suggestions || []
            });
        }

        // The correct answer.
        const answers = Array.isArray(question.correctAnswer)
            ? question.correctAnswer
            : [question.correctAnswer];
        answers.forEach((answer) => {
            const analysis = this.analyseValue(answer);
            if (analysis.corrupt) {
                findings.push({
                    id,
                    field: 'correctAnswer',
                    value: answer,
                    questionText,
                    reason: analysis.reason,
                    suggested: analysis.suggested,
                    suggestions: analysis.suggestions || []
                });
            }
        });

        // Options are checked against their own position, so that "E. coli"
        // at position 0 is not mistaken for a stripped label.
        if (Array.isArray(question.options)) {
            question.options.forEach((option, index) => {
                const analysis = this.analyseValue(option, { index });
                if (analysis.reason === 'legacy-label') {
                    // A clean, position-matching legacy label. Worth
                    // reporting because it can be normalised safely, but it
                    // is not damage.
                    findings.push({
                        id,
                        field: `options[${index}]`,
                        value: option,
                        questionText,
                        reason: 'legacy-label',
                        suggested: null
                    });
                    return;
                }
                if (!analysis.corrupt) return;

                findings.push({
                    id,
                    field: `options[${index}]`,
                    value: option,
                    questionText,
                    reason: analysis.reason,
                    suggested: analysis.suggested,
                    suggestions: analysis.suggestions || []
                });
            });
        }

        return findings;
    },

    /**
     * Scans a whole question bank.
     *
     * @param {object} questions the `questions` collection, keyed by id
     * @returns {{findings: Array, byQuestion: Object, total: number}}
     */
    scanBank(questions) {
        const findings = [];
        const byQuestion = {};

        Object.entries(questions || {}).forEach(([id, question]) => {
            const qFindings = this.scanQuestion(id, question);
            if (qFindings.length > 0) {
                findings.push(...qFindings);
                byQuestion[id] = qFindings;
            }
        });

        return { findings, byQuestion, total: findings.length };
    },

    /**
     * Human-readable explanation of a finding's reason, for the UI.
     */
    explain(reason) {
        switch (reason) {
            case 'numeric':
                return 'Looks like a number that lost its decimal point (e.g. "14" was "3.14").';
            case 'surviving-marker':
                return 'Still carries a legacy "A)" or "A." label prefix.';
            case 'marker-mismatch':
                return 'The label does not match this option\'s position, so it is probably content.';
            case 'needs-review':
                return 'Looks like it may have lost an initial (e.g. "B. King" was "B.B. King").';
            case 'species-epithet':
                return 'Looks like a species name that lost its genus (e.g. "coli" was "E. coli").';
            case 'leading-number':
                return 'Looks like a measure that lost its leading number (e.g. "5 Litres" was "4.5 Litres").';
            case 'legacy-label':
                return 'Carries a legacy "A)" label that can be removed safely.';
            default:
                return 'May have been altered by the legacy normalisation.';
        }
    }
};
