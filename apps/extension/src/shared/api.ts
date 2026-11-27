import { extensionContextError, isExtensionContextValid } from "./extensionContext";

const DEFAULT_API = "http://127.0.0.1:8000/api";

/** Admin-controlled policy (source of truth for quiz timers). */
export type LearningPolicy = {
  interactive_enabled: boolean;
  quiz_interval_seconds: number;
  retry_interval_seconds: number;
  auto_pause: boolean;
  difficulty: string;
  allow_skip: boolean;
};

export const defaultPolicy: LearningPolicy = {
  interactive_enabled: true,
  quiz_interval_seconds: 300,
  retry_interval_seconds: 180,
  auto_pause: true,
  difficulty: "medium",
  allow_skip: true,
};

export class ExtensionContextInvalidatedError extends Error {
  constructor(message = "Extension was reloaded — refresh this tab.") {
    super(message);
    this.name = "ExtensionContextInvalidatedError";
  }
}

function assertContext() {
  if (!isExtensionContextValid()) {
    throw new ExtensionContextInvalidatedError();
  }
}

export async function getStoredAuth() {
  assertContext();
  try {
    const data = await chrome.storage.local.get(["token", "user", "apiBase", "policy"]);
    return {
      token: (data.token as string) || null,
      user: data.user || null,
      apiBase: (data.apiBase as string) || DEFAULT_API,
      policy: { ...defaultPolicy, ...(data.policy || {}) } as LearningPolicy,
    };
  } catch (err) {
    if (extensionContextError(err) || !isExtensionContextValid()) {
      throw new ExtensionContextInvalidatedError();
    }
    throw err;
  }
}

export async function setStoredAuth(token: string, user: unknown) {
  assertContext();
  await chrome.storage.local.set({ token, user });
}

export async function clearStoredAuth() {
  assertContext();
  await chrome.storage.local.remove(["token", "user"]);
}

export async function savePolicy(policy: LearningPolicy) {
  if (!isExtensionContextValid()) return;
  try {
    await chrome.storage.local.set({ policy });
  } catch (err) {
    if (extensionContextError(err)) return;
    throw err;
  }
}

/**
 * All API calls go through the background worker.
 * Content scripts on YouTube cannot fetch localhost directly (browser blocks it).
 */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  assertContext();
  const method = (options.method || "GET").toUpperCase();
  const body = typeof options.body === "string" ? options.body : options.body ? String(options.body) : undefined;

  let response: any;
  try {
    response = await chrome.runtime.sendMessage({
      type: "API_FETCH",
      path,
      method,
      body,
    });
  } catch (err) {
    if (extensionContextError(err) || !isExtensionContextValid()) {
      throw new ExtensionContextInvalidatedError();
    }
    throw err;
  }

  if (!response) {
    throw new Error("Extension background did not respond. Reload the extension, then refresh this tab.");
  }
  if (!response.ok) {
    throw new Error(response.error || "Request failed");
  }
  return response.data as T;
}

export const extApi = {
  login: (email: string, password: string) =>
    request<{ access_token: string; user: any }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  learningPolicy: () => request<LearningPolicy>("/admin/learning-policy"),
  processVideo: (payload: any) =>
    request<any>("/videos/process", { method: "POST", body: JSON.stringify(payload) }),
  getByPlatform: (platformVideoId: string) =>
    request<any>(`/videos/by-platform/${platformVideoId}`),
  startSession: (video_id: number) =>
    request<{ session_id: number }>("/learning/sessions/start", {
      method: "POST",
      body: JSON.stringify({ video_id }),
    }),
  updateSession: (sessionId: number, payload: any) =>
    request<any>(`/learning/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  submitAnswer: (payload: any) =>
    request<any>("/learning/answers", { method: "POST", body: JSON.stringify(payload) }),
  profile: () => request<any>("/learning/profile/me"),
};
