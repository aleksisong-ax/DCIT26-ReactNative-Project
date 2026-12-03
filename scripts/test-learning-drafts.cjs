const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const babel = require("@babel/core");

const sourcePath = path.join(__dirname, "..", "src", "learningDrafts.js");
const transformed = babel.transformSync(fs.readFileSync(sourcePath, "utf8"), {
  babelrc: false,
  configFile: false,
  plugins: [require.resolve("@babel/plugin-transform-modules-commonjs")],
}).code;
const moduleObject = { exports: {} };
vm.runInNewContext(transformed, {
  module: moduleObject,
  exports: moduleObject.exports,
  require,
  console,
});
const {
  createImportedMaterialDrafts,
  createLearningDrafts,
  createReviewerText,
  createSummaryText,
} = moduleObject.exports;

const sample = [
  "Before equipment returns to service, the supervisor reviews every unresolved safety issue.",
  "The outgoing operator records the equipment condition and each active warning.",
  "The incoming operator compares the record with the equipment and confirms current status.",
  "Both operators sign the handover log after discrepancies are resolved.",
  "A calibrated instrument with an expired label is removed from service and reported to the custodian.",
  "Only an authorized technician may return the instrument after calibration is confirmed.",
].join(" ");

test("summary and reviewer generators return local source-based notes", () => {
  assert.match(createSummaryText(sample), /^Summary · local extractive draft/);
  const reviewer = createReviewerText(sample);
  assert.match(reviewer, /^Reviewer · local study draft/);
  assert.match(
    reviewer,
    /Before equipment returns to service, the supervisor reviews every unresolved safety issue\./,
  );
  assert.doesNotMatch(reviewer, /Quick recall cues|Flashcard ideas|quiz question/i);
});

test("selection creates only the chosen summary and reviewer outputs", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "summary",
    "reviewer",
  ]);
  assert.deepEqual(
    Array.from(result.materials, (material) => material.title),
    ["Handover — Summary", "Handover — Reviewer"],
  );
  assert.deepEqual(Array.from(result.skippedTypes), []);
  assert.ok(result.materials.every((material) => material.kind === "notes"));
  assert.deepEqual(
    Array.from(result.materials, (material) => material.noteType),
    ["summary", "reviewer"],
  );
});

test("the source supports a lecture-style reviewer plus separate flashcard and quiz materials", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "reviewer",
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  const reviewer = result.materials.find(
    (material) => material.noteType === "reviewer",
  );
  const flashcards = result.materials.find(
    (material) => material.kind === "flashcards",
  );
  const quiz = result.materials.find((material) => material.kind === "quiz");
  const sourceSentence =
    "The outgoing operator records the equipment condition and each active warning.";

  assert.ok(reviewer?.notes.includes(sourceSentence));
  assert.doesNotMatch(reviewer.notes, /Quick recall cues|Flashcard ideas/i);
  assert.ok(flashcards?.cards.some((card) => card.back.includes(sourceSentence)));
  assert.ok(
    quiz?.questions.some(
      (question) =>
        question.explanation?.includes(sourceSentence) ||
        question.prompt?.includes(sourceSentence),
    ),
  );
});

test("selected options create flashcards and a mixed quiz including true/false", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  const flashcards = result.materials.find(
    (material) => material.kind === "flashcards",
  );
  const quiz = result.materials.find((material) => material.kind === "quiz");
  assert.ok(flashcards?.cards.length > 0);
  assert.ok(quiz?.questions.some((question) => question.type === "multiple"));
  assert.ok(
    quiz?.questions.some((question) => question.type === "identification"),
  );
  assert.ok(quiz?.questions.some((question) => question.type === "true_false"));
  for (const question of quiz.questions) {
    if (question.type === "multiple") {
      assert.equal(question.options.length, 4);
      assert.equal(question.answer, question.options[question.correctIndex]);
      assert.equal(new Set(question.options.map((value) => value.toLowerCase())).size, 4);
    }
    if (question.type === "true_false") {
      assert.deepEqual(Array.from(question.options), ["True", "False"]);
      assert.equal(question.answer, question.options[question.correctIndex]);
    }
  }
});

test("insufficient text reports unsupported selected drafts without inventing quiz items", () => {
  const result = createImportedMaterialDrafts("Short note", "One tiny line.", [
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  assert.equal(result.materials.length, 0);
  assert.equal(result.skippedTypes.length, 4);
  assert.equal(createLearningDrafts("One tiny line.").questions.length, 0);
});
