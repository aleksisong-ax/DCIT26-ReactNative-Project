# StudyPrep API

Node.js/Express API for StudyPrep with MongoDB persistence and an optional server-side Gemini API integration.

## Run locally with Docker Compose

From the repository root:

```sh
cp .env.example .env
cp server/.env.example server/.env
# Edit server/.env: replace JWT_SECRET with >=32 random characters.
# Set GEMINI_API_KEY only if you have accepted Google's current Gemini terms.
docker compose up --build -d
curl http://localhost:4000/api/health
```

The API binds to `127.0.0.1` by default; MongoDB is also published only on loopback. For a physical device on the same trusted network, set `API_BIND_ADDRESS=0.0.0.0` in the root `.env`, set the client URL to the computer's LAN address, and use a host firewall. Do not expose the development API or MongoDB to the public internet.

Optional synthetic demo data:

```sh
docker compose exec api npm run seed
```

The seed uses `DEMO_EMAIL` and `DEMO_PASSWORD` from `server/.env`. It creates only synthetic process-training notes and one quiz. These credentials are for a local classroom demo; change them before seeding and never use them on a public deployment.

## API

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/materials`, `GET/PUT/PATCH/DELETE /api/materials/:id`
- `POST /api/ai/quiz` — adult-professional account, explicit per-call free-tier consent, and one selected plain-text passage only

See [`../docs/API.md`](../docs/API.md), [`../docs/DATA_MODEL.md`](../docs/DATA_MODEL.md), and [`../docs/AI_WORKFLOW.md`](../docs/AI_WORKFLOW.md).

## Tests

```sh
npm ci --prefix server
npm test --prefix server
```

The API tests use an in-memory model adapter to verify route/auth/CRUD contracts; they do not prove MongoDB operations in a running container. Start Compose and use the health endpoint for a local Mongo integration smoke test. The test suite never calls Gemini.

Opt-in live evaluation sends five synthetic passages to Gemini free tier and prints the generated quizzes. It requires explicit confirmation each time and a server key:

```sh
cd server
ALLOW_GEMINI_TEST_DATA=true npm run eval:live
```

Use a key only for the correct 18+ professional/business context; do not send personal, confidential, sensitive, or real course-note content in free-tier evaluation. The live script does not persist prompts or output to the database.
