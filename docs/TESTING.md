# StudyPrep test evidence

**Status date:** 2026-11-26. Test data is synthetic. No real student/work notes, credentials, images, or PDFs were sent to Gemini.

## Summary

| Area                                    | Result            | Evidence / limitation                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo web export                         | PASS              | `npm run export:web` completed after the scoped PDF.js Babel transform; output in ignored `dist/`.                                                                                                                                                                                                                                        |
| Local selected-output draft generators  | PASS              | `npm run test:learning-drafts`: four checks for summary/reviewer, multi-select output, flashcards, MCQ/identification/true-false, and insufficient-source behavior.                                                                                                                                                                        |
| API, validation, AI contract unit tests | PASS              | `npm test --prefix server`: 33 pass, 1 Mongo integration test skipped when no `TEST_MONGODB_URI` is set; no provider calls.                                                                                                                                                                                                               |
| Hosted API + Atlas health               | PASS — health only | `https://dcit26-reactnative-project.onrender.com/api/health` returned `{"status":"ok","service":"studyprep-api"}` after the API connected to MongoDB Atlas. This does not prove registration, cloud sync, or AI flows.                                                                                                                |
| GitHub Pages UI deployment               | PASS — UI only     | Workflow run #24 for commit `2788e50` succeeded; the live site serves the updated logo/star-free UI. Its published JavaScript does not contain the Render API base URL, so cloud features need the Actions variable `EXPO_PUBLIC_API_URL` and a redeploy.                                |
| MongoDB + Mongoose integration          | NOT RERUN         | Earlier baseline before the true/false schema change: 31/31 tests passed with temporary MongoDB 7.0.14, exercising registration/login, record persistence, list/title update, owner isolation, and deletion. The latest run skipped this integration test because `TEST_MONGODB_URI` was unset. Re-run against a disposable database; Docker Compose still needs a local smoke test. |
| Browser workflow smoke                  | PASS — earlier UI | Pre-selected-output Playwright Chromium run with synthetic text and a mock API/AI response covered adult-professional account, cloud sync, note create, explicit selection, request payload, editable generated quiz, practice feedback, and title update, with no page/console errors. Not rerun after the import-output selector changes; does **not** validate Gemini's real output or a native device build. |
| Import/OCR regression                   | PASS with caveats | Earlier smoke checks passed DOCX/PPTX/PDF/malformed ZIP bounds and manual-first image transcription → local save. See `OCR_TESTING.md`.                                                                                                                                                                                                   |
| Live Gemini output                      | NOT RUN           | No API key was supplied. Use the opt-in synthetic evaluator after confirming terms and adding a server key.                                                                                                                                                                                                                               |
| Native Android/iOS build/device         | NOT RUN           | Requires local SDK/emulator or macOS/Xcode.                                                                                                                                                                                                                                                                                               |

## Ten AI contract / edge cases

The tests in `server/test/live-cases.test.js` run with deterministic inputs and output fixtures. “Actual” is the observed validator/test result, not a claim that Gemini itself produced the output. These cases check the request guardrails and model-output contract; a separate live model evaluation is still required.

| ID    | Synthetic case                                                      | Expected                                            | Actual                  | Result |
| ----- | ------------------------------------------------------------------- | --------------------------------------------------- | ----------------------- | ------ |
| AI-01 | Valid process text with per-request consent                         | Accept text-only request                            | `true` (accepted)       | PASS   |
| AI-02 | Consent missing/false                                               | Reject before provider call                         | `false` (rejected)      | PASS   |
| AI-03 | Empty selected text                                                 | Reject                                              | `false` (rejected)      | PASS   |
| AI-04 | Selection shorter than 80 characters                                | Reject                                              | `false` (rejected)      | PASS   |
| AI-05 | Selection exceeds 8,000 characters                                  | Reject                                              | `false` (rejected)      | PASS   |
| AI-06 | Attachment field added to body                                      | Reject extra property; no image/PDF path            | `false` (rejected)      | PASS   |
| AI-07 | Valid structured response with five questions/four distinct choices | Accept and map answer index to StudyPrep quiz shape | `5` questions validated | PASS   |
| AI-08 | Model returns only four questions                                   | Fail closed with output validation error            | `AI_OUTPUT_INVALID`     | PASS   |
| AI-09 | Model returns duplicate options                                     | Fail closed                                         | `AI_OUTPUT_INVALID`     | PASS   |
| AI-10 | Model returns `insufficient` with no questions                      | Show safe insufficient-content fallback             | `AI_INSUFFICIENT_TEXT`  | PASS   |

Additional AI service tests cover absent server key (no network call), provider 429, network failure, malformed JSON, both Interactions response shapes, and untrusted passage instructions. They use stub responses and do not verify real Gemini behavior.

### Opt-in live model evaluation

Five fictional professional-process passages cover procedural content, short-but-factual text, numbered steps, prompt-injection-like source text, and safety process content. Run only with synthetic text:

```sh
cd server
ALLOW_GEMINI_TEST_DATA=true npm run eval:live
```

This sends five synthetic passages to the configured free-tier model and prints the actual structured outputs in the terminal. It does not write them to MongoDB. Review every output for factual grounding. Record the model, timestamp, actual outputs, and any corrections below after running it:

- Model/version: **\*\***\*\***\*\***\_\_**\*\***\*\***\*\***
- Date / evaluator: \***\*\*\*\*\*\*\***\_\_\_\***\*\*\*\*\*\*\***
- Five outputs reviewed: \***\*\*\*\*\***\_\_\***\*\*\*\*\***
- Corrections / failures: \***\*\*\*\*\***\_\***\*\*\*\*\***
- Evidence file/link: \***\*\*\*\*\*\*\***\_\***\*\*\*\*\*\*\***

**Current actual live result:** Not run; no `GEMINI_API_KEY` was provided during this implementation. Do not mark the live-model evaluation complete until the opt-in run succeeds and output quality is reviewed.

## Functional workflow test log

The browser smoke used a synthetic account `adult.professional@example.test`, a mock server, and fake quiz output. It verified:

1. Registration required cloud-sync consent plus adult/professional attestation.
2. A notes record saved locally and was sent through the API sync route.
3. The user explicitly selected and confirmed a synthetic passage. The captured body had exactly `selectedText`, `onlySelectedText`, and `consentToGeminiFreeTier`; the selected text matched the confirmed selection.
4. The mock quiz appeared in the editable quiz form and was saved only after the user selected Save.
5. Practice feedback and explanation rendered.
6. A title edit persisted through the API.

Screenshots are in `docs/screenshots/`. These show the UI and boundary flow, not a live provider response.

## OCR and document-import evidence

- Three handwritten-note images previously tested with browser Tesseract had confidence scores of 38, 35, and 46 and matched 13 of 57 reference words (~22% aggregate word-level F1). Manual transcription is the recommended path for handwriting.
- Native ML Kit / Apple Vision handwriting accuracy is not measured. Text printed clearly may work better, but verify OCR before saving.
- Importer protections tested: 10 MB file-size cap, 100 PDF pages, 100 slides, 100,000 characters, malformed/encrypted ZIP rejection, relationship-ordered PPTX text, and decompression bounds.

## Reproduction commands

```sh
npm run export:web
npm test --prefix server
# Optional, destructive only to the named disposable test DB:
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/studyprep-test npm test --prefix server
```

The Mongo test drops the database named by `TEST_MONGODB_URI` before and after execution. Never point it at user/demo data.
