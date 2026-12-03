/**
 * Shared Sanitizer
 * Provides HTML sanitisation for author-supplied rich text.
 *
 * Question text, options, notes and fact-checking sources are authored by the
 * host in the editor and can arrive from imported quiz files. They are rendered
 * with Alpine's `x-html`, so any markup they contain is interpreted as HTML.
 * Without sanitisation that is a stored-XSS vector: an imported quiz (or a
 * compromised editor session) could inject script into the host's browser and
 * every player's device.
 *
 * This module implements a strict allow-list sanitiser with no external
 * dependencies, in keeping with the project's "no-build" policy.
 *
 * Usage:
 *   TriviaSanitizer.sanitize('<b>ok</b><script>alert(1)</script>')
 *   // => '<b>ok</b>'
 */
window.TriviaSanitizer = {
    /**
     * Tags permitted in author-supplied rich text.
     * These map to the formatting actions exposed by the editor's `pell`
     * toolbar (bold, italic, underline, link) plus basic block/inline
     * structure.
     */
    ALLOWED_TAGS: [
        'b', 'strong', 'i', 'em', 'u', 'a', 'br',
        'p', 'div', 'span', 'ul', 'ol', 'li', 'blockquote',
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'sup', 'sub', 'code', 'pre', 'hr',
    ],

    /**
     * Attributes permitted, keyed by tag. `*` applies to every allowed tag.
     */
    ALLOWED_ATTRIBUTES: {
        '*': ['class', 'title'],
        a: ['href', 'target', 'rel'],
    },

    /**
     * URL schemes permitted in `href` attributes.
     * Anything else (notably `javascript:` and `data:`) is dropped.
     */
    ALLOWED_PROTOCOLS: ['http:', 'https:', 'mailto:', 'tel:'],

    /**
     * Elements whose entire subtree is removed, tag and contents alike.
     * These can carry executable payloads, so they are never unwrapped.
     */
    STRIPPED_WITH_CONTENT: [
        'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed',
        'applet', 'link', 'meta', 'base', 'form', 'input', 'button',
        'textarea', 'select', 'option', 'noscript', 'template', 'svg', 'math',
    ],

    /**
     * Sanitises an HTML string, returning only allow-listed markup.
     *
     * @param {*} input - Untrusted HTML. Non-string values are coerced or
     *                    returned as an empty string.
     * @returns {string} Safe HTML.
     */
    sanitize(input) {
        if (input === null || input === undefined) return '';
        if (typeof input !== 'string') {
            if (typeof input === 'number' || typeof input === 'boolean') {
                return String(input);
            }
            return '';
        }
        if (input === '') return '';

        // Fast path: nothing that could be markup.
        if (!/[<>]/.test(input)) return input;

        let doc;
        try {
            doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html');
        } catch {
            // If parsing fails entirely, refuse to render the content.
            return '';
        }

        const body = doc.body;
        if (!body) return '';

        this._cleanNode(body);

        return body.innerHTML;
    },

    /**
     * Recursively sanitises a node's children (and the node itself if it is
     * an element).
     * @param {Node} node
     */
    _cleanNode(node) {
        // Work on a snapshot: the live NodeList shifts as we remove nodes.
        const children = Array.from(node.childNodes);

        for (const child of children) {
            if (child.nodeType === Node.TEXT_NODE) continue;

            if (child.nodeType === Node.COMMENT_NODE) {
                child.remove();
                continue;
            }

            if (child.nodeType !== Node.ELEMENT_NODE) {
                child.remove();
                continue;
            }

            const tag = child.tagName.toLowerCase();

            if (this.STRIPPED_WITH_CONTENT.includes(tag)) {
                child.remove();
                continue;
            }

            if (!this.ALLOWED_TAGS.includes(tag)) {
                // Not allow-listed: drop the tag but keep its text content,
                // so e.g. a stray <font> does not swallow the question text.
                const text = child.textContent || '';
                if (text) {
                    child.replaceWith(document.createTextNode(text));
                } else {
                    child.remove();
                }
                continue;
            }

            this._cleanAttributes(child, tag);
            this._cleanNode(child);
        }
    },

    /**
     * Removes disallowed attributes and neutralises unsafe URLs.
     * @param {Element} element
     * @param {string} tag
     */
    _cleanAttributes(element, tag) {
        const allowed = [
            ...(this.ALLOWED_ATTRIBUTES['*'] || []),
            ...(this.ALLOWED_ATTRIBUTES[tag] || []),
        ];

        for (const attr of Array.from(element.attributes)) {
            const name = attr.name.toLowerCase();

            if (!allowed.includes(name)) {
                element.removeAttribute(attr.name);
                continue;
            }

            if (name === 'href') {
                const safe = this._safeUrl(attr.value);
                if (safe === null) {
                    element.removeAttribute(attr.name);
                } else {
                    element.setAttribute('href', safe);
                }
            }
        }

        // Links must not be able to reach back into the opener context.
        if (tag === 'a' && element.hasAttribute('href')) {
            if (element.getAttribute('target') === '_blank') {
                element.setAttribute('rel', 'noopener noreferrer');
            }
        }
    },

    /**
     * Validates a URL against the allowed protocol list.
     * @param {string} value
     * @returns {string|null} The URL, or null if it should be rejected.
     */
    _safeUrl(value) {
        if (!value) return null;

        // Reject control characters that could be used to smuggle a scheme
        // (e.g. "java\0script:"). Built from char codes so the pattern
        // contains no literal control characters.
        let trimmed = '';
        for (const char of value) {
            const code = char.charCodeAt(0);
            if (code > 0x20) trimmed += char;
        }

        // Relative and fragment URLs are harmless.
        if (
            trimmed === '' ||
            trimmed.startsWith('#') ||
            trimmed.startsWith('/') ||
            trimmed.startsWith('./') ||
            trimmed.startsWith('../')
        ) {
            return value;
        }

        // Protocol-relative URLs inherit the page scheme; treat as https.
        if (trimmed.startsWith('//')) return value;

        const match = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
        if (!match) {
            // No scheme at all (e.g. "example.com/page") - allow as relative.
            return value;
        }

        const protocol = match[1].toLowerCase() + ':';
        return this.ALLOWED_PROTOCOLS.includes(protocol) ? value : null;
    },
};
