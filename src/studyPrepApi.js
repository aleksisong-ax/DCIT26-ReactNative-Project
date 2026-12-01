import AsyncStorage from "@react-native-async-storage/async-storage";

export const SESSION_STORAGE_KEY = "@studyprep/session-v1";
const CLOUD_QUEUE_PREFIX = "@studyprep/cloud-ops-v1:";
// Expo statically inlines EXPO_PUBLIC_* only for direct property access.
const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL
  ? process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, "")
  : "";

export class StudyPrepApiError extends Error {
  constructor(code, message, status = 0, details = null) {
    super(message);
    this.name = "StudyPrepApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const isApiConfigured = () => Boolean(configuredBaseUrl);

export async function apiRequest(path, { method = "GET", token, body } = {}) {
  if (!configuredBaseUrl) {
    throw new StudyPrepApiError(
      "API_NOT_CONFIGURED",
      "Cloud features are not configured. Set EXPO_PUBLIC_API_URL to your StudyPrep API; local study features still work.",
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let response;
  try {
    response = await fetch(`${configuredBaseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new StudyPrepApiError(
      error?.name === "AbortError" ? "API_TIMEOUT" : "API_UNREACHABLE",
      error?.name === "AbortError"
        ? "The StudyPrep server took too long to respond. Your local materials are still available."
        : "Cannot reach the StudyPrep server. Check Docker, your network, and EXPO_PUBLIC_API_URL; local materials are still available.",
    );
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // A non-JSON or empty response is reported below without exposing server internals.
  }
  if (!response.ok) {
    const detail = payload?.error;
    const retryAfterSeconds = Number.parseInt(
      response.headers.get("Retry-After") || "",
      10,
    );
    const fallbackMessage =
      response.status === 429
        ? Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? `Too many requests. Please wait about ${retryAfterSeconds} seconds, then try again.`
          : "Too many requests. Please wait before trying again."
        : `StudyPrep API returned ${response.status}. Try again later.`;
    throw new StudyPrepApiError(
      typeof detail?.code === "string"
        ? detail.code
        : response.status === 429
          ? "RATE_LIMITED"
          : "API_ERROR",
      typeof detail?.message === "string" ? detail.message : fallbackMessage,
      response.status,
      Array.isArray(detail?.details) ? detail.details : null,
    );
  }
  return payload;
}

export async function loadStoredSession() {
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (
      typeof session?.token !== "string" ||
      typeof session?.user?.id !== "string" ||
      typeof session?.user?.email !== "string"
    ) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function saveStoredSession(session) {
  await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function clearStoredSession() {
  await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
}

function getQueueKey(userId) {
  return `${CLOUD_QUEUE_PREFIX}${userId}`;
}

export async function loadCloudQueue(userId) {
  try {
    const raw = await AsyncStorage.getItem(getQueueKey(userId));
    const queue = raw ? JSON.parse(raw) : [];
    return Array.isArray(queue) ? queue : [];
  } catch {
    return [];
  }
}

export async function enqueueCloudOperations(userId, operations) {
  if (!userId || !Array.isArray(operations) || operations.length === 0) return;
  const queue = await loadCloudQueue(userId);
  await AsyncStorage.setItem(
    getQueueKey(userId),
    JSON.stringify([...queue, ...operations]),
  );
}

export async function clearCloudQueue(userId) {
  await AsyncStorage.removeItem(getQueueKey(userId));
}

export async function applyCloudOperation(token, operation) {
  if (operation?.type === "delete" && typeof operation.id === "string") {
    return apiRequest(`/api/materials/${encodeURIComponent(operation.id)}`, {
      method: "DELETE",
      token,
    });
  }
  if (operation?.type === "put" && operation.material?.id) {
    const { updatedAt: _updatedAt, ...material } = operation.material;
    return apiRequest(`/api/materials/${encodeURIComponent(material.id)}`, {
      method: "PUT",
      token,
      body: material,
    });
  }
  throw new StudyPrepApiError(
    "INVALID_CLOUD_OPERATION",
    "A local sync operation could not be read. Your on-device materials are unchanged.",
  );
}

export async function syncMaterialCollection(token, localMaterials, userId) {
  const queued = await loadCloudQueue(userId);
  for (const operation of queued) {
    await applyCloudOperation(token, operation);
  }
  if (queued.length) await clearCloudQueue(userId);

  const remoteBefore = await apiRequest("/api/materials", { token });
  const remoteIds = new Set(
    Array.isArray(remoteBefore) ? remoteBefore.map((item) => item.id) : [],
  );
  // First sign-in is a local-first merge: send only device records not already in this account.
  for (const material of localMaterials) {
    if (!remoteIds.has(material.id)) {
      const { updatedAt: _updatedAt, ...materialBody } = material;
      await apiRequest(`/api/materials/${encodeURIComponent(material.id)}`, {
        method: "PUT",
        token,
        body: materialBody,
      });
    }
  }

  const remoteAfter = await apiRequest("/api/materials", { token });
  const merged = new Map();
  for (const material of Array.isArray(remoteAfter) ? remoteAfter : []) {
    if (material?.id) merged.set(material.id, material);
  }
  // Cloud version wins for matching IDs; device-only materials remain available and are uploaded above.
  for (const material of localMaterials) {
    if (material?.id && !merged.has(material.id))
      merged.set(material.id, material);
  }
  return [...merged.values()];
}
