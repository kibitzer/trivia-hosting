# Data Models: Quizzes & Questions

This document defines the TypeScript models for the trivia system's content. The system uses a "Slide" architecture where a quiz is a sequence of slides, each being either a structural element (like a Round Title) or a specific type of question.

---

## 1. Shared Types

```typescript
type Difficulty = 'Easy' | 'Medium' | 'Hard';

interface BaseSlide {
  id: string;
  type: string;
  updatedAt?: number; // Firebase server timestamp
}

interface GameplaySlide extends BaseSlide {
  question: string;
  timer: number; // Seconds
  difficulty: Difficulty;
  tags: string[];
  notes?: string; // Optional host notes / fact-checking info
  image?: string | null; // URL or Base64
  factCheckingRequired?: boolean;
  factCheckingSource?: string;
}
```

---

## 2. Slide Types

### Round Title Slide
Used to mark the beginning of a new round or category.

```typescript
interface RoundTitleSlide extends BaseSlide {
  type: 'round-title';
  title: string;
  roundNumber: number;
  image?: string | null;
  timer?: number; // Optional: duration to display the title slide
}
```

### Multiple Choice Question
Standard question with a set of options and one correct answer.

```typescript
interface MultipleChoiceQuestion extends GameplaySlide {
  type: 'multiple'; // Also used for 'true-false' logic
  options: string[];
  correctAnswer: string; // Must match one of the options exactly
}
```

### Short Answer Question
Question requiring a text response from the player.

```typescript
interface ShortAnswerQuestion extends GameplaySlide {
  type: 'short';
  correctAnswer: string; // The primary correct answer
  acceptedAnswers?: string[]; // Normalized lowercase list for auto-scoring
}
```

### Rebus Question
A visual puzzle consisting of multiple images that combine to form a phrase or word.

```typescript
interface RebusQuestion extends GameplaySlide {
  type: 'rebus';
  rebusImages: string[]; // Array of image URLs or Base64
  correctAnswer: string;
}
```

### Identify Image Question
A question where the player must identify something shown in a single image.

```typescript
interface IdentifyImageQuestion extends GameplaySlide {
  type: 'identify';
  image: string; // Required for this type
  correctAnswer: string;
}
```

---

## 3. Quiz Structure

A quiz is a container for metadata, settings, and an ordered list of slides.

```typescript
interface QuizSettings {
  speedScoring: boolean;      // Bonus points for faster answers
  autoReveal: boolean;        // Automatically reveal answer when timer ends
  defaultTimer: number;       // Default seconds for new questions
  continuousScoreboard: boolean; // Show ranking between every question
  randomizeOptions: boolean;  // Shuffle MC options for players
  enableCountdown: boolean;   // 3-2-1 countdown before question starts
  countdownDuration: number;
}

interface Quiz {
  id: string;
  title: string;
  settings: QuizSettings;
  questions: (string | RoundTitleSlide | MultipleChoiceQuestion | ShortAnswerQuestion | RebusQuestion | IdentifyImageQuestion)[];
  createdAt: number;
  updatedAt: number;
}
```

### Content Normalization (Host Perspective)
During live gameplay, the system normalizes these types into a "Flat Slide" format for the host panel:

```typescript
type HostSlide = {
  type: 'round-title' | 'question';
  questionType?: 'MC' | 'SHORT';
  // ... flattened properties from the specific slide types
}
```

---

## 4. Question Bank

The Question Bank is a flat repository of all unique question slides (excluding `round-title`).

```typescript
interface QuestionBank {
  [questionId: string]: MultipleChoiceQuestion | ShortAnswerQuestion | RebusQuestion | IdentifyImageQuestion;
}
```

Questions in the bank are identified by a unique key derived from their content (typically `questionText + correctAnswer`) to prevent duplicates.
