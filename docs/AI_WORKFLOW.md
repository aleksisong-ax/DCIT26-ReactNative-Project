# AI workflow: selected-note passage to editable quiz

## User task and output

Create a five-question multiple-choice quiz from a passage the user explicitly selects in a saved note. This reduces manual quiz-writing effort for professional learning. Gemini output is a draft, never an unquestioned answer key: the user reviews/corrects every prompt, option, answer, and explanation before saving or studying.

## Eligibility and consent gates

The Google free-tier API is restricted in StudyPrep to accounts that attest to being at least 18 and to professional/business learning use. The account form states that Gemini must not be used as a consumer or under-18 feature. The attestation is self-reported, not identity/age verified.

For every AI request, the user must:

1. Open a saved notes record.
2. Highlight the desired passage in the source-note selector. No selection is preselected.
3. Press **Confirm only this selection** and inspect the exact text under **Text to be sent**.
4. Check the explicit free-tier consent box for that request.
5. Press **Generate 5-question AI quiz**.
6. Review and edit the returned draft. Save only after review.

The UI says Google may use free-tier inputs/outputs to improve products and human reviewers may process them. It warns against personal, confidential, or sensitive text and links the provider terms. The client sends no account email, note ID/title, file bytes, image, or PDF to Gemini. It posts only the confirmed string and consent assertions to the StudyPrep API. The API schema is `.strict()` and rejects any extra file/attachment fields.

## Request and processing

```text
Saved note in AsyncStorage/Mongo
        │ user highlights and confirms substring
        ▼
Expo TextInput selection range → exact selectedText string
        │ explicit free-tier checkbox + signed adult-professional account
        ▼
POST /api/ai/quiz (HTTPS in production; local HTTP only for Compose dev)
        │ Zod: 80–8,000 chars, two consent flags, strict keys; rate limit
        ▼
Express API builds a task prompt; no request-body logging or storage
        │ x-goog-api-key stays on server
        ▼
Gemini Interactions API · default gemini-3.8-flash
        │ structured JSON response
        ▼
Server validates five questions/four distinct choices/answer index
        │ returns quiz only; source passage is not returned/stored
        ▼
Editable Expo quiz form → user reviews → Save → local + optional MongoDB
```

The prompt treats the selected passage as untrusted reference data, tells the model not to follow embedded instructions, forbids external facts, and asks for an `insufficient` status if the passage lacks enough factual content. The model has no tools/search grounding enabled.

The server asks for this output shape:

```json
{
  "status": "ok",
  "title": "Handover review",
  "questions": [
    {
      "prompt": "What does the incoming operator verify?",
      "options": [
        "Equipment status",
        "Personal address",
        "Next year's budget",
        "A new purchase order"
      ],
      "correctIndex": 0,
      "explanation": "The passage says the incoming operator confirms current status."
    }
  ]
}
```

Exactly five questions are required for `status: "ok"`; each needs four distinct options, a valid correct index, and a bounded explanation. Server-side validation rejects malformed/duplicate/incomplete output. An insufficient-content response becomes a `422` with a local/manual fallback message.

## Provider and data-handling facts

- Provider: Google Gemini API; model default: `gemini-3.8-flash`, configured in `server/.env` as `GEMINI_MODEL`.
- API: current Interactions REST endpoint `https://generativelanguage.googleapis.com/v1beta/interactions` with `x-goog-api-key` server header and structured JSON response format.
- Cost: the official model page currently lists a free tier for this model. Free quotas/availability may change; check [pricing/model availability](https://aistudio.google.com/docs/models/gemini-3.8-flash) before enabling. The free tier is not privacy-free.
- Terms: Google's current [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) require 18+, prohibit API clients directed to or likely accessed by under-18s, and describe API use as professional/business rather than consumer. For unpaid services, content may be used to improve Google products and may be processed by human reviewers. Do not submit personal, confidential, or sensitive information.
- Key: configured only on the API server (`server/.env`), never in Expo or `EXPO_PUBLIC_*`. See Google's [API-key security guidance](https://aistudio.google.com/docs/api-key).
- Retention in StudyPrep: selected passage is not written to MongoDB or server logs. Generated quiz enters local material storage only after user save; if signed in, it syncs to the user's MongoDB account.

## Failure handling and offline fallback

| Failure                                          | User-facing behavior / fallback                                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| API URL/key not configured                       | AI is unavailable; create a quiz manually or use local OCR and cloze drafts.                                     |
| User under 18 or no professional-use attestation | AI route/account blocked; local functions remain available.                                                      |
| No text/too short/too long                       | Validation rejects the request; select 80–8,000 characters.                                                      |
| No explicit selection/consent                    | Generate button stays disabled; backend also rejects missing flags.                                              |
| Image/PDF/extra request field                    | Strict schema rejects the request; attachments are never forwarded.                                              |
| Provider 429/quota                               | Friendly retry message; manual/local fallback.                                                                   |
| Network timeout/unavailable                      | Friendly retry message; note remains local. A timeout cannot guarantee the provider did not receive the request. |
| Malformed JSON, duplicate options, wrong count   | Server rejects the output; user can retry or make/edit a manual quiz.                                            |
| AI output inaccurate                             | Output is labelled AI-generated, editable, and not saved until review. User checks against source.               |

## Evaluation status

Ten contract/edge cases run with deterministic fixtures in `server/test/live-cases.test.js`; they evaluate input gating and output validation, **not real-model factual accuracy**. A separate opt-in script sends five synthetic passages to Gemini after `ALLOW_GEMINI_TEST_DATA=true` and a server key are set. No key was supplied for this project work, so live model outputs and accuracy have **not** yet been evaluated. See [`TESTING.md`](TESTING.md).
