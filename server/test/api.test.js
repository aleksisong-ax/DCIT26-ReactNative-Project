import test from "node:test";
import assert from "node:assert/strict";
import { createApp, parseTrustProxyHops } from "../src/app.js";

function createMemoryModels() {
  const users = [];
  const materials = [];
  let nextUserId = 0;
  let nextMaterialId = 0;

  class MemoryUser {
    static async findOne(query) {
      return (
        users.find((user) =>
          Object.entries(query).every(([key, value]) => user[key] === value),
        ) || null
      );
    }
    static async create(record) {
      if (users.some((user) => user.email === record.email)) {
        const error = new Error("duplicate");
        error.code = 11000;
        throw error;
      }
      const user = {
        _id: `user-${++nextUserId}`,
        sessionVersion: 0,
        ...record,
      };
      users.push(user);
      return user;
    }
    static async findOneAndUpdate(query, update) {
      const user = users.find((candidate) =>
        Object.entries(query).every(([key, expected]) => {
          if (
            expected &&
            typeof expected === "object" &&
            Object.prototype.hasOwnProperty.call(expected, "$gt")
          ) {
            return (
              new Date(candidate[key]).getTime() >
              new Date(expected.$gt).getTime()
            );
          }
          return candidate[key] === expected;
        }),
      );
      if (!user) return null;
      Object.assign(user, structuredClone(update.$set || {}));
      for (const [key, amount] of Object.entries(update.$inc || {})) {
        user[key] = (user[key] || 0) + amount;
      }
      for (const key of Object.keys(update.$unset || {})) delete user[key];
      return structuredClone(user);
    }
  }

  class MemoryMaterial {
    static async find(query) {
      return materials.filter((material) =>
        Object.entries(query).every(
          ([key, value]) => String(material[key]) === String(value),
        ),
      );
    }
    static async create(record) {
      if (
        materials.some(
          (material) =>
            material.ownerId === record.ownerId &&
            material.materialId === record.materialId,
        )
      ) {
        const error = new Error("duplicate");
        error.code = 11000;
        throw error;
      }
      const saved = {
        _id: `material-${++nextMaterialId}`,
        ...structuredClone(record),
        updatedAt: new Date(),
      };
      materials.push(saved);
      return structuredClone(saved);
    }
    static async findOne(query) {
      return structuredClone(
        materials.find((material) =>
          Object.entries(query).every(
            ([key, value]) => String(material[key]) === String(value),
          ),
        ) || null,
      );
    }
    static async findOneAndUpdate(query, update, options = {}) {
      let record = materials.find((material) =>
        Object.entries(query).every(
          ([key, value]) => String(material[key]) === String(value),
        ),
      );
      if (!record && options.upsert) {
        record = {
          _id: `material-${++nextMaterialId}`,
          ...structuredClone(query),
          ...structuredClone(update.$setOnInsert || {}),
        };
        materials.push(record);
      }
      if (!record) return null;
      Object.assign(record, structuredClone(update.$set || {}), {
        updatedAt: new Date(),
      });
      return structuredClone(record);
    }
    static async findOneAndDelete(query) {
      const index = materials.findIndex((material) =>
        Object.entries(query).every(
          ([key, value]) => String(material[key]) === String(value),
        ),
      );
      if (index < 0) return null;
      return materials.splice(index, 1)[0];
    }
  }
  return { UserModel: MemoryUser, MaterialModel: MemoryMaterial };
}

async function withServer(run, options = {}) {
  const models = createMemoryModels();
  const app = createApp({
    ...models,
    jwtSecret: "test-secret-that-is-longer-than-32-characters-123",
    enableRateLimits: false,
    ...options,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function register(baseUrl) {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "professional@example.test",
      password: "SecurePass!2026",
      adultProfessionalAttested: true,
    }),
  });
  assert.equal(response.status, 201);
  return response.json();
}

test("trust proxy configuration requires a bounded numeric hop count", () => {
  assert.equal(parseTrustProxyHops(undefined), false);
  assert.equal(parseTrustProxyHops("0"), false);
  assert.equal(parseTrustProxyHops("1"), 1);
  assert.throws(() => parseTrustProxyHops("true"), /hop count/);
  assert.throws(() => parseTrustProxyHops("11"), /whole number/);
});

test("auth rate limits distinguish forwarded client IPs and return JSON retry guidance", async () => {
  await withServer(
    async (baseUrl) => {
      const sendInvalidLogin = (clientIp) =>
        fetch(`${baseUrl}/api/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": clientIp,
          },
          body: JSON.stringify({ email: "invalid", password: "password" }),
        });

      let response;
      for (let attempt = 0; attempt < 9; attempt += 1) {
        response = await sendInvalidLogin("203.0.113.10");
      }
      assert.equal(response.status, 429);
      assert.equal(response.headers.get("content-type")?.includes("application/json"), true);
      const rateError = await response.json();
      assert.equal(rateError.error.code, "RATE_LIMITED");
      assert.match(rateError.error.message, /Try again in about/);
      assert.ok(Number(response.headers.get("Retry-After")) > 0);

      response = await sendInvalidLogin("198.51.100.12");
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "VALIDATION_ERROR");
    },
    { enableRateLimits: true, trustProxy: 1 },
  );
});

test("password reset uses a one-time code, hides account existence, and revokes old sessions", async () => {
  const sent = [];
  await withServer(
    async (baseUrl) => {
      const session = await register(baseUrl);
      const headers = { "Content-Type": "application/json" };
      let response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "unknown@example.test" }),
      });
      assert.equal(response.status, 202);
      const unknownEmailResponse = await response.json();
      assert.equal(sent.length, 0);

      response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "professional@example.test" }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), unknownEmailResponse);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(sent.length, 1);
      assert.equal(sent[0].to, "professional@example.test");
      assert.match(sent[0].code, /^\d{12}$/);

      response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "professional@example.test" }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), unknownEmailResponse);
      assert.equal(sent.length, 1);

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: "000000000000",
          newPassword: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "INVALID_RESET_CODE");

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: sent[0].code,
          newPassword: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 200);

      response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      assert.equal(response.status, 401);

      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          password: "SecurePass!2026",
        }),
      });
      assert.equal(response.status, 401);

      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          password: "NewSecurePass!2027",
        }),
      });
      assert.equal(response.status, 200);

      response = await fetch(`${baseUrl}/api/auth/password/reset`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          email: "professional@example.test",
          code: sent[0].code,
          newPassword: "AnotherSecurePass!2027",
        }),
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "INVALID_RESET_CODE");
    },
    {
      passwordResetEmailConfigured: () => true,
      passwordResetEmailSender: async (message) => sent.push(message),
    },
  );
});

test("password reset reports missing SMTP configuration without looking up accounts", async () => {
  await withServer(
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/password/forgot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "unknown@example.test" }),
      });
      assert.equal(response.status, 503);
      assert.equal(
        (await response.json()).error.code,
        "PASSWORD_RESET_UNAVAILABLE",
      );
    },
    { passwordResetEmailConfigured: () => false },
  );
});

test("API supports authenticated notes CRUD and keeps materials scoped to the account", async () => {
  await withServer(async (baseUrl) => {
    const session = await register(baseUrl);
    const headers = {
      Authorization: `Bearer ${session.token}`,
      "Content-Type": "application/json",
    };
    const note = {
      id: "notes_00000001",
      kind: "notes",
      noteType: "summary",
      title: "Process summary",
      notes: "Synthetic process notes for API CRUD testing.",
    };

    let response = await fetch(`${baseUrl}/api/materials`, {
      method: "POST",
      headers,
      body: JSON.stringify(note),
    });
    assert.equal(response.status, 201);
    const created = await response.json();
    assert.equal(created.title, "Process summary");
    assert.equal(created.noteType, "summary");

    response = await fetch(`${baseUrl}/api/materials`, { headers });
    assert.equal((await response.json()).length, 1);

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, { headers });
    const fetched = await response.json();
    assert.equal(fetched.notes, note.notes);
    assert.equal(fetched.noteType, "summary");

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ title: "Updated process notes" }),
    });
    assert.equal((await response.json()).title, "Updated process notes");

    const updated = {
      ...note,
      title: "Full update",
      notes: "Changed but still synthetic.",
    };
    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(updated),
    });
    assert.equal((await response.json()).notes, updated.notes);

    response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
      method: "DELETE",
      headers,
    });
    assert.equal(response.status, 204);
    response = await fetch(`${baseUrl}/api/materials`, { headers });
    assert.equal((await response.json()).length, 0);

    response = await fetch(`${baseUrl}/api/materials`, { method: "GET" });
    assert.equal(response.status, 401);
  });
});

test("AI route requires a valid adult-professional session and per-request consent, then returns a quiz", async () => {
  let receivedText = "";
  const fakeQuiz = {
    title: "Test quiz",
    questions: Array.from({ length: 5 }, (_, index) => ({
      type: "multiple",
      prompt: `Question ${index + 1}?`,
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      answer: "A",
      explanation: "Supported by the synthetic passage.",
    })),
  };
  await withServer(
    async (baseUrl) => {
      const session = await register(baseUrl);
      const body = {
        selectedText: "Synthetic process text ".repeat(5),
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      };
      let response = await fetch(`${baseUrl}/api/ai/quiz`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, consentToGeminiFreeTier: false }),
      });
      assert.equal(response.status, 400);

      response = await fetch(`${baseUrl}/api/ai/quiz`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.quiz.questions.length, 5);
      assert.equal(receivedText, body.selectedText.trim());
    },
    {
      aiGenerator: async (selectedText) => {
        receivedText = selectedText;
        return fakeQuiz;
      },
    },
  );
});

test("AI request schema rejects any source attachment or extra body field", async () => {
  await withServer(async (baseUrl) => {
    const session = await register(baseUrl);
    const response = await fetch(`${baseUrl}/api/ai/quiz`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        selectedText: "Synthetic process text ".repeat(5),
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
        pdfBase64: "not-accepted",
      }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.error.code, "VALIDATION_ERROR");
  });
});
