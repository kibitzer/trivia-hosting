/**
 * Shared AI Helper
 * Provides a provider-agnostic integration with generative AI APIs for
 * content generation.
 *
 * The default provider is Google's Gemini API. Additional providers can be
 * registered at runtime via `TriviaAI.registerProvider()`.
 *
 * API keys are stored in localStorage under the provider's own key name
 * (e.g. `ai_api_key_gemini`), so switching providers does not require
 * re-entering credentials for the others.
 */
window.TriviaAI = {
    /**
     * Active provider id.
     */
    provider: 'gemini',

    /**
     * Registered providers, keyed by id. Each provider defines:
     *   - name:       human-readable label shown in the prompt
     *   - storageKey: localStorage key holding the API key
     *   - keyUrl:     URL template used to obtain an API key (optional)
     *   - buildRequest(prompt, apiKey): returns { url, options }
     *   - parseResponse(data): returns the text payload
     */
    providers: {
        gemini: {
            name: 'Gemini',
            storageKey: 'ai_api_key_gemini',
            keyUrl: 'https://aistudio.google.com/app/apikey',
            buildRequest(prompt, apiKey) {
                return {
                    url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
                    options: {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            contents: [{ parts: [{ text: prompt }] }],
                        }),
                    },
                };
            },
            parseResponse(data) {
                return data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
            },
            parseError(data) {
                return data.error?.message || 'API Request failed';
            },
        },
    },

    /**
     * Registers an additional provider. Existing keys are preserved.
     * @param {string} id
     * @param {object} provider - see `providers` above for the expected shape
     */
    registerProvider(id, provider) {
        this.providers[id] = provider;
        return provider;
    },

    /**
     * Returns the currently active provider definition.
     */
    get activeProvider() {
        return this.providers[this.provider] || this.providers.gemini;
    },

    /**
     * Returns the API key for the active provider, if one is stored.
     */
    get apiKey() {
        return localStorage.getItem(this.activeProvider.storageKey) || '';
    },

    /**
     * Overrides the API key for the active provider. Used mainly in tests.
     */
    set apiKey(value) {
        if (value) {
            localStorage.setItem(this.activeProvider.storageKey, value);
        } else {
            localStorage.removeItem(this.activeProvider.storageKey);
        }
    },

    /**
     * Switches the active provider.
     * @param {string} id
     */
    setProvider(id) {
        if (!this.providers[id]) {
            throw new Error(`Unknown AI provider: ${id}`);
        }
        this.provider = id;
    },

    /**
     * prompts user for API key if missing
     */
    async ensureApiKey() {
        if (this.apiKey) return true;

        const provider = this.activeProvider;

        const { value: key } = await Swal.fire({
            title: `${provider.name} API Key Required`,
            input: 'text',
            inputLabel: `Please enter your ${provider.name} API Key`,
            inputPlaceholder: 'AIza...',
            footer: provider.keyUrl
                ? `<a href="${provider.keyUrl}" target="_blank">Get a key here</a>`
                : undefined,
            showCancelButton: true,
            inputValidator: (value) => {
                if (!value) return 'You need to write something!';
            },
        });

        if (key) {
            this.apiKey = key;
            return true;
        }
        return false;
    },

    /**
     * Generates distractors (incorrect options) for a given question and correct answer.
     * @param {string} questionText
     * @param {string} correctAnswer
     * @param {number} count - number of distractors to generate (default 3)
     * @returns {Promise<string[]>} Array of incorrect options
     */
    async generateDistractors(questionText, correctAnswer, count = 3) {
        if (!(await this.ensureApiKey())) return [];

        const prompt = `
            You are a trivia assistant.
            Question: "${questionText}"
            Correct Answer: "${correctAnswer}"

            Task: Provide exactly ${count} plausible but INCORRECT multiple-choice options (distractors) for this question.
            Output Format: JSON Array of strings. Example: ["Wrong 1", "Wrong 2", "Wrong 3"].
            Do not include the correct answer. Do not include markdown formatting like \`\`\`json. Just the raw JSON array.
        `;

        const provider = this.activeProvider;

        try {
            const { url, options } = provider.buildRequest(prompt, this.apiKey);

            const response = await fetch(url, options);

            if (!response.ok) {
                const err = await response.json();
                throw new Error(
                    (provider.parseError ? provider.parseError(err) : err.error?.message) ||
                        'API Request failed'
                );
            }

            const data = await response.json();
            let text = provider.parseResponse(data);

            // Cleanup potential markdown code blocks
            text = text
                .replace(/```json/g, '')
                .replace(/```/g, '')
                .trim();

            const distractors = JSON.parse(text);

            if (Array.isArray(distractors)) {
                return distractors.slice(0, count);
            }
            return [];
        } catch (e) {
            console.error('AI Generation Failed:', e);
            Swal.fire('AI Error', e.message, 'error');
            return [];
        }
    },
};
