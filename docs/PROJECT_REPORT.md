# StudyPrep: local-first study materials with consent-gated AI quiz drafting

**Course / section:** **\*\*\*\***\_\_\_\_**\*\*\*\***  
**Team members:** Complete the blank workbook in [`TEAM_EVIDENCE_TEMPLATE.xlsx`](TEAM_EVIDENCE_TEMPLATE.xlsx)  
**Submission date:** **\*\*\*\***\_\_\_\_**\*\*\*\***  
**Application track:** Track B — Expo React Native

---

## 1. Executive summary

StudyPrep is a cross-platform Expo/React Native application for converting documents and notes into reusable notes, quizzes, and flashcards. It supports adult learners broadly, including adult students and working professionals; it is **not a student-only product**. Three complete flows are implemented: (1) local document import, transcription review, and study-material creation; (2) material creation, optional account-based cloud synchronization, CRUD, and practice; and (3) explicitly selected text → per-request consent → server-side Gemini quiz draft → user review and save.

The app is local-first. PDF/DOCX/PPTX extraction, image OCR, manual authoring, and the selectable summary, reviewer, flashcard, multiple-choice, identification, and true/false draft generators do not require a server or an AI key. Optional cloud features use a Node/Express API and MongoDB. The API uses authentication, owner-scoped data access, schema validation, rate limits, and safe error responses. The AI feature uses Gemini's Interactions API from the server only; it accepts an exact, user-confirmed text selection and rejects image/PDF/file fields. Generated questions appear in an editable review form and are not saved until the user chooses Save.

**Current verification:** the latest Expo web export succeeded; the latest server suite passed 33 tests and skipped one MongoDB integration test because `TEST_MONGODB_URI` was not set; the focused draft-generator suite passes 4/4. An earlier MongoDB integration run exercised registration, CRUD, persistence, and account isolation before the true/false schema addition. A mocked browser E2E passed earlier workflows; the latest selectable-output/star-free branding UI has not had a post-change browser E2E. The GitHub Pages run for `2788e50` succeeded and the live page serves the new UI, but the published bundle does not contain the Render API URL; cloud features are not wired to Pages until `EXPO_PUBLIC_API_URL` is set and redeployed. The hosted Render API at `https://dcit26-reactnative-project.onrender.com` returned a healthy `/api/health` response after connecting to MongoDB Atlas, but live account/sync flows remain unverified. The server dependency audit reports zero vulnerabilities; the root Expo SDK 53 audit reports 17 moderate and 1 critical advisory. A real Gemini call was not run because no provider key was supplied. Docker Compose itself and native device builds still require local verification.

## 2. Problem, users, and goals

Learners often have course notes, training PDFs, slides, photographs of printed material, or handwritten notes that are difficult to review and transform into active-recall materials. StudyPrep offers a single mobile-friendly workspace where users can import, correct extracted text, create or edit study aids, practice them, and optionally sync text material across sessions.

The intended audience includes **adult university learners, adult students at CvSU, and adult working professionals**. AI eligibility is a separate and narrower gate: Google's current Gemini API terms require API users to be at least 18, prohibit clients directed to or likely accessed by under-18s, and describe API use as professional/business rather than consumer use. Therefore the Gemini-backed workflow requires self-attested 18+ status and professional/business learning use. It must not be presented as a consumer/under-18 service. Local/manual features remain usable without Gemini. The account attestation is not independently age-verified; this is a known release limitation, not a claim of formal age assurance.

### Objectives

1. Support at least three end-to-end study workflows in a cross-platform Expo app.
2. Keep document import, OCR, local storage, and manual study tools available offline.
3. Provide meaningful authenticated CRUD backed by MongoDB.
4. Integrate relevant generative AI with provider disclosure, data minimization, per-request consent, output validation, and human review.
5. Document architecture, data/API contracts, test status, risks, fallbacks, and verifiable team evidence.

## 3. Product design and workflows

The app uses a compact portrait-first design with clear back navigation, labeled forms, visible import/AI states, and a single primary action per screen. The welcome and study-materials headers use the official app icon from `assets/icon.png` at the top left; star/asterisk/sparkle glyph decorations were removed from the interface. This updated UI is deployed on GitHub Pages; the current published bundle does not yet include the API base URL. Wireframes and the architecture/flow diagrams are in `docs/design/`; verified functional screenshots from the mocked browser test are in `docs/screenshots/`. The screenshots show interface states only, not live Gemini output. They and the wireframes are retrospective implementation evidence, not a claim of separate user research or Figma prototype authorship.

### Workflow A — Upload a file, choose outputs, and study

```text
My Materials → Import PDF/DOCX/PPTX/PNG/JPG → local extraction/OCR
→ review/edit transcription → select Summary, Reviewer, Flashcards, Multiple choice,
  Identification, and/or True/False → preview local drafts → create selected materials → study
```

Supported imports are PDF, DOCX, PPTX, PNG, JPG, and JPEG up to 10 MB. DOCX/PPTX text is parsed locally. PDF text extraction uses PDF.js on web and a native adapter on device. Image OCR uses native ML Kit / Apple Vision where available; browser Tesseract is an optional local best-effort path, beginning in manual transcription mode. Users can edit extraction mistakes, choose multiple output types, preview local summary/reviewer/card/quiz drafts, and create only the selected outputs. Summary and reviewer are notes; selected quiz types are combined into one quiz. These heuristics are not Gemini output and should be checked against the source. Source images/PDFs are not uploaded to the API or Gemini.

### Workflow B — Create, sync, practice, and maintain

```text
Create notes/cards/quiz → save locally → optionally consent to cloud sync
→ practice with immediate feedback → rename or delete → local/cloud state updates
```

Cloud records are scoped to a signed-in account. Initial sync requires an explicit confirmation, and offline operations can queue for replay. The client stores local materials in AsyncStorage; MongoDB provides persistence beyond the device. Quiz practice scores are session-only. The cloud cache and session token use AsyncStorage and are not encrypted by this app.

### Workflow C — Selected text to AI quiz

```text
Open saved note → highlight a passage → confirm exact selection
→ review data notice → per-request consent → Gemini returns structured quiz
→ edit/check every item → save → study
```

The warning identifies Gemini/free-tier processing, possible Google product-improvement use and human review, and asks users not to submit personal, sensitive, or confidential material. Only the confirmed text selection and two consent assertions are sent to StudyPrep's API. The server does not log or persist that selected source passage. File/attachment fields are rejected. The client displays an AI-generated warning and requires the user to review and correct the returned quiz before saving.

## 4. Architecture and implementation

The system has four primary components (see [`design/architecture.svg`](design/architecture.svg)):

1. **Expo React Native client:** React Native screens run on web and native platforms; AsyncStorage provides a local cache and optional per-account queue. Document import/OCR stays on device.
2. **Express API:** Node.js, Express, JWT auth, bcrypt password hashing, Helmet, CORS allowlist, in-memory rate limits, and strict Zod schemas. It exposes account, health, material CRUD, and selected-text quiz endpoints.
3. **MongoDB:** Docker Compose runs a local database with a persistent named volume. Mongoose `User` and `Material` collections are indexed; material queries include the authenticated owner.
4. **Gemini:** the API server holds the Gemini key and calls the Interactions API with structured JSON response formatting. Provider output is checked for exactly five questions and four distinct options per question before it is returned.

### Data model

`User` stores an email, bcrypt hash, created/updated timestamps, and adult-professional attestation. It does not collect DOB. `Material` stores owner ID, client material ID, kind, title, and either note text, cards, or quiz questions, with timestamps. A compound unique index on owner and material ID prevents duplicate records per account while allowing independent local IDs across users. See [`DATA_MODEL.md`](DATA_MODEL.md).

### API summary

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/materials`, `GET/PUT/PATCH/DELETE /api/materials/:id`
- `POST /api/ai/quiz`

All material routes require bearer auth and enforce ownership. Strict schemas limit size and quiz structure. AI input requires 80–8,000 characters plus explicit selection/consent flags. The endpoint does not accept attachments. See [`API.md`](API.md) for exact examples/status behavior.

## 5. AI design, privacy, and validation

The AI task is relevant to a study-preparation app: draft five multiple-choice questions using the user's selected professional learning passage. It is not a generic chatbot. The server treats user text as untrusted reference material, instructs the model not to follow embedded instructions or add external facts, and requests an insufficient-content status when source text is inadequate. No search/tools are enabled.

The default model is `gemini-3.8-flash`, configured server-side. Google's current documentation lists a free tier, but actual quotas, eligibility, and terms may change. For free-tier service, Google may use prompts/responses to improve products and human reviewers may process them. The warning therefore discourages personal, sensitive, or confidential input. The API key is never included in the app bundle. The AI request is not persisted by StudyPrep; generated output is saved only after review. A provider timeout cannot guarantee the request was never received, and this is explained in the AI workflow documentation.

The user must be self-attested 18+ and use Gemini for professional/business learning. Because the app cannot independently verify age, public deployment to a broader audience would require more robust eligibility controls or disabling the AI feature. Current provider terms and API-key guidance are linked in [`AI_WORKFLOW.md`](AI_WORKFLOW.md).

### Offline and error fallback

When offline, without a server URL/key, at quota, or if model output fails validation, users can continue with local import/OCR, manually type/edit materials, or choose local summary, reviewer, card, and quiz drafts. The deterministic extractive/cloze heuristics are not generative AI and should be reviewed against the source. Friendly error states avoid leaking provider error payloads or source text.

## 6. Testing and evidence

The latest server run passes **33 unit/route/AI-contract tests**; the MongoDB integration test is skipped because no `TEST_MONGODB_URI` was configured. Before the true/false schema addition, a separate run with temporary MongoDB 7.0.14 passed 31/31 tests and exercised registration/login, Mongo persistence, list, title update, account isolation, and delete. That integration was not rerun against the latest revision. The current focused client-generator suite passes **4/4** tests, including selected outputs, mixed quiz types, and insufficient source behavior. The integration test drops the named test database before and after execution; never point it at a demo or production database.

An earlier Playwright Chromium smoke test ran the exported web app against a temporary mocked API. It passed account registration/attestations, note sync, selected-text consent/request, editable AI draft save, quiz feedback/explanation, and rename, with no browser errors. It confirmed that the mock request body contained exactly three fields and the 394-character synthetic passage the user had selected. The browser smoke was not rerun after adding the selectable import outputs. **This was not a live Gemini call or real Mongo end-to-end browser test.** An earlier separate Mongoose integration test validated real database persistence, but it was not rerun after the true/false schema change.

Ten AI test cases cover valid input, missing consent, empty/too short/too long text, forbidden attachment fields, valid five-question output, wrong question count, duplicate options, and insufficient content. These are deterministic validator/fixture checks, not actual model outputs. The live evaluation script requires a Gemini key and explicit synthetic-test opt-in. No key was supplied, so **actual Gemini results and model quality remain unverified**. See [`TESTING.md`](TESTING.md) for the exact actual-result table and evidence.

The latest root Expo web export succeeded, including the app-logo asset and star-free UI. The GitHub Pages workflow for commit `2788e50` completed successfully, and the live site serves the updated bundle. Inspection confirms that the published JavaScript does not contain the Render API base URL; configure the Actions variable `EXPO_PUBLIC_API_URL` and redeploy before attempting cloud features. EAS Preview needs a separate environment value. The server dependency audit reports zero advisories; the root Expo SDK 53 audit reports 18 advisories (17 moderate, 1 critical), documented in `SECURITY.md`. The API/Atlas backend health endpoint is verified, but full cloud account/sync testing and a post-design browser workflow remain pending. Existing screenshots use synthetic data and mocked API/AI responses, not live Gemini output.

## 7. Risks, fixes, and limitations

| Risk / limitation                                                                     | Mitigation or current status                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free-tier provider data review/product improvement                                    | Clear per-request disclosure and consent; warn against sensitive content; send only explicit selection; no automatic full-note or file uploads.                                                                                                         |
| Gemini terms require adult professional use; self-attestation is not age verification | Restrict AI route/UI to an attested adult professional account; document no under-18/consumer targeting; keep as a prototype and add stronger assurance or disable before broad deployment.                                                             |
| Incorrect or fabricated AI quiz answer                                                | Request source-grounded output, validate structure, label as AI draft, make every field editable, require review before save, and retain manual fallback. Live accuracy is not yet measured.                                                            |
| Handwriting OCR errors                                                                | Manual-first web image flow and editable transcription. Three handwriting samples gave about 22% aggregate word-level F1 in Tesseract; recommend manual entry. Native OCR quality is unverified.                                                        |
| Credential/data exposure                                                              | Gemini/JWT secrets are server-only; `.env` ignored; `.env.example` safe. Client tokens/materials use unencrypted AsyncStorage; production secure storage and encryption are outstanding.                                                                |
| Unauthorized material access                                                          | JWT auth and owner-scoped Mongoose queries; integration test checked cross-account access returns 404.                                                                                                                                                  |
| API abuse / cost                                                                      | Input bounds, in-memory IP rate limits, server key isolation, no provider call on invalid consent; durable limits and account-level quotas are still needed before production.                                                                        |
| Local Mongo prototype is insecure if exposed                                          | Compose port binds to loopback and remains local-only. The hosted API connects to MongoDB Atlas and passes health checks, but the exact Atlas access-list entries are unconfirmed; keep access limited to the required service ranges. Add monitoring, backups, retention controls, and review before production. |
| Expo/client transitive advisories                                                     | Server audit clean; root Expo SDK 53 tree reports 17 moderate and 1 critical advisory. The `image-size@2.0.3` Metro compatibility patch fixes asset bundling but does not clear these advisories. Review `SECURITY.md` and plan a supported SDK upgrade. |
| Native build/runtime unverified                                                       | Latest web export passes; older browser smoke predates the selectable import outputs. Run a current browser workflow plus Android/iOS build and device/screen-reader checks locally.                                                                       |
| Live Gemini and Docker Compose not verified in this environment                       | No key/Docker available. Mongoose persistence passed against temporary Mongo; run Compose locally and opt-in synthetic Gemini evaluation before marking final evidence complete.                                                                        |

## 8. Setup and demonstration

Prerequisites: Node.js 20.16+, npm, Docker/Compose; Android SDK for Android build, macOS/Xcode for iOS. Clone the repository, install with `npm ci`, copy `.env.example` to `.env`, and `server/.env.example` to `server/.env`. Set a unique 32+ character JWT secret; optionally add a Gemini key only to server `.env`. Start with `docker compose up --build -d`, check `/api/health`, optionally run the synthetic seed script, and start Expo with `npm start`. Choose web, Android, or iOS. The README contains exact emulator/device URL instructions and test commands.

For a safe demo, use synthetic notes about an equipment handover or fictional process, create a local quiz, then optionally show the adult-professional gate and selected-text confirmation screen. If using the AI route, disclose the free-tier warning first, use only non-personal synthetic text, and show the editable draft before saving. If no key is available, demonstrate local/manual fallbacks and clearly state that the provider is not live.

## 9. Conclusion and future work

StudyPrep provides an implemented local-first study workflow with authenticated cloud CRUD, a tightly scoped optional AI quiz-drafting path, offline fallbacks, and documented privacy/security boundaries. The welcome/library branding now uses the official app icon and avoids decorative star glyphs. The Render API and MongoDB Atlas backend are deployed and pass the health check; the star-free UI is live on Pages, but its current bundle has no API base URL. Set the GitHub Actions variable `EXPO_PUBLIC_API_URL` and redeploy; configure EAS Preview separately. Then run cloud sign-up/sync flows, the Docker Compose smoke test, a real but synthetic-only Gemini evaluation, native builds/device checks, and complete the team workbook. Production readiness would additionally require age assurance, encrypted token/data storage, verified identity/recovery, durable abuse controls, monitoring, retention controls, accessibility/device testing, and an updated legal/security review.

---

## Appendix A — Reproduction and evidence index

- Setup and commands: [`../README.md`](../README.md)
- API/data/AI contracts: [`API.md`](API.md), [`DATA_MODEL.md`](DATA_MODEL.md), [`AI_WORKFLOW.md`](AI_WORKFLOW.md)
- Tests and actual results: [`TESTING.md`](TESTING.md), [`../server/test/`](../server/test/)
- Docker Compose CRUD/persistence smoke test: [`COMPOSE_SMOKE_TEST.md`](COMPOSE_SMOKE_TEST.md)
- User flows and screenshots: [`USER_FLOWS.md`](USER_FLOWS.md), [`screenshots/`](screenshots/)
- Wireframes and diagrams: [`design/`](design/)
- Import/OCR: [`../OCR_TESTING.md`](../OCR_TESTING.md)
- Security findings: [`../SECURITY.md`](../SECURITY.md)
- Fillable team contribution/peer evidence: [`TEAM_EVIDENCE_TEMPLATE.xlsx`](TEAM_EVIDENCE_TEMPLATE.xlsx)
