import { APP_CONFIG, DEFAULT_APP_ID } from "../appConfig";
import {
  GATEWAY_URL,
  MAX_CONTEXT_MESSAGES,
  MAX_STORED_MESSAGES,
  REQUEST_TIMEOUT_MS,
  STORAGE_KEY_PREFIX,
} from "../config";
import type { Lang } from "../i18n";

export type Theme = "dark" | "light";
export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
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
  appStatus: "missing" | "valid" | "unknown";
  requestedAppId: string | null;
  appId: string;
  theme: Theme;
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
    appStatus = "missing";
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
  const theme: Theme = rawTheme === "light" ? "light" : "dark";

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

export function getStorageKey(appId: string): string {
  return `${STORAGE_KEY_PREFIX}${resolveAppId(appId)}`;
}

export function trimMessages<T>(messages: readonly T[], max = MAX_STORED_MESSAGES): T[] {
  if (max <= 0) return [];
  if (messages.length <= max) return messages.slice();
  return messages.slice(messages.length - max);
}

export function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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
        id: typeof record.id === "string" && record.id ? record.id : createMessageId(),
        role,
        content,
      };
      if (typeof record.provider === "string") {
        message.provider = record.provider;
      }
      if (typeof record.model === "string") {
        message.model = record.model;
      }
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

export function loadMessages(appId: string): ChatMessage[] {
  try {
    return parseStoredMessages(window.localStorage.getItem(getStorageKey(appId)));
  } catch {
    return [];
  }
}

export function saveMessages(appId: string, messages: readonly ChatMessage[]): void {
  try {
    const capped = trimMessages(messages, MAX_STORED_MESSAGES);
    window.localStorage.setItem(getStorageKey(appId), JSON.stringify(capped));
  } catch {
    // Ignore storage quota or iframe sandbox restrictions cleanly.
  }
}

export function clearStoredMessages(appId: string): void {
  try {
    window.localStorage.removeItem(getStorageKey(appId));
  } catch {
    // Ignore iframe sandbox restrictions cleanly.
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
  const message =
    typeof record.error === "string" && record.error.trim()
      ? record.error.trim()
      : fallbackMessage;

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

  return details ? { message, details } : { message };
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
    fallbackMessages: {
      networkError: string;
      timeoutError: string;
      invalidResponseError: string;
      genericError: string;
    };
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
    if (options.signal.aborted) {
      return { ok: false, aborted: true };
    }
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
        error: parseGatewayErrorPayload(
          parsed,
          `${options.fallbackMessages.genericError} (HTTP ${response.status})`
        ),
      };
    }

    const success = parseGatewaySuccessPayload(parsed);
    if (!success) {
      return {
        ok: false,
        aborted: false,
        error: { message: options.fallbackMessages.invalidResponseError },
      };
    }

    return { ok: true, data: success };
  } catch (err) {
    if (controller.signal.aborted && !timedOut) {
      return { ok: false, aborted: true };
    }
    if (timedOut) {
      return {
        ok: false,
        aborted: false,
        error: { message: options.fallbackMessages.timeoutError },
      };
    }
    if (err instanceof TypeError) {
      return {
        ok: false,
        aborted: false,
        error: { message: options.fallbackMessages.networkError },
      };
    }
    return {
      ok: false,
      aborted: false,
      error: { message: options.fallbackMessages.genericError },
    };
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function buildAppHref(appId: string, theme: Theme, lang: Lang): string {
  const params = new URLSearchParams();
  params.set("app", appId);
  params.set("theme", theme);
  params.set("lang", lang);
  return `?${params.toString()}`;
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
