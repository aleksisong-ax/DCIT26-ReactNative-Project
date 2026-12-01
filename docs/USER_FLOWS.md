# StudyPrep user flows and design evidence

## Intended audience

StudyPrep is not limited to university students. It is designed for adult learners, including working professionals, adult students, and people preparing for work-related learning. The Gemini workflow is narrower: it is available only to accounts attesting to be at least 18 and to professional/business learning use, in line with the provider terms. Local/manual tools do not call Gemini.

## Current visual identity

The welcome and study-materials headers use the official app icon at the top left (`assets/icon.png`). The welcome illustration keeps a simple paper-and-lines motif; star, asterisk, and sparkle glyph decorations have been removed. This note describes the current implementation, not a separate Figma prototype.

## Workflow 1 — Upload a file, choose output types, and study

```text
Home → Your materials → Import PDF/DOCX/PPTX/PNG/JPG
→ local extraction/OCR → review and edit transcription
→ select Summary, Reviewer, Flashcards, Multiple choice, Identification, and/or True/False
→ inspect local draft previews → create selected materials → open and study
```

- Import supports PDF, DOCX, PPTX, PNG, JPG, and JPEG within file/page/text limits. Source images and PDFs stay on the device.
- Web image imports start manual-first; Tesseract OCR is optional and clearly labelled best effort.
- The user may select multiple output types. Summary and Reviewer are notes; flashcards are a deck; selected quiz types are combined into one quiz.
- These document-based outputs are deterministic local drafts, not Gemini results. They are previewed from the edited transcription; review them against the original source before relying on them.
- Text can be corrected before generation. If local OCR fails, type/paste a transcription. Import, extraction, OCR, and draft generation do not send content to the provider.

## Workflow 2 — CRUD a material and study it

```text
Your materials → + Notes / + Summary / + Reviewer / + Quiz / + Cards
→ or choose a Multiple Choice / Identification / True-False quiz shortcut
→ validate fields → Save → local AsyncStorage (immediate)
→ optional account sync to MongoDB → open item → read / flip / answer
→ immediate correctness + explanation → edit title or delete with confirmation
```

- Notes, cards, and quiz records are validated before local save. Cloud operations use the authenticated account and can queue when offline.
- On initial cloud connection, the app asks for consent before uploading the existing text-based collection. Source media is not included.
- Quiz scores are session-only; the app does not claim persistent analytics.

## Workflow 3 — Generate and review an AI quiz

```text
Open saved note → Generate AI quiz from selected text
→ highlight a passage → Confirm only this selection
→ review free-tier data warning → explicit per-request consent
→ server checks age/use attestation + input schema + rate limit
→ Gemini returns structured quiz → validate → editable quiz form
→ user checks/corrects → Save material → practice
```

If the account, API, key, network, or quota is unavailable, the user can continue with the local/manual quiz editor. AI output is never saved automatically.

## Screen map

```text
Welcome
└── Study materials
    ├── Your materials
    │   ├── Collection (empty/loading/ready/error)
    │   ├── Create notes / summaries / reviewers / quiz shortcuts / flashcards
    │   ├── Import preview → editable text/OCR → multi-select outputs → local drafts
    │   ├── Note detail → AI selection/consent → editable AI quiz
    │   ├── Quiz detail (MCQ/identification/true-false) → feedback → result
    │   ├── Flashcard detail → flip / previous / next
    │   ├── Rename / delete-confirmation
    │   └── Cloud account: register/sign in/sync/sign out
    ├── Vocabulary
    ├── Sample study units
    └── Elementary Mathematics
```

## Wireframe evidence (low fidelity)

The SVG files are editable vector wireframes/diagrams, not production screenshots:

- [`design/wireframe-materials.svg`](design/wireframe-materials.svg) — library and creation form.
- [`design/wireframe-ai-selection.svg`](design/wireframe-ai-selection.svg) — selection/consent/review path.
- [`design/architecture.svg`](design/architecture.svg) — client/API/database/provider boundaries.
- [`design/user-flow.svg`](design/user-flow.svg) — three end-to-end flows.

## Functional screenshots

These are Playwright Chromium screenshots from a browser smoke test using **synthetic material and a mocked API/AI response**. They demonstrate UI states/layout and data-boundary behavior, not a live Gemini response or device-native runtime.

1. [`screenshots/material-library.png`](screenshots/material-library.png) — local collection and optional cloud account status.
2. [`screenshots/ai-selection-consent.png`](screenshots/ai-selection-consent.png) — a highlighted synthetic passage and exact text selected for the request.
3. [`screenshots/ai-quiz-editor.png`](screenshots/ai-quiz-editor.png) — returned mock quiz in the editable review form.

## Usability and accessibility choices

- One primary action per screen; clear back navigation; a compact portrait layout that also works on web.
- Field labels are programmatic accessibility labels. Buttons expose accessibility roles/states; selections and validation errors use visible text. Quiz feedback uses a live region.
- Import progress, loading, API errors, empty collections, OCR caveats, provider consent, AI review, and offline fallbacks are visible.
- Motion is brief and respects reduced-motion preference. Generated questions remain editable and never silently replace notes.

## Design limitations

The prototype uses an existing StudyPrep visual system and screen implementation; wireframes are retrospective evidence of the shipped client, not a claim that a separate Figma prototype was authored. Real learner usability testing and native screen-reader/device review remain to be completed.
