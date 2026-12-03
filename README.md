# StudyPrep

StudyPrep is an Expo / React Native app for turning notes and work/study documents into reusable study materials. Its broader audience is adult learners, including adult university students and working professionals. Users can import a file or picture, check and correct the text StudyPrep reads on the device, make notes, quizzes, and flashcards, then study them on iOS, Android, or web.

**Branding:** The welcome and study-materials headers use the official StudyPrep app icon from `assets/icon.png` at the top left. Placeholder star/asterisk/sparkle decorations have been removed from the interface.

**Gemini is a separately gated, optional workflow:** the cloud/AI account requires a self-attested age of 18+ and professional/business learning use. The free-tier terms are not suitable for a consumer or under-18-directed AI client. Local study features remain available without an account or Gemini key.

## Complete workflows

1. **Import → choose materials → study:** choose a PDF, Word file, PowerPoint, PNG, or JPG; StudyPrep reads text on the device, and for pictures you can type it yourself or try automatic reading; check and correct the text; choose a summary, reviewer, flashcards, or quiz questions; preview and edit the suggestions before saving and studying.
2. **Create → persist → practice → maintain:** create notes, summaries, reviewers, quizzes, or cards; quick-start multiple-choice, identification, and true/false quizzes; save locally; optionally consent to sync text materials to the configured API/MongoDB; study with feedback; rename a material or delete it with confirmation. Cloud CRUD is owner-scoped.
3. **Choose text → agree → AI quiz → check → save:** open a saved note, highlight the words you want to use, check the exact text, read the Gemini data notice, and agree before sending. Gemini suggests five multiple-choice questions. Check and edit them before saving; nothing is saved automatically.
4. **Invite → accept → share progress:** sign in to get a private invite code, send/accept friend requests, mark a built-in lesson finished, and view accepted friends’ profiles and finished lessons. No public directory or email search is used.

The app also includes built-in study lessons, elementary math activities, vocabulary activities backed by a third-party dictionary API, and account-based friend invites with friend-only profile and finished-lesson views.

## Privacy and Gemini eligibility

- Study-source images and PDFs are processed locally and are never uploaded to the API or Gemini. A signed-in user’s full friend profile, picture, and finished-lesson list are visible only to accepted friends. A pending request reveals only the sender’s display name so the recipient can decide whether to accept; it reveals no picture or progress. Account email, custom notes/materials, quiz answers, and study time remain private or untracked.
- The app never automatically submits an entire note. The user must highlight and confirm a passage; the client sends only `selectedText`, a selection assertion, and per-request consent to the StudyPrep API.
- The Gemini key stays on the server. StudyPrep does not save the selected passage; the quiz suggestions are saved only if the user reviews and chooses Save.
- Connecting an account and syncing is a separate choice. The app explains that notes/quizzes/cards will be copied to the configured StudyPrep API/MongoDB; source files remain local. Local and cloud records are not encrypted by this app.
- Google's current free-tier terms permit use of prompts/responses to improve Google products and human review. Do **not** submit personal, confidential, or sensitive information. Google also requires API users to be at least 18 and describes API use as professional/business use, not consumer use; the UI/API require an adult-professional attestation. It is self-attested, not verified. Do not offer the Gemini feature to under-18 users or as a general consumer service. Review the [current Gemini API terms](https://ai.google.dev/gemini-api/terms) and [model pricing/availability](https://aistudio.google.com/docs/models/gemini-3.8-flash) before enabling it; these can change.
- Import suggestions for summaries, reviewers, flashcards, and quizzes are made on the device and work without an account, network, or Gemini key. They use simple text rules—not Gemini—and may be wrong or miss important ideas. Check each suggestion against your file; manual editors are also available.

## Technology

- **Client:** Expo SDK 53, React 19, React Native 0.79, React Native Web, AsyncStorage, Expo DocumentPicker/FileSystem.
- **On-device file reading:** `fflate` reads Word/PowerPoint files; PDF.js reads PDFs on web and `expo-pdf-text-extract` on mobile. Picture-reading (often called OCR, or optical character recognition) uses ML Kit / Apple Vision on mobile and optional Tesseract.js in a web browser. This reading happens on the device and is not sent to Gemini.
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

Choose web/Android/iOS from Expo. `npm run web` starts React Native Web. Reading PDF text and trying automatic picture reading on mobile require a development build (`npm run android`, or `npm run ios` on macOS); they are not available in Expo Go. Expo Go can still exercise the remaining client screens.

### Install on mobile as a PWA

The production web export includes a web app manifest, install icons, and offline app-shell caching. Its PWA bootstrap registers the service worker as soon as the script runs instead of waiting for the page `load` event. When StudyPrep opens in a supported mobile browser and is not already installed, it shows install help shortly after launch. On Android Chrome, the native install sheet opens only after Chrome exposes `navigator.install()` or `beforeinstallprompt` and the user taps **Install app**; Chrome controls whether and when that direct action is available. If it is not exposed, the dialog points to Chrome’s **⋮ → Add to home screen → Install** menu flow. If Chrome does not offer an **Install** choice, StudyPrep cannot force the native sheet on that visit. Other Android browsers may have their own install menu and are not promised the Chrome install sheet. On iPhone/iPad, iOS does not expose a direct web install prompt, so the dialog explains **Share → Add to Home Screen → Add**. Dismissing a direct install option snoozes the prompt for 30 days; dismissing the Android Chrome menu fallback does not prevent a later direct prompt from appearing. Deploy over HTTPS before testing installation. The browser adds a StudyPrep icon and opens the site in its own app-like window. This is a browser-installed PWA, not an APK or App Store download; use the Android APK instructions below when a native package is needed. The core app shell is cached for reopening after setup, but online account updates, dictionary lookups, and importing files that need PDF or picture-reading files not already stored in the browser still require internet access.

## Commands and verification

| Command                                                                              | Purpose                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm start`                                                                          | Start Expo after preparing the local web picture-reading and PDF files.                                                                                                                                                |
| `npm run web`                                                                        | Start Expo for React Native Web.                                                                                                                                                                    |
| `npm run android` / `npm run ios`                                                    | Build/run a native development app.                                                                                                                                                                 |
| `npm run export:web`                                                                 | Prepare picture-reading/PDF files, export the static web app, and add the PWA manifest, install metadata, offline app-shell cache, and phone icons in ignored `dist/`.                                           |
| `npm test --prefix server` | Run API, validation, AI-contract, and edge-case tests. No Gemini calls are made. |
| `npm run test:learning-drafts` | Check the on-device suggestions for summaries, reviewer notes, flashcards, quiz types, and text that's too short. |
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

### Import files and read picture text

Supported files are PDF, Word (`.docx`), PowerPoint (`.pptx`), PNG, JPG, and JPEG, up to 10 MB. StudyPrep reads the text on your device. For pictures, mobile devices try automatic reading; in a web browser you can type the words yourself or choose **Try automatic text reading**. The original file is never uploaded. Scanned PDFs and pictures inside Office files may not have readable text; save or take a picture of the page and import it as an image. Password-protected files and older `.doc`/`.ppt` files are not supported. Limits are 100 PDF pages, 100 slides, and 100,000 characters.

Automatic picture reading is only a rough starting point, especially for handwriting. In a small browser test it read 13 of 57 handwritten words correctly (about 22%). Check and correct every word before using it. Handwriting accuracy on phones/tablets has not been tested. See [`OCR_TESTING.md`](OCR_TESTING.md) for technical test details.

StudyPrep makes import suggestions on your device using simple text rules, not Gemini. Summaries and reviewers use sentences from the file; flashcards and quiz questions turn some words or ideas into practice prompts. These are starting points, not checked answer keys. They may miss meaning or work poorly with some languages, so check every suggestion against your file.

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

This project uses native PDF and picture-reading modules; use the built APK rather than Expo Go. Local study features work without the backend. The API and MongoDB Atlas are hosted separately; the Render API base URL is `https://dcit26-reactnative-project.onrender.com`, and its `/api/health` endpoint has returned `status: ok`. Cloud sign-up/sync flows and AI have not yet been fully smoke-tested against this deployment.

## Deployment notes

The GitHub Pages workflow builds a **static client only**; it cannot host Express or MongoDB. The hosted API is at `https://dcit26-reactnative-project.onrender.com`, and the current published client bundle includes that public base URL. Keep the GitHub Actions variable `EXPO_PUBLIC_API_URL` set to the hosted base URL (no `/api` suffix) for Pages builds. For Android APK builds, set the same public variable in the Expo EAS **Preview** environment and rebuild; a GitHub Actions variable does not automatically configure EAS. Set the API's `CLIENT_ORIGINS` to the exact web origin (`https://aleksisong-ax.github.io`) and set `TRUST_PROXY=1` in Render so IP-based rate limits see the forwarded client IP; do not use `true`. Keep `JWT_SECRET`, `MONGODB_URI`, SMTP credentials, and any `GEMINI_API_KEY` in the API host's environment only; never put these secrets in a client, GitHub Pages, or app source. Configure the API host's `SMTP_*` variables from `server/.env.example` to enable email password recovery. If a client build has no `EXPO_PUBLIC_API_URL`, local study features still work but cloud account features are unavailable. Do not expose the local MongoDB service.

The Expo base path is selected by `app.config.js`: GitHub Pages exports use `/DCIT26-ReactNative-Project`, while Vercel exports use `/`. `vercel.json` configures Vercel to run `npm ci`, build with `npm run export:web`, and publish `dist`. Set Vercel's `EXPO_PUBLIC_API_URL` to `https://dcit26-reactnative-project.onrender.com` (no `/api` suffix). The API always permits the stable production Vercel origin `https://studyprep-pwa.vercel.app`; set Render's comma-separated `CLIENT_ORIGINS` to any other exact web origins you use, including `https://aleksisong-ax.github.io` for GitHub Pages. Vercel hosts the static PWA only; the Express API and MongoDB Atlas remain on their separate services. Keep all server secrets on Render, not in Vercel's client environment.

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
- The Render API and GitHub Pages deployment predate the profile-picture, friend-request, and finished-lecture API changes. Deploy the server changes and rebuild/redeploy the Pages client before using these cloud features. The current Pages bundle embeds the hosted API base URL; keep `EXPO_PUBLIC_API_URL` configured for builds. EAS Preview needs its own value. API health verifies startup/database connectivity only, not user registration, profile/friend sync, or AI flows; run a synthetic end-to-end cloud smoke test.
- Docker Compose was not available in the build sandbox. The latest server suite passed 40 tests with one MongoDB integration test skipped because `TEST_MONGODB_URI` was not set. Rerun the integration test and Compose smoke test locally.
- The latest web and Android JavaScript bundle exports pass. Android export is not a signed/installable APK. An earlier simulated browser workflow passed before the friend/profile changes; run a current browser workflow, build and test on mobile devices, and check automatic picture reading with handwriting before release.
- The current Render/Atlas backend is a demo deployment, not production-hardened. Password reset uses one-time emailed codes but remains unavailable until SMTP is configured on the API host; account email verification is not included. The app uses local storage without encryption, self-attested age/use gating, and basic in-memory API rate limits. Add age assurance, durable rate limiting, monitoring/backups, and a privacy/security review before a production release.
- The latest root `npm audit` (2026-11-26) reports 19 vulnerabilities: 17 moderate, 1 high, and 1 critical; the server audit reports none. The Metro compatibility patch for `image-size@2.0.3` is not a fix for the remaining Expo SDK 53 dependency advisories. See [`SECURITY.md`](SECURITY.md) and re-audit before release.
