# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.15.23] - 2026-12-05

### Fixed

- **Review Tool Shows the Question**: Every finding returned by `TriviaCorruptionDetector.scanQuestion()` now carries a `questionText` property, and `host/review-data.js` exposes it through a new `activeQuestionText` getter. `host/review.html` shows a "The question" row above the stored value in the editor panel and the question beneath the damaged value in the findings list (new `.question-context` and `.question-context-sm` styles), so a reviewer can judge whether a damaged answer such as `14` is plausible without knowing what was asked.
- **Test Data Leaked Into the Live Bank**: `tests/issue-47.spec.js` created a quiz and never removed it, so every CI run since v0.15.6 left an "Issue 47 Test Quiz" behind, and the other specs cleaned up only at the end of the test body, so a failed assertion skipped cleanup entirely. Every spec that writes test data (`tests/issue-47.spec.js`, `tests/browser.spec.js`, `tests/import.spec.js` and `tests/rte.spec.js`) now removes it in a `finally` block. `tests/issue-47.spec.js` also returns the created quiz and question ids from its seeding evaluate instead of reconstructing the question id from `Date.now()` on the Node side.

### Tests

- Added `tests/e2e-cleanup.test.js`, a static guard that parses every `tests/*.spec.js` and asserts that any spec writing under `quizzes` or `questions` also removes from that collection and has a `finally` block, so the leak cannot return unnoticed.

## [0.15.22] - 2026-12-05

### Added

- **Corrupted Answer Review Tool**: `shared/corruption-detector.js` (`window.TriviaCorruptionDetector`) scans stored answers and options for values damaged by the legacy `^[A-Fa-f0-9][).]\s*` label-stripping regex and reports a reason for each finding (`numeric`, `species-epithet`, `leading-number`, `surviving-marker`, `needs-review`, `legacy-label`, `marker-mismatch`). Detection is positional, so `E. coli` at the start of an option is not flagged while `E. coli` stored as an answer is. `suggestDecimals()` offers every plausible decimal reconstruction because the lost character cannot be recovered with certainty, and `explain()` returns a human-readable message per reason.
- **Admin Review Page**: `host/review.html` and `host/review-data.js` add a dashboard-linked review screen with All / Damaged / Needs review / Labels filters, a summary of the three counts, and an editor panel offering clickable suggestion chips plus Save, Reset, "It is fine as it is" and "Remove label" actions. Repairs are written only when a reviewer confirms them, through `TriviaDataService.questionRef(id).set(...)`, and the local cache is updated so a rescan reflects the fix.
- **Shared Loader and Lint**: `shared/head-helper.js` injects the detector before `shared/data-service.js`, `host/dashboard.html` links to the review page, and `eslint.config.mjs` declares the `TriviaCorruptionDetector` global.

### Tests

- Added `tests/corruption-detector.test.js` and `tests/review.test.js` for the detector and the review component, plus `tests/review.spec.js`, a Playwright spec that seeds a question whose answer lost its decimal point, confirms the healthy control question is not reported, applies a suggestion chip and verifies the corrected value in the database.

### Changed

- **Cache Version**: The service worker cache name is bumped from `trivia-v1.3` to `trivia-v1.4`, so the shell that also precaches the review page (`host/review.html`), its controller (`host/review-data.js`) and the corruption detector (`shared/corruption-detector.js`) replaces the `v0.15.21` shell instead of being served alongside it.

## [0.15.21] - 2026-12-05

### Fixed

- **Offline Startup**: The service worker precache list omitted every page's own script (`player-alpine.js`, `host/host-alpine.js`, `host/host-data.js`, `host/dashboard-data.js`, `host/editor-data.js`, `host/browser-data.js`) and the `host/browser.html` page itself, so a cached page loaded without its controller and the app could not start while offline.

### Changed

- **Cache Version**: The cache name is bumped to `trivia-v1.3`, so the corrected shell replaces the incomplete one instead of being served alongside it.
- **Install**: Precaching is now per-asset rather than a single `addAll()`, so one missing file cannot abort installation of the whole shell, and `skipWaiting()` is called once the shell is stored.
- **Activate**: A new `activate` handler deletes every cache whose name is not the current one and calls `clients.claim()`.
- **Fetch Strategy**: The fetch handler serves the app shell cache-first with a background refresh that updates the cached copy on each successful network response, and never serves Firebase data paths (`/questions`, `/quizzes`, `/players`, `/gameState`, `/answers`, `/connected`) from the cache. Non-`GET` requests are passed straight through.
- **Tests**: Added `tests/service-worker.test.js`, which asserts that every precached asset exists, that every page and every page script is precached, that the cache name is versioned, that old caches are deleted on activate, and that Firebase data paths are never precached.

## [0.15.20] - 2026-12-05

### Fixed

- **Option Labels Stripped From Real Answers**: `TriviaDataService.normalizeString()` removed any leading `[A-Fa-f0-9]` character followed by `)` or `.`, so genuine content was silently corrupted on the way into storage: `3.14` became `14` and `E. coli` became `coli`. Because normalization runs on the import path, the corruption was persisted rather than merely displayed. `normalizeString()` now only trims surrounding whitespace and strips nothing else.

### Changed

- **Position-Aware Label Stripping**: The new `TriviaDataService.stripOptionLabel(text, index)` removes a legacy `"A) "`-style label only when the marker matches the letter expected at that option's position. `"E. coli"` at position 0 is therefore left untouched, while a genuine `"E) Madrid"` at position 4 is cleaned. `shared/quiz-parser.js` gained `_normalizeOptionList()` and `_resolveOptionAnswer()` so both the import path and the host slide flattening normalize labelled options and resolve labelled answers correctly. The editor's load and save paths in `host/editor-data.js` use the same position-aware stripping, including when re-matching a correct answer against its options.
- **Answer Comparison**: Leniency is preserved for players who type a label themselves. The new `stripTypedLabel()` accepts an answer typed as `"A) London"` when the stored answer is `"London"`, and the comparison is applied to both sides without altering the stored value.
- **Tests**: Added `normalizeString`, `stripOptionLabel` and `stripTypedLabel` suites to `tests/data-service.test.js`, extended its `checkAnswer` coverage, and added an `Option Label Handling` suite to `tests/quiz-parser.test.js`.

## [0.15.19] - 2026-12-05

### Changed

- **GitHub Pages Actions Node 24 Migration**: Finishes the Node 24 migration started in 0.15.18 by moving the three GitHub Pages actions that still declared `runs.using: node20`. `actions/configure-pages` moves from v5 to v6 and `actions/deploy-pages` from v4 to v5, both of which declare `runs.using: node24`. `actions/upload-pages-artifact` moves from v3 to v5; it is a composite action at every major, and v5 nests `actions/upload-artifact` v7.0.0 instead of the older v4. From v4 onwards the uploaded artifact excludes hidden files by default, which is harmless here because the service worker precache list in `sw.js` contains only non-hidden paths.

## [0.15.18] - 2026-12-05

### Changed

- **GitHub Actions Node 24 Migration**: GitHub removed Node 20 from Actions runners on 2026-09-23, and actions that still declare `runs.using: node20` are force-run on Node 24 with a deprecation warning. Every action is now pinned to the first major whose `action.yml` declares `runs.using: node24`: `actions/checkout` v4 to v5, `actions/setup-node` v4 to v5, and `actions/cache` v4 to v5. `actions/upload-artifact` moves from v4 to v6 rather than v5, because v5 still declares node20. The workflows' `node-version` moves from `'20'` to `'24'` to match local development and satisfy Playwright's `node >= 20` requirement.

## [0.15.17] - 2026-12-05

### Changed

- **Playwright Upgrade**: `@playwright/test` is upgraded from 1.58.0 to 1.65.2. GitHub moved the `ubuntu-latest` runner image to Ubuntu 26.04, and Playwright 1.58.0 ships no `ubuntu26.04-x64` browser build, so the CI browser-install step aborted with `Playwright does not support chromium on ubuntu26.04-x64` before any test ran. Ubuntu 26.04 support first shipped in 1.61.0; 1.65.2 is the current latest and requires Node 20, matching the workflow. `package-lock.json` resolves `@playwright/test`, `playwright` and `playwright-core` to 1.65.2.

## [0.15.16] - 2026-12-05

### Changed

- **Release**: Patch release bumping the version to 0.15.16. It consolidates the three preceding releases into a single tagged version: the non-anonymous read rule on the question bank (0.15.13), the `questionStartedAt` speed-scoring baseline with atomic score increments (0.15.14), and the quiz `defaultTimer` being honoured instead of a hardcoded 20 (0.15.15). `package.json`, `package-lock.json` and `shared/version.js` are updated; no source changes.

## [0.15.15] - 2026-12-05

### Fixed

- **Per-Quiz Timer Default**: The quiz-level `defaultTimer` set in the editor's Quiz Settings modal now takes effect. `shared/quiz-parser.js` hardcoded `timer: 20` at all six parse sites, so every question carried an explicit timer and the host's `currentItem.timer || defaultTimer` fallback never fired. The parser now resolves a timer through `_resolveTimer()`, which returns `null` for unset or invalid values and the seconds otherwise, leaving an unset slide to inherit the quiz default.

### Changed

- **Editor**: New and sample questions no longer pin a `timer: 30`, so they inherit the quiz's `defaultTimer`. `saveQuiz` omits the `timer` key entirely when it is null or undefined instead of persisting an explicit null. The per-question TIMER input now shows a "Quiz default" placeholder and a hint naming the current default.
- **Tests**: Added a `Timer Resolution` suite to `tests/quiz-parser.test.js`, a `Timer Inheritance` suite to `tests/editor.test.js`, and host fallback coverage in `tests/host.test.js`; updated `tests/import.test.js` where it asserted the old hardcoded 20.

## [0.15.14] - 2026-12-05

### Fixed

- **Speed Scoring Baseline**: The speed bonus is now measured from `questionStartedAt`, a timestamp captured once when the answering window opens, instead of `gameState.timestamp`. Because every `syncGameState()` rewrote that field, stopping the timer or toggling the scoreboard moved the baseline and mis-awarded the bonus. The baseline is persisted with the game state and recovered on reload, so it also survives a host page refresh mid-question.
- **Speed Bonus Cap**: The time-left ratio is now clamped to `[0, 1]` rather than only at the lower bound. A stale baseline produced a negative `timeTaken` and a ratio above 1, which could award more than the intended 1000-point maximum.
- **Double Reveal**: `revealAnswer()` returns early if the answer is already revealed, so a repeated reveal can no longer score the same question twice.

### Changed

- **Score Updates**: `revealAnswer()` now awards points through the new `TriviaDataService.incrementPlayerScore()`, which uses a Firebase `transaction()` to add points atomically. The previous read-modify-write of the cached player score lost points when two reveals overlapped, and a missing or non-numeric score is now treated as 0.
- **Tests**: Reworked the `Scoring Logic` suite in `tests/host.test.js` for the new baseline and added a `Scoring Baseline Lifecycle` suite covering timer start, timer stop, scoreboard toggles, question changes and state persistence, plus a new `tests/data-service.test.js` for atomic increments.

## [0.15.13] - 2026-12-05

### Added

- **Tests**: Added `tests/database-rules.test.js` (9 tests) covering the `questions`, `quizzes`, `answers` and `gameState` rules, including the anonymous-player read path.

### Security

- **Answer Key Exposure**: The `questions` collection is no longer readable by anonymous users. Its `.read` rule now requires a non-anonymous sign-in provider, matching the existing `.write` rule and the `quizzes` and `answers` rules. Previously any player who joined a game could fetch the answer key (`correctAnswer`, `options` and `acceptedAnswers`) directly from the database.

## [0.15.12] - 2026-12-03

### Changed

- **Test Configuration**: `npm run test:e2e` no longer names a single file, so every Playwright spec is collected. `config/playwright.config.js` sets an explicit `testMatch` of `**/*.spec.js` to keep the Vitest `*.test.js` files in the shared `tests/` directory out of the E2E run.

### Fixed

- **E2E Suite**: Repaired the four specs that failed once all six ran. Heading, pagination and button selectors now match the current UI; seeded questions include the `correctAnswer` that the database rules validate; tests wait for the authenticated dashboard before writing to Firebase; and the import test follows the dashboard's real import flow, verifying and cleaning up the question bank entry.

## [0.15.11] - 2026-12-03

### Added

- **Sanitiser**: New `shared/sanitizer.js` exposing `TriviaSanitizer.sanitize()`, a dependency-free allow-list HTML sanitiser for author-supplied rich text. Allowed tags cover the editor's formatting toolbar plus basic block structure; URLs are restricted to `http`, `https`, `mailto` and `tel`, and `target="_blank"` links receive `rel="noopener noreferrer"`.
- **Tests**: Added `tests/sanitizer.test.js` (28 tests) covering allowed markup, protocol smuggling, control-character tricks and text preservation, plus `tests/x-html-bindings.test.js` (11 tests) guarding every Alpine `x-html` binding that renders user data.

### Security

- **Stored XSS**: All eleven `x-html` bindings that render author-supplied content (question text, options, notes, fact-checking sources, and the editor and browser previews) now pass their values through `TriviaSanitizer.sanitize()`. Previously an imported quiz could inject script into the host's browser and every player's device.

### Changed

- **Assets**: `shared/head-helper.js` injects the sanitiser before Alpine boots, and the service worker precaches it under the `trivia-v1.2` cache.
- **Linting**: Registered `TriviaSanitizer` as a global in `eslint.config.mjs`.

## [0.15.10] - 2026-12-03

### Changed

- **Tooling**: Replaced `.gemini/GEMINI.md` with a tool-agnostic `AGENTS.md` at the repository root, so the project protocol applies to any AI coding agent rather than a single vendor's CLI.
- **AI Helper**: Restructured `shared/ai-helper.js` around a provider registry (`registerProvider`, `setProvider`), keeping Gemini as the default provider. API keys are stored per provider, under `ai_api_key_gemini` (previously `gemini_api_key`).
- **Documentation**: Made `docs/REBUILD.md` and `TODO.md` vendor-neutral by referring to "your AI coding CLI" and "the AI assistant".

### Removed

- **CI/CD**: Deleted the four Gemini CLI slash commands and the five Gemini CLI GitHub Actions workflows. The `test`, `deploy` and `static` workflows are unaffected.

## [0.15.9] - 2026-02-28

### Added

- **Question Bank**: Implemented question export functionality, allowing users to export bank questions in JSON or CSV formats (#8).

### Changed

- **Collision Detection**: Enhanced question deduplication logic to include visual assets (images and rebus images) in the comparison key, preventing false positives for questions with identical text but different visual aids (#48).

### Fixed

- **Import**: Updated question parser to correctly preserve `image` and `rebusImages` fields during bulk imports.

## [0.15.7] - 2026-02-16

### Changed

- **Project Configuration**: Strengthened skill mandates for `changelog-maintenance` and `regression-tester` in the project protocol.

### Fixed

- **Editor UI**: Completed the reordering of editing panels and fixed alignment of Host Tools (#47).
- **Editor UI**: Finalised Rich Text Editor height optimisation for questions to ensure a compact layout (#47).

## [0.15.5] - 2026-02-16

### Changed

- **Editor UI**: Reordered editing panels to place Question Tags at the top.
- **Editor UI**: Added thumbnail previews for slide and round background images.
- **Editor UI**: Optimised Rich Text Editor height for questions to reduce whitespace.
- **Editor UI**: Improved alignment of Host Tools (Source Verification and Notes) for better readability.

## [0.15.4] - 2026-02-16

### Added

- **CI/CD**: Included Gemini-added GitHub commands and workflows for automated triage, review, and issue handling.

## [0.15.3] - 2026-02-16

### Fixed

- **Import**: Introduced strict validation in `QuizParser` to prevent the creation of "hollow" quizzes (quizzes with no questions). Malformed JSON or empty inputs now trigger a validation error instead of saving a corrupt quiz to Firebase.
- **Parser**: Fixed a bug where successful JSON parsing could fall through to CSV parsing, potentially creating invalid question objects.

### Changed

- **Refactor**: Centralised unique ID generation and question collision detection logic into `TriviaDataService`, removing duplicated code from the Dashboard and Editor.

## [0.15.2] - 2026-02-16

### Fixed

- **Editor**: Fixed a crash that occurred when opening a quiz for editing if the `questions` array was missing or undefined in the database. This ensures the authentication verification screen correctly transitions to the editor workspace.

### Fixed

- **Host Control Panel**: Fixed a bug where the "Skip Timer" button was non-functional due to a missing `stopTimer` implementation in `host-data.js`.

### Changed

- **Documentation**: Updated `docs/IMPORT.md` to comprehensively document both Question Bank and full Quiz import formats, including JSON structure, CSV title prefixes (`#`), and the `round-title` slide type.

## [0.15.0] - 2026-02-15

### Added

- **Editor**: Enhanced the "New Question" workflow with a type selection dialog. Users can now choose the question type (Multiple Choice, Short Answer, Rebus, etc.) from a visual grid and optionally specify an insertion position within the quiz (#22).

### Changed

- **Testing**: Updated `Swal` mocks in `tests/editor.test.js` and `tests/rebus.test.js` to support the new asynchronous `addQuestion` flow.

## [0.14.9] - 2026-02-15

### Fixed

- **Editor**: Restored the missing tagging feature in the Question Editor UI (#41). This includes a modern Tag Manager with pill-based display, auto-suggestions from existing quiz and global tags, and keyboard navigation support.

## [0.14.8] - 2026-02-15

### Fixed

- **Editor**: Optimized the autosave mechanism by implementing a content-based dirty check. Autosave is now only triggered when actual changes are made to the quiz title, questions, or settings, preventing unnecessary background saves when no activity is occurring (#33).

## [0.14.7] - 2026-02-15

### Fixed

- **UI**: Fixed an issue where tags in the Question Bank did not wrap within the panel (#35).
- **UI**: Expanded the shared CSS utility library with missing flex (`.flex-wrap`, `.items-start`, `.justify-end`) and spacing (`gap`, `mt`, `mb`, `p`) classes used throughout the project.

## [0.14.6] - 2026-02-15

### Fixed

- **Editor**: Fixed an issue where HTML tags were displayed as literal text in the sidebar slide preview and Question Bank Modal (#38). Questions now render correctly as rich text in these views.

## [0.14.5] - 2026-02-15

### Fixed

- **UI**: Added missing `.p-2` and `.p-4` padding utility classes to `shared/styles.css` and applied them to Host Notes and Fact Checking boxes in the Host Control Panel (#39).

## [0.14.4] - 2026-02-15

### Fixed

- **Host Control Panel**: Fixed a bug where Multiple Choice options were not displayed during the question phase (#40).
- **Host Control Panel**: Added missing support for displaying Rebus images in the question preview.

## [0.14.3] - 2026-02-15

### Fixed

- **Infrastructure**: Resolved a browser console warning by refactoring the script injection logic in `shared/head-helper.js` to avoid parser-blocking `document.write`.
- **UI**: Fixed a bug where the Import Quiz and Import Questions modals on the Dashboard were invisible due to a missing `.modal-backdrop` CSS class (#37).

### Added

- **Testing**: Added a new E2E test `tests/dashboard-import.spec.js` to verify dashboard import modal visibility.

## [0.14.2] - 2026-02-15

### Changed

- **Infrastructure**: Altered labels in BUG template so they will auto-assign.

## [0.14.1] - 2026-02-15

### Fixed

- **Editor**: Added missing "Source Verification" label to the host tools section (#32).
- **Editor**: Fixed an infinite autosave loop caused by unstable array normalization during the save process (#33).
- **Editor**: Resolved UI issue where tags in the Question Bank sidebar would not wrap correctly (#35).
- **Dashboard**: Fixed a UI bug where the Import Quiz modal would sometimes fail to display correctly due to style overrides (#34).
- **Dashboard**: Added a new "Import Questions" button to allow adding questions directly to the global pool without creating a new quiz (#34).
- **Host**: Fixed the "Show Leaderboard" toggle which previously allowed players to see the leaderboard even when toggled off (#36).
- **Player**: Ensured the leaderboard correctly overlays and hides the question area when active, as intended (#36).

## [0.14.0] - 2026-02-14

### Fixed

- **Editor**: Resolved a reactivity bug where the Rich Text Editor failed to update content when switching between questions in the sidebar.
- **Editor**: Improved initial load handling for RTE fields to ensure existing data is always visible.

### Added

- **Testing**: Added a new E2E regression test suite (`tests/rte.spec.js`) to verify Rich Text Editor content persistence and navigation.

## [0.13.2] - 2026-02-14

### Fixed

- **Editor**: Fixed a bug where the Rich Text Editor failed to display previously saved text for Question Text, Validation Source, and Host Notes.
- **Editor**: Improved RTE initialization resilience and state synchronization.

## [0.13.1] - 2026-02-14

### Fixed

- **Editor**: Optimised the autosave mechanism to prevent an infinite loop between the quiz watcher and the renumbering logic.
- **Editor**: Moved default value initialization for question types from the global watcher to the specific type-change handler.
- **Editor**: Removed redundant global input listeners to reduce unnecessary save triggers.
- **Editor**: Ensured an immediate save occurs when explicitly closing the editor if changes are pending.

## [0.13.0] - 2026-02-14

### Added

- **Editor**: Integrated **Pell Rich Text Editor** for Question text, Verification Source, and Host Notes, allowing for basic formatting (bold, italic, links).
- **UI/UX**: Enabled HTML rendering for rich text across Host, Player, and Question Browser views.

## [0.12.1] - 2026-02-14

### Changed

- **Editor**: Unified collision detection logic for Question Bank imports, ensuring consistent deduplication and reporting across the application.

## [0.12.0] - 2026-02-14

### Added

- **Dashboard**: Implemented Full Quiz Import from JSON and CSV.
- **Import**: Added intelligent collision detection to reuse existing questions from the global pool, preventing database pollution.
- **Architecture**: Extended `QuizParser` to handle full quiz structures.

## [0.11.2] - 2026-02-14

### Security

- **Testing**: Implemented automatic redaction of sensitive environment variables (`TEST_EMAIL`, `TEST_PASSWORD`) in E2E test console logs to prevent accidental data leakage.

## [0.11.1] - 2026-02-14

### Added

- **Testing**: Added E2E tests for Question Browser pagination (`tests/browser.spec.js`) and Bulk Import functionality (`tests/import.spec.js`).

### Changed

- **Documentation**: Updated `TODO.md` to reflect the completion of the Question Bank decoupling and pagination features.

## [0.11.0] - 2026-02-14

### Added

- **UI/UX**: Implemented pagination for the Question Browser and Editor to improve performance and usability with large question sets.
- **Settings**: Added persistent page size preferences (10, 25, 50, 100).

## [0.10.4] - 2026-02-14

### Added

- **Architecture**: Added a pedantic review report in `reviews/pedantic-review-2026-02-14.md` challenging technical debt and fragile logic.

## [0.10.3] - 2026-02-14

### Added

- **Architecture**: Added a contrarian peer review report in `reviews/contrarian-peer-review-2026-02-14.md` focusing on leaky abstractions and potential scale failures.

### Changed

- **CI/CD**: Updated `static.yml` deployment workflow to explicitly exclude `reviews`, `tests`, `docs`, `playwright-report`, and `test-results` from GitHub Pages artifacts.

## [0.10.2] - 2026-02-14

### Added

- **Security**: Added a hostile security auditor report in `reviews/security-audit-2026-02-14.md` identifying critical architectural flaws and logic gaps.

## [0.10.1] - 2026-02-13

### Added

- **Documentation**: Added `docs/IMPORT.md` documenting supported question import formats (JSON/CSV).

## [0.10.0] - 2026-02-13

### Added

- **UI/UX**: Implemented a full-screen Question Browser in the editor with advanced filtering by type and difficulty.

## [0.9.0] - 2026-02-13

### Added

- **Features**: Implemented a bulk question import tool supporting JSON and CSV formats with a live preview UI.

## [0.8.1] - 2026-02-13

### Fixed

- **Security**: Hardened URL sanitization in `editor-data.js` to prevent incomplete substring matches.

## [0.8.0] - 2026-02-13

### Changed

- **Architecture**: Decoupled questions from individual quizzes into a top-level `questions` entity, enabling the Question Bank shared pool.
- **Editor**: Introduced the Question Bank sidebar to allow reuse of global questions in any quiz.

## [0.7.16] - 2026-02-13

### Fixed
- Resolved race condition in `head-helper.js` by using `document.write` for deferred scripts to ensure correct execution order.
- Fixed E2E test failures on the dashboard by removing duplicate Alpine.js script tags.

## [0.7.15] - 2026-02-12

### Added

- **Architecture**: Introduced `shared/head-helper.js` to modularise and centralise dependency loading (Firebase, Alpine.js, SweetAlert2) across all views.
- **UI Components**: Added `TriviaUI.notifyError` and `TriviaUI.notifySuccess` for standardised user feedback via SweetAlert2.
- **Data Service**: Added aggressive and mild normalization utilities to `TriviaDataService` to unify answer checking and string cleaning.

### Changed

- **Performance**: Debounced game state synchronisation in the Host Control Panel (50ms) to batch Firebase writes.
- **Error Handling**: Implemented comprehensive error boundaries for Firebase operations with user-facing notifications.
- **Service Worker**: Expanded the precache list in `sw.js` to include all application pages and shared helpers for better offline reliability.

### Removed

- **Tech Debt**: Deleted the unused and orphaned `data.ts` TypeScript interface file.
- **Redundancy**: Removed hundreds of lines of duplicate script and meta tags from across all HTML files.

## [0.7.14] - 2026-02-09

### Changed

- **Images**: Switched to Base64 encoding for image "uploads" to support the Firebase Free (Spark) plan and resolve CORS issues on localhost and GitHub Pages.
- **Rebus Questions**: Now uses Base64 by default for rebus images.

### Removed

- **Config**: Removed `cors.json` as it is no longer required for image handling.

## [0.7.13] - 2026-02-09

### Fixed

- **Rebus Questions**: Improved image upload feedback with loading states and reactivity fixes.
- **Rebus Questions**: Added default question text ("Examine the pictures to discover a word or phrase") when switching to Rebus type.
- **Rebus Questions**: Correctly displayed the "Rebus" badge in the editor sidebar.
- **Rebus Questions**: Enabled multiple accepted answers (comma-separated) for Rebus questions, consistent with Short Answer questions.

## [0.7.12] - 2026-02-08

### Fixed

- **Version Display**: Ensured `TRIVIA_VERSION` is explicitly attached to the `window` object, allowing Alpine.js components to correctly display the version number across all screens.

## [0.7.11] - 2026-02-08

### Fixed

- **Editor/Host**: Ensured the 'Verification Source / Explanation' field is always visible in the editor and shown in the host view whenever content is provided, regardless of the 'Fact Checking Required' status.

## [0.7.10] - 2026-02-08

### Added

- **E2E Testing**: Added version visibility checks to the E2E simulation suite, verifying that the version number is correctly displayed on the Login, Dashboard, Editor, Host Game, and Player screens.

## [0.7.9] - 2026-02-08

### Fixed

- **Version Display**: Fixed a bug where the version number was missing from the Editor.
- **Consistency**: Refactored version display across all pages (Host, Player, Editor, Dashboard, Login) to use Alpine.js reactivity, ensuring consistent visibility and resolving timing issues with `DOMContentLoaded`.

## [0.7.8] - 2026-02-08

### Changed

- **Difficulty Attribute**: Transitioned from numeric values (0, 1, 2) to string values ('Easy', 'Medium', 'Hard') for improved readability and maintenance.
- **Migration**: Added automated migration logic to convert existing numeric difficulty values to strings.
- **Player Interface**: Removed difficulty indicators from the player screen.
- **Host Dashboard**: Updated difficulty display to use string values directly.

## [0.7.7] - 2026-02-08

### Added

- **Quiz Editor**: New **Rebus** question type. Supports multiple images with drag-and-drop reordering.
- **Host Dashboard**: Responsive rebus image grid display with numbered indices.
- **Player Interface**: Visual indicator for Rebus questions and a responsive image layout for mobile.
- **Data Schema**: Expanded question model to support `rebusImages` array.

## [0.7.6] - 2026-02-08

### Added

- **Monitoring**: Integrated **Firebase Performance Monitoring** across all interfaces (Host, Editor, Player, Dashboard).
- **Instrumentation**: Updated `firebase-helper.js` to initialize performance tracking if available.

## [0.7.5] - 2026-02-08

### Added

- **Quiz Editor**: Added a difficulty selector (Easy, Medium, Hard) to the question editor.
- **Host Dashboard**: Displaying difficulty badges for the current question.
- **Player Interface**: Added difficulty indicators to provide context during gameplay.
- **Data Model**: Implemented numeric difficulty attributes (0, 1, 2) with automated migration for existing quizzes.

## [0.7.4] - 2026-02-07

### UI/UX

- **Host Panel**: Removed the redundant 'Logout' button from the Host Control Panel header. Users can still logout via the Dashboard.

## [0.7.3] - 2026-02-07

### Improved

- **Tests**: Cleaned up the unit test output by silencing expected console errors and logs during negative test scenarios. This makes the test reports much easier to read and focused on actual results.

## [0.7.2] - 2026-02-07

### Added

- **Game Options**: Added new configurable settings to the Quiz Editor.
    - **Countdown Toggle**: Hosts can now enable or disable the pre-question countdown.
    - **Custom Countdown Duration**: If enabled, the countdown length can be set between 1 and 7 seconds.
    - **MC Randomisation**: Added an option to shuffle the order of multiple-choice answers for all players, ensuring a more dynamic game experience.

## [0.7.1] - 2026-02-07

### Fixed

- **E2E**: Updated Playwright selectors in `tests/simulation.spec.js` to match the new unified CSS classes (`.score-list`, `.score-item`, `.slide-card`). This resolves the regression caused by the 0.7.0 refactor.

## [0.7.0] - 2026-02-07

### Refactored

- **Architecture**: Introduced `shared/data-service.js` to centralise all Firebase interactions, removing redundant database reference logic across the codebase.
- **State Management**: Automated Host-to-Firebase synchronisation using Alpine.js watchers, significantly simplifying the `host-data.js` logic and eliminating manual sync calls.
- **Styles**: Consolidated shared layout, typography, and component styles (Timer, Scoreboard, Slide Cards) into `shared/styles.css`.
- **Scoreboard**: Unified the scoreboard UI structure and styling between the Host and Player views.
- **Cleanup**: Removed over 300 lines of redundant CSS and boilerplate HTML from main view files.

## [0.6.41] - 2026-02-07

### UI/UX

- **Host Panel**: Reorganised the Host Control Panel by centralising game management actions.
    - Relabelled 'Broadcast' section to 'Game Controls' in the sidebar.
    - Moved the 'Reset Quiz' button into the new 'Game Controls' section for better accessibility.
    - Improved layout logic for the scoreboard display toggle.

## [0.6.40] - 2026-02-07

### Documentation

- **README**: Updated local development instructions to recommend `http-server` over `serve` to prevent issues with URL parameter stripping.

## [0.6.39] - 2026-02-07

### Improved

- **Fact Checking**: Enhanced visibility of fact-checking notifications in the Host View.
    - Added an immediate '⚠️ FACT CHECK REQUIRED' badge to the question header that appears as soon as a marked question is shown.
    - Updated the verification details box to show a fallback message if no source was provided, ensuring the host is always notified when a fact-check is required.
    - Fixed a bug in the legacy data parser that was failing to map fact-checking fields for older quiz formats.

## [0.6.38] - 2026-02-07

### Added

- **Tests**: Added comprehensive unit tests for the fact-checking feature in `tests/quiz-parser.test.js` and `tests/editor.test.js`.
- **E2E**: Updated the end-to-end simulation in `tests/simulation.spec.js` to verify the full flow of fact-checking data from creation to Host View.

## [0.6.37] - 2026-02-07

### Added

- **Fact Checking**: Introduced a new fact-checking feature for question slides.
    - **Editor**: Added 'Fact Checking Required' toggle and 'Verification Source' text area to each question slide.
    - **Host View**: Verification sources are now displayed to the host when an answer is revealed for marked questions.
    - **Data Model**: Updated quiz schema and parser to support verified information and sources.

## [0.6.36] - 2026-02-07

### Fixed

- **Local Development**: Explicitly unregistered the Service Worker when running on `localhost`. This prevents aggressive caching and "clean URL" redirection logic from stripping essential query parameters (like `quizId`) during local testing, which was causing the application to redirect back to the Dashboard.

## [0.6.35] - 2026-02-07

### Fixed

- **Service Worker**: Resolved a critical `TypeError` in `sw.js` that was crashing the Service Worker on `localhost`. Restructured fetch logic to safely handle network/cache misses and restricted interception to same-origin requests.
- **Redirection**: Improved navigation stability in local environments by implementing more robust redirection handling in the Dashboard, Host, and Editor. Added detailed logging to trace the page lifecycle and authentication state.
- **Editor**: Hardened the `editQuiz` function to prevent `null` assignments, further protecting against Alpine.js initialization crashes.

## [0.6.34] - 2026-02-07

### Fixed

- **Redirection**: Resolved a redirection loop that occurred locally due to "Clean URLs" (extensionless paths) being stripped by local servers like `npx serve`. The whitelist now correctly recognizes both extensionless and `.html` versions of authorized pages.
- **Editor**: Fixed a persistent initialization crash by refactoring Alpine.js watchers. Merged nested property watchers into a single top-level watcher to prevent Alpine from eagerly evaluating (and crashing on) `null` objects before they are loaded.

## [0.6.33] - 2026-02-07

### Fixed

- **Editor**: Implemented a "safe default" initialization strategy for the Editor. The `currentQuiz` object is now always populated with an empty structure, preventing Alpine.js from crashing when accessing properties before data load.
- **UI**: Introduced a `dataLoaded` flag to control interface rendering, ensuring the Editor UI only appears once valid data is retrieved from Firebase.

## [0.6.32] - 2026-02-07

### Fixed

- **Editor**: Added essential null checks to Alpine.js watchers to prevent runtime crashes when the application initializes. This ensures that the watchers only attempt to access `currentQuiz` data once it has been fully loaded from Firebase.

## [0.6.31] - 2026-02-07

### Fixed

- **Editor**: Fixed a critical crash where Alpine.js attempted to render the interface before quiz data was loaded, causing a "Cannot read properties of null" error. Wrapped editor content in a conditional template to ensure data availability.
- **Debugging**: Added console logging to the Editor's data listener to trace quiz loading issues.

## [0.6.30] - 2026-02-07

### Improved

- **Auth**: Increased authentication grace period to 1000ms for improved stability in local environments.
- **Redirection**: Enhanced redirect URL validation in `login.html` with better path parsing and added console logging to assist in debugging local environment issues.

## [0.6.29] - 2026-02-07

### Fixed

- **Auth**: Implemented a 500ms grace period during authentication checks to allow Firebase session restoration to complete before redirecting.
- **Redirection**: Added proper URL encoding (`encodeURIComponent`) for redirect parameters to ensure complex URLs (like those for the editor with quiz IDs) are correctly preserved through the login flow.

## [0.6.28] - 2026-02-07

### Fixed

- **Dashboard**: Restored 'loading' and 'sortConfig' properties that were accidentally removed in the previous update, fixing the quiz list display and sorting.

## [0.6.27] - 2026-02-07

### Fixed

- **Auth**: Resolved a race condition where users were prematurely redirected to the Dashboard or Login page before Firebase Authentication could verify their status. Added a "Verifying Authentication" loading state to all host-side pages.

## [0.6.26] - 2026-02-07

### Security

- **Login**: Refined redirect URL validation to use the standard URL API, satisfying CodeQL security analysis and ensuring robust XSS protection.

## [0.6.25] - 2026-02-06

### Security

- **Login**: Implemented validation for the `redirect` query parameter to prevent potential XSS and Open Redirect vulnerabilities.

## [0.6.24] - 2026-02-06

### Security

- **CI/CD**: Restricted `GITHUB_TOKEN` permissions to `contents: read` in test and deploy workflows to follow security best practices.

## [0.6.23] - 2026-02-06

### Changed

- **Quiz Editor**: Modernised the Multiple Choice options UI with a custom component featuring an interactive check button and trash icon.

## [0.6.22] - 2026-02-06

### Changed

- **Quiz Editor**: Implemented robust MC sync via manual binding and self-healing validation to prevent data loss.

## [0.6.21] - 2026-02-06

### Changed

- **Quiz Editor**: Implemented robust MC option sync via Alpine watcher.

## [0.6.20] - 2026-02-06

### Fixed

- **Quiz Editor**: Improved validation error reporting to show exactly which slide is missing a correct answer.
- **Quiz Editor**: Fixed an issue where empty strings in short answer slides could cause validation failures.

## [0.6.19] - 2026-02-06

### Fixed

- **Quiz Editor**: Fixed a critical bug where Multiple Choice correct answers would go out of sync while editing option labels.
- **Quiz Editor**: Resolved an issue where host notes were being blanked out or deleted for certain slide types.
- **Quiz Editor**: Improved UI stability by optimised save logic that prevents redundant re-renders and preserves input focus.

## [0.6.18] - 2026-02-06

### Changed

- **Architecture**: Refactored the autosave mechanism to use event delegation at the container level. This simplifies the HTML structure and ensures that any future question types or fields are automatically covered by the autosave lifecycle.

## [0.6.17] - 2026-02-06

### Fixed

- **Quiz Editor**: Improved autosave reliability by implementing explicit event-based triggers for all input fields and game settings, ensuring consistent state persistence.

## [0.6.16] - 2026-02-06

### Added

- **Editor**: Implemented tag auto-suggestion in the question editor with keyboard navigation (Arrow keys + Enter) and intelligent filtering based on existing quiz tags.

## [0.6.15] - 2026-02-06

### Fixed

- **Quiz Editor**: Fixed an issue where Multiple Choice radio buttons for correct answer selection were unresponsive or deselected themselves by ensuring unique naming and immediate state persistence.

## [0.6.14] - 2026-02-06

### Added

- **Infrastructure**: Added GitHub Issue Templates for bug reports and feature requests to standardise feedback.

## [0.6.13] - 2026-02-06

### Changed

- **Editor**: Updated Multiple Choice question placeholders to use "Option 1", "Option 2", etc., when adding new slides for consistency with the new quiz template.

## [0.6.12] - 2026-02-06

### Fixed

- **Editor**: Stabilised the "Game Options" button position by anchoring it to the right and using a fixed-width container for status messages, preventing layout jumps during autosaves.

## [0.6.11] - 2026-02-06

### Changed

- **UX**: Refined "Continuous Scoreboard" logic. When disabled, the scoreboard now appears in place of the question area on player devices when toggled ON by the host.

## [0.6.10] - 2026-02-06

### Added

- **Editor**: Added "Continuous Scoreboard" setting to the Game Options panel.
- **Host**: Introduced a "Broadcast" toggle to manually control scoreboard visibility for players when continuous mode is disabled.
- **Player**: The scoreboard now respects real-time visibility updates from the host.

## [0.6.9] - 2026-02-06

### Added

- **UI**: Incorporated the new project favicon (`favicon.svg`) across all application screens (Player, Dashboard, Host, Editor, and Login).

## [0.6.8] - 2026-02-06

### Changed

- **Infrastructure**: Restored `config/firebase-config.js` to version control to ensure it is included in deployments.

## [0.6.7] - 2026-02-06

### Fixed

- **Security**: Hardened configuration by ensuring `config/firebase-config.js` is ignored by git and properly untracked.
- **Security**: Implemented answer length validation (max 100 characters) in `database.rules.json` to prevent database flooding.

### Changed

- **Dependencies**: Moved `dotenv` from production dependencies to `devDependencies`.

## [0.6.6] - 2026-02-06

### Added

- **Testing**: Implemented new test suites for `AI Helper`, `Firebase Helper`, and the `Dashboard`.
- **Testing**: Significantly expanded coverage for `Editor` game options and `Quiz Parser` legacy formats.

### Changed

- **Architecture**: Extracted dashboard logic from `dashboard.html` into `host/dashboard-data.js` to enable automated unit testing.

## [0.6.5] - 2026-02-06

### Changed

- **UI**: Enhanced the "get ready" countdown phase by showing the question and image while hiding answer options and inputs until the main timer begins.

## [0.6.4] - 2026-02-06

### Fixed

- **Host**: Fixed an issue where the countdown timer would briefly display the previous slide's value by ensuring immediate state synchronization.

## [0.6.3] - 2026-02-06

### Added

- **Editor**: Introduced a "Game Options" right sidebar panel for per-quiz configuration.
- **Data**: Migrated game settings (Speed Scoring, Auto-Reveal, Default Timer) to be stored directly within each quiz object.

### Removed

- **Host**: Excised the "Game Settings" view and related session-based configuration controls.

## [0.6.2] - 2026-02-06

### Removed

- **Host**: Removed the "Manual Timer" option from the sidebar to streamline the interface and encourage automated gameplay.

## [0.6.1] - 2026-02-06

### Added

- **Dashboard**: Implemented visual sort indicators (stacked arrows) for the quiz list.
- **Dashboard**: Added sortability to the "Items" column in the quiz table.
- **UX**: Enhanced table headers with brand-aligned active sort highlighting and interactive hover states.

## [0.6.0] - 2026-02-05

### Added

- **Architecture**: Modularised the Host and Editor interfaces by separating Login, Dashboard, Host, and Editor into distinct screens.
- **Login**: Created a dedicated `login.html` for host authentication.
- **Dashboard**: Introduced `dashboard.html` as the central hub for managing quizzes and launching game sessions.
- **Host**: Refactored `host.html` to focus exclusively on gameplay control, with automatic quiz loading via URL parameters.
- **Editor**: Streamlined `editor.html` to focus on content editing for a specific quiz.
- **UX**: Implemented automatic redirection to the dashboard or login page based on authentication status and context.
- **Testing**: Updated E2E simulation tests to follow the new modular screen flow.

## [0.5.24] - 2026-02-05

### Fixed

- **Quiz Editor**: Improved Multiple Choice synchronization by ensuring unique slide IDs are used for input names and implementing more robust radio button binding.
- **UI**: Added the application version string to the quiz editing screen for better visibility.

## [0.5.23] - 2026-02-05

### Added

- **Quiz Editor**: Implemented option management for Multiple Choice questions. Users can now add up to 6 options and remove individual options with a minimum of 2 enforced.
- **Data Integrity**: Enforced automatic 'correctAnswer' resetting if the previously selected option is deleted.

## [0.5.22] - 2026-02-05

### Fixed

- **Quiz Editor**: Implemented a multi-pronged fix for Multiple Choice answer inconsistencies, including robust ID generation, UI isolation via Alpine.js keying, and comprehensive data normalization on both load and save.

## [0.5.21] - 2026-02-05

### Fixed

- **Quiz Editor**: Fixed Multiple Choice answer synchronization by using unique slide IDs for input names and implementing real-time tracking of text edits for the selected correct answer.

## [0.5.20] - 2026-02-05

### Fixed

- **Quiz Editor**: Resolved an issue where date columns in the quiz list appeared blank due to a missing script import for `ui-components.js`.

### Changed

- **CI/CD**: Optimized the "Deploy Static Content to Pages" workflow to trigger only when relevant code files are modified, ignoring documentation and metadata changes.

## [0.5.19] - 2026-02-05

### Added

- **Quiz Editor**: Transformed the quiz list into a professional, sortable table.
- **Quiz Editor**: Added tracking for creation dates (`createdAt`) and displayed them in the list.
- **UI**: Implemented interactive sorting by Quiz Name, Last Updated, and Creation Date.

## [0.5.18] - 2026-02-05

### Added

- **Localization**: Implemented consistent date formatting across the UI using the system's default locale settings.
- **Protocol**: Mandated the use of localized date formatting in the Design System.

## [0.5.17] - 2026-02-05

### Added

- **UX**: Implemented smooth fade-and-slide transitions for game slides in both Host and Player views using Alpine.js and CSS.

## [0.5.16] - 2026-02-05

### Added

- **CI/CD**: Implemented Playwright browser binary caching in GitHub Actions, significantly reducing test pipeline execution time.
- **Documentation**: Added environment optimisation details to `CICD.md`.

## [0.5.15] - 2026-02-05

### Added

- **Quiz Editor**: Replaced the single "Category" field with a flexible, multi-level Tagging system.
- **UI**: Added a modern Tag Manager interface with pill-based display and easy addition/removal of multiple tags per slide.

### Fixed

- **Shared Parser**: Updated to support both new 'tags' arrays and legacy 'category' strings for backward compatibility.
- **Quiz Editor**: Ensured slide numbering is recalculated immediately upon loading a quiz.

## [0.5.14] - 2026-02-05

### Added

- **Quiz Editor**: Implemented dynamic slide renumbering. Question and Round numbers now update instantly in the sidebar and editor header during drag-and-drop, adding, or removing slides.

## [0.5.13] - 2026-02-05

### Added

- **Quiz Editor**: Implemented a fully automated background saving system, removing the need for a manual "Save" button.
- **Quiz Editor**: Added a safety warning when attempting to navigate away with unsaved changes.

### Changed

- **UI**: Streamlined the Editor status indicator to show only binary "Saved" and "Unsaved" states.

## [0.5.12] - 2026-02-05

### Added

- **Protocol**: Mandated fixing both linting errors and warnings before every commit.

### Fixed

- **Code Health**: Resolved all 8 remaining linting warnings across the codebase (unused imports, variables, and parameters).

## [0.5.11] - 2026-02-05

### Fixed

- **Quiz Editor**: Fixed "Invalid Date" bug in the quiz list by using numerical timestamps for local cache updates.
- **Short Answer**: Improved answer validation to be more forgiving by ignoring case, punctuation, and multiple spaces.

## [0.5.10] - 2026-02-05

### Fixed

- **Quiz Editor**: Corrected a bug where slide numbers in the editor pane mismatched the sidebar after reordering.
- **Quiz Editor**: Stabilised slide reordering by destroying stale SortableJS instances and tracking selections by unique ID.

## [0.5.9] - 2026-02-05

### Added

- **Design System**: Established a formal visual language in `.gemini/GEMINI.md` with tokens for colors, spacing, and typography.
- **Global Styles**: Completely overhauled `shared/styles.css` with a modern, minimal aesthetic based on the new tokens.

### Changed

- **UI Overhaul**: Refactored Host, Player, and Editor interfaces for professional consistency and cleanliness.

## [0.5.8] - 2026-02-05

- **Documentation**: Updated all core documentation (`CICD.md`, `TESTING.md`, `CODE_STRUCTURE.md`, `VERSIONING.md`) to reflect the new linting and formatting standards.
- **Roadmap**: Marked "True/False" and "Identify" question types as completed in `TODO.md`.

### Removed

- **Themes**: Completely removed the visual theme feature (Neon, Dark, Classroom) to simplify the codebase and maintain a consistent "Classic" look.
- **Logic**: Excised theme-related state synchronization and dynamic CSS class application from Host and Player scripts.
- **UI**: Removed the Theme Selection section from the Host Settings.

## [0.5.7] - 2026-02-04

### Added

- Formal linting strategy using ESLint and Prettier.
- `npm run lint`, `npm run format`, and `npm run format:fix` scripts.
- CI integration for linting in GitHub Actions.

### Fixed

- Syntax error in `shared/ai-helper.js` (broken template literal).
- Duplicate key error in `shared/quiz-parser.js`.
- Duplicate `</html>` tag in `player.html`.
- Global variable definitions and linting warnings across the codebase.

### Added

- **Editor**: New Settings panel to configure autosave delay and UI preferences (e.g., showing slide numbers).
- **Editor**: New question types: "True / False" and "Identify (Picture)".
- **Editor**: Automatic defaults for new question types (options for T/F, prompt for Identify).

## [0.5.4] - 2026-02-03

### Added

- **E2E Testing**: Simulation tests now automatically seed a temporary quiz into Firebase to facilitate testing without local files.
- **E2E Testing**: Robust cleanup logic ensures test data is removed even if the test fails.

### Changed

- **Architecture**: Migrated to a fully Firebase-hosted quiz model. Local `.json` files in `quizzes/` are no longer supported.
- **Host**: Simplified the quiz selection UI to only show quizzes stored in Firebase.
- **Editor**: Removed the "Import from JSON" capability to enforce the use of the built-in editor and Firebase storage.
- **Documentation**: Updated `README.md` and `CODE_STRUCTURE.md` to reflect the new data model and directory structure.

### Removed

- **quizzes/**: Deleted the local quiz directory and sample JSON files.
- **shared/quiz-parser.js**: Removed usage from the Editor (kept for Host runtime normalization).

## [0.4.9] - 2026-02-02

### Fixed

- **Host/Editor**: Resolved a critical bug where background images on Round Title slides were being stripped during quiz loading and JSON importing.
- **Editor**: Significantly improved Drag-and-Drop stability by implementing unique, persistent IDs for all slides and using them as Alpine.js keys.
- **Testing**: Added regression tests for round-title image preservation.

### Added

- **Testing**: Significant expansion of the test suite (total 28 tests).
- **Testing**: Added `tests/shared.test.js` to verify integrity of shared UI components and Alpine.js directives.
- **Testing**: Implemented automated timing tests for Host logic (countdown transitions, auto-reveal delays) using Vitest fake timers.
- **Testing**: Added editor tests for drag-and-drop simulation and malformed JSON import handling.

### Fixed

- **Shared Components**: Fixed a bug where the shared Timer component displayed "undefined" due to template literal evaluation issues.
- **Auto-Reveal**: Improved synchronization by ensuring `timerStatus` is explicitly updated to `revealed` during auto-reveal.
- **UI**: Fixed background image visibility on Round Title slides by correcting the CSS stacking context (z-index).

### Added

- **Code Health**: Introduced `shared/ui-components.js` to centralize reusable HTML components (Timer, Connection Status).
- **UX**: Implemented a global **Connectivity Overlay** that blurs the screen and notifies users when the Firebase connection is lost.
- **Refactor**: Harmonized the Timer display logic between Host and Player views using the new shared component system.

### Added

- **Editor**: Implemented **Autosave** which automatically syncs quiz changes to Firebase after a 2-second debounce.
- **Editor**: Integrated **SortableJS** for drag-and-drop slide reordering in the sidebar.
- **Editor**: Added visual status indicators for saving and validation states.

### Fixed

- **Security**: Restricted `quizzes` read access to Host only to prevent players from fetching answers via the console.
- **Security**: Fixed an issue where anonymous players were unable to read the `players` node, which broke the live scoreboard.

### Fixed

- **Player**: Resolved issue where images would persist from previous questions if the current question had no image.
- **Player**: Fixed a bug where a previous question's correct answer would be displayed for subsequent questions if they were missing a correct answer.

### Added

- **Editor**: Added validation to the Quiz Editor to prevent saving questions without a correct answer.

## [0.4.2] - 2026-02-02

### Changed

- **UX**: Consolidated all host settings (Speed Scoring, Timer, Auto-Reveal) into a dedicated "Game Settings" view.
- **UX**: Replaced inline settings controls in Setup and Sidebar with a navigation button to the new view.

## [0.4.1] - 2026-02-02

### Removed

- **Host**: Ability to manually add or subtract scores from players. All scoring is now automatic.

## [0.4.0] - 2026-01-28

### Added

- **Infrastructure**: Integrated **Firebase Storage** for direct image uploads in the Quiz Editor.
- **PWA**: Added Progressive Web App support (manifest, service worker) for mobile installability.
- **Analytics**: Integrated **Firebase Analytics** to track game engagement, question difficulty, and player streaks.
- **Testing**: Added a new unit test suite for Player logic (`tests/player.test.js`) and expanded E2E tests for PWA and Analytics.

## [0.3.8] - 2026-01-28

### Added

- **Code Health**: Introduced `shared/firebase-helper.js` to centralize and standardize Firebase initialization logic across all views.

### Changed

- **Refactor**: Simplified `host-alpine.js`, `player-alpine.js`, and `editor.html` by utilizing the new `TriviaFirebase` shared helper.

## [0.3.7] - 2026-01-27

### Changed

- **UI**: Removed timer from round-title slides to distinct them from question slides.
- **UI**: Improved visibility of text on round-title slides with background images.

## [0.3.6] - 2026-01-27

### Added

- **UX**: Integrated SweetAlert2 for nicer confirmation dialogs (replacing native browser alerts).

## [0.3.5] - 2026-01-27

### Added

- **Testing**: Added comprehensive unit tests for the Quiz Editor logic.

## [0.3.4] - 2026-01-27

### Added

- **Feature**: Added support for optional background images on round-title slides.

## [0.3.3] - 2026-01-27

### Changed

- **UX**: Refined round-title numbering and editor input fields for better usability.

## [0.3.2] - 2026-01-27

### Added

- **Docs**: Added version number display to the Quiz Editor interface.

## [0.3.1] - 2026-01-27

### Added

- **Feature**: Added support for creating and editing "Round Title" slides in the Quiz Editor.

## [0.3.0] - 2026-01-27

### Added

- **Feature**: Completely overhauled Quiz Editor with a PowerPoint-like interface (sidebar for slides, main stage for editing).

## [0.2.4] - 2026-01-27

### Added

- **Infrastructure**: Added GitHub Pages deployment workflow with manual trigger.

## [0.2.0] - 2026-01-27

### Changed

- **Architecture**: Moved project configuration files (`firebase.json`, `database.rules.json`, `playwright.config.js`, `vitest.config.js`, and `firebase-config.template.js`) to a dedicated `config/` directory.
- **Security**: Externalized Firebase configuration. `config/firebase-config.js` is now gitignored, and a template `config/firebase-config.template.js` is provided.
- **Infrastructure**: Reverted to standard synchronous script loading for Firebase configuration to ensure application stability, with manual cache-busting.

### Fixed

- **Security**: Updated database rules to allow answer submissions during the 'countdown' phase, preventing `permission_denied` errors for fast-reacting players.
- **Infrastructure**: Fixed a `PERMISSION_DENIED` error during quiz import by correcting the relative path to `database.rules.json` in the Firebase configuration.

## [0.1.4] - 2026-01-26

### Fixed

- **Security**: Critical vulnerability where players could manipulate their own scores via the browser console (restricted `score` write access to Host-only).
- **Security**: High-severity data leakage where players could read all other players' answers in real-time (restricted `answers` node read access to Host-only).
- **Security**: Medium-severity flaw allowing late answer submissions after the timer expired (added `gameState/timerStatus` validation).
- **Bug**: Fixed a `TypeError` in the player interface that occurred when the answer was revealed before the player had submitted anything.

## [0.1.3] - 2026-01-26

### Added

- Integrated Playwright for multi-browser E2E simulation tests.
- Automated versioning synchronization between `package.json` and `shared/version.js`.

### Changed

- Refactored state management to use Alpine.js for better reactivity in both Host and Player interfaces.
- Enhanced scoring logic to include optional speed-based bonuses.

## [0.1.2] - 2026-01-15

### Added

- Basic Host and Player interfaces.
- Firebase Realtime Database integration for live updates.
- Support for multiple quiz formats (standard and custom JSON).
