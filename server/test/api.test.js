import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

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
      const user = { _id: `user-${++nextUserId}`, ...record };
      users.push(user);
      return user;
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
