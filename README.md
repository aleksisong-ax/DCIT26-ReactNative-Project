# StudyPrep

StudyPrep is an Expo / React Native app for turning notes and work/study documents into reusable study materials. Its broader audience is adult learners, including adult university students and working professionals. Users can import a document, review local text extraction/OCR, make notes, quizzes, and flashcards, then study them on iOS, Android, or web.

**Branding:** The welcome and study-materials headers use the official StudyPrep app icon from `assets/icon.png` at the top left. Placeholder star/asterisk/sparkle decorations have been removed from the interface.

**Gemini is a separately gated, optional workflow:** the cloud/AI account requires a self-attested age of 18+ and professional/business learning use. The free-tier terms are not suitable for a consumer or under-18-directed AI client. Local study features remain available without an account or Gemini key.

## Complete workflows

1. **Import → choose outputs → study:** choose a PDF, DOCX, PPTX, PNG, or JPG; extract text locally or try local OCR; edit the transcription; select any combination of summary, reviewer, flashcards, multiple choice, identification, and true/false; preview and create local drafts; then open and study the results.
2. **Create → persist → practice → maintain:** create notes, summaries, reviewers, quizzes, or cards; quick-start multiple-choice, identification, and true/false quizzes; save locally; optionally consent to sync text materials to the configured API/MongoDB; study with feedback; rename a material or delete it with confirmation. Cloud CRUD is owner-scoped.
3. **Select → consent → AI quiz → review → save:** open a saved note, highlight a passage, confirm exactly that selection, review the free-tier notice, and consent for that request. The server sends only that plain-text passage to Gemini and returns five structured MCQs. Review/edit the draft before saving it.

The app also includes four sample study units, elementary math activities, and vocabulary activities backed by a third-party dictionary API.

## Privacy and Gemini eligibility

- Images and PDFs are processed locally and are never uploaded by the app. The AI request schema rejects attachment fields.
- The app never automatically submits an entire note. The user must highlight and confirm a passage; the client sends only `selectedText`, a selection assertion, and per-request consent to the StudyPrep API.
- The Gemini key is server-only. The API does not log request bodies or persist the selected passage. Generated quiz output is stored only after the user saves the editable draft.
- Connecting an account and syncing is a separate choice. The app explains that notes/quizzes/cards will be copied to the configured StudyPrep API/MongoDB; source files remain local. Local and cloud records are not encrypted by this app.
- Google's current free-tier terms permit use of prompts/responses to improve Google products and human review. Do **not** submit personal, confidential, or sensitive information. Google also requires API users to be at least 18 and describes API use as professional/business use, not consumer use; the UI/API require an adult-professional attestation. It is self-attested, not verified. Do not offer the Gemini feature to under-18 users or as a general consumer service. Review the [current Gemini API terms](https://ai.google.dev/gemini-api/terms) and [model pricing/availability](https://aistudio.google.com/docs/models/gemini-3.8-flash) before enabling it; these can change.
- The import-output selector and its local summary, reviewer, flashcard, and quiz drafts work without an account, network, or Gemini key. Separate manual editors remain available. These deterministic heuristics are not AI and should be checked against the source.

## Technology

- **Client:** Expo SDK 53, React 19, React Native 0.79, React Native Web, AsyncStorage, Expo DocumentPicker/FileSystem.
- **Local import/AI:** `fflate` for DOCX/PPTX extraction; PDF.js on web and `expo-pdf-text-extract` on native; native ML Kit / Apple Vision OCR via `expo-text-extractor`; optional same-origin Tesseract.js for browser-local OCR. OCR is not sent to Gemini.
- **API/data:** Node.js 20+, Express 5, Mongoose, MongoDB 7 via Docker Compose, Zod validation, bcrypt password hashing, JWT sessions, Helmet, CORS allowlist, and rate limits.
- **Generative AI:** Google Gemini Interactions API, default model `gemini-3.8-flash`, called from the API server only. Structured JSON output is checked before it reaches the client.

## Requirements

- Node.js 20.16 or newer and npm.
- Docker Desktop / Docker Engine with the Compose plugin for MongoDB and the API.
- Android SDK/emulator for Android development builds; iOS builds require macOS and Xcode.
- A Gemini API key is optional. Without one, the AI endpoint returns a clear configuration error and local workflows still work.

## Local setup

From a shell:

```sh
git clone https://github.com/aleksisong-ax/DCIT26-ReactNative-Project.git
cd DCIT26-ReactNative-Project
npm ci
cp .env.example .env
cp server/.env.example server/.env
```

Edit `server/.env` and replace `JWT_SECRET` with at least 32 random characters. For example:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Keep any real Gemini key in `server/.env` only. Never place it in the Expo `.env`, `EXPO_PUBLIC_*`, mobile source, Git, or screenshots. You may leave `GEMINI_API_KEY` blank for local-only operation.

Start the local backend and MongoDB:

```sh
docker compose up --build -d
curl http://localhost:4000/api/health
```

The API and MongoDB host ports bind to `127.0.0.1` by default. The database volume persists between `docker compose down` and restart. **`docker compose down -v` deletes the database volume.** Do not expose this development database or API to the public internet.

Optional synthetic demo account/data:

```sh
# In server/.env, change DEMO_EMAIL and DEMO_PASSWORD first.
docker compose exec api npm run seed
```

The seed creates only synthetic process-training notes and a sample quiz. Credentials are the values in `server/.env`; they are for local demos only and must not be reused in a public deployment.

### Run the client

The root `.env` contains only the client-visible API URL and safe Docker port bindings. The URL is not a secret.

- Web and iOS simulator: `EXPO_PUBLIC_API_URL=http://localhost:4000`
- Android emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000`
- Physical device on a trusted local network: set `API_BIND_ADDRESS=0.0.0.0` in the root `.env` and point the client to the computer's LAN IP; restrict access with a firewall.

Then run:

```sh
npm start
```

Choose web/Android/iOS from Expo. `npm run web` starts React Native Web. Native PDF extraction and OCR require a development build (`npm run android`, or `npm run ios` on macOS); they are not available in Expo Go. Expo Go can still exercise the remaining client screens.

### Install on mobile as a PWA

The production web export includes a web app manifest, install icons, offline app-shell caching, and an **Install** action on the welcome and home screens. Deploy it over HTTPS before testing installation. On Android, use the browser install prompt or Chrome's menu. On iPhone/iPad, open the deployed site in Safari, tap **Share → Add to Home Screen → Add**. The browser adds a StudyPrep icon and opens the site in its own app-like window. This is a browser-installed PWA, not an APK or App Store download; use the Android APK instructions below when a native package is needed. The core app shell is cached for reopening after setup, but cloud sync, dictionary lookups, and importing files that need uncached PDF/OCR resources still require internet access.

## Commands and verification

| Command                                                                              | Purpose                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm start`                                                                          | Start Expo after preparing local web OCR/PDF assets.                                                                                                                                                |
| `npm run web`                                                                        | Start Expo for React Native Web.                                                                                                                                                                    |
| `npm run android` / `npm run ios`                                                    | Build/run a native development app.                                                                                                                                                                 |
| `npm run export:web`                                                                 | Prepare OCR/PDF assets, export the static web app, and add the PWA manifest, install metadata, offline app-shell cache, and phone icons in ignored `dist/`.                                           |
| `npm test --prefix server` | Run API, validation, AI-contract, and edge-case tests. No Gemini calls are made. |
| `npm run test:learning-drafts` | Test the local selected-output generators for summaries, reviewers, cards, MCQ, identification, true/false, and insufficient source. |
| `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/studyprep-test npm test --prefix server` | Also run the MongoDB integration test against a **disposable test database**; it drops that database before/after the test.                                                                         |
| `bash scripts/compose-smoke-test.sh`                                                 | Verify the running Compose API/database, owner isolation, CRUD, and persistence across a container restart. Creates synthetic accounts/material; see cleanup notes in `docs/COMPOSE_SMOKE_TEST.md`. |
| `npm audit --prefix server`                                                          | Review backend dependency advisories.                                                                                                                                                               |
| `npm audit`                                                                          | Review Expo/client dependency advisories.                                                                                                                                                           |

The API test suite uses in-memory model adapters for route contracts; the optional MongoDB test exercises real Mongoose persistence. The AI test suite uses deterministic fixtures/mocks. It does not substitute for checking real model output. To send five synthetic, non-personal passages to Gemini, explicitly opt in and set a server key:

```sh
cd server
ALLOW_GEMINI_TEST_DATA=true npm run eval:live
```

The live script prints results; it does not save them to MongoDB. Do not use actual notes as test data on the free tier. See [`docs/TESTING.md`](docs/TESTING.md) and [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md).

## Data and API overview

- Local materials are stored in AsyncStorage under `@prepcrux/materials-v1`. Quiz practice scores are in-session only. The app preserves existing data if local storage is malformed.
- When a user consents to cloud sync, text-based notes/cards/quizzes are stored in MongoDB, scoped to the signed-in account. Local create/update/delete operations queue when offline and can sync later. Separate per-account device caches prevent one account's cloud materials from being pushed into another account.
- The API supports account registration/login, materials CRUD, health check, and `POST /api/ai/quiz`. See [`docs/API.md`](docs/API.md) and [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).
- Password hashes use bcrypt. Access tokens are stored in device/browser AsyncStorage, which is not encrypted by this app. Password reset via one-time email code is implemented but requires SMTP configuration on the API host; email verification, MFA, and account deletion are not implemented. Treat this as an assessed prototype, not production identity infrastructure.

### Document import and OCR

Supported files are `.pdf`, `.docx`, `.pptx`, `.png`, `.jpg`, and `.jpeg`, up to 10 MB. PDF text is extracted locally with PDF.js on web or the native PDF adapter; DOCX/PPTX text is parsed locally from ZIP/XML. Native image OCR uses ML Kit on Android and Apple Vision on iOS. On web, images begin in manual transcription mode; users may explicitly try local Tesseract OCR. Worker/model files are served from this app's own origin. Scanned/image-only PDFs and images embedded in Office files are not OCRed automatically; import a page as a PNG/JPG. Password-protected files and legacy `.doc`/`.ppt` are unsupported. Limits are 100 PDF pages, 100 slides, and 100,000 extracted characters.

Handwriting recognition is weak. A previous three-image test of browser Tesseract matched 13 of 57 reference words (about 22% aggregate word-level F1), so its output is a suggestion only; manual transcription is recommended. Native handwriting quality remains unverified. See [`OCR_TESTING.md`](OCR_TESTING.md).

The import-output generator is deterministic and local, not a generative model. Summaries/reviewers select source sentences; flashcards and identification questions blank a long non-stopword; multiple-choice options use words drawn from other suitable source sentences; true/false questions pair a source sentence with its negated claim. Coverage is deliberately simple, especially for non-English text, and every draft should be checked against the source.

### Dictionary

Vocabulary requests English entries from `https://freedictionaryapi.com/api/v1/entries/en/{word}` with curated words only. It requires internet access. Definitions are rendered as text and attributed in the app to Wiktionary contributors under CC BY-SA 4.0. This is not a Merriam-Webster word-of-the-day service.

## Build an Android APK for a class demo (no Play Console account)

The Android app can be shared as a directly installable APK using Expo Application Services (EAS); a Google Play Console account is not required for this route. This repository has a `preview` APK profile in `eas.json` and uses the stable Android application ID `com.prepcrux.studyprep`.

```sh
npm install --global eas-cli
eas login
eas update:configure
eas build --platform android --profile preview
```

`expo-updates` is already installed, and the `preview` profile routes builds to the `preview` update channel. `eas update:configure` still needs to link this app to a project in your Expo account and write its project ID/update URL and runtime version into `app.json`; that authenticated step has not succeeded in this workspace yet. Once signed in and configured, EAS will configure app signing and return an APK build URL. Share it with the professor and open it on an Android phone to download/install. Android may ask the professor to allow installs from the browser or Downloads app; device-management policies may block sideloading, and some unverified-developer security flows can require a 24-hour delay. Test on the professor's actual device before relying on this route. The same package ID and EAS signing credentials must be kept for later APKs to install as updates. The `preview` profile auto-increments the Android build number.

For compatible JavaScript, UI, copy, styling, and asset changes after that first build, publish to the same channel:

```sh
eas update --channel preview --message "Describe the change"
```

Native code/dependency, permission, or Expo SDK changes need a new APK. The installed app generally downloads an update and applies it on a later launch.

This project uses native PDF/OCR modules; use the built APK rather than Expo Go. Local study features work without the backend. The API and MongoDB Atlas are hosted separately; the Render API base URL is `https://dcit26-reactnative-project.onrender.com`, and its `/api/health` endpoint has returned `status: ok`. Cloud sign-up/sync flows and AI have not yet been fully smoke-tested against this deployment.

## Deployment notes

The GitHub Pages workflow builds a **static client only**; it cannot host Express or MongoDB. The hosted API is at `https://dcit26-reactnative-project.onrender.com`. The Pages workflow for commit `2788e50` completed successfully, and the live site serves the updated app-logo/star-free UI. However, the published JavaScript bundle does not contain the hosted API URL, so cloud features are not wired into the current Pages build. Add a GitHub repository Actions variable named `EXPO_PUBLIC_API_URL` with value `https://dcit26-reactnative-project.onrender.com` (base URL only, no `/api` suffix), then rerun the Pages workflow. For the Android APK, set the same public variable in the Expo EAS **Preview** environment and rebuild the APK. These client builds need the URL at build time; a GitHub Actions variable does not automatically configure EAS. Set the API's `CLIENT_ORIGINS` to the exact web origin (`https://aleksisong-ax.github.io`) and set `TRUST_PROXY=1` in Render so IP-based rate limits see the forwarded client IP; do not use `true`. Keep `JWT_SECRET`, `MONGODB_URI`, SMTP credentials, and any `GEMINI_API_KEY` in the API host's environment only; never put these secrets in a client, GitHub Pages, or app source. Configure the API host's `SMTP_*` variables from `server/.env.example` to enable email password recovery. If a client build has no `EXPO_PUBLIC_API_URL`, local study features still work but cloud account features are unavailable. Do not expose the local MongoDB service.

The `app.json` base path is set for `https://aleksisong-ax.github.io/DCIT26-ReactNative-Project/`. Change it for a different static hosting path.

## Documentation and submission evidence

- [`PROJECT_PROGRESSION.md`](PROJECT_PROGRESSION.md) and the root `Week 1`–`Week 4` folders — milestone notes and screenshots; Week 4 is reserved and intentionally empty until the final app is ready.
- [`docs/PROJECT_REPORT.docx`](docs/PROJECT_REPORT.docx) — formatted report regenerated from [`docs/PROJECT_REPORT.md`](docs/PROJECT_REPORT.md). Rebuild with `python scripts/build-project-report.py`.
- [`docs/USER_FLOWS.md`](docs/USER_FLOWS.md) and `docs/design/` — workflow, architecture, and wireframe evidence.
- [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md), [`docs/API.md`](docs/API.md), [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — implementation documentation.
- [`docs/TESTING.md`](docs/TESTING.md) — actual test status and ten-case AI test log.
- [`docs/COMPOSE_SMOKE_TEST.md`](docs/COMPOSE_SMOKE_TEST.md) — local Compose CRUD/persistence smoke test and evidence checklist.
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — synthetic-data 5–7-minute demo sequence and fallbacks.
- [`docs/TEAM_EVIDENCE_TEMPLATE.xlsx`](docs/TEAM_EVIDENCE_TEMPLATE.xlsx) — blank role/contribution/peer-rating workbook; no team facts are prefilled.

## Known limitations / release gates

- No real Gemini key was supplied, so the live provider call and actual-model accuracy evaluation have **not** been run here. The optional live evaluator and key setup are documented.
- The Render API returned a healthy `/api/health` response, and the Pages design deployment succeeded. The current Pages bundle does not embed `https://dcit26-reactnative-project.onrender.com`; set the repository Actions variable `EXPO_PUBLIC_API_URL` and redeploy. EAS Preview needs its own value. API health verifies startup/database connectivity only, not user registration, cloud sync, or AI flows; run a synthetic end-to-end cloud smoke test.
- Docker Compose was not available in the build sandbox. The latest server suite passed 37 tests with one MongoDB integration test skipped because `TEST_MONGODB_URI` was not set. Rerun the integration test and Compose smoke test locally.
- The latest web export passes. An earlier simulated browser workflow passed before the selectable-output UI changes; run a current browser workflow, native builds/device checks, and native handwriting OCR verification before release.
- The current Render/Atlas backend is a demo deployment, not production-hardened. Password reset uses one-time emailed codes but remains unavailable until SMTP is configured on the API host; account email verification is not included. The app uses local storage without encryption, self-attested age/use gating, and basic in-memory API rate limits. Add age assurance, durable rate limiting, monitoring/backups, and a privacy/security review before a production release.
- The latest root `npm audit` reports 18 advisories (17 moderate and 1 critical); the server audit reports none. The Metro compatibility patch for `image-size@2.0.3` is not a fix for the remaining Expo SDK 53 dependency advisories. See [`SECURITY.md`](SECURITY.md) and re-audit before release.
