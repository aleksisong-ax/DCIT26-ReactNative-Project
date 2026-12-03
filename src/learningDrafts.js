const MAX_DRAFT_ITEMS = 20;
const MAX_QUIZ_DRAFTS_PER_TYPE = 8;
export const DEFAULT_IMPORT_SELECTION = ["summary", "reviewer"];
export const IMPORT_MATERIAL_OPTIONS = [
  { value: "summary", label: "Summary", detail: "A short version using key sentences" },
  { value: "reviewer", label: "Reviewer", detail: "Key ideas to help you review" },
  { value: "flashcards", label: "Flashcards", detail: "Question-and-answer cards" },
  { value: "multiple", label: "Multiple choice", detail: "Questions with four choices" },
  { value: "identification", label: "Identification", detail: "Fill in the missing word" },
  { value: "true_false", label: "True or false", detail: "Statements based on your text" },
];
const STOP_WORDS = new Set(
  `about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours`.split(
    " ",
  ),
);

/**
 * Create transparent, sentence-based cloze drafts without sending content to a model.
 * The longest non-stopword is a heuristic and should be reviewed by the learner.
 */
export function createLearningDrafts(text) {
  const cards = [];
  const questions = [];
  const seenSentences = new Set();

  for (const sentence of splitSentences(text)) {
    if (sentence.length < 24 || sentence.length > 360) continue;

    const normalizedSentence = sentence.toLowerCase().replace(/\s+/g, " ");
    if (seenSentences.has(normalizedSentence)) continue;

    const answerToken = findAnswerToken(sentence);
    if (!answerToken) continue;

    seenSentences.add(normalizedSentence);
    const answer = answerToken[0];
    const blankedSentence = blankSentence(sentence, answerToken);

    cards.push({
      front: `Complete the sentence: ${blankedSentence}`,
      back: `${answer}\n\nSource sentence: ${sentence}`,
    });
    questions.push({
      type: "identification",
      prompt: `Fill in the missing word: ${blankedSentence}`,
      options: ["", "", "", ""],
      correctIndex: 0,
      answer,
      explanation: `The source sentence says: ${sentence}`,
    });

    if (cards.length >= MAX_DRAFT_ITEMS) break;
  }

  return { cards, questions };
}

/** Create local extractive study materials for the user's selected output types. */
export function createImportedMaterialDrafts(title, text, selectedTypes) {
  const cleanText = typeof text === "string" ? text.trim() : "";
  const selected = new Set(Array.isArray(selectedTypes) ? selectedTypes : []);
  const baseTitle = (typeof title === "string" ? title.trim() : "").slice(0, 100) || "Imported document";
  const materials = [];
  const skippedTypes = [];

  if (!cleanText) {
    return { materials, skippedTypes: [...selected] };
  }

  if (selected.has("summary")) {
    const summary = createSummaryText(cleanText);
    if (summary) {
      materials.push({
        kind: "notes",
        noteType: "summary",
        title: `${baseTitle} — Summary`,
        notes: summary,
      });
    } else skippedTypes.push("summary");
  }

  if (selected.has("reviewer")) {
    const reviewer = createReviewerText(cleanText);
    if (reviewer) {
      materials.push({
        kind: "notes",
        noteType: "reviewer",
        title: `${baseTitle} — Reviewer`,
        notes: reviewer,
      });
    } else skippedTypes.push("reviewer");
  }

  const localDrafts = createLearningDrafts(cleanText);
  if (selected.has("flashcards")) {
    if (localDrafts.cards.length) {
      materials.push({
        kind: "flashcards",
        title: `${baseTitle} — Flashcards`,
        cards: localDrafts.cards,
      });
    } else skippedTypes.push("flashcards");
  }

  const quizQuestions = [];
  if (selected.has("multiple")) {
    const generated = createMultipleChoiceQuestions(cleanText);
    if (generated.length) quizQuestions.push(...generated);
    else skippedTypes.push("multiple");
  }
  if (selected.has("identification")) {
    if (localDrafts.questions.length) quizQuestions.push(...localDrafts.questions);
    else skippedTypes.push("identification");
  }
  if (selected.has("true_false")) {
    const generated = createTrueFalseQuestions(cleanText);
    if (generated.length) quizQuestions.push(...generated);
    else skippedTypes.push("true_false");
  }
  if (quizQuestions.length) {
    materials.push({
      kind: "quiz",
      title: `${baseTitle} — Quiz`,
      questions: quizQuestions.slice(0, 100),
    });
  }

  return { materials, skippedTypes };
}

export function createSummaryText(text) {
  const sentences = getReadableSentences(text, 5, 700);
  if (!sentences.length) return "";
  return `Summary · local extractive draft\n\n${sentences.join(" ")}`;
}

export function createReviewerText(text) {
  const sentences = getReadableSentences(text, 8, 500);
  if (!sentences.length) return "";
  const points = sentences.map((sentence, index) => `${index + 1}. ${sentence}`);
  return [
    "Reviewer · local study draft",
    "",
    "Key points",
    ...points,
    "",
    "Quick recall cues",
    "• Explain the process in your own words.",
    "• Identify one detail that should be checked against the source.",
  ].join("\n");
}

function createMultipleChoiceQuestions(text) {
  const sentences = splitSentences(text).filter(
    (sentence) => sentence.length >= 32 && sentence.length <= 360,
  );
  const tokens = sentences
    .map(findAnswerToken)
    .filter(Boolean)
    .map((match) => match[0]);
  const pool = [...new Map(tokens.map((token) => [token.toLowerCase(), token])).values()];
  const questions = [];

  for (const sentence of sentences) {
    const answerMatch = findAnswerToken(sentence);
    if (!answerMatch) continue;
    const answer = answerMatch[0];
    const sentenceWords = new Set(
      [...sentence.matchAll(/[A-Za-z][A-Za-z'-]{3,}/g)].map((match) =>
        match[0].toLowerCase(),
      ),
    );
    const distractors = pool.filter(
      (word) =>
        word.toLowerCase() !== answer.toLowerCase() &&
        !sentenceWords.has(word.toLowerCase()),
    );
    if (distractors.length < 3) continue;

    const options = [answer, ...distractors.slice(0, 3)];
    const shift = questions.length % options.length;
    const rotated = options.slice(shift).concat(options.slice(0, shift));
    const correctIndex = (options.length - shift) % options.length;
    questions.push({
      type: "multiple",
      prompt: `Which word completes this source sentence?\n${blankSentence(sentence, answerMatch)}`,
      options: rotated,
      correctIndex,
      answer,
      explanation: `The source sentence states: ${sentence}`,
    });
    if (questions.length >= MAX_QUIZ_DRAFTS_PER_TYPE) break;
  }
  return questions;
}

function createTrueFalseQuestions(text) {
  const sentences = [...new Set(
    splitSentences(text)
      .filter((sentence) => sentence.length >= 24 && sentence.length <= 360)
      .map((sentence) => sentence.trim()),
  )].slice(0, MAX_QUIZ_DRAFTS_PER_TYPE / 2);
  const questions = [];
  for (const sentence of sentences) {
    questions.push({
      type: "true_false",
      prompt: `True or False: The source states, “${sentence}”`,
      options: ["True", "False"],
      correctIndex: 0,
      answer: "True",
      explanation: "This statement is copied from the selected source text.",
    });
    questions.push({
      type: "true_false",
      prompt: `True or False: The source does not state, “${sentence}”`,
      options: ["True", "False"],
      correctIndex: 1,
      answer: "False",
      explanation: "The source includes this statement, so the negative claim is false.",
    });
    if (questions.length >= MAX_QUIZ_DRAFTS_PER_TYPE) break;
  }
  return questions;
}

function getReadableSentences(text, limit, maxLength) {
  const sentences = [];
  const seen = new Set();
  for (const sentence of splitSentences(text)) {
    const normalized = sentence.toLowerCase().replace(/\s+/g, " ");
    if (
      sentence.length < 24 ||
      sentence.length > maxLength ||
      seen.has(normalized)
    ) continue;
    seen.add(normalized);
    sentences.push(sentence);
    if (sentences.length >= limit) break;
  }
  if (!sentences.length && typeof text === "string" && text.trim()) {
    sentences.push(text.trim().slice(0, maxLength));
  }
  return sentences;
}

function blankSentence(sentence, answerToken) {
  return (
    sentence.slice(0, answerToken.index) +
    "_____".concat(sentence.slice(answerToken.index + answerToken[0].length))
  );
}

function splitSentences(text) {
  const sentences = [];
  for (const paragraph of text.split(/\r?\n+/)) {
    let start = 0;
    for (let index = 0; index < paragraph.length; index += 1) {
      const character = paragraph[index];
      const nextCharacter = paragraph[index + 1];
      const isSentenceEnd =
        (character === "." || character === "!" || character === "?") &&
        (nextCharacter === undefined || /\s/.test(nextCharacter));
      if (!isSentenceEnd) continue;

      const sentence = paragraph.slice(start, index + 1).trim();
      if (sentence) sentences.push(sentence);
      start = index + 1;
    }

    const remainder = paragraph.slice(start).trim();
    if (remainder) sentences.push(remainder);
  }
  return sentences;
}

function findAnswerToken(sentence) {
  const candidates = [...sentence.matchAll(/[A-Za-z][A-Za-z'-]{3,}/g)].filter(
    (match) => match[0].length <= 32 && !STOP_WORDS.has(match[0].toLowerCase()),
  );
  return candidates.reduce(
    (longest, candidate) =>
      candidate[0].length > (longest?.[0].length || 0) ? candidate : longest,
    null,
  );
}
