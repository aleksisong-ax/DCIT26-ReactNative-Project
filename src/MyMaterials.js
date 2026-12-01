import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import DocumentImportPreview from "./DocumentImportPreview";
import {
  createImportedMaterialDrafts,
  createLearningDrafts,
  DEFAULT_IMPORT_SELECTION,
} from "./learningDrafts";
import {
  DOCUMENT_MIME_TYPES,
  DocumentImportError,
  extractDocumentText,
} from "./documentImport";
import FlipCard from "./FlipCard";
import Entrance from "./Entrance";
import {
  apiRequest,
  applyCloudOperation,
  clearCloudQueue,
  clearStoredSession,
  enqueueCloudOperations,
  isApiConfigured,
  loadCloudQueue,
  loadStoredSession,
  saveStoredSession,
  syncMaterialCollection,
} from "./studyPrepApi";

const STORAGE_KEY = "@prepcrux/materials-v1";
const CLOUD_OWNER_KEY = "@studyprep/cloud-owner-v1";
const CLOUD_CACHE_PREFIX = "@studyprep/materials-for-user-v1:";
const cloudCacheKey = (userId) => `${CLOUD_CACHE_PREFIX}${userId}`;
const emptyQuestion = (type = "multiple") => ({
  type,
  prompt: "",
  options: type === "true_false" ? ["True", "False"] : ["", "", "", ""],
  correctIndex: 0,
  answer: type === "true_false" ? "True" : "",
  explanation: "",
});
const emptyCard = () => ({ front: "", back: "" });
const createMaterialId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const normalizeAnswer = (value) =>
  value.trim().replace(/\s+/g, " ").toLowerCase();

function isImageAsset(asset) {
  const extension =
    typeof asset?.name === "string"
      ? asset.name.split(".").pop().toLowerCase()
      : "";
  return ["png", "jpg", "jpeg"].includes(extension);
}
function createImagePreview(asset) {
  if (
    Platform.OS === "web" &&
    asset?.file &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const imageUri = URL.createObjectURL(asset.file);
    return { imageUri, shouldRevokeImageUri: true };
  }

  return { imageUri: asset?.uri || "", shouldRevokeImageUri: false };
}
function getOcrProgressLabel(progress) {
  if (
    progress?.status === "recognizing text" &&
    Number.isFinite(progress.progress)
  ) {
    return `Recognizing text locally · ${Math.round(progress.progress * 100)}%`;
  }
  return "Preparing local OCR…";
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function isValidQuestion(question) {
  if (
    !isRecord(question) ||
    !isNonEmptyString(question.prompt) ||
    !Array.isArray(question.options) ||
    question.options.length < 2 ||
    question.options.length > 4 ||
    !question.options.every((option) => typeof option === "string") ||
    !Number.isInteger(question.correctIndex) ||
    question.correctIndex < 0 ||
    question.correctIndex >= question.options.length ||
    typeof question.answer !== "string" ||
    (question.explanation !== undefined &&
      (typeof question.explanation !== "string" ||
        question.explanation.length > 1200))
  ) {
    return false;
  }

  if (question.type === "identification") {
    return question.options.length === 4 && isNonEmptyString(question.answer);
  }
  if (question.type === "true_false") {
    return (
      question.options.length === 2 &&
      normalizeAnswer(question.options[0]) === "true" &&
      normalizeAnswer(question.options[1]) === "false" &&
      normalizeAnswer(question.answer) ===
        normalizeAnswer(question.options[question.correctIndex])
    );
  }
  if (
    question.type !== "multiple" ||
    question.options.length !== 4 ||
    !question.options.every(isNonEmptyString)
  ) {
    return false;
  }

  return new Set(question.options.map(normalizeAnswer)).size === 4;
}
function isValidMaterial(material) {
  if (
    !isRecord(material) ||
    !isNonEmptyString(material.id) ||
    !isNonEmptyString(material.title)
  ) {
    return false;
  }

  if (material.kind === "notes") {
    return (
      isNonEmptyString(material.notes) &&
      (material.noteType === undefined ||
        ["notes", "summary", "reviewer"].includes(material.noteType))
    );
  }
  if (material.kind === "flashcards") {
    return (
      Array.isArray(material.cards) &&
      material.cards.length > 0 &&
      material.cards.every(
        (card) =>
          isRecord(card) &&
          isNonEmptyString(card.front) &&
          isNonEmptyString(card.back),
      )
    );
  }
  if (material.kind === "quiz") {
    return (
      Array.isArray(material.questions) &&
      material.questions.length > 0 &&
      material.questions.every(isValidQuestion)
    );
  }

  return false;
}
function getMaterialTypeLabel(material) {
  if (material?.kind === "quiz") return "QUIZ";
  if (material?.kind === "flashcards") return "FLASHCARDS";
  if (material?.noteType === "summary") return "SUMMARY";
  if (material?.noteType === "reviewer") return "REVIEWER";
  return "NOTES";
}
// Browser storage can be edited or damaged; validate records before the UI reads nested fields.
function parseMaterials(raw) {
  const materials = JSON.parse(raw);
  const ids = Array.isArray(materials)
    ? materials.map((material) => material?.id)
    : [];

  if (
    !Array.isArray(materials) ||
    !materials.every(isValidMaterial) ||
    new Set(ids).size !== ids.length
  ) {
    throw new Error("Invalid saved materials");
  }

  return materials;
}
function isAnswerCorrect(question, response) {
  return question.type === "identification"
    ? normalizeAnswer(response) === normalizeAnswer(question.answer)
    : response === question.correctIndex;
}
function getCorrectAnswer(question) {
  return question.type === "identification"
    ? question.answer
    : question.options[question.correctIndex];
}

function Action({ label, onPress, secondary, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        (pressed || disabled) && { opacity: 0.65 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>
        {label}
      </Text>
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  placeholder,
  secureTextEntry = false,
  keyboardType,
  autoCapitalize,
  autoCorrect,
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#80758e"
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}
function Header({ title, subtitle, back }) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={back}
        style={styles.back}
      >
        <Text style={styles.backText}>‹</Text>
      </Pressable>
      <View style={styles.headerCopy}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}
function getHeaderTitle(page, materialKind, noteType, selectedMaterial) {
  if (page === "list") return "My materials";
  if (page === "import") return "Import document";
  if (page === "account") return "Cloud account & AI";
  if (page === "ai") return "Generate with AI";
  if (page === "rename") return "Edit material title";
  if (page !== "create") return selectedMaterial?.title || "My materials";

  if (materialKind === "flashcards") return "New flashcard deck";
  if (materialKind === "notes") {
    if (noteType === "summary") return "New summary";
    if (noteType === "reviewer") return "New reviewer";
    return "New notes";
  }
  return "New quiz";
}

export default function MyMaterials({ onExit }) {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [saving, setSaving] = useState(false);
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [accountMode, setAccountMode] = useState("login");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [adultProfessionalAttested, setAdultProfessionalAttested] =
    useState(false);
  const [cloudSyncConsent, setCloudSyncConsent] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [selectionDraftText, setSelectionDraftText] = useState("");
  const [selectionCandidate, setSelectionCandidate] = useState("");
  const [confirmedSelectedText, setConfirmedSelectedText] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [importedDocument, setImportedDocument] = useState(null);
  const [importSelection, setImportSelection] = useState(
    DEFAULT_IMPORT_SELECTION,
  );
  const [page, setPage] = useState("list");
  const [materialKind, setMaterialKind] = useState("quiz");
  const [noteType, setNoteType] = useState("notes");
  const [materialTitle, setMaterialTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [quizQuestions, setQuizQuestions] = useState([emptyQuestion()]);
  const [flashcards, setFlashcards] = useState([emptyCard()]);
  const [error, setError] = useState("");
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answerResponse, setAnswerResponse] = useState(null);
  const [answerResults, setAnswerResults] = useState([]);
  const [answerChecked, setAnswerChecked] = useState(false);
  // Serialize imports and ignore results from OCR runs invalidated by navigation.
  const importRequestIdRef = useRef(0);
  const activeImportIdRef = useRef(null);
  const isMountedRef = useRef(true);
  const currentQuestion =
    selectedMaterial?.kind === "quiz"
      ? selectedMaterial.questions[studyIndex]
      : null;
  const importPreviewUri = importedDocument?.imageUri;
  const revokeImportPreviewUri = importedDocument?.shouldRevokeImageUri;

  function beginImportRequest() {
    if (activeImportIdRef.current !== null) return null;

    const requestId = importRequestIdRef.current + 1;
    importRequestIdRef.current = requestId;
    activeImportIdRef.current = requestId;
    setImporting(true);
    return requestId;
  }
  function isCurrentImportRequest(requestId) {
    return isMountedRef.current && requestId === importRequestIdRef.current;
  }
  function finishImportRequest(requestId) {
    if (activeImportIdRef.current !== requestId) return;

    activeImportIdRef.current = null;
    if (!isMountedRef.current) return;
    setImporting(false);
    setImportProgress("");
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      importRequestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (
      !revokeImportPreviewUri ||
      !importPreviewUri ||
      typeof URL === "undefined" ||
      typeof URL.revokeObjectURL !== "function"
    ) {
      return undefined;
    }

    // Release browser-only preview URLs when another file replaces this preview or it closes.
    return () => URL.revokeObjectURL(importPreviewUri);
  }, [importPreviewUri, revokeImportPreviewUri]);

  useEffect(() => {
    let active = true;
    Promise.all([AsyncStorage.getItem(STORAGE_KEY), loadStoredSession()])
      .then(([raw, savedSession]) => {
        if (!active) return;
        setSession(savedSession);
        if (raw !== null) setMaterials(parseMaterials(raw));
      })
      .catch(() => {
        if (active)
          setStorageError(
            "Could not safely load your saved materials. Existing data was left untouched, and creating or deleting is disabled to protect it.",
          );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setSessionLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function syncCloudMaterials(
    localItems = materials,
    activeSession = session,
  ) {
    if (!activeSession?.token || !activeSession?.user?.id) return false;
    setSyncing(true);
    setSyncError("");
    try {
      const merged = await syncMaterialCollection(
        activeSession.token,
        localItems,
        activeSession.user.id,
      );
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      await AsyncStorage.setItem(CLOUD_OWNER_KEY, activeSession.user.id);
      await AsyncStorage.setItem(
        cloudCacheKey(activeSession.user.id),
        JSON.stringify(merged),
      );
      setMaterials(merged);
      return true;
    } catch (syncFailure) {
      setSyncError(
        syncFailure?.message ||
          "Cloud sync is unavailable. Your on-device materials remain available.",
      );
      return false;
    } finally {
      setSyncing(false);
    }
  }

  const autoSyncUserRef = useRef("");
  useEffect(() => {
    if (loading || sessionLoading) return;
    if (!session?.token || !session?.user?.id) {
      autoSyncUserRef.current = "";
      return;
    }
    if (autoSyncUserRef.current === session.user.id) return;
    autoSyncUserRef.current = session.user.id;
    void syncCloudMaterials(materials, session);
  }, [loading, sessionLoading, session, materials]);

  async function persist(next, cloudOperations = []) {
    setSaving(true);
    setError("");
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setMaterials(next);
      try {
        const ownerId =
          session?.user?.id || (await AsyncStorage.getItem(CLOUD_OWNER_KEY));
        if (ownerId) {
          await AsyncStorage.setItem(
            cloudCacheKey(ownerId),
            JSON.stringify(next),
          );
        }
      } catch {
        setSyncError(
          "Saved on this device, but its per-account local cache could not be updated. Check device storage.",
        );
      }
      const operations = Array.isArray(cloudOperations)
        ? cloudOperations.filter(Boolean)
        : cloudOperations
          ? [cloudOperations]
          : [];
      if (session?.token && session?.user?.id && operations.length) {
        try {
          const queued = await loadCloudQueue(session.user.id);
          if (queued.length) {
            await enqueueCloudOperations(session.user.id, operations);
            void syncCloudMaterials(next, session);
          } else {
            for (const operation of operations) {
              await applyCloudOperation(session.token, operation);
            }
            setSyncError("");
          }
        } catch (syncFailure) {
          try {
            await enqueueCloudOperations(session.user.id, operations);
            setSyncError(
              `Saved on this device; cloud sync is pending. ${syncFailure?.message || "Reconnect and use Sync now."}`,
            );
          } catch {
            setSyncError(
              "Saved on this device, but the pending cloud operation could not be queued. Connect to the server and use Sync now before signing out.",
            );
          }
        }
      }
      return true;
    } catch {
      setError(
        "Could not save to this device. Please check available storage and try again.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function connectAccount() {
    setError("");
    if (!isApiConfigured()) {
      setError(
        "Account creation requires a running StudyPrep API. Set EXPO_PUBLIC_API_URL to its base URL before connecting; local study features still work without the server.",
      );
      return;
    }
    if (!cloudSyncConsent) {
      setError(
        "Confirm that you want to sync your saved text-based materials to the configured StudyPrep API and MongoDB. Source images and PDFs are never uploaded.",
      );
      return;
    }
    if (accountMode === "register" && !adultProfessionalAttested) {
      setError(
        "To create a cloud/AI account, confirm that you are 18+ and will use Gemini only for professional or business learning.",
      );
      return;
    }
    setAccountBusy(true);
    try {
      const result = await apiRequest(
        accountMode === "register" ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          body: {
            email: accountEmail.trim(),
            password: accountPassword,
            ...(accountMode === "register"
              ? { adultProfessionalAttested: true }
              : {}),
          },
        },
      );
      const newUserId = result?.user?.id;
      if (typeof newUserId !== "string") {
        throw new Error("The API did not return a valid account session.");
      }
      const previousOwnerId = await AsyncStorage.getItem(CLOUD_OWNER_KEY);
      let materialsForAccount = materials;
      if (previousOwnerId && previousOwnerId !== newUserId) {
        await AsyncStorage.setItem(
          cloudCacheKey(previousOwnerId),
          JSON.stringify(materials),
        );
        const otherAccountCache = await AsyncStorage.getItem(
          cloudCacheKey(newUserId),
        );
        materialsForAccount = otherAccountCache
          ? parseMaterials(otherAccountCache)
          : [];
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(materialsForAccount),
        );
        setMaterials(materialsForAccount);
      }
      await AsyncStorage.setItem(CLOUD_OWNER_KEY, newUserId);
      await AsyncStorage.setItem(
        cloudCacheKey(newUserId),
        JSON.stringify(materialsForAccount),
      );
      await saveStoredSession(result);
      setSession(result);
      setAccountPassword("");
      setAdultProfessionalAttested(false);
      setError("");
      setPage("list");
    } catch (accountError) {
      setError(
        accountError?.message ||
          "Could not connect this account. Check the server and account details.",
      );
    } finally {
      setAccountBusy(false);
    }
  }

  async function signOut() {
    await clearStoredSession();
    setSession(null);
    setCloudSyncConsent(false);
    setAdultProfessionalAttested(false);
    setSyncError("");
    setError("");
    setPage("list");
  }

  function openRename() {
    if (!selectedMaterial) return;
    setTitleDraft(selectedMaterial.title);
    setError("");
    setPage("rename");
  }

  async function saveTitleUpdate() {
    const title = titleDraft.trim();
    if (!title) {
      setError("Please enter a title.");
      return;
    }
    if (title.length > 120) {
      setError("Keep the title under 120 characters.");
      return;
    }
    const updated = { ...selectedMaterial, title };
    if (
      await persist(
        materials.map((material) =>
          material.id === updated.id ? updated : material,
        ),
        { type: "put", material: updated },
      )
    ) {
      setSelectedMaterial(updated);
      setPage("detail");
    }
  }

  function openAiQuiz() {
    if (!selectedMaterial || selectedMaterial.kind !== "notes") return;
    setSelectionDraftText(selectedMaterial.notes);
    setSelectionCandidate("");
    setConfirmedSelectedText("");
    setAiConsent(false);
    setError("");
    setPage("ai");
  }

  function captureSelection(event) {
    const selection = event?.nativeEvent?.selection;
    const start = Number(selection?.start);
    const end = Number(selection?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return;
    const exactText = selectionDraftText.slice(start, end);
    if (exactText.trim()) {
      setSelectionCandidate(exactText);
      setConfirmedSelectedText("");
      setAiConsent(false);
    }
  }

  function updateSelectionDraft(text) {
    setSelectionDraftText(text);
    setSelectionCandidate("");
    setConfirmedSelectedText("");
    setAiConsent(false);
  }

  async function generateSelectedTextQuiz() {
    setError("");
    if (!session?.user?.adultProfessionalAttested) {
      setError(
        "Sign in with an eligible 18+ professional-use account before using Gemini.",
      );
      return;
    }
    if (confirmedSelectedText.trim().length < 80) {
      setError(
        "Select and confirm at least 80 characters of useful text. Only that selection is sent.",
      );
      return;
    }
    if (!aiConsent) {
      setError(
        "Confirm the Gemini free-tier data notice for this request before continuing.",
      );
      return;
    }
    setAiGenerating(true);
    try {
      const result = await apiRequest("/api/ai/quiz", {
        method: "POST",
        token: session.token,
        body: {
          selectedText: confirmedSelectedText,
          onlySelectedText: true,
          consentToGeminiFreeTier: true,
        },
      });
      const generatedQuestions = result?.quiz?.questions;
      if (
        !Array.isArray(generatedQuestions) ||
        generatedQuestions.length !== 5
      ) {
        throw new Error(
          "The server returned an incomplete quiz. You can use the local quiz editor instead.",
        );
      }
      setMaterialKind("quiz");
      setMaterialTitle(
        result.quiz.title || `${selectedMaterial.title} — AI quiz`,
      );
      setQuizQuestions(
        generatedQuestions.map((question) => ({
          type: "multiple",
          prompt: question.prompt,
          options: question.options,
          correctIndex: question.correctIndex,
          answer: question.answer || question.options[question.correctIndex],
          explanation: question.explanation || "",
        })),
      );
      setAiGenerated(true);
      setError("");
      setPage("create");
    } catch (aiError) {
      setError(
        aiError?.message ||
          "AI quiz generation failed. You can create or import a quiz locally instead.",
      );
    } finally {
      setAiGenerating(false);
    }
  }

  async function pickDocument() {
    const requestId = beginImportRequest();
    if (requestId === null) return;

    setError("");
    setImportedDocument(null);
    setImportProgress("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: DOCUMENT_MIME_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
        base64: false,
      });
      if (
        !isCurrentImportRequest(requestId) ||
        result?.canceled ||
        !result?.assets?.[0]
      ) {
        return;
      }

      const asset = result.assets[0];
      const imageFile = isImageAsset(asset);
      const { text, format, wasOcr, needsManualTranscription } =
        await extractDocumentText(asset, {
          useImageOcr: Platform.OS !== "web",
          onProgress: (progress) => {
            if (isCurrentImportRequest(requestId)) {
              setImportProgress(getOcrProgressLabel(progress));
            }
          },
        });
      if (!isCurrentImportRequest(requestId)) return;

      const imagePreview = imageFile ? createImagePreview(asset) : {};
      const title =
        asset.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 100) || "Imported document";
      const drafts = createLearningDrafts(text);
      setImportSelection(DEFAULT_IMPORT_SELECTION);
      setImportedDocument({
        fileName: asset.name,
        title,
        text,
        format,
        wasOcr,
        needsManualTranscription,
        imageUri: imagePreview.imageUri,
        shouldRevokeImageUri: imagePreview.shouldRevokeImageUri,
        imageAsset: Platform.OS === "web" && imageFile ? asset : null,
        draftsText: text,
        ...drafts,
      });
      setPage("import");
    } catch (importError) {
      if (isCurrentImportRequest(requestId)) {
        setError(
          importError instanceof DocumentImportError
            ? importError.message
            : "Could not import this file. Please try a different document.",
        );
      }
    } finally {
      finishImportRequest(requestId);
    }
  }
  async function runImportedImageOcr() {
    const asset = importedDocument?.imageAsset;
    if (
      !asset ||
      importing ||
      activeImportIdRef.current !== null ||
      importedDocument.text.trim()
    ) {
      return;
    }

    const requestId = beginImportRequest();
    if (requestId === null) return;

    setError("");
    setImportProgress("Preparing local OCR…");
    try {
      const result = await extractDocumentText(asset, {
        useImageOcr: true,
        onProgress: (progress) => {
          if (isCurrentImportRequest(requestId)) {
            setImportProgress(getOcrProgressLabel(progress));
          }
        },
      });
      if (!isCurrentImportRequest(requestId)) return;
      if (!result.text) {
        setError(
          "No text could be recognized. Type or paste a transcription below.",
        );
        return;
      }

      const drafts = createLearningDrafts(result.text);
      setImportedDocument((current) =>
        current
          ? {
              ...current,
              text: result.text,
              wasOcr: result.wasOcr,
              needsManualTranscription: false,
              draftsText: result.text,
              ...drafts,
            }
          : current,
      );
    } catch (ocrError) {
      if (isCurrentImportRequest(requestId)) {
        setError(
          ocrError instanceof DocumentImportError
            ? ocrError.message
            : "Could not run local OCR. You can still type or paste a transcription below.",
        );
      }
    } finally {
      finishImportRequest(requestId);
    }
  }
  function updateImportedText(text) {
    setImportedDocument((current) =>
      current ? { ...current, text } : current,
    );
  }
  function refreshImportedDrafts() {
    setImportedDocument((current) => {
      if (!current || current.draftsText === current.text) return current;
      return {
        ...current,
        ...createLearningDrafts(current.text),
        draftsText: current.text,
      };
    });
  }
  function startImportedCreate(nextMaterialKind) {
    if (!importedDocument) return;

    const drafts = createLearningDrafts(importedDocument.text);
    setMaterialKind(nextMaterialKind);
    setNoteType("notes");
    setMaterialTitle(
      nextMaterialKind === "notes"
        ? importedDocument.title
        : `${importedDocument.title} — ${nextMaterialKind === "flashcards" ? "Flashcards" : "Quiz"}`,
    );
    setNoteContent(nextMaterialKind === "notes" ? importedDocument.text : "");
    setQuizQuestions(
      nextMaterialKind === "quiz" && drafts.questions.length
        ? drafts.questions
        : [emptyQuestion()],
    );
    setFlashcards(
      nextMaterialKind === "flashcards" && drafts.cards.length
        ? drafts.cards
        : [emptyCard()],
    );
    setError("");
    setAiGenerated(false);
    setPage("create");
  }
  function toggleImportMaterialType(type) {
    setImportSelection((current) =>
      current.includes(type)
        ? current.filter((value) => value !== type)
        : [...current, type],
    );
    setError("");
  }
  async function createSelectedImportedMaterials() {
    if (!importedDocument) return;

    const { materials: drafts, skippedTypes } = createImportedMaterialDrafts(
      importedDocument.title,
      importedDocument.text,
      importSelection,
    );
    if (!drafts.length) {
      setError(
        skippedTypes.length
          ? "No selected material type could be drafted from this text. Add more readable text or choose a manual editor."
          : "Choose at least one material type to create.",
      );
      return;
    }
    const importedMaterials = drafts.map((draft) => ({
      id: createMaterialId(),
      ...draft,
    }));

    if (
      await persist(
        [...importedMaterials, ...materials],
        importedMaterials.map((material) => ({ type: "put", material })),
      )
    ) {
      setImportedDocument(null);
      setAiGenerated(false);
      setError("");
      setPage("list");
    }
  }
  function startCreate(nextMaterialKind) {
    setImportedDocument(null);
    setMaterialKind(nextMaterialKind);
    setNoteType("notes");
    setMaterialTitle("");
    setNoteContent("");
    setQuizQuestions([emptyQuestion()]);
    setFlashcards([emptyCard()]);
    setError("");
    setAiGenerated(false);
    setPage("create");
  }
  function startCreateNote(nextNoteType) {
    startCreate("notes");
    setNoteType(nextNoteType);
    if (nextNoteType !== "notes") {
      setMaterialTitle(`New ${nextNoteType}`);
    }
  }
  function startCreateQuizShortcut(questionType) {
    startCreate("quiz");
    const typeLabel = {
      multiple: "multiple-choice",
      identification: "identification",
      true_false: "true-or-false",
    }[questionType];
    setMaterialTitle(`New ${typeLabel} quiz`);
    setQuizQuestions([emptyQuestion(questionType)]);
  }
  function updateQuestion(questionIndex, field, value) {
    setQuizQuestions((currentQuestions) =>
      currentQuestions.map((question, currentIndex) => {
        if (currentIndex !== questionIndex) return question;
        if (field === "type") {
          if (value === "true_false") {
            return {
              ...question,
              type: value,
              options: ["True", "False"],
              correctIndex: 0,
              answer: "True",
            };
          }
          if (value === "identification") {
            return {
              ...question,
              type: value,
              options: ["", "", "", ""],
              correctIndex: 0,
              answer: question.answer || "",
            };
          }
          if (value === "multiple") {
            const options =
              question.options.length === 4
                ? question.options
                : ["", "", "", ""];
            const correctIndex = Math.min(question.correctIndex, 3);
            return {
              ...question,
              type: value,
              options,
              correctIndex,
              answer: options[correctIndex] || "",
            };
          }
          return { ...question, type: value };
        }
        if (field === "correctIndex" && question.type !== "identification") {
          return {
            ...question,
            correctIndex: value,
            answer: question.options[value] || "",
          };
        }
        return { ...question, [field]: value };
      }),
    );
  }
  function updateOption(questionIndex, optionIndex, value) {
    setQuizQuestions((currentQuestions) =>
      currentQuestions.map((question, currentQuestionIndex) => {
        if (currentQuestionIndex !== questionIndex) return question;
        const options = question.options.map((option, currentOptionIndex) =>
          currentOptionIndex === optionIndex ? value : option,
        );
        return {
          ...question,
          options,
          answer: options[question.correctIndex] || "",
        };
      }),
    );
  }
  function updateCard(cardIndex, field, value) {
    setFlashcards((currentCards) =>
      currentCards.map((card, currentIndex) =>
        currentIndex === cardIndex ? { ...card, [field]: value } : card,
      ),
    );
  }
  function validateDraft() {
    if (!materialTitle.trim()) return "Please enter a title.";
    if (materialKind === "notes" && !noteContent.trim()) {
      if (noteType === "summary") return "Please enter your summary.";
      if (noteType === "reviewer") return "Please enter your reviewer.";
      return "Please enter your notes.";
    }
    if (
      materialKind === "flashcards" &&
      flashcards.some((card) => !card.front.trim() || !card.back.trim())
    ) {
      return "Please fill in both sides of every flashcard.";
    }

    if (materialKind === "quiz") {
      const hasIncompleteQuestion = quizQuestions.some(
        (question) =>
          !question.prompt.trim() ||
          (question.type === "identification"
            ? !question.answer.trim()
            : question.options.some((option) => !option.trim())),
      );
      if (hasIncompleteQuestion)
        return "Please complete each question and all answer fields.";

      const hasDuplicateOptions = quizQuestions.some(
        (question) =>
          question.type === "multiple" &&
          new Set(question.options.map(normalizeAnswer)).size !==
            question.options.length,
      );
      if (hasDuplicateOptions)
        return "Multiple-choice options must be distinct.";
    }

    return "";
  }
  async function save() {
    const validationError = validateDraft();
    if (validationError) {
      setError(validationError);
      return;
    }

    const materialContent =
      materialKind === "notes"
        ? { notes: noteContent.trim(), noteType }
        : materialKind === "quiz"
          ? { questions: quizQuestions }
          : { cards: flashcards };
    const newMaterial = {
      id: createMaterialId(),
      kind: materialKind,
      title: materialTitle.trim(),
      ...materialContent,
    };
    if (
      await persist([newMaterial, ...materials], {
        type: "put",
        material: newMaterial,
      })
    ) {
      setImportedDocument(null);
      setAiGenerated(false);
      setPage("list");
    }
  }
  function openMaterial(material) {
    setSelectedMaterial(material);
    setStudyIndex(0);
    setFlipped(false);
    setAnswerResponse(null);
    setAnswerResults([]);
    setAnswerChecked(false);
    setPendingDelete(false);
    setError("");
    setPage("detail");
  }
  async function removeMaterial() {
    if (
      await persist(
        materials.filter((material) => material.id !== selectedMaterial.id),
        { type: "delete", id: selectedMaterial.id },
      )
    ) {
      setPendingDelete(false);
      setPage("list");
    }
  }
  function checkAnswer() {
    if (
      answerResponse === null ||
      (typeof answerResponse === "string" && !answerResponse.trim())
    ) {
      setError("Choose or enter an answer first.");
      return;
    }

    const isCorrect = isAnswerCorrect(currentQuestion, answerResponse);
    setAnswerResults((currentResults) => [...currentResults, isCorrect]);
    setAnswerChecked(true);
    setError("");
  }
  function nextQuestion() {
    if (studyIndex + 1 === selectedMaterial.questions.length) {
      setPage("result");
      return;
    }
    setStudyIndex(studyIndex + 1);
    setAnswerResponse(null);
    setAnswerChecked(false);
    setError("");
  }
  function goBack() {
    // The OCR worker cannot be canceled, so ignore its result if the user leaves this flow.
    if (activeImportIdRef.current !== null) importRequestIdRef.current += 1;
    setError("");
    if (page === "list") onExit();
    else if (page === "detail") {
      setPendingDelete(false);
      setPage("list");
    } else if (page === "result") setPage("detail");
    else if (page === "account") setPage("list");
    else if (page === "ai") {
      setAiConsent(false);
      setPage("detail");
    } else if (page === "rename") setPage("detail");
    else {
      setImportedDocument(null);
      setPage("list");
    }
  }
  return (
    <View style={styles.container}>
      <Header
        title={getHeaderTitle(page, materialKind, noteType, selectedMaterial)}
        subtitle={
          page === "create"
            ? aiGenerated
              ? "AI draft · check every question and answer before saving."
              : "Saved locally; synced to your account when connected."
            : page === "import"
              ? "Source file and OCR stay local."
              : page === "ai"
                ? "Only the text you select and confirm can be sent."
                : page === "account"
                  ? "Local study features work without an account."
                  : ""
        }
        back={goBack}
      />
      <Entrance key={page} fill>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {page === "list" && (
            <>
              <Text style={styles.heading}>Create study material</Text>
              <Text style={styles.intro}>
                Choose a format: quiz, flashcards, notes, summary, or reviewer.
                Quiz formats can be mixed in one quiz.
              </Text>
              <View style={styles.cloudCard}>
                <Text style={styles.cloudHeading}>
                  {session
                    ? "Cloud account connected"
                    : "Local-first study space"}
                </Text>
                <Text style={styles.cloudCopy}>
                  {session
                    ? session.user.email
                    : "Your materials stay on this device until you choose to connect an account. Cloud sync and Gemini are optional."}
                </Text>
                <Text style={styles.cloudFinePrint}>
                  Gemini is restricted to 18+ professional/business learning,
                  with explicit consent for each request.
                </Text>
                {syncError ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {syncError}
                  </Text>
                ) : syncing ? (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={styles.cloudFinePrint}
                  >
                    Syncing your materials…
                  </Text>
                ) : null}
                <Action
                  secondary
                  label={
                    sessionLoading
                      ? "Checking account…"
                      : session
                        ? "Cloud account & AI settings"
                        : "Connect cloud account"
                  }
                  onPress={() => {
                    setError("");
                    setPage("account");
                  }}
                  disabled={sessionLoading || syncing}
                />
              </View>
              {storageError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {storageError}
                </Text>
              ) : null}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={styles.createGrid}>
                {[
                  { label: "+ Quiz", onPress: () => startCreate("quiz") },
                  {
                    label: "+ Cards",
                    onPress: () => startCreate("flashcards"),
                  },
                  {
                    label: "+ Notes",
                    onPress: () => startCreateNote("notes"),
                  },
                  {
                    label: "+ Summary",
                    onPress: () => startCreateNote("summary"),
                  },
                  {
                    label: "+ Reviewer",
                    onPress: () => startCreateNote("reviewer"),
                  },
                  {
                    label: "+ Multiple choice",
                    onPress: () => startCreateQuizShortcut("multiple"),
                  },
                  {
                    label: "+ Identification",
                    onPress: () =>
                      startCreateQuizShortcut("identification"),
                  },
                  {
                    label: "+ True / False",
                    onPress: () => startCreateQuizShortcut("true_false"),
                  },
                ].map(({ label, onPress }) => (
                  <View key={label} style={styles.createGridItem}>
                    <Action
                      label={label}
                      onPress={onPress}
                      disabled={loading || !!storageError || importing || saving}
                    />
                  </View>
                ))}
              </View>
              <Text style={styles.small}>
                Each quiz shortcut starts with that question type. Add more
                questions and change their type in the editor.
              </Text>
              <View style={{ marginTop: 14 }}>
                <Action
                  secondary
                  label={
                    importing
                      ? importProgress || "Reading locally…"
                      : "Import PDF, Office, PNG, or JPG"
                  }
                  onPress={pickDocument}
                  disabled={loading || !!storageError || importing || saving}
                />
              </View>
              <Text style={styles.small}>
                PDF, DOCX, PPTX, PNG, and JPG · up to 10 MB · local text
                extraction; browser image OCR is optional
              </Text>
              <Text style={[styles.heading, { marginTop: 32 }]}>
                Your collection
              </Text>
              <Text style={styles.intro}>
                {loading
                  ? "Loading your materials…"
                  : materials.length
                    ? "Tap an item to study it."
                    : "Nothing here yet. Create your first study material above."}
              </Text>
              {materials.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.title}`}
                  onPress={() => openMaterial(item)}
                  style={styles.material}
                >
                  <View style={styles.materialIcon}>
                    <Text style={styles.iconText}>
                      {item.kind === "quiz"
                        ? "✓"
                        : item.kind === "notes"
                          ? "≡"
                          : "✦"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.materialType}>
                      {getMaterialTypeLabel(item)}
                    </Text>
                    <Text style={styles.materialTitle}>{item.title}</Text>
                  </View>
                  <Text style={styles.arrow}>↗</Text>
                </Pressable>
              ))}
            </>
          )}
          {page === "account" && (
            <>
              {session ? (
                <>
                  <Text style={styles.heading}>Account connected</Text>
                  <Text style={styles.intro}>{session.user.email}</Text>
                  <View style={styles.noticeCard}>
                    <Text style={styles.noticeCardText}>
                      Saved materials sync to this account when the API is
                      online. The server stores your email, a password hash, and
                      the materials you choose to sync. Notes remain local
                      unless you create an account and sync them.
                    </Text>
                  </View>
                  {syncError ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {syncError}
                    </Text>
                  ) : null}
                  <Action
                    label={syncing ? "Syncing…" : "Sync materials now"}
                    onPress={() => syncCloudMaterials(materials, session)}
                    disabled={syncing || loading}
                  />
                  <View style={{ height: 10 }} />
                  <Action secondary label="Sign out" onPress={signOut} />
                  <Text style={styles.small}>
                    Signing out keeps this device's local materials. Cloud
                    copies remain in your account.
                  </Text>
                  <Text style={styles.small}>
                    Gemini quiz generation is restricted to accounts that attest
                    they are 18+ and using the feature for professional or
                    business learning.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.heading}>
                    {accountMode === "register"
                      ? "Create a cloud account"
                      : "Sign in to StudyPrep"}
                  </Text>
                  <Text style={styles.intro}>
                    Local notes, imports, OCR, quizzes, and flashcards remain
                    usable without an account. An account enables MongoDB sync
                    and the optional Gemini quiz workflow.
                  </Text>
                  <View style={styles.accountModeRow}>
                    {[
                      { value: "login", label: "Sign in" },
                      { value: "register", label: "Create account" },
                    ].map((mode) => (
                      <Pressable
                        key={mode.value}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: accountMode === mode.value,
                        }}
                        onPress={() => {
                          setAccountMode(mode.value);
                          setError("");
                        }}
                        style={[
                          styles.accountMode,
                          accountMode === mode.value &&
                            styles.accountModeSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.accountModeText,
                            accountMode === mode.value &&
                              styles.accountModeTextSelected,
                          ]}
                        >
                          {mode.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Field
                    label="Email"
                    value={accountEmail}
                    onChangeText={setAccountEmail}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Field
                    label="Password · at least 12 characters"
                    value={accountPassword}
                    onChangeText={setAccountPassword}
                    placeholder="Enter your password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: cloudSyncConsent }}
                    onPress={() => setCloudSyncConsent((value) => !value)}
                    style={styles.checkboxRow}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        cloudSyncConsent && styles.checkboxSelected,
                      ]}
                    >
                      <Text style={styles.checkboxMark}>
                        {cloudSyncConsent ? "✓" : ""}
                      </Text>
                    </View>
                    <Text style={styles.checkboxText}>
                      I want to sync my saved notes, quizzes, and flashcards to
                      the configured StudyPrep API/MongoDB. I understand those
                      text records are stored on that server; original images
                      and PDFs are never uploaded. I will not sync sensitive or
                      confidential material.
                    </Text>
                  </Pressable>
                  {accountMode === "register" ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: adultProfessionalAttested,
                      }}
                      onPress={() =>
                        setAdultProfessionalAttested((value) => !value)
                      }
                      style={styles.checkboxRow}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          adultProfessionalAttested && styles.checkboxSelected,
                        ]}
                      >
                        <Text style={styles.checkboxMark}>
                          {adultProfessionalAttested ? "✓" : ""}
                        </Text>
                      </View>
                      <Text style={styles.checkboxText}>
                        I attest that I am 18 or older and will use Gemini only
                        for professional or business learning, not as a consumer
                        service or for under-18 users.
                      </Text>
                    </Pressable>
                  ) : null}
                  {error ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {error}
                    </Text>
                  ) : null}
                  <Action
                    label={
                      accountBusy
                        ? "Connecting…"
                        : accountMode === "register"
                          ? "Create account"
                          : "Sign in"
                    }
                    onPress={connectAccount}
                    disabled={accountBusy || !isApiConfigured()}
                  />
                  {!isApiConfigured() ? (
                    <Text style={styles.small}>
                      Account creation requires a running StudyPrep API. This
                      build has no EXPO_PUBLIC_API_URL. For GitHub Pages, deploy
                      the API and MongoDB separately, then add the repository
                      variable EXPO_PUBLIC_API_URL with the API's HTTPS base
                      URL. Local study features still work.
                    </Text>
                  ) : null}
                  <Text style={styles.small}>
                    StudyPrep stores an email and password hash for sign-in. It
                    does not collect date of birth; account creation relies on
                    your truthful adult/professional attestation. This classroom
                    implementation does not include email verification or
                    account recovery.
                  </Text>
                  <Text
                    accessibilityRole="link"
                    onPress={() =>
                      Linking.openURL("https://ai.google.dev/gemini-api/terms")
                    }
                    style={styles.termsLink}
                  >
                    Review Google's current Gemini API terms
                  </Text>
                </>
              )}
            </>
          )}
          {page === "import" && importedDocument && (
            <DocumentImportPreview
              documentFile={importedDocument}
              onTextChange={updateImportedText}
              onRefreshDrafts={refreshImportedDrafts}
              onRunOcr={Platform.OS === "web" ? runImportedImageOcr : undefined}
              ocrRunning={importing}
              ocrProgress={importProgress}
              onCreateNotes={() => startImportedCreate("notes")}
              onCreateFlashcards={() => startImportedCreate("flashcards")}
              onCreateQuiz={() => startImportedCreate("quiz")}
              selectedTypes={importSelection}
              onToggleMaterialType={toggleImportMaterialType}
              onCreateSelectedMaterials={createSelectedImportedMaterials}
              saving={saving}
              error={error}
            />
          )}
          {page === "ai" && (
            <>
              <Text style={styles.heading}>Select a passage for your quiz</Text>
              <Text style={styles.intro}>
                Highlight a passage in the text, then confirm exactly what you
                want to send. Editing this selector does not change your saved
                note.
              </Text>
              <View style={styles.noticeCard}>
                <Text style={styles.noticeCardText}>
                  Gemini is available only for an attested 18+
                  professional/business account. The free tier may use prompts
                  and responses to improve Google products and human reviewers
                  may process them. Do not send personal, confidential, or
                  sensitive information. StudyPrep sends no image or PDF, and
                  the API rejects attachment fields.
                </Text>
              </View>
              {!session?.user?.adultProfessionalAttested ? (
                <View style={{ marginBottom: 16 }}>
                  <Text style={styles.small}>
                    Sign in with an eligible account to continue. Local/manual
                    study tools remain available without Gemini.
                  </Text>
                  <Action
                    secondary
                    label="Open cloud account settings"
                    onPress={() => setPage("account")}
                  />
                </View>
              ) : null}
              <Text style={styles.label}>SOURCE NOTE · SELECT TEXT ONLY</Text>
              <TextInput
                accessibilityLabel="Select text from the saved note"
                multiline
                maxLength={100_000}
                onChangeText={updateSelectionDraft}
                onSelectionChange={captureSelection}
                scrollEnabled
                selectTextOnFocus={false}
                textAlignVertical="top"
                value={selectionDraftText}
                style={styles.selectionInput}
              />
              <Text style={styles.small}>
                Highlight at least 80 characters. Only the highlighted passage
                you confirm below is sent to Gemini.
              </Text>
              {selectionCandidate ? (
                <View style={styles.selectionCard}>
                  <Text style={styles.label}>
                    CURRENT SELECTION ·{" "}
                    {selectionCandidate.trim().length.toLocaleString()}{" "}
                    CHARACTERS
                  </Text>
                  <Text selectable style={styles.selectionText}>
                    {selectionCandidate}
                  </Text>
                  <View style={{ height: 10 }} />
                  <Action
                    label={`Confirm only this selection · ${selectionCandidate.trim().length.toLocaleString()} chars`}
                    onPress={() => {
                      setConfirmedSelectedText(selectionCandidate);
                      setAiConsent(false);
                      setError("");
                    }}
                    disabled={aiGenerating}
                  />
                </View>
              ) : null}
              {confirmedSelectedText ? (
                <View style={styles.noticeCard}>
                  <Text style={styles.label}>TEXT TO BE SENT</Text>
                  <Text selectable style={styles.selectionText}>
                    {confirmedSelectedText}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setConfirmedSelectedText("");
                      setAiConsent(false);
                    }}
                    style={styles.clearSelection}
                  >
                    <Text style={styles.termsLink}>Clear confirmed text</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: aiConsent }}
                    onPress={() => setAiConsent((value) => !value)}
                    style={styles.checkboxRow}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        aiConsent && styles.checkboxSelected,
                      ]}
                    >
                      <Text style={styles.checkboxMark}>
                        {aiConsent ? "✓" : ""}
                      </Text>
                    </View>
                    <Text style={styles.checkboxText}>
                      I confirm this is only my selected text, I am 18+ and
                      using Gemini for professional/business learning, and I
                      explicitly consent to send this text to Google's free
                      Gemini API for this request. I understand free-tier data
                      may be used to improve Google products and reviewed by
                      humans. I have removed any personal, confidential, or
                      sensitive information.
                    </Text>
                  </Pressable>
                  <Text
                    accessibilityRole="link"
                    onPress={() =>
                      Linking.openURL("https://ai.google.dev/gemini-api/terms")
                    }
                    style={styles.termsLink}
                  >
                    Read Google's Gemini API terms
                  </Text>
                </View>
              ) : null}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Action
                label={
                  aiGenerating
                    ? "Generating quiz…"
                    : "Generate 5-question AI quiz"
                }
                onPress={generateSelectedTextQuiz}
                disabled={
                  aiGenerating ||
                  !session?.user?.adultProfessionalAttested ||
                  !isApiConfigured() ||
                  !aiConsent ||
                  confirmedSelectedText.trim().length < 80
                }
              />
              <Text style={styles.small}>
                Generated questions are suggestions. They appear in the editor
                for review and correction; nothing is saved until you press Save
                material. If Gemini is unavailable, use local OCR, transparent
                cloze drafts, or the manual editor.
              </Text>
            </>
          )}
          {page === "rename" && (
            <>
              <Text style={styles.heading}>Update this material</Text>
              <Text style={styles.intro}>
                This edit is saved on this device and queued for your account
                when cloud sync is enabled.
              </Text>
              <Field
                label="Title"
                value={titleDraft}
                onChangeText={setTitleDraft}
                placeholder="Material title"
              />
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Action
                label={saving ? "Saving…" : "Save title update"}
                onPress={saveTitleUpdate}
                disabled={saving}
              />
            </>
          )}
          {page === "create" && (
            <>
              {aiGenerated ? (
                <View style={styles.noticeCard}>
                  <Text style={styles.noticeCardText}>
                    AI-generated draft. Check each question, correct answer, and
                    explanation against your source before saving or studying.
                  </Text>
                </View>
              ) : null}
              <Field
                label="Title"
                value={materialTitle}
                onChangeText={setMaterialTitle}
                placeholder="Give it a name"
              />
              {materialKind === "notes" && (
                <Field
                  label={
                    noteType === "summary"
                      ? "Summary"
                      : noteType === "reviewer"
                        ? "Reviewer"
                        : "Notes / reviewer"
                  }
                  value={noteContent}
                  onChangeText={setNoteContent}
                  multiline
                  placeholder={
                    noteType === "summary"
                      ? "Write a concise overview of the topic"
                      : noteType === "reviewer"
                        ? "Add key points, terms, and recall cues"
                        : "Write your study notes here"
                  }
                />
              )}
              {materialKind === "flashcards" && (
                <>
                  {flashcards.map((card, cardIndex) => (
                    <View key={cardIndex} style={styles.editorCard}>
                      <Text style={styles.cardHeading}>
                        FLASHCARD {cardIndex + 1}
                      </Text>
                      <Field
                        label={`Card ${cardIndex + 1} front`}
                        value={card.front}
                        onChangeText={(value) =>
                          updateCard(cardIndex, "front", value)
                        }
                        multiline
                        placeholder="Question or term"
                      />
                      <Field
                        label={`Card ${cardIndex + 1} back`}
                        value={card.back}
                        onChangeText={(value) =>
                          updateCard(cardIndex, "back", value)
                        }
                        multiline
                        placeholder="Answer or definition"
                      />
                      {flashcards.length > 1 && (
                        <Action
                          secondary
                          label="Remove card"
                          onPress={() =>
                            setFlashcards(
                              flashcards.filter(
                                (_, currentIndex) => currentIndex !== cardIndex,
                              ),
                            )
                          }
                        />
                      )}
                    </View>
                  ))}
                  <Action
                    secondary
                    label="+ Add another card"
                    onPress={() => setFlashcards([...flashcards, emptyCard()])}
                  />
                </>
              )}
              {materialKind === "quiz" && (
                <>
                  {quizQuestions.map((question, questionIndex) => (
                    <View key={questionIndex} style={styles.editorCard}>
                      <Text style={styles.cardHeading}>
                        QUESTION {questionIndex + 1}
                      </Text>
                      <Text style={styles.label}>Question type</Text>
                      <View style={styles.typeRow}>
                        {[
                          { value: "multiple", label: "Multiple choice" },
                          { value: "identification", label: "Identification" },
                          { value: "true_false", label: "True or false" },
                        ].map(({ value, label }) => (
                          <Pressable
                            key={value}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: question.type === value,
                            }}
                            onPress={() =>
                              updateQuestion(questionIndex, "type", value)
                            }
                            style={[
                              styles.chip,
                              question.type === value && styles.chipSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                question.type === value &&
                                  styles.chipTextSelected,
                              ]}
                            >
                              {label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <Field
                        label={`Question ${questionIndex + 1}`}
                        value={question.prompt}
                        onChangeText={(value) =>
                          updateQuestion(questionIndex, "prompt", value)
                        }
                        multiline
                        placeholder="Write your question"
                      />
                      {question.type === "identification" ? (
                        <Field
                          label={`Question ${questionIndex + 1} correct answer`}
                          value={question.answer}
                          onChangeText={(value) =>
                            updateQuestion(questionIndex, "answer", value)
                          }
                          placeholder="Expected answer"
                        />
                      ) : (
                        <>
                          <Text style={styles.label}>
                            Options · tap the correct answer
                          </Text>
                          {question.options.map((option, optionIndex) => (
                            <View key={optionIndex} style={styles.optionEdit}>
                              <Pressable
                                accessibilityRole="radio"
                                accessibilityLabel={`Mark option ${String.fromCharCode(65 + optionIndex)} correct`}
                                accessibilityState={{
                                  checked:
                                    question.correctIndex === optionIndex,
                                }}
                                onPress={() =>
                                  updateQuestion(
                                    questionIndex,
                                    "correctIndex",
                                    optionIndex,
                                  )
                                }
                                style={[
                                  styles.radio,
                                  question.correctIndex === optionIndex &&
                                    styles.radioSelected,
                                ]}
                              >
                                <Text style={styles.radioText}>
                                  {question.correctIndex === optionIndex
                                    ? "✓"
                                    : ""}
                                </Text>
                              </Pressable>
                              {question.type === "true_false" ? (
                                <Text style={[styles.answerText, { flex: 1 }]}>
                                  {option}
                                </Text>
                              ) : (
                                <TextInput
                                  accessibilityLabel={`Question ${questionIndex + 1} option ${String.fromCharCode(65 + optionIndex)}`}
                                  value={option}
                                  onChangeText={(value) =>
                                    updateOption(
                                      questionIndex,
                                      optionIndex,
                                      value,
                                    )
                                  }
                                  placeholder={`Option ${String.fromCharCode(65 + optionIndex)}`}
                                  placeholderTextColor="#80758e"
                                  style={[styles.input, { flex: 1 }]}
                                />
                              )}
                            </View>
                          ))}
                        </>
                      )}
                      <Field
                        label={`Question ${questionIndex + 1} explanation (optional)`}
                        value={question.explanation || ""}
                        onChangeText={(value) =>
                          updateQuestion(questionIndex, "explanation", value)
                        }
                        multiline
                        placeholder="Explain why the answer is correct"
                      />
                      {quizQuestions.length > 1 && (
                        <Action
                          secondary
                          label="Remove question"
                          onPress={() =>
                            setQuizQuestions(
                              quizQuestions.filter(
                                (_, currentIndex) =>
                                  currentIndex !== questionIndex,
                              ),
                            )
                          }
                        />
                      )}
                    </View>
                  ))}
                  <Action
                    secondary
                    label="+ Add another question"
                    onPress={() =>
                      setQuizQuestions([...quizQuestions, emptyQuestion()])
                    }
                  />
                </>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={{ marginTop: 20 }}>
                <Action
                  label={saving ? "Saving…" : "Save material"}
                  onPress={save}
                  disabled={saving}
                />
              </View>
              <Text style={styles.small}>
                {session
                  ? "Saved on this device and synced to your account when the API is online. If offline, local changes queue for the next sync."
                  : "Saved locally on this device. Connect an account only if you want cloud sync."}
              </Text>
            </>
          )}
          {page === "detail" && selectedMaterial && (
            <>
              <Text style={styles.eyebrow}>
                {getMaterialTypeLabel(selectedMaterial)}
              </Text>
              <View style={{ marginBottom: 14 }}>
                <Action
                  secondary
                  label="Edit material title"
                  onPress={openRename}
                  disabled={saving}
                />
              </View>
              {selectedMaterial.kind === "notes" ? (
                <>
                  <View style={styles.reading}>
                    <Text selectable style={styles.readingText}>
                      {selectedMaterial.notes}
                    </Text>
                  </View>
                  <View style={{ marginTop: 14 }}>
                    <Action
                      label="Generate AI quiz from selected text"
                      onPress={openAiQuiz}
                      disabled={saving || aiGenerating}
                    />
                  </View>
                  <Text style={styles.small}>
                    You must highlight and confirm a passage on the next screen.
                    The entire note is never sent automatically.
                  </Text>
                </>
              ) : selectedMaterial.kind === "flashcards" ? (
                <>
                  <Text style={styles.intro}>
                    Card {studyIndex + 1} of {selectedMaterial.cards.length} ·
                    tap to flip
                  </Text>
                  <FlipCard
                    key={`${selectedMaterial.id}-${studyIndex}`}
                    flipped={flipped}
                    onFlip={() => setFlipped((value) => !value)}
                    front={selectedMaterial.cards[studyIndex].front}
                    back={selectedMaterial.cards[studyIndex].back}
                    frontLabel="FRONT"
                    backLabel="BACK"
                    cardStyle={styles.flashcard}
                    labelStyle={styles.flashLabel}
                    textStyle={styles.flashText}
                  />
                  <View style={styles.navRow}>
                    <Action
                      secondary
                      label="← Previous"
                      disabled={studyIndex === 0}
                      onPress={() => {
                        setStudyIndex(studyIndex - 1);
                        setFlipped(false);
                      }}
                    />
                    <Action
                      secondary
                      label="Next →"
                      disabled={
                        studyIndex === selectedMaterial.cards.length - 1
                      }
                      onPress={() => {
                        setStudyIndex(studyIndex + 1);
                        setFlipped(false);
                      }}
                    />
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.intro}>
                    Question {studyIndex + 1} of{" "}
                    {selectedMaterial.questions.length} ·{" "}
                    {currentQuestion.type === "multiple"
                      ? "Multiple choice"
                      : currentQuestion.type === "true_false"
                        ? "True or false"
                        : "Identification"}
                  </Text>
                  <Text style={styles.question}>{currentQuestion.prompt}</Text>
                  {currentQuestion.type !== "identification" ? (
                    currentQuestion.options.map((option, optionIndex) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: answerResponse === optionIndex,
                          disabled: answerChecked,
                        }}
                        disabled={answerChecked}
                        onPress={() => setAnswerResponse(optionIndex)}
                        key={optionIndex}
                        style={[
                          styles.answer,
                          answerResponse === optionIndex &&
                            styles.answerSelected,
                        ]}
                      >
                        <Text style={styles.answerText}>
                          {currentQuestion.type === "true_false"
                            ? option
                            : `${String.fromCharCode(65 + optionIndex)}. ${option}`}
                        </Text>
                      </Pressable>
                    ))
                  ) : (
                    <Field
                      label="Your answer"
                      value={
                        typeof answerResponse === "string" ? answerResponse : ""
                      }
                      onChangeText={(value) => {
                        if (!answerChecked) setAnswerResponse(value);
                      }}
                      placeholder="Type your answer"
                    />
                  )}
                  {answerChecked ? (
                    <>
                      <Entrance>
                        <Text
                          accessibilityLiveRegion="polite"
                          style={styles.feedback}
                        >
                          {answerResults[answerResults.length - 1]
                            ? "✓ Correct!"
                            : `Not quite. Correct answer: ${getCorrectAnswer(currentQuestion)}`}
                        </Text>
                      </Entrance>
                      {currentQuestion.explanation ? (
                        <Text style={styles.answerExplanation}>
                          {currentQuestion.explanation}
                        </Text>
                      ) : null}
                      <Action
                        label={
                          studyIndex + 1 === selectedMaterial.questions.length
                            ? "See results"
                            : "Next question →"
                        }
                        onPress={nextQuestion}
                      />
                    </>
                  ) : (
                    <Action label="Check answer" onPress={checkAnswer} />
                  )}
                </>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={styles.deleteArea}>
                {pendingDelete ? (
                  <>
                    <Text style={styles.intro}>
                      Delete this material permanently?
                    </Text>
                    <View style={styles.navRow}>
                      <Action
                        secondary
                        label="Cancel"
                        onPress={() => setPendingDelete(false)}
                      />
                      <Action
                        secondary
                        label="Yes, delete"
                        disabled={saving}
                        onPress={removeMaterial}
                      />
                    </View>
                  </>
                ) : (
                  <Action
                    secondary
                    label="Delete material"
                    onPress={() => setPendingDelete(true)}
                    disabled={!!storageError}
                  />
                )}
              </View>
            </>
          )}
          {page === "result" && selectedMaterial && (
            <>
              <Text style={styles.eyebrow}>QUIZ COMPLETE</Text>
              <Text style={styles.heading}>Nice work!</Text>
              <View style={styles.score}>
                <Text style={styles.scoreValue}>
                  {answerResults.filter(Boolean).length} /{" "}
                  {answerResults.length}
                </Text>
                <Text style={styles.scoreCaption}>correct answers</Text>
              </View>
              <Action
                label="Try again"
                onPress={() => openMaterial(selectedMaterial)}
              />
              <View style={{ height: 10 }} />
              <Action
                secondary
                label="Back to collection"
                onPress={() => setPage("list")}
              />
              <Text style={styles.small}>Results are not saved.</Text>
            </>
          )}
        </ScrollView>
      </Entrance>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  header: {
    backgroundColor: "#5935c7",
    paddingHorizontal: 25,
    paddingTop: 24,
    paddingBottom: 28,
    borderBottomRightRadius: 36,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 15,
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#7549e7",
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: 30, lineHeight: 34, color: "#fff" },
  headerCopy: { flex: 1 },
  headerTitle: {
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    color: "#fff",
    marginTop: 6,
  },
  headerSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: "#e2d7ff",
    marginTop: 6,
  },
  body: { padding: 25, paddingBottom: 45 },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.3,
    fontWeight: "800",
    color: "#7e6c9a",
    marginBottom: 8,
  },
  heading: { fontSize: 23, fontWeight: "800", color: "#26163e" },
  intro: {
    fontSize: 14,
    lineHeight: 21,
    color: "#756981",
    marginTop: 8,
    marginBottom: 20,
  },
  cloudCard: {
    borderWidth: 1,
    borderColor: "#e8e0f2",
    borderRadius: 16,
    backgroundColor: "#faf8fd",
    padding: 16,
    marginBottom: 22,
    gap: 9,
  },
  cloudHeading: { fontSize: 15, fontWeight: "800", color: "#2d1c45" },
  cloudCopy: { fontSize: 13, lineHeight: 19, color: "#5e526c" },
  cloudFinePrint: { fontSize: 11, lineHeight: 16, color: "#6d5a83" },
  noticeCard: {
    backgroundColor: "#f4effb",
    borderRadius: 14,
    padding: 15,
    marginBottom: 16,
  },
  noticeCardText: { fontSize: 13, lineHeight: 20, color: "#493765" },
  accountModeRow: { flexDirection: "row", gap: 9, marginBottom: 18 },
  accountMode: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d9cde8",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  accountModeSelected: { backgroundColor: "#5921db", borderColor: "#5921db" },
  accountModeText: { fontSize: 13, fontWeight: "700", color: "#513b6b" },
  accountModeTextSelected: { color: "#fff" },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 12,
    marginBottom: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: "#9a84b8",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  checkboxSelected: { backgroundColor: "#5921db", borderColor: "#5921db" },
  checkboxMark: {
    color: "#fff",
    fontSize: 15,
    lineHeight: 18,
    fontWeight: "800",
  },
  checkboxText: { flex: 1, fontSize: 13, lineHeight: 19, color: "#4e405d" },
  termsLink: {
    color: "#5523bf",
    fontSize: 13,
    fontWeight: "700",
    textDecorationLine: "underline",
    marginTop: 12,
  },
  selectionInput: {
    borderWidth: 1,
    borderColor: "#d8cce7",
    borderRadius: 14,
    backgroundColor: "#fff",
    color: "#291a40",
    fontSize: 15,
    lineHeight: 23,
    minHeight: 230,
    maxHeight: 430,
    paddingHorizontal: 15,
    paddingVertical: 13,
    textAlignVertical: "top",
  },
  selectionCard: {
    marginTop: 14,
    padding: 15,
    borderRadius: 14,
    backgroundColor: "#faf8fd",
    borderWidth: 1,
    borderColor: "#e8e0f2",
  },
  selectionText: { fontSize: 14, lineHeight: 21, color: "#3d2b54" },
  clearSelection: { alignSelf: "flex-start" },
  answerExplanation: {
    fontSize: 13,
    lineHeight: 19,
    color: "#5d4b72",
    marginTop: -6,
    marginBottom: 14,
  },
  createGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  createGridItem: { width: "48%", marginBottom: 8 },
  button: {
    minHeight: 50,
    backgroundColor: "#5921db",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  buttonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },
  secondary: { backgroundColor: "#f1eafb" },
  secondaryText: { color: "#5523bf" },
  material: {
    backgroundColor: "#faf9fc",
    borderWidth: 1,
    borderColor: "#eee8f6",
    borderRadius: 16,
    marginBottom: 10,
    padding: 14,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  materialIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: "#eee5fd",
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { fontSize: 21, color: "#5a24d4" },
  materialType: {
    fontSize: 9,
    letterSpacing: 1,
    fontWeight: "800",
    color: "#806da0",
  },
  materialTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#291a40",
    marginTop: 4,
  },
  arrow: { fontSize: 19, color: "#846ba8" },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "700", color: "#3c2a53", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#d8cce7",
    borderRadius: 12,
    backgroundColor: "#fff",
    color: "#291a40",
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  multiline: { minHeight: 85, textAlignVertical: "top" },
  editorCard: {
    backgroundColor: "#f8f5fd",
    borderRadius: 17,
    padding: 16,
    marginBottom: 15,
  },
  cardHeading: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#7044bb",
    marginBottom: 16,
  },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    borderWidth: 1,
    borderColor: "#d7cae9",
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: "#5b24d8", borderColor: "#5b24d8" },
  chipText: { fontSize: 12, fontWeight: "700", color: "#513b6b" },
  chipTextSelected: { color: "#fff" },
  optionEdit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  radio: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderColor: "#9e88bc",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: "#5921db", backgroundColor: "#5921db" },
  radioText: { color: "#fff", fontWeight: "800" },
  error: { color: "#a32242", fontSize: 13, lineHeight: 19, marginVertical: 12 },
  small: { color: "#766a83", fontSize: 12, lineHeight: 18, marginTop: 16 },
  reading: { backgroundColor: "#f3edfd", borderRadius: 18, padding: 22 },
  readingText: { fontSize: 16, lineHeight: 25, color: "#3b2a52" },
  flashcard: {
    backgroundColor: "#672be0",
    borderRadius: 20,
    padding: 23,
    minHeight: 230,
    justifyContent: "space-between",
  },
  flashLabel: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: "800",
    color: "#e1d3ff",
  },
  flashText: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: "700",
    color: "#fff",
    marginVertical: 20,
  },
  navRow: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    marginTop: 15,
  },
  question: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "700",
    color: "#30203f",
    marginBottom: 20,
  },
  answer: {
    borderWidth: 1,
    borderColor: "#ded4eb",
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  answerSelected: { borderColor: "#5b24d8", backgroundColor: "#f2ebff" },
  answerText: { color: "#342247", fontSize: 15 },
  feedback: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    color: "#5424b7",
    marginVertical: 15,
  },
  deleteArea: { marginTop: 35 },
  score: {
    backgroundColor: "#f1e9fd",
    borderRadius: 20,
    padding: 25,
    alignItems: "center",
    marginVertical: 25,
  },
  scoreValue: { fontSize: 40, fontWeight: "800", color: "#5921db" },
  scoreCaption: { color: "#705b8e", marginTop: 5 },
});
