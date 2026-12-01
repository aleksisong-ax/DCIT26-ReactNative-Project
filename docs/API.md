# StudyPrep API contract

Base URL for a local Compose run: `http://localhost:4000`. Current hosted demo API base URL: `https://dcit26-reactnative-project.onrender.com` (Render); `GET /api/health` returned `{ "status": "ok", "service": "studyprep-api" }`. The hosted API's health check does not replace an end-to-end account/sync test. The live GitHub Pages UI deployment currently lacks this base URL in its JavaScript bundle; set the repository Actions variable `EXPO_PUBLIC_API_URL` to the hosted base URL and redeploy to enable cloud requests. Configure EAS Preview separately for APK builds. JSON errors have the shape `{ "error": { "code", "message", "details?" } }`. The API never returns stack traces or raw Gemini error bodies.

## Health

### `GET /api/health`

Returns `{ "status": "ok", "service": "studyprep-api" }`. The process starts only after it connects to MongoDB.

## Authentication

### `POST /api/auth/register`

Request:

```json
{
  "email": "adult@example.test",
  "password": "Use-a-unique-password-2026!",
  "adultProfessionalAttested": true
}
```

Requires a valid email, password of 12–128 characters, and the adult/professional attestation. The API stores a bcrypt hash and a boolean attestation; it does not collect date of birth. Returns `201` with `{ token, user: { id, email, adultProfessionalAttested } }`.

### `POST /api/auth/login`

Request: `{ "email": "adult@example.test", "password": "..." }`. Returns the same session shape. Incorrect credentials use a generic `401` response.

### `POST /api/auth/password/forgot`

Request: `{ "email": "adult@example.test" }`. When SMTP is configured, the API asynchronously emails a 12-digit one-time code if that account exists and returns the same generic `202` response for known and unknown addresses. Codes expire after 15 minutes, are stored only as an HMAC, and are rate-limited per IP and per account. Delivery is best-effort; this prototype has no durable mail queue. If SMTP is not configured, returns `503 PASSWORD_RESET_UNAVAILABLE` without looking up the address.

### `POST /api/auth/password/reset`

Request: `{ "email": "adult@example.test", "code": "123456789012", "newPassword": "Use-a-new-unique-password!" }`. Requires a valid, unused code and a 12–128 character password. Success changes the password, consumes the code, and invalidates existing session tokens; then sign in with the new password.

### `GET /api/auth/me`

Requires `Authorization: Bearer <JWT>`. Returns the authenticated account ID and attestation flag.

Tokens are signed with server-only `JWT_SECRET` and expire according to `JWT_TTL` (default `7d`). The client stores the token in AsyncStorage; this is a prototype tradeoff, not encrypted token storage.

## Materials (CRUD)

All material routes require a bearer token and operate only on records where `ownerId` equals the authenticated account.

Material shape:

```json
{
  "id": "material_12345678",
  "kind": "notes",
  "noteType": "summary",
  "title": "Operations summary",
  "notes": "Plain text summary..."
}
```

Kinds are `notes`, `flashcards`, and `quiz`:

- Notes: title plus 1–100,000 characters of text. The optional `noteType` is `notes`, `summary`, or `reviewer`; older notes without it are treated as general notes.
- Flashcards: 1–100 cards; each has non-empty `front` and `back`.
- Quiz: 1–100 questions. Multiple-choice questions have four distinct options and `correctIndex` 0–3; identification questions have an expected `answer`; true/false questions use the fixed options `["True", "False"]` and a matching `answer`/`correctIndex`. Explanations are optional.

Endpoints:

| Method   | Path                 | Behavior                                                          |
| -------- | -------------------- | ----------------------------------------------------------------- |
| `GET`    | `/api/materials`     | List the signed-in user's materials.                              |
| `POST`   | `/api/materials`     | Create a material; duplicate IDs return `409`.                    |
| `GET`    | `/api/materials/:id` | Read one owned material; other users receive `404`.               |
| `PUT`    | `/api/materials/:id` | Create-or-replace an owned material; URL ID must match body `id`. |
| `PATCH`  | `/api/materials/:id` | Update only `{ "title": "New title" }`.                           |
| `DELETE` | `/api/materials/:id` | Delete an owned material; success is `204`.                       |

The Expo client uses `PUT` for offline-queue replay and whole-material updates; title edits and deletes are persisted through the same API resource. Import source images/PDFs are not material records and are never uploaded.

## AI route

### `POST /api/ai/quiz`

Requires a valid JWT containing the adult/professional attestation. Request body is strict:

```json
{
  "selectedText": "Only the passage explicitly highlighted and confirmed by the user...",
  "onlySelectedText": true,
  "consentToGeminiFreeTier": true
}
```

- `selectedText`: 80–8,000 characters.
- No additional fields are accepted; image/PDF/file fields cause `400` validation errors.
- The server sends the passage to Gemini only after API validation, age/use attestation, and per-request consent assertion.
- Returns `{ quiz: { title, questions }, provider, model, inputPolicy }`. The quiz is not saved automatically; the app presents it in the editable quiz form.

Provider key/quota errors return a generic, actionable message. No provider request body or generated content is logged. AI requests are limited to five per IP per hour in this single-process prototype; production needs a durable, per-account limiter.

## Security and errors

- JSON body limit: 512 KB (notes and materials have narrower schema limits).
- Login/register routes: eight requests per IP per 15 minutes. Password reset routes: six requests per IP per 15 minutes plus a one-minute resend cooldown per account. AI route: five per IP per hour. On Render, configure `TRUST_PROXY=1`; local direct access defaults to trusting no forwarded headers. Never use the unrestricted `true` setting.
- Password reset uses SMTP configured only on the API host (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`). No reset email is sent until all required SMTP settings are valid.
- CORS uses the `CLIENT_ORIGINS` allowlist. Native clients generally omit `Origin`; they still require bearer auth.
- Common status codes: `400` invalid input or reset code, `401` no/invalid session, `403` account not eligible, `404` not found, `409` duplicate account/material, `413` oversized body, `422` insufficient AI source content, `429` rate/quota limit, `500` generic server error, `503` key/network or SMTP reset configuration unavailable.

## Local API calls

```sh
curl http://localhost:4000/api/health
# After creating an account in the app, use its token to inspect materials:
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/api/materials
```

Do not place `$TOKEN` or a Gemini key in client bundles, screenshots, or Git.
