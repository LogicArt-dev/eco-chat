import { APP_CONFIG, DEFAULT_APP_ID } from "../appConfig";
import {
  CHATS_INDEX_KEY,
  CHAT_SESSION_PREFIX,
  GATEWAY_URL,
  MAX_CONTEXT_MESSAGES,
  MAX_STORED_MESSAGES,
  MODE_STORAGE_KEY,
  REQUEST_TIMEOUT_MS,
  THEME_STORAGE_KEY,
} from "../config";
import type { Lang } from "../i18n";

export type Theme = "dark" | "light";
export type BrandMode = "logic" | "art";
export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
}

export interface ChatSessionMeta {
  id: string;
  appId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface GatewayErrorDetail {
  provider: string;
  httpStatus: number;
  message: string;
}

export interface ChatErrorState {
  message: string;
  details?: GatewayErrorDetail[];
}

export interface GatewaySuccessResponse {
  reply: string;
  provider: string;
  model: string;
  latencyMs: number;
}

export interface GatewayRequestBody {
  appId: string;
  messages: Array<{ role: ChatRole; content: string }>;
  systemPrompt: string;
}

export interface ParsedUrlParams {
  appStatus: "defaulted" | "valid" | "unknown";
  requestedAppId: string | null;
  appId: string;
  theme: Theme | null;
  lang: Lang;
}

export function isKnownAppId(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(APP_CONFIG, value);
}

export function resolveAppId(appId: string | null | undefined): string {
  const trimmed = (appId ?? "").trim();
  if (trimmed && isKnownAppId(trimmed)) {
    return trimmed;
  }
  return DEFAULT_APP_ID;
}

export function parseUrlParams(search: string): ParsedUrlParams {
  const params = new URLSearchParams(search);
  const rawApp = params.get("app");
  const trimmedApp = rawApp ? rawApp.trim() : "";

  let appStatus: ParsedUrlParams["appStatus"];
  let requestedAppId: string | null = null;
  let appId = DEFAULT_APP_ID;

  if (!trimmedApp) {
    appStatus = "defaulted";
    appId = DEFAULT_APP_ID;
  } else if (isKnownAppId(trimmedApp)) {
    appStatus = "valid";
    requestedAppId = trimmedApp;
    appId = trimmedApp;
  } else {
    appStatus = "unknown";
    requestedAppId = trimmedApp;
    appId = DEFAULT_APP_ID;
  }

  const rawTheme = (params.get("theme") ?? "").trim().toLowerCase();
  const theme: Theme | null =
    rawTheme === "light" ? "light" : rawTheme === "dark" ? "dark" : null;

  const rawLang = (params.get("lang") ?? "").trim().toLowerCase();
  const lang: Lang = rawLang === "en" ? "en" : "ar";

  return {
    appStatus,
    requestedAppId,
    appId,
    theme,
    lang,
  };
}

export function getSessionStorageKey(sessionId: string): string {
  return `${CHAT_SESSION_PREFIX}${sessionId}`;
}

export function trimMessages<T>(messages: readonly T[], max = MAX_STORED_MESSAGES): T[] {
  if (max <= 0) return [];
  if (messages.length <= max) return messages.slice();
  return messages.slice(messages.length - max);
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function deriveChatTitle(text: string, fallback = "محادثة جديدة"): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > 38 ? `${cleaned.slice(0, 38)}…` : cleaned;
}

export function createSessionMeta(
  appId: string,
  title: string,
  now = Date.now(),
  id = createId()
): ChatSessionMeta {
  return {
    id,
    appId: resolveAppId(appId),
    title: title.trim() || "محادثة جديدة",
    createdAt: now,
    updatedAt: now,
  };
}

export function parseSessionsIndex(raw: string | null): ChatSessionMeta[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ChatSessionMeta[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id !== "string" || !r.id) continue;
      valid.push({
        id: r.id,
        appId: resolveAppId(typeof r.appId === "string" ? r.appId : DEFAULT_APP_ID),
        title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : "محادثة جديدة",
        createdAt: typeof r.createdAt === "number" && Number.isFinite(r.createdAt) ? r.createdAt : 0,
        updatedAt: typeof r.updatedAt === "number" && Number.isFinite(r.updatedAt) ? r.updatedAt : 0,
      });
    }
    return valid.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function filterSessions(
  sessions: readonly ChatSessionMeta[],
  query: string
): ChatSessionMeta[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return sessions.slice();
  return sessions.filter((s) => s.title.toLowerCase().includes(needle));
}

export function parseStoredMessages(raw: string | null): ChatMessage[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ChatMessage[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const role = record.role;
      const content = record.content;
      if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
        continue;
      }
      const message: ChatMessage = {
        id: typeof record.id === "string" && record.id ? record.id : createId(),
        role,
        content,
      };
      if (typeof record.provider === "string") message.provider = record.provider;
      if (typeof record.model === "string") message.model = record.model;
      if (typeof record.latencyMs === "number" && Number.isFinite(record.latencyMs)) {
        message.latencyMs = record.latencyMs;
      }
      valid.push(message);
    }
    return trimMessages(valid, MAX_STORED_MESSAGES);
  } catch {
    return [];
  }
}

export function loadSessionsIndex(): ChatSessionMeta[] {
  try {
    return parseSessionsIndex(window.localStorage.getItem(CHATS_INDEX_KEY));
  } catch {
    return [];
  }
}

export function saveSessionsIndex(sessions: readonly ChatSessionMeta[]): void {
  try {
    window.localStorage.setItem(CHATS_INDEX_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore storage errors inside restricted frames
  }
}

export function loadSessionMessages(sessionId: string): ChatMessage[] {
  try {
    return parseStoredMessages(window.localStorage.getItem(getSessionStorageKey(sessionId)));
  } catch {
    return [];
  }
}

export function saveSessionMessages(sessionId: string, messages: readonly ChatMessage[]): void {
  try {
    const capped = trimMessages(messages, MAX_STORED_MESSAGES);
    window.localStorage.setItem(getSessionStorageKey(sessionId), JSON.stringify(capped));
  } catch {
    // Ignore storage errors inside restricted frames
  }
}

export function deleteSessionMessages(sessionId: string): void {
  try {
    window.localStorage.removeItem(getSessionStorageKey(sessionId));
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredMode(): BrandMode {
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) === "art" ? "art" : "logic";
  } catch {
    return "logic";
  }
}

export function saveStoredMode(mode: BrandMode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredTheme(urlTheme: Theme | null): Theme {
  if (urlTheme) return urlTheme;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function saveStoredTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function buildGatewayPayload(
  appId: string,
  messages: readonly ChatMessage[]
): GatewayRequestBody {
  const safeAppId = resolveAppId(appId);
  const config = APP_CONFIG[safeAppId];
  const recent = trimMessages(messages, MAX_CONTEXT_MESSAGES).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  return {
    appId: safeAppId,
    messages: recent,
    systemPrompt: config.systemPrompt,
  };
}

export function parseGatewayErrorPayload(
  body: unknown,
  fallbackMessage: string
): ChatErrorState {
  if (!body || typeof body !== "object") {
    return { message: fallbackMessage };
  }

  const record = body as Record<string, unknown>;
  let details: GatewayErrorDetail[] | undefined;
  if (Array.isArray(record.details)) {
    const parsedDetails: GatewayErrorDetail[] = [];
    for (const item of record.details) {
      if (!item || typeof item !== "object") continue;
      const d = item as Record<string, unknown>;
      parsedDetails.push({
        provider: typeof d.provider === "string" ? d.provider : "unknown",
        httpStatus:
          typeof d.httpStatus === "number" && Number.isFinite(d.httpStatus)
            ? d.httpStatus
            : 0,
        message: typeof d.message === "string" ? d.message : "",
      });
    }
    if (parsedDetails.length > 0) {
      details = parsedDetails;
    }
  }

  // Always present the respectful LogicArt voice error message to users
  return details ? { message: fallbackMessage, details } : { message: fallbackMessage };
}

export function parseGatewaySuccessPayload(body: unknown): GatewaySuccessResponse | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.reply !== "string") return null;

  return {
    reply: record.reply,
    provider: typeof record.provider === "string" && record.provider ? record.provider : "unknown",
    model: typeof record.model === "string" && record.model ? record.model : "unknown",
    latencyMs:
      typeof record.latencyMs === "number" && Number.isFinite(record.latencyMs)
        ? Math.max(0, Math.round(record.latencyMs))
        : 0,
  };
}

export async function sendChatRequest(
  appId: string,
  messages: readonly ChatMessage[],
  options: {
    signal?: AbortSignal;
    errorCopy: string;
  }
): Promise<
  | { ok: true; data: GatewaySuccessResponse }
  | { ok: false; aborted: true }
  | { ok: false; aborted: false; error: ChatErrorState }
> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) return { ok: false, aborted: true };
    options.signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const payload = buildGatewayPayload(appId, messages);
    const response = await fetch(`${GATEWAY_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        aborted: false,
        error: parseGatewayErrorPayload(parsed, options.errorCopy),
      };
    }

    const success = parseGatewaySuccessPayload(parsed);
    if (!success) {
      return {
        ok: false,
        aborted: false,
        error: { message: options.errorCopy },
      };
    }

    return { ok: true, data: success };
  } catch {
    if (controller.signal.aborted && !timedOut) {
      return { ok: false, aborted: true };
    }
    return {
      ok: false,
      aborted: false,
      error: { message: options.errorCopy },
    };
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function formatAssistantMeta(
  message: Pick<ChatMessage, "provider" | "model" | "latencyMs">
): string | null {
  if (!message.provider && !message.model && message.latencyMs == null) {
    return null;
  }
  const parts: string[] = [];
  if (message.provider) parts.push(message.provider);
  if (message.model) parts.push(message.model);
  if (typeof message.latencyMs === "number" && Number.isFinite(message.latencyMs)) {
    parts.push(`${Math.round(message.latencyMs)}ms`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}
