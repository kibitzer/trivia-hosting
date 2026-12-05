# System Personas

This document defines the user personas for the Trivia Hosting system based on analysis of the codebase. Each persona represents a distinct user type with specific goals, workflows, and technical contexts.

---

## 1. The Player

The end-user who participates in live trivia games from their personal device.

### Characteristics

- **Device**: Mobile-first design; joins via QR code or short URL
- **Technical Level**: Varies; needs low-friction entry with minimal setup
- **Focus**: Speed, competition, and instant feedback

### Workflow

1. **Join**: Navigate to player URL, enter display name (max 20 characters)
2. **Lobby**: Wait for host to start the game
3. **Gameplay**:
    - View questions and images synced in real-time
    - Submit answers via multiple choice or short answer input
    - Receive immediate visual feedback (correct/incorrect)
    - Track personal score and streak
4. **Leaderboard**: View rankings after each round or at game end

### Key Features

- Anonymous authentication (no account required)
- Real-time sync with host's game state
- Visual feedback overlays with streak tracking
- Support for multiple question types (MC, Short Answer, Rebus)

---

## 2. The Host

The primary operator who controls the live trivia session. Often a trivia night organizer, event emcee, or party host.

### Characteristics

- **Device**: Desktop or laptop (projected for audience view)
- **Technical Level**: Comfortable with web interfaces; manages real-time pacing
- **Focus**: Game flow, timing, and managing participant experience

### Workflow

1. **Authentication**: Log in via email/password (non-anonymous)
2. **Setup**:
    - Select quiz from library on dashboard
    - Launch game to create live session
3. **Lobby Management**: Monitor players joining in real-time
4. **Live Control**:
    - Start/pause/stop timers
    - Navigate between questions (next/previous)
    - Reveal answers to players
    - View live answer submissions
    - Kick players if needed
5. **Scoring**: Automatic scoring; can manually adjust if disputes arise
6. **Closure**: Display final leaderboard, reset or end session

### Key Features

- Audience preview panel showing what players see
- Live submissions dashboard with answer stats
- Leaderboard control (show/hide to players)
- Reset quiz state and kick all players
- Host notes and fact-checking sources visible during reveal

---

## 3. The Quiz Creator

The content author who builds trivia quizzes. May be the same person as the Host, or a separate content team member.

### Characteristics

- **Device**: Desktop workflow with rich text editing
- **Focus**: Creating engaging, well-structured questions
- **Skills**: Writing, fact-checking, optionally using AI assistance

### Workflow

1. **Create Quiz**: Initialize new quiz with title and settings
2. **Add Slides**:
    - Multiple Choice questions
    - Short Answer questions
    - Rebus (image-based) puzzles
    - True/False questions
    - Identify Image questions
    - Round Title slides (for grouping)
3. **Author Content**:
    - Write question text with rich formatting
    - Upload images for questions or round intros
    - Set correct answers
    - Configure timer duration (per question)
    - Set difficulty level
4. **AI Assistance**: Use "✨ AI Generate" button to auto-generate plausible multiple-choice distractors
5. **Organize**: Drag-and-drop reordering, add tags for categorization
6. **Validate**: Ensure required fields (correct answer) are present
7. **Save**: Auto-saves to Firebase in real-time

### Key Features

- Slide navigator with visual thumbnails
- Rich text editor (bold, italic, underline, links)
- Image upload to Firebase Storage
- Tag management with autocomplete suggestions
- Question Bank integration for re-using questions
- Quiz settings (speed scoring, auto-reveal, randomize options)

---

## 4. The Question Bank Manager

A user who manages the repository of standalone questions for reuse across multiple quizzes.

### Characteristics

- **Device**: Desktop with search-heavy workflow
- **Focus**: Organization, searchability, and question quality
- **Role**: Often overlaps with Quiz Creator

### Workflow

1. **Browse**: Navigate to Question Bank from dashboard sidebar
2. **Search**: Filter by text content, tags, difficulty, or question type
3. **Import**: Import questions from JSON/CSV format
4. **Reuse**: Add questions from bank into any quiz via the editor's "Question Bank" modal

### Key Features

- Full-text search across question content
- Filter by type, difficulty, tags
- Pagination for large question sets
- Import from external sources

---

## 5. The Dashboard Manager

The user who oversees the overall quiz library and system access.

### Characteristics

- **Device**: Desktop administrative view
- **Focus**: Quiz management, imports, session monitoring
- **Permissions**: Full authenticated access

### Workflow

1. **Authentication**: Login via email/password
2. **Overview**: View all owned quizzes with metadata (question count, last updated)
3. **Quiz Operations**:
    - Create new quizzes
    - Edit existing quizzes
    - Delete quizzes
    - Launch quizzes (start live session)
4. **Import**: Import full quiz packages or individual questions
5. **Session Monitoring**: See if a live session is currently active; quick-link to resume
6. **Logout**: End authenticated session

### Key Features

- Grid view of all quizzes with metadata
- Active session detection banner
- Modal-based import with preview
- Quiz launch (Host) vs Edit (Creator) buttons

---

## Summary Matrix

| Persona               | Auth Type  | Device  | Primary Location      | Key Actions                      |
| --------------------- | ---------- | ------- | --------------------- | -------------------------------- |
| **Player**            | Anonymous  | Mobile  | `player.html`         | Join, answer, view scores        |
| **Host**              | Email/Pass | Desktop | `host/host.html`      | Control game, manage players     |
| **Quiz Creator**      | Email/Pass | Desktop | `host/editor.html`    | Author questions, upload media   |
| **Bank Manager**      | Email/Pass | Desktop | `host/browser.html`   | Search, filter, import questions |
| **Dashboard Manager** | Email/Pass | Desktop | `host/dashboard.html` | Manage library, launch games     |
