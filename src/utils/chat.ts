import {
  APP_CONFIG,
  DEFAULT_APP_ID,
  FALLBACK_APP_ID,
  type AppsRegistry,
} from "../appConfig";
import {
  CHATS_INDEX_KEY,
  CHAT_SESSION_PREFIX,
  GATEWAY_URL,
  MAX_CONTEXT_MESSAGES,
  MAX_STORED_MESSAGES,
  MODE_STORAGE_KEY,
  REQUEST_TIMEOUT_MS,
} from "../config";
import type { Lang } from "../i18n";
import type { GatewayAttachment, StoredAttachmentPreview } from "./attachments";
import type { Dialect } from "./settings";

export type BrandMode = "logic" | "art";
export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  attachments?: StoredAttachmentPreview[];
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
  stage?: string;
  mime?: string;
  field?: string;
  reason?: string;
  httpStatus: number;
  message: string;
}

export interface ChatErrorState {
  message: string;
  httpStatus?: number;
  details?: GatewayErrorDetail[];
  rawText?: string;
  rawBody?: unknown;
  expandDetails?: boolean;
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
  modes?: { dialect: Dialect };
  attachments?: GatewayAttachment[];
}

export interface ParsedUrlParams {
  appStatus: "defaulted" | "valid" | "unknown";
  requestedAppId: string | null;
  appId: string;
  lang: Lang;
  embed: boolean;
}

export function isKnownAppId(value: string, registry: AppsRegistry = APP_CONFIG): boolean {
  return Object.prototype.hasOwnProperty.call(registry, value);
}

export function resolveAppId(
  appId: string | null | undefined,
  registry: AppsRegistry = APP_CONFIG,
  fallbackId = DEFAULT_APP_ID
): string {
  const trimmed = (appId ?? "").trim();
  if (trimmed && isKnownAppId(trimmed, registry)) {
    return trimmed;
  }
  return isKnownAppId(fallbackId, registry) ? fallbackId : DEFAULT_APP_ID;
}

export function parseUrlParams(
  search: string,
  registry: AppsRegistry = APP_CONFIG
): ParsedUrlParams {
  const params = new URLSearchParams(search);
  const rawApp = params.get("app");
  const trimmedApp = rawApp ? rawApp.trim() : "";

  let appStatus: ParsedUrlParams["appStatus"];
  let requestedAppId: string | null = null;
  let appId = DEFAULT_APP_ID;

  if (!trimmedApp) {
    appStatus = "defaulted";
    appId = DEFAULT_APP_ID;
  } else if (isKnownAppId(trimmedApp, registry)) {
    appStatus = "valid";
    requestedAppId = trimmedApp;
    appId = trimmedApp;
  } else {
    appStatus = "unknown";
    requestedAppId = trimmedApp;
    appId = isKnownAppId(FALLBACK_APP_ID, registry) ? FALLBACK_APP_ID : DEFAULT_APP_ID;
  }

  const rawLang = (params.get("lang") ?? "").trim().toLowerCase();
  const lang: Lang = rawLang === "en" ? "en" : "ar";
  const embed = (params.get("embed") ?? "").trim() === "1";

  return {
    appStatus,
    requestedAppId,
    appId,
    lang,
    embed,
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
  id = createId(),
  registry: AppsRegistry = APP_CONFIG
): ChatSessionMeta {
  return {
    id,
    appId: resolveAppId(appId, registry),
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
      const rawAppId = typeof r.appId === "string" ? r.appId.trim() : "";
      const safeStoredAppId =
        rawAppId &&
        rawAppId !== "__proto__" &&
        rawAppId !== "constructor" &&
        rawAppId !== "prototype"
          ? rawAppId
          : DEFAULT_APP_ID;
      valid.push({
        id: r.id,
        appId: safeStoredAppId,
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
      if (Array.isArray(record.attachments)) {
        const previews: StoredAttachmentPreview[] = [];
        for (const a of record.attachments) {
          if (!a || typeof a !== "object") continue;
          const ar = a as Record<string, unknown>;
          if (typeof ar.name !== "string" || typeof ar.type !== "string") continue;
          previews.push({
            id: typeof ar.id === "string" && ar.id ? ar.id : createId(),
            type: ar.type as StoredAttachmentPreview["type"],
            name: ar.name,
            mimeType: typeof ar.mimeType === "string" ? ar.mimeType : "",
            sizeBytes: typeof ar.sizeBytes === "number" && Number.isFinite(ar.sizeBytes) ? ar.sizeBytes : 0,
            previewUrl: typeof ar.previewUrl === "string" ? ar.previewUrl : undefined,
          });
        }
        if (previews.length > 0) message.attachments = previews;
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

export function buildGatewayPayload(
  appId: string,
  messages: readonly ChatMessage[],
  registry: AppsRegistry = APP_CONFIG,
  extras?: {
    systemPromptOverride?: string;
    dialect?: Dialect;
    attachments?: GatewayAttachment[];
  }
): GatewayRequestBody {
  const safeAppId = resolveAppId(appId, registry, FALLBACK_APP_ID);
  const config = registry[safeAppId] ?? APP_CONFIG[DEFAULT_APP_ID];
  const recent = trimMessages(messages, MAX_CONTEXT_MESSAGES).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const body: GatewayRequestBody = {
    appId: safeAppId,
    messages: recent,
    systemPrompt: extras?.systemPromptOverride ?? config.systemPrompt,
  };
  if (extras?.dialect) {
    body.modes = { dialect: extras.dialect };
  }
  if (extras?.attachments && extras.attachments.length > 0) {
    body.attachments = extras.attachments;
  }
  return body;
}

export function parseGatewayErrorPayload(
  body: unknown,
  fallbackMessage: string,
  httpStatus?: number,
  rawText?: string
): ChatErrorState {
  const snippet = typeof rawText === "string" && rawText.trim() ? rawText.trim().slice(0, 200) : undefined;
  const isHtml413 =
    httpStatus === 413 &&
    Boolean(rawText && (rawText.trimStart().startsWith("<") || /html/i.test(rawText.slice(0, 100))));

  if (!body || typeof body !== "object") {
    const resolvedMessage = isHtml413
      ? "حجم الطلب كبير على البوابة. صغّر الصور."
      : fallbackMessage;
    return {
      message: resolvedMessage,
      ...(httpStatus ? { httpStatus } : {}),
      ...(snippet ? { rawText: snippet, expandDetails: httpStatus === 400 || httpStatus === 413 || httpStatus === 503 } : {}),
    };
  }

  const record = body as Record<string, unknown>;
  let details: GatewayErrorDetail[] | undefined;
  if (Array.isArray(record.details)) {
    const parsedDetails: GatewayErrorDetail[] = [];
    for (const item of record.details) {
      if (!item || typeof item !== "object") continue;
      const d = item as Record<string, unknown>;
      const provider = typeof d.provider === "string" && d.provider ? d.provider : "unknown";
      const stage = typeof d.stage === "string" && d.stage ? d.stage : undefined;
      const mime = typeof d.mime === "string" && d.mime ? d.mime : undefined;
      const field = typeof d.field === "string" && d.field ? d.field : undefined;
      const reason = typeof d.reason === "string" && d.reason ? d.reason : undefined;
      const message = typeof d.message === "string" ? d.message : "";
      parsedDetails.push({
        provider,
        ...(stage ? { stage } : {}),
        ...(mime ? { mime } : {}),
        ...(field ? { field } : {}),
        ...(reason ? { reason } : {}),
        httpStatus:
          typeof d.httpStatus === "number" && Number.isFinite(d.httpStatus)
            ? d.httpStatus
            : 0,
        message,
      });
    }
    if (parsedDetails.length > 0) {
      details = parsedDetails;
    }
  }

  const shouldExpand =
    Boolean(details && details.length > 0) &&
    (httpStatus === undefined || httpStatus === 400 || httpStatus === 413 || httpStatus === 503 || httpStatus >= 400);

  return {
    message: isHtml413 ? "حجم الطلب كبير على البوابة. صغّر الصور." : fallbackMessage,
    ...(httpStatus ? { httpStatus } : {}),
    ...(details ? { details, expandDetails: shouldExpand } : {}),
    rawBody: body,
  };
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
    registry?: AppsRegistry;
    systemPromptOverride?: string;
    dialect?: Dialect;
    attachments?: GatewayAttachment[];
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
    const payload = buildGatewayPayload(appId, messages, options.registry ?? APP_CONFIG, {
      systemPromptOverride: options.systemPromptOverride,
      dialect: options.dialect,
      attachments: options.attachments,
    });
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
      console.error("[ChatError]", { status: response.status, body: parsed ?? rawText });
      return {
        ok: false,
        aborted: false,
        error: parseGatewayErrorPayload(parsed, options.errorCopy, response.status, parsed === null ? rawText : undefined),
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
  } catch (err) {
    if (controller.signal.aborted && !timedOut) {
      return { ok: false, aborted: true };
    }
    console.error("[ChatError]", err);
    const isNetworkError =
      err instanceof TypeError ||
      (err instanceof Error && /network|fetch/i.test(err.message));
    return {
      ok: false,
      aborted: false,
      error: {
        message: isNetworkError
          ? "فشل الاتصال بالبوابة. تحقق من الشبكة أو حجم المرفقات."
          : options.errorCopy,
      },
    };
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
