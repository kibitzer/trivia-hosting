# Personas: Trivia Hosting System

This document describes the primary user personas for the trivia hosting application, inferred from the codebase. The system is built around two main roles: **Host** (authenticated) and **Player** (anonymous participant).

---

## 1. Host

**Who:** A person who runs trivia games. They must sign in with email and password to access the host area. The same account is used for all host capabilities: creating content, managing quizzes, and running the live game.

**Access:** `login.html` → `dashboard.html`, then optionally `editor.html`, `browser.html`, or `host.html` (Host Panel).

**Goals:**
- Build and maintain a library of quizzes and questions.
- Run a live trivia session: load a quiz, let players join, advance questions, reveal answers, and see scores.

**Activities:**

| Activity | Where | What they do |
|----------|--------|----------------|
| **Content authoring** | Quiz Editor (`editor.html`) | Create and edit quizzes: add/remove questions, round titles, multiple-choice or short-answer items, timers, images (including rebus), tags, difficulty, fact-check notes. Pull questions from the global Question Bank. Autosave to Firebase. |
| **Bulk import** | Dashboard import modal | Paste JSON or CSV to import either a full quiz (title + ordered questions) or a set of questions into the global Question Bank. Collision detection reuses existing questions by text+answer. |
| **Question Bank browsing** | Question Browser (`browser.html`) | Browse, search, and inspect the global question pool. Understand what content exists before building quizzes. |
| **Quiz management** | Dashboard (`dashboard.html`) | See all quizzes, create new ones, launch a quiz (opens Host Panel with that quiz), edit (opens Editor), or delete. See an "active session" banner and resume the Host Panel when a game is in progress. |
| **Running the game** | Host Panel (`host.html?quizId=...`) | Load a single quiz (by ID from dashboard Launch). View an "Audience Preview" of the current slide. Start the game, advance items (questions and round titles), start/stop timers, reveal answers (with optional auto-reveal), view incoming player answers and scores. Optional settings: speed scoring, countdown, continuous scoreboard, randomize options. Return to Dashboard when done. |

**Needs:**
- Reliable auth and a single place (dashboard) to choose between "create/edit content" and "run a game."
- Fast, predictable flow from "Launch" to "Host Panel with quiz loaded" so the live event isn't delayed.
- Visibility into who is connected and what they've answered so the host can pace the game and handle ties or disputes.

**Technical note:** Host flows depend on Firebase Realtime Database and (for the editor) Storage for images. Unauthenticated or anonymous users are redirected to `login.html` with an optional `redirect` back to dashboard/editor.

---

## 2. Player

**Who:** Someone attending a trivia event. They do not create an account; they only need the player URL and a display name.

**Access:** `player.html` (same origin as the app, often shared via link or QR).

**Goals:**
- Join the current game quickly.
- See each question (and any image) in sync with the host.
- Submit an answer (multiple-choice tap or short-answer text) before time runs out.
- See whether they were correct, their updated score, and the live leaderboard.

**Activities:**

| Activity | Where | What they do |
|----------|--------|----------------|
| **Join** | Player app, join screen | Enter a display name (required). Name is stored in `localStorage` for future visits. Sign in anonymously to Firebase; the app registers them in `players` with name, score 0, and online status. |
| **Play** | Player app, game screen | See the current question (and optional image/rebus). For MC: tap an option and submit. For short answer: type and submit. See timer (and optional countdown). After reveal: see correct answer, points earned, and streak. |
| **Scoreboard** | Player app | View the live leaderboard (all players, sorted by score). See their own rank and score. |

**Needs:**
- Minimal friction: no account, no password—just name and "Join."
- Real-time sync so the question, timer, and reveal match what the host and other players see.
- Clear feedback (correct/incorrect, points, streak) so the experience feels responsive and fair.

**Technical note:** Players use Firebase Anonymous Auth. Their `uid` is their player ID; display name is stored in the `players` node. They listen to `gameState` and their own score; they write to `answers/{questionNumber}/{playerId}` when submitting.

---

## Summary

| Persona | Auth | Primary entry | Main surfaces |
|---------|------|----------------|----------------|
| **Host** | Email/password | Login → Dashboard | Dashboard, Editor, Question Browser, Host Panel |
| **Player** | Anonymous (name only) | Player URL | Join screen, game + scoreboard |

The system does not define separate "admin," "spectator," or "team" roles. The host both authors content and operates the live game; players are individuals (no in-app team concept). The Host Panel's "Audience Preview" is the host's view of what players see—there is no separate display/projector view; the host may project that tab or players use their own devices.
