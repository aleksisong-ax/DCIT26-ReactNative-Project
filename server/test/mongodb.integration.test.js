import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { Material, User, mongoose } from "../src/models.js";

const mongoUri = process.env.TEST_MONGODB_URI;

test(
  "MongoDB integration: registration, owned CRUD, persistence, and account isolation",
  {
    skip:
      !mongoUri &&
      "Set TEST_MONGODB_URI to a disposable local MongoDB database.",
  },
  async () => {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10_000 });
    const dbName = mongoose.connection.name;
    assert.match(
      dbName,
      /test|studyprep/i,
      "Use a disposable test database name.",
    );
    await mongoose.connection.dropDatabase();
    await Promise.all([User.syncIndexes(), Material.syncIndexes()]);

    const app = createApp({
      jwtSecret: "mongo-integration-secret-more-than-32-chars",
      enableRateLimits: false,
      aiGenerator: async () => ({
        title: "Synthetic integration quiz",
        questions: Array.from({ length: 5 }, (_, index) => ({
          type: "multiple",
          prompt: `Question ${index + 1}?`,
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          answer: "A",
          explanation: "",
        })),
      }),
    });
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
      const registerResponse = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "mongo-test@example.test",
          password: "SecureMongoTest!2026",
          adultProfessionalAttested: true,
        }),
      });
      assert.equal(registerResponse.status, 201);
      const account = await registerResponse.json();
      const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "mongo-test@example.test",
          password: "SecureMongoTest!2026",
        }),
      });
      assert.equal(loginResponse.status, 200);
      const loggedIn = await loginResponse.json();
      assert.equal(loggedIn.user.id, account.user.id);
      assert.ok(loggedIn.token);
      const headers = {
        Authorization: `Bearer ${loggedIn.token}`,
        "Content-Type": "application/json",
      };
      const note = {
        id: "mongo_note_123456",
        kind: "notes",
        title: "Mongo persistence test",
        notes: "Synthetic notes saved in an isolated test database.",
      };

      let response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify(note),
      });
      assert.equal(response.status, 200);
      assert.equal(await Material.countDocuments({ materialId: note.id }), 1);

      response = await fetch(`${baseUrl}/api/materials`, { headers });
      assert.equal((await response.json()).length, 1);

      response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ title: "Persisted title update" }),
      });
      assert.equal((await response.json()).title, "Persisted title update");
      assert.equal(
        (await Material.findOne({ materialId: note.id })).title,
        "Persisted title update",
      );

      const secondResponse = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "second-mongo-test@example.test",
          password: "AnotherSecureTest!2026",
          adultProfessionalAttested: true,
        }),
      });
      const secondAccount = await secondResponse.json();
      response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
        headers: { Authorization: `Bearer ${secondAccount.token}` },
      });
      assert.equal(response.status, 404);

      response = await fetch(`${baseUrl}/api/materials/${note.id}`, {
        method: "DELETE",
        headers,
      });
      assert.equal(response.status, 204);
      assert.equal(await Material.countDocuments({ materialId: note.id }), 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
