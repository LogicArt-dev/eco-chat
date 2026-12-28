export type ProviderName =
  | "gemini"
  | "groq"
  | "mistral"
  | "sambanova"
  | "zai"
  | "cohere"
  | "openrouter";

export type ChatRole = "user" | "assistant" | "system";
export type KeyStatus = "active" | "cooldown" | "invalid";

export type AttachmentType = "image" | "audio" | "pdf" | "video_frame";

export interface ChatAttachment {
  type: AttachmentType;
  mime: string;
  data: string;
  filename?: string;
  sizeBytes?: number;
}

export type ChatDialect = "ar-msr" | "ar-fusha" | "en";

export interface ChatModes {
  dialect?: ChatDialect;
  role?: string;
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequestBody {
  appId: string;
  messages: ChatMessage[];
  systemPrompt?: string;
  attachments?: ChatAttachment[];
  modes?: ChatModes;
}

export interface SqlStorageCursorLike<T = Record<string, unknown>> {
  toArray(): T[];
}

export interface SqlStorageLike {
  exec<T = Record<string, unknown>>(
    query: string,
    ...bindings: unknown[]
  ): SqlStorageCursorLike<T>;
}

export interface DurableObjectStateLike {
  storage: {
    sql: SqlStorageLike;
  };
}

export interface DurableObjectIdLike {
  toString(): string;
}

export interface DurableObjectStubLike {
  fetch(request: Request): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
}

interface DurableObject {
  fetch(request: Request): Response | Promise<Response>;
}

export interface Env {
  GEMINI_KEYS?: string;
  GROQ_KEYS?: string;
  MISTRAL_KEYS?: string;
  SAMBANOVA_KEYS?: string;
  ZAI_KEYS?: string;
  COHERE_KEYS?: string;
  OPENROUTER_KEYS?: string;
  DEBUG_TOKEN?: string;
  BUS_HUB: DurableObjectNamespaceLike;
  SILA_HUB: DurableObjectNamespaceLike;
}

export interface ExecutionContextLike {
  waitUntil?(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

interface ModelCacheEntry {
  models: string[];
  fetchedAt: number;
}

interface KeyCooldownEntry {
  kind: "cooldown" | "invalid";
  until: number;
}

interface KeyStatusEntry {
  provider: ProviderName;
  keySuffix: string;
  status: KeyStatus;
  cooldownRemainingSec: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface ProviderErrorDetail {
  provider?: ProviderName;
  stage?: string;
  httpStatus?: number;
  geminiCode?: number | string;
  geminiStatus?: string;
  errorName?: string;
  errorMessage?: string;
  index?: number;
  field?: string;
  reason?: string;
  maxMB?: number;
  receivedMB?: number;
  message?: string;
}

interface GatewaySuccessResponse {
  reply: string;
  provider: ProviderName;
  model: string;
  latencyMs: number;
}

interface UpstreamCallError {
  ok: false;
  status: number;
  message: string;
  stage?: string;
  geminiCode?: number | string;
  geminiStatus?: string;
  errorName?: string;
  errorMessage?: string;
}

interface DiscoverySuccess {
  ok: true;
  models: string[];
}

interface ChatSuccess {
  ok: true;
  reply: string;
}

interface GeminiModelEntry {
  name?: string;
  supportedGenerationMethods?: string[];
}

interface GenericOpenAIModelEntry {
  id?: string;
  active?: boolean;
}

interface CohereModelEntry {
  name?: string;
  id?: string;
}

interface OpenRouterModelEntry {
  id?: string;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    modality?: string;
    output_modalities?: string[];
  };
}

type GeminiPart =
  | { text: string }
  | {
      inline_data: {
        mime_type: string;
        data: string;
      };
    };

interface GeminiPayload {
  contents: Array<{
    role: "user" | "model";
    parts: GeminiPart[];
  }>;
  systemInstruction?: {
    parts: Array<{ text: string }>;
  };
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
  };
}

interface BusAnnouncement {
  app: string;
  name: string;
  capabilities: string[];
  listensTo: string[];
  lastSeen: number;
}

interface BusIntentInput {
  id: string;
  from: string;
  to: string;
  type: string;
  payload: unknown;
  requiresConfirm: boolean;
  priority: string;
  ts: number;
  ttl: number;
}

interface BusConfirmInput {
  intentId: string;
  confirmed: boolean;
}

interface BusIntentRow {
  id: string;
  to_app: string;
  from_app: string;
  type: string;
  payload: string;
  requires_confirm: number;
  priority: string;
  ts: number;
  ttl: number;
  delivered: number;
}

interface BusRegistryRow {
  app: string;
  name: string;
  capabilities: string;
  listens_to: string;
  last_seen: number;
}

interface BusConfirmationRow {
  intent_id: string;
  confirmed: number;
  ts: number;
}

const PROVIDER_ORDER: readonly ProviderName[] = [
  "gemini",
  "groq",
  "mistral",
  "sambanova",
  "zai",
  "cohere",
  "openrouter",
];

const TEST_PROMPT = "قل: تم الاتصال بنجاح";
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_ATTACHMENT_BYTES = Math.floor(1.5 * 1024 * 1024);
const MAX_ATTACHMENTS_BYTES = 4 * 1024 * 1024;
const MAX_IP_REQUESTS_PER_MIN = 100;
const MAX_APP_REQUESTS_PER_MIN = 120;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MODEL_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const EXHAUSTED_COOLDOWN_MS = 20 * 1000;
const OPENROUTER_MODEL_COOLDOWN_MS = 30 * 1000;
const INVALID_COOLDOWN_MS = 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 25000;
const MULTIMODAL_TIMEOUT_MS = 45000;
const ERROR_MESSAGE_MAX_LEN = 300;
const FETCH_ERROR_MAX_LEN = 300;
const GEMINI_MAX_OUTPUT_TOKENS = 2048;
const GEMINI_TEMPERATURE = 0.7;
const OPENROUTER_REFERER = "https://eco-chat.logicart.workers.dev";
const OPENROUTER_TITLE = "EcoEcosystem";

const MIME_ALIASES: Readonly<Record<string, string>> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
};
const SUPPORTED_IMAGE_MIMES_LABEL = "image/jpeg, image/png, image/webp";
const ALLOWED_IMAGE_MIMES = new Set<string>([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_AUDIO_MIMES = new Set<string>([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/webm",
  "audio/mp4",
]);
const ALLOWED_PDF_MIMES = new Set<string>(["application/pdf"]);

const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const GEMINI_MODEL_PRIORITY = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
] as const;

const GROQ_PREFERRED_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3-32b",
] as const;

const MISTRAL_PREFERRED_MODELS = [
  "mistral-small-latest",
  "open-mistral-nemo",
  "pixtral-12b-2409",
] as const;

const SAMBANOVA_PREFERRED_MODELS = [
  "Meta-Llama-3.1-8B-Instruct",
  "Llama-3.3-70B-Instruct",
  "Meta-Llama-3.3-70B-Instruct",
] as const;

const ZAI_FALLBACK_MODELS = ["glm-4.5-flash", "glm-4-flash"] as const;
const ZAI_PREFERRED_MODELS = ["glm-4.5-flash", "glm-4-flash", "glm-4-air"] as const;

const COHERE_PREFERRED_MODELS = [
  "command-a-03-2025",
  "command-r-plus-08-2024",
  "command-r7b-12-2024",
  "command-r",
] as const;

const OPENROUTER_FALLBACK_MODELS = [
  "deepseek/deepseek-chat-v3-0324:free",
  "google/gemma-3-27b-it:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "meta-llama/llama-3.3-70b-instruct:free",
] as const;

const modelCache = new Map<string, ModelCacheEntry>();
const keyCooldowns = new Map<string, KeyCooldownEntry>();
const modelCooldowns = new Map<string, number>();
const ipRateLimits = new Map<string, RateLimitBucket>();
const appRateLimits = new Map<string, RateLimitBucket>();

// LogicArt Family Bus constants (state persisted in SQLite Durable Object BusHub)
const BUS_TTL_MS = 24 * 60 * 60 * 1000;
const BUS_BROADCAST_TTL_MS = 120 * 1000;
const BUS_MAX_BODY_BYTES = 10 * 1024;
const BUS_DEFAULT_POLL_LIMIT = 50;
const BUS_MAX_POLL_LIMIT = 100;
const BUS_ROOM_MAX_BODY_BYTES = 16 * 1024;
const BUS_ROOM_MAX_PAYLOAD_BYTES = 12 * 1024;
const BUS_ROOM_ID_REGEX = /^[a-zA-Z0-9_.-]{1,64}$/;

interface BusRoomMessageRow {
  id: string;
  room_id: string;
  from_app: string;
  payload: string;
  ts: number;
  ttl: number;
}

interface BusRoomMessageInput {
  id: string;
  roomId: string;
  from: string;
  payloadJson: string;
  ts: number;
  ttl: number;
}

// Sila Community Caller-ID & Spam Registry constants (persisted in SQLite Durable Object SilaHub)
const SILA_MAX_BODY_BYTES = 10 * 1024;
const SILA_MAX_NAME_LEN = 128;
const SILA_MAX_TAG_LEN = 64;
const SILA_MAX_TAGS = 20;
const SILA_DEFAULT_PREFIXES: ReadonlyArray<{ prefix: string; spamReports: number }> = [
  { prefix: "0900", spamReports: 25 },
  { prefix: "084", spamReports: 18 },
  { prefix: "087", spamReports: 15 },
  { prefix: "020", spamReports: 12 },
  { prefix: "070", spamReports: 10 },
  { prefix: "1900", spamReports: 10 },
  { prefix: "1800", spamReports: 8 },
  { prefix: "800", spamReports: 6 },
];

type SilaAction = "spam" | "block" | "name" | "confirm";

interface SilaNumberRow {
  phone: string;
  phone_hash: string;
  name: string | null;
  tags: string;
  spam_reports: number;
  confirm_votes: number;
  spam_score: number;
  last_reported: number;
  last_seen: number;
}

interface SilaPrefixRow {
  prefix: string;
  spam_reports: number;
  last_reported: number;
}

function parseKeys(raw: string | undefined): string[] {
  if (typeof raw !== "string" || raw.length === 0) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function getProviderKeys(env: Env, provider: ProviderName): string[] {
  switch (provider) {
    case "gemini":
      return parseKeys(env.GEMINI_KEYS);
    case "groq":
      return parseKeys(env.GROQ_KEYS);
    case "mistral":
      return parseKeys(env.MISTRAL_KEYS);
    case "sambanova":
      return parseKeys(env.SAMBANOVA_KEYS);
    case "zai":
      return parseKeys(env.ZAI_KEYS);
    case "cohere":
      return parseKeys(env.COHERE_KEYS);
    case "openrouter":
      return parseKeys(env.OPENROUTER_KEYS);
  }
}

function getConfiguredProviders(env: Env): ProviderName[] {
  return PROVIDER_ORDER.filter((provider) => getProviderKeys(env, provider).length > 0);
}

function getAllSecrets(env: Env): string[] {
  const secrets: string[] = [];
  for (const provider of PROVIDER_ORDER) {
    secrets.push(...getProviderKeys(env, provider));
  }
  return secrets;
}

function isValidLookingKey(key: string): boolean {
  return key.length >= 10 && !/\s/.test(key);
}

function fingerprintKey(key: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < key.length; i++) {
    const code = key.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${key.length.toString(16)}_${h1.toString(16)}_${h2.toString(16)}`;
}

function getKeySuffix(key: string): string {
  return key.length <= 4 ? "****" : key.slice(-4);
}

function redactSecrets(input: unknown, extraSecrets?: readonly string[]): string {
  let output = String(input ?? "");
  if (Array.isArray(extraSecrets)) {
    for (const secret of extraSecrets) {
      if (secret && secret.length > 0) {
        output = output.split(secret).join("[REDACTED]");
      }
    }
  }
  return output
    .replace(/AIza[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/gsk_[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/sk-or-[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/csk-[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/Bearer\s+[^\s"',;)]+/gi, "Bearer [REDACTED]")
    .replace(
      /data:[^;\s]+;base64,([A-Za-z0-9+/=_-]+)/gi,
      (_match, b64: string) => `<base64:${b64.length}bytes>`,
    )
    .replace(/[A-Za-z0-9+/=]{100,}/g, (match) => `<base64:${match.length}bytes>`);
}

function truncateAndRedact(
  input: unknown,
  extraSecrets?: readonly string[],
  maxLen: number = ERROR_MESSAGE_MAX_LEN,
): string {
  const redacted = redactSecrets(input, extraSecrets).replace(/\s+/g, " ").trim();
  if (redacted.length <= maxLen) return redacted;
  if (maxLen <= 3) return redacted.slice(0, maxLen);
  return `${redacted.slice(0, maxLen - 3)}...`;
}

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const aByte = i < aBytes.length ? aBytes[i] : 0;
    const bByte = i < bBytes.length ? bBytes[i] : 0;
    diff |= aByte ^ bByte;
  }
  return diff === 0;
}

function isAuthorizedDebugToken(url: URL, env: Env): boolean {
  const expected = typeof env.DEBUG_TOKEN === "string" ? env.DEBUG_TOKEN : "";
  const provided = url.searchParams.get("token") ?? "";
  return expected.length > 0 && timingSafeEqual(provided, expected);
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function preflightResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS },
  });
}

function checkRateLimit(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  limit: number,
  nowMs: number,
): boolean {
  if (buckets.size > 2048) {
    for (const [k, v] of buckets) {
      if (nowMs >= v.resetAt) buckets.delete(k);
    }
  }
  const existing = buckets.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}

function formatLimitLabel(maxBytes: number): string {
  if (maxBytes >= 1024 * 1024 && maxBytes % (1024 * 1024) === 0) {
    return `${maxBytes / (1024 * 1024)}MB`;
  }
  if (maxBytes >= 1024 && maxBytes % 1024 === 0) {
    return `${maxBytes / 1024}KB`;
  }
  return `${maxBytes}B`;
}

async function readTextWithByteLimit(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const limitError = `Request body exceeds ${formatLimitLabel(maxBytes)} limit`;
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: limitError };
    }
  }
  if (!request.body) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      return { ok: false, status: 413, error: limitError };
    }
    return { ok: true, text };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, error: limitError };
        }
        chunks.push(value);
      }
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body" };
  }
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(combined) };
}

function bytesToMB(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

function sanitizeBase64(rawData: string): string {
  let cleaned = rawData.trim();
  if (cleaned.toLowerCase().startsWith("data:")) {
    const commaIdx = cleaned.indexOf(",");
    cleaned = commaIdx >= 0 ? cleaned.slice(commaIdx + 1) : "";
  }
  cleaned = cleaned.replace(/\s+/g, "");
  cleaned = cleaned.replace(/-/g, "+").replace(/_/g, "/");
  while (cleaned.length % 4 !== 0) {
    cleaned += "=";
  }
  return cleaned;
}

function normalizeMime(rawMime: string): string {
  const lower = rawMime.trim().toLowerCase();
  return MIME_ALIASES[lower] ?? lower;
}

function validateAttachmentMime(
  type: AttachmentType,
  rawMime: string,
): { ok: true; normalizedMime: string } | { ok: false; normalizedMime: string; reason: string } {
  const normalizedMime = normalizeMime(rawMime);
  if (normalizedMime.length === 0) {
    return {
      ok: false,
      normalizedMime: "",
      reason: `mime '' not supported. Supported: ${SUPPORTED_IMAGE_MIMES_LABEL}`,
    };
  }
  if (type === "image") {
    if (normalizedMime === "application/octet-stream") {
      return {
        ok: false,
        normalizedMime,
        reason:
          "application/octet-stream is not accepted for images. Please convert the image to JPEG (image/jpeg).",
      };
    }
    if (normalizedMime === "image/heic" || normalizedMime === "image/heif") {
      return {
        ok: false,
        normalizedMime,
        reason: `HEIC/HEIF images (${normalizedMime}) are not supported. Please convert to JPEG (image/jpeg), PNG (image/png), or WebP (image/webp).`,
      };
    }
    if (ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      return { ok: true, normalizedMime };
    }
    return {
      ok: false,
      normalizedMime,
      reason: `mime '${normalizedMime}' not supported. Supported: ${SUPPORTED_IMAGE_MIMES_LABEL}`,
    };
  }
  if (type === "video_frame") {
    if (normalizedMime === "application/octet-stream") {
      return {
        ok: false,
        normalizedMime,
        reason:
          "application/octet-stream is not accepted for video frames. Please convert the frame to JPEG (image/jpeg).",
      };
    }
    if (normalizedMime === "image/heic" || normalizedMime === "image/heif") {
      return {
        ok: false,
        normalizedMime,
        reason: `HEIC/HEIF images (${normalizedMime}) are not supported. Please convert to JPEG (image/jpeg), PNG (image/png), or WebP (image/webp).`,
      };
    }
    if (normalizedMime.startsWith("video/")) {
      return { ok: true, normalizedMime: "image/jpeg" };
    }
    if (ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      return { ok: true, normalizedMime };
    }
    return {
      ok: false,
      normalizedMime,
      reason: `mime '${normalizedMime}' not supported. Supported: ${SUPPORTED_IMAGE_MIMES_LABEL}`,
    };
  }
  if (type === "audio") {
    if (ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      return { ok: true, normalizedMime };
    }
    return {
      ok: false,
      normalizedMime,
      reason: `mime '${normalizedMime}' not supported for audio. Supported: audio/mpeg, audio/mp3, audio/wav, audio/webm, audio/mp4`,
    };
  }
  if (type === "pdf") {
    if (ALLOWED_PDF_MIMES.has(normalizedMime)) {
      return { ok: true, normalizedMime };
    }
    return {
      ok: false,
      normalizedMime,
      reason: `mime '${normalizedMime}' not supported for pdf. Supported: application/pdf`,
    };
  }
  return {
    ok: false,
    normalizedMime,
    reason: `mime '${normalizedMime}' not supported. Supported: ${SUPPORTED_IMAGE_MIMES_LABEL}`,
  };
}

function payloadTooLargeResponse(
  maxMB: number,
  receivedBytes: number,
  reason?: string,
): Response {
  const detail: ProviderErrorDetail = {
    stage: "size_check",
    maxMB,
    receivedMB: bytesToMB(receivedBytes),
  };
  if (reason) detail.reason = reason;
  return jsonResponse({ error: "PAYLOAD_TOO_LARGE", details: [detail] }, 413);
}

function validateChatRequest(
  payload: unknown,
):
  | { ok: true; data: ChatRequestBody }
  | {
      ok: false;
      status: number;
      error: string;
      details?: ProviderErrorDetail[];
    } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      ok: false,
      status: 400,
      error: "Request body must be a JSON object",
      details: [{ stage: "validation", field: "body", reason: "Request body must be a JSON object" }],
    };
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.appId !== "string" || record.appId.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: "appId must be a non-empty string",
      details: [{ stage: "validation", field: "appId", reason: "appId must be a non-empty string" }],
    };
  }
  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "messages must be a non-empty array",
      details: [{ stage: "validation", field: "messages", reason: "messages must be a non-empty array" }],
    };
  }
  const messages: ChatMessage[] = [];
  let hasNonSystem = false;
  for (let i = 0; i < record.messages.length; i++) {
    const item = record.messages[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      const reason = `messages[${i}] must be an object`;
      return {
        ok: false,
        status: 400,
        error: reason,
        details: [{ stage: "validation", index: i, field: `messages[${i}]`, reason }],
      };
    }
    const msg = item as Record<string, unknown>;
    if (msg.role !== "user" && msg.role !== "assistant" && msg.role !== "system") {
      const reason = `messages[${i}].role must be "user", "assistant", or "system"`;
      return {
        ok: false,
        status: 400,
        error: reason,
        details: [{ stage: "validation", index: i, field: `messages[${i}].role`, reason }],
      };
    }
    if (typeof msg.content !== "string") {
      const reason = `messages[${i}].content must be a string`;
      return {
        ok: false,
        status: 400,
        error: reason,
        details: [{ stage: "validation", index: i, field: `messages[${i}].content`, reason }],
      };
    }
    if (msg.role !== "system") hasNonSystem = true;
    messages.push({ role: msg.role, content: msg.content });
  }
  if (!hasNonSystem) {
    const reason = "messages must contain at least one user or assistant message";
    return {
      ok: false,
      status: 400,
      error: reason,
      details: [{ stage: "validation", field: "messages", reason }],
    };
  }
  let systemPrompt: string | undefined;
  if (record.systemPrompt !== undefined) {
    if (typeof record.systemPrompt !== "string") {
      const reason = "systemPrompt must be a string when provided";
      return {
        ok: false,
        status: 400,
        error: reason,
        details: [{ stage: "validation", field: "systemPrompt", reason }],
      };
    }
    if (record.systemPrompt.trim().length > 0) {
      systemPrompt = record.systemPrompt;
    }
  }

  let attachments: ChatAttachment[] | undefined;
  if (record.attachments !== undefined) {
    if (!Array.isArray(record.attachments)) {
      return {
        ok: false,
        status: 400,
        error: "INVALID_ATTACHMENT",
        details: [
          { stage: "validation", index: -1, field: "type", reason: "attachments must be an array" },
        ],
      };
    }
    if (record.attachments.length > 0) {
      attachments = [];
      let totalBase64Bytes = 0;
      for (let i = 0; i < record.attachments.length; i++) {
        const item = record.attachments[i];
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return {
            ok: false,
            status: 400,
            error: "INVALID_ATTACHMENT",
            details: [
              { stage: "validation", index: i, field: "type", reason: "Attachment must be an object" },
            ],
          };
        }
        const att = item as Record<string, unknown>;
        if (
          att.type !== "image" &&
          att.type !== "audio" &&
          att.type !== "pdf" &&
          att.type !== "video_frame"
        ) {
          return {
            ok: false,
            status: 400,
            error: "INVALID_ATTACHMENT",
            details: [
              {
                stage: "validation",
                index: i,
                field: "type",
                reason: 'type must be "image", "audio", "pdf", or "video_frame"',
              },
            ],
          };
        }
        const rawMime = typeof att.mime === "string" ? att.mime : "";
        const mimeCheck = validateAttachmentMime(att.type, rawMime);
        if (!mimeCheck.ok) {
          return {
            ok: false,
            status: 400,
            error: "UNSUPPORTED_MIME",
            details: [
              {
                stage: "mime",
                index: i,
                field: "mime",
                reason: mimeCheck.reason,
              },
            ],
          };
        }
        if (typeof att.data !== "string") {
          return {
            ok: false,
            status: 400,
            error: "INVALID_BASE64",
            details: [
              {
                stage: "base64_decode",
                index: i,
                field: "data",
                reason: "data must be a base64 string",
              },
            ],
          };
        }
        const cleanData = sanitizeBase64(att.data);
        if (cleanData.length === 0) {
          return {
            ok: false,
            status: 400,
            error: "INVALID_BASE64",
            details: [
              {
                stage: "base64_decode",
                index: i,
                field: "data",
                reason: "data is empty after sanitization",
              },
            ],
          };
        }
        if (
          (att.type === "image" || att.type === "video_frame") &&
          cleanData.length > MAX_IMAGE_ATTACHMENT_BYTES
        ) {
          return {
            ok: false,
            status: 413,
            error: "PAYLOAD_TOO_LARGE",
            details: [
              {
                stage: "size_check",
                maxMB: 1.5,
                receivedMB: bytesToMB(cleanData.length),
              },
            ],
          };
        }
        totalBase64Bytes += cleanData.length;
        if (totalBase64Bytes > MAX_ATTACHMENTS_BYTES) {
          return {
            ok: false,
            status: 413,
            error: "PAYLOAD_TOO_LARGE",
            details: [
              {
                stage: "size_check",
                maxMB: 4,
                receivedMB: bytesToMB(totalBase64Bytes),
              },
            ],
          };
        }
        let decoded: string;
        try {
          decoded = atob(cleanData);
        } catch (err) {
          const reason =
            err instanceof Error ? truncateAndRedact(err.message) : "Invalid base64 encoding";
          return {
            ok: false,
            status: 400,
            error: "INVALID_BASE64",
            details: [
              {
                stage: "base64_decode",
                index: i,
                field: "data",
                reason,
              },
            ],
          };
        }
        if (decoded.length === 0) {
          return {
            ok: false,
            status: 400,
            error: "INVALID_BASE64",
            details: [
              {
                stage: "base64_decode",
                index: i,
                field: "data",
                reason: "Decoded attachment data is empty",
              },
            ],
          };
        }
        const normalized: ChatAttachment = {
          type: att.type,
          mime: mimeCheck.normalizedMime,
          data: cleanData,
        };
        if (typeof att.filename === "string" && att.filename.trim().length > 0) {
          normalized.filename = att.filename.trim();
        }
        if (
          typeof att.sizeBytes === "number" &&
          Number.isFinite(att.sizeBytes) &&
          att.sizeBytes >= 0
        ) {
          normalized.sizeBytes = att.sizeBytes;
        }
        attachments.push(normalized);
      }
    }
  }

  let modes: ChatModes | undefined;
  if (record.modes !== undefined) {
    if (!record.modes || typeof record.modes !== "object" || Array.isArray(record.modes)) {
      const reason = "modes must be an object";
      return {
        ok: false,
        status: 400,
        error: reason,
        details: [{ stage: "validation", field: "modes", reason }],
      };
    }
    const modeRecord = record.modes as Record<string, unknown>;
    modes = {};
    if (modeRecord.dialect !== undefined) {
      if (
        modeRecord.dialect !== "ar-msr" &&
        modeRecord.dialect !== "ar-fusha" &&
        modeRecord.dialect !== "en"
      ) {
        const reason = 'modes.dialect must be "ar-msr", "ar-fusha", or "en"';
        return {
          ok: false,
          status: 400,
          error: reason,
          details: [{ stage: "validation", field: "modes.dialect", reason }],
        };
      }
      modes.dialect = modeRecord.dialect;
    }
    if (modeRecord.role !== undefined) {
      if (typeof modeRecord.role !== "string") {
        const reason = "modes.role must be a string";
        return {
          ok: false,
          status: 400,
          error: reason,
          details: [{ stage: "validation", field: "modes.role", reason }],
        };
      }
      const trimmedRole = modeRecord.role.trim();
      if (trimmedRole.length > 0) {
        modes.role = trimmedRole.slice(0, 200);
      }
    }
    if (modes.dialect === undefined && modes.role === undefined) {
      modes = undefined;
    }
  }

  return {
    ok: true,
    data: { appId: record.appId.trim(), messages, systemPrompt, attachments, modes },
  };
}

function debugInspectAttachment(payload: unknown): {
  valid: boolean;
  stage: "size_check" | "mime" | "base64_decode" | "ok";
  reason: string;
  cleanLength: number;
  normalizedMime: string | null;
  base64Valid: boolean;
} {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      valid: false,
      stage: "base64_decode",
      reason: "Request body must be a JSON object with an attachment field",
      cleanLength: 0,
      normalizedMime: null,
      base64Valid: false,
    };
  }
  const attRaw = (payload as Record<string, unknown>).attachment;
  if (!attRaw || typeof attRaw !== "object" || Array.isArray(attRaw)) {
    return {
      valid: false,
      stage: "base64_decode",
      reason: "attachment must be an object",
      cleanLength: 0,
      normalizedMime: null,
      base64Valid: false,
    };
  }
  const att = attRaw as Record<string, unknown>;
  const rawType = typeof att.type === "string" ? att.type : "";
  const rawMime = typeof att.mime === "string" ? att.mime : "";
  const rawData = typeof att.data === "string" ? att.data : "";
  const normalizedFallback = rawMime.trim().length > 0 ? normalizeMime(rawMime) : null;
  const cleanData = rawData ? sanitizeBase64(rawData) : "";
  const cleanLength = cleanData.length;

  const isImage = rawType === "image" || rawType === "video_frame";
  const maxBytesForType = isImage ? MAX_IMAGE_ATTACHMENT_BYTES : MAX_ATTACHMENTS_BYTES;
  let base64Valid = false;
  let base64Error = "data is empty after sanitization";
  if (
    typeof att.data === "string" &&
    cleanLength > 0 &&
    cleanLength <= maxBytesForType
  ) {
    try {
      const decoded = atob(cleanData);
      if (decoded.length > 0) {
        base64Valid = true;
        base64Error = "";
      } else {
        base64Error = "Decoded attachment data is empty";
      }
    } catch (err) {
      base64Error =
        err instanceof Error ? truncateAndRedact(err.message) : "Invalid base64 encoding";
    }
  } else if (cleanLength > maxBytesForType) {
    base64Error = isImage
      ? `Image attachment exceeds 1.5MB base64 limit (${bytesToMB(cleanLength)}MB)`
      : `Attachment exceeds 4MB base64 limit (${bytesToMB(cleanLength)}MB)`;
  }

  if (
    rawType !== "image" &&
    rawType !== "audio" &&
    rawType !== "pdf" &&
    rawType !== "video_frame"
  ) {
    return {
      valid: false,
      stage: "mime",
      reason: 'type must be "image", "audio", "pdf", or "video_frame"',
      cleanLength,
      normalizedMime: normalizedFallback,
      base64Valid,
    };
  }
  const mimeCheck = validateAttachmentMime(rawType, rawMime);
  if (!mimeCheck.ok) {
    return {
      valid: false,
      stage: "mime",
      reason: mimeCheck.reason,
      cleanLength,
      normalizedMime: mimeCheck.normalizedMime || null,
      base64Valid,
    };
  }
  if (typeof att.data !== "string" || cleanLength === 0) {
    return {
      valid: false,
      stage: "base64_decode",
      reason: "data is empty after sanitization",
      cleanLength: 0,
      normalizedMime: mimeCheck.normalizedMime,
      base64Valid: false,
    };
  }
  if (isImage && cleanLength > MAX_IMAGE_ATTACHMENT_BYTES) {
    return {
      valid: false,
      stage: "size_check",
      reason: `Image attachment exceeds 1.5MB base64 limit (${bytesToMB(cleanLength)}MB)`,
      cleanLength,
      normalizedMime: mimeCheck.normalizedMime,
      base64Valid: false,
    };
  }
  if (cleanLength > MAX_ATTACHMENTS_BYTES) {
    return {
      valid: false,
      stage: "size_check",
      reason: `Attachment exceeds 4MB base64 limit (${bytesToMB(cleanLength)}MB)`,
      cleanLength,
      normalizedMime: mimeCheck.normalizedMime,
      base64Valid: false,
    };
  }
  if (!base64Valid) {
    return {
      valid: false,
      stage: "base64_decode",
      reason: base64Error,
      cleanLength,
      normalizedMime: mimeCheck.normalizedMime,
      base64Valid: false,
    };
  }
  return {
    valid: true,
    stage: "ok",
    reason: "Attachment is valid for Gemini multimodal requests",
    cleanLength,
    normalizedMime: mimeCheck.normalizedMime,
    base64Valid: true,
  };
}

function appendModesDirective(
  systemPrompt: string | undefined,
  modes: ChatModes | undefined,
): string | undefined {
  if (!modes) return systemPrompt;
  const directives: string[] = [];
  if (modes.dialect === "ar-msr") {
    directives.push("[Mode] dialect=ar-msr. تحدث باللهجة المصرية بأسلوب ودود وطبيعي.");
  } else if (modes.dialect === "ar-fusha") {
    directives.push("[Mode] dialect=ar-fusha. تحدث باللغة العربية الفصحى بأسلوب واضح ومهذب.");
  } else if (modes.dialect === "en") {
    directives.push("[Mode] dialect=en. Respond in clear, natural English.");
  }
  if (modes.role) {
    directives.push(`[Role] ${modes.role}`);
  }
  if (directives.length === 0) return systemPrompt;
  const suffix = `\n${directives.join("\n")}`;
  return systemPrompt ? `${systemPrompt}${suffix}` : directives.join("\n");
}

function applySystemPrompt(
  messages: readonly ChatMessage[],
  systemPrompt?: string,
): ChatMessage[] {
  if (typeof systemPrompt === "string" && systemPrompt.length > 0) {
    return [{ role: "system", content: systemPrompt }, ...messages];
  }
  return [...messages];
}

function extractArrayField<T>(payload: unknown, key: string): T[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const value = (payload as Record<string, unknown>)[key];
  return Array.isArray(value) ? (value as T[]) : [];
}

function orderByPreference(ids: readonly string[], preferred: readonly string[]): string[] {
  const ordered: string[] = [];
  for (const name of preferred) {
    if (ids.includes(name) && !ordered.includes(name)) ordered.push(name);
  }
  for (const id of ids) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
}

function isLikelyChatModel(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    !lower.includes("whisper") &&
    !lower.includes("tts") &&
    !lower.includes("orpheus") &&
    !lower.includes("guard") &&
    !lower.includes("moderation") &&
    !lower.includes("embed") &&
    !lower.includes("rerank")
  );
}

function isDisallowedGeminiModel(id: string): boolean {
  const lower = id.toLowerCase();
  if ((GEMINI_MODEL_PRIORITY as readonly string[]).includes(lower)) {
    return false;
  }
  return (
    lower.includes("pro") ||
    lower.includes("preview") ||
    lower.includes("latest") ||
    lower.includes("thinking")
  );
}

function orderGeminiModels(candidates: readonly string[], preferred: readonly string[]): string[] {
  const ordered: string[] = [];
  for (const name of preferred) {
    if (candidates.includes(name) && !ordered.includes(name)) ordered.push(name);
  }
  if (ordered.length === 0) {
    for (const name of preferred) {
      if (!ordered.includes(name)) ordered.push(name);
    }
  }
  const nonSpecialized = (id: string): boolean => {
    const lower = id.toLowerCase();
    return (
      !lower.includes("tts") &&
      !lower.includes("image") &&
      !lower.includes("audio") &&
      !lower.includes("embedding") &&
      !lower.includes("vision")
    );
  };
  for (const id of candidates) {
    if (!ordered.includes(id) && id.toLowerCase().includes("flash") && nonSpecialized(id)) {
      ordered.push(id);
    }
  }
  for (const id of candidates) {
    if (!ordered.includes(id) && id.toLowerCase().includes("flash")) {
      ordered.push(id);
    }
  }
  return ordered;
}

function pickGeminiModels(payload: unknown): string[] {
  const models = extractArrayField<GeminiModelEntry>(payload, "models");
  const candidates: string[] = [];
  for (const model of models) {
    if (
      !model ||
      typeof model.name !== "string" ||
      !Array.isArray(model.supportedGenerationMethods) ||
      !model.supportedGenerationMethods.includes("generateContent")
    ) {
      continue;
    }
    const normalized = model.name.replace(/^models\//, "").trim();
    if (
      normalized.length > 0 &&
      !isDisallowedGeminiModel(normalized) &&
      !candidates.includes(normalized)
    ) {
      candidates.push(normalized);
    }
  }
  if (candidates.length === 0) return [];
  return orderGeminiModels(candidates, GEMINI_MODEL_PRIORITY);
}

function extractActiveIds(payload: unknown): string[] {
  const models = extractArrayField<GenericOpenAIModelEntry>(payload, "data");
  const ids: string[] = [];
  for (const model of models) {
    if (
      !model ||
      typeof model.id !== "string" ||
      model.id.trim().length === 0 ||
      model.active === false
    ) {
      continue;
    }
    const id = model.id.trim();
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

function pickGroqModels(payload: unknown): string[] {
  const activeIds = extractActiveIds(payload);
  if (activeIds.length === 0) return [];
  const chatIds = activeIds.filter(isLikelyChatModel);
  return orderByPreference(chatIds.length > 0 ? chatIds : activeIds, GROQ_PREFERRED_MODELS);
}

function pickMistralModels(payload: unknown): string[] {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  const chatIds = ids.filter(isLikelyChatModel);
  return orderByPreference(chatIds.length > 0 ? chatIds : ids, MISTRAL_PREFERRED_MODELS);
}

function pickSambaNovaModels(payload: unknown): string[] {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  return orderByPreference(ids, SAMBANOVA_PREFERRED_MODELS);
}

function pickZaiModels(payload: unknown): string[] {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  return orderByPreference(ids, ZAI_PREFERRED_MODELS);
}

function pickCohereModels(payload: unknown): string[] {
  const entries = [
    ...extractArrayField<CohereModelEntry>(payload, "models"),
    ...extractArrayField<CohereModelEntry>(payload, "data"),
  ];
  const ids: string[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    const raw =
      typeof entry.name === "string"
        ? entry.name
        : typeof entry.id === "string"
          ? entry.id
          : "";
    const trimmed = raw.trim();
    if (trimmed.length > 0 && !ids.includes(trimmed)) ids.push(trimmed);
  }
  if (ids.length === 0) return [];
  return orderByPreference(ids, COHERE_PREFERRED_MODELS);
}

function supportsTextOutput(model: OpenRouterModelEntry): boolean {
  const out = model.architecture?.output_modalities;
  if (Array.isArray(out)) return out.includes("text");
  const modality = model.architecture?.modality;
  if (typeof modality === "string" && modality.length > 0) {
    const parts = modality.split("->");
    const outPart = parts.length > 1 ? parts[1] : parts[0];
    return outPart.toLowerCase().includes("text");
  }
  return true;
}

function pickOpenRouterModels(payload: unknown): string[] {
  const models = extractArrayField<OpenRouterModelEntry>(payload, "data");
  const freeModels = models.filter((model) => {
    if (!model || typeof model.id !== "string" || model.id.trim().length === 0) {
      return false;
    }
    const isFreeTag = model.id.endsWith(":free");
    const isZeroPrice =
      model.pricing?.prompt === "0" && model.pricing?.completion === "0";
    return isFreeTag || isZeroPrice;
  });
  if (freeModels.length === 0) return [];
  const textFree = freeModels.filter(supportsTextOutput);
  const chatIds = textFree.map((m) => m.id!.trim()).filter(isLikelyChatModel);
  const pool = chatIds.length > 0 ? chatIds : textFree.map((m) => m.id!.trim());
  return orderByPreference(pool, OPENROUTER_FALLBACK_MODELS);
}

function buildGeminiPayload(
  messages: readonly ChatMessage[],
  attachments?: readonly ChatAttachment[],
): GeminiPayload {
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const systemParts: string[] = [];
  const contents: GeminiPayload["contents"] = [];
  let lastUserContentIndex = -1;
  for (const message of messages) {
    if (message.role === "system") {
      if (message.content.length > 0) systemParts.push(message.content);
      continue;
    }
    const role = message.role === "assistant" ? "model" : "user";
    contents.push({
      role,
      parts: [{ text: message.content }],
    });
    if (role === "user") {
      lastUserContentIndex = contents.length - 1;
    }
  }
  if (hasAttachments) {
    const inlineParts: GeminiPart[] = attachments.map((att) => ({
      inline_data: {
        mime_type: att.type === "video_frame" ? "image/jpeg" : att.mime,
        data: att.data,
      },
    }));
    if (lastUserContentIndex >= 0) {
      contents[lastUserContentIndex].parts.push(...inlineParts);
    } else {
      contents.push({
        role: "user",
        parts: [{ text: "" }, ...inlineParts],
      });
    }
  }
  const generationConfig: GeminiPayload["generationConfig"] = {
    temperature: GEMINI_TEMPERATURE,
    maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
  };
  const body: GeminiPayload = { contents, generationConfig };
  if (systemParts.length > 0) {
    body.systemInstruction = {
      parts: [{ text: systemParts.join("\n\n") }],
    };
  }
  return body;
}

function extractGeminiReply(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = (candidates[0] as { content?: { parts?: Array<{ text?: unknown }> } })?.content
    ?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("");
  return text.trim().length > 0 ? text : null;
}

function extractOpenAICompatibleReply(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const content = (choices[0] as { message?: { content?: unknown } })?.message?.content;
  if (typeof content === "string") {
    return content.trim().length > 0 ? content : null;
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((item) => {
        if (typeof item === "string") return item;
        if (
          item &&
          typeof item === "object" &&
          typeof (item as { text?: unknown }).text === "string"
        ) {
          return (item as { text: string }).text;
        }
        return "";
      })
      .join("");
    return joined.trim().length > 0 ? joined : null;
  }
  return null;
}

function extractCohereReply(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const message = (payload as { message?: unknown }).message;
  if (!message || typeof message !== "object") return null;
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content) || content.length === 0) return null;
  const firstText = (content[0] as { text?: unknown })?.text;
  if (typeof firstText === "string" && firstText.trim().length > 0) {
    return firstText;
  }
  const joined = content
    .map((item) =>
      item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string"
        ? (item as { text: string }).text
        : "",
    )
    .join("");
  return joined.trim().length > 0 ? joined : null;
}

function extractErrorMessage(
  rawText: string,
  status: number,
  allSecrets: readonly string[],
): string {
  const fallback = `HTTP ${status}`;
  if (!rawText) return fallback;
  try {
    const parsed = JSON.parse(rawText) as {
      error?: string | { message?: string };
      message?: string;
    };
    if (typeof parsed.error === "string" && parsed.error.trim().length > 0) {
      return truncateAndRedact(parsed.error, allSecrets);
    }
    if (
      parsed.error &&
      typeof parsed.error === "object" &&
      typeof parsed.error.message === "string" &&
      parsed.error.message.trim().length > 0
    ) {
      return truncateAndRedact(parsed.error.message, allSecrets);
    }
    if (typeof parsed.message === "string" && parsed.message.trim().length > 0) {
      return truncateAndRedact(parsed.message, allSecrets);
    }
  } catch {
    // Non-JSON upstream error body; fall through to raw redaction.
  }
  return truncateAndRedact(rawText, allSecrets) || fallback;
}

function getKeyStatus(
  slotId: string,
  key: string,
  nowMs: number,
): { status: KeyStatus; cooldownRemainingSec: number } {
  if (!isValidLookingKey(key)) {
    return { status: "invalid", cooldownRemainingSec: 0 };
  }
  const entry = keyCooldowns.get(slotId);
  if (!entry || nowMs >= entry.until) {
    if (entry) keyCooldowns.delete(slotId);
    return { status: "active", cooldownRemainingSec: 0 };
  }
  return {
    status: entry.kind,
    cooldownRemainingSec: Math.max(1, Math.ceil((entry.until - nowMs) / 1000)),
  };
}

function buildKeyStatusSummary(env: Env): {
  providers: ProviderName[];
  totalKeys: number;
  validKeys: number;
  keys: KeyStatusEntry[];
} {
  const nowMs = Date.now();
  const keys: KeyStatusEntry[] = [];
  const providers: ProviderName[] = [];
  let validKeys = 0;

  for (const provider of PROVIDER_ORDER) {
    const providerKeys = getProviderKeys(env, provider);
    if (providerKeys.length === 0) continue;
    providers.push(provider);
    for (const key of providerKeys) {
      const slotId = `${provider}:${fingerprintKey(key)}`;
      const { status, cooldownRemainingSec } = getKeyStatus(slotId, key, nowMs);
      if (status !== "invalid") validKeys += 1;
      keys.push({
        provider,
        keySuffix: getKeySuffix(key),
        status,
        cooldownRemainingSec,
      });
    }
  }

  return { providers, totalKeys: keys.length, validKeys, keys };
}

function markCooldownForStatus(slotId: string, status: number): void {
  if (status === 503 || status === 504) return;
  const nowMs = Date.now();
  if (status === 401 || status === 403) {
    keyCooldowns.set(slotId, { kind: "invalid", until: nowMs + INVALID_COOLDOWN_MS });
  } else if (status === 429 || (status >= 500 && status <= 599)) {
    keyCooldowns.set(slotId, { kind: "cooldown", until: nowMs + EXHAUSTED_COOLDOWN_MS });
  }
}

function isModelInCooldown(slotId: string, model: string, nowMs: number): boolean {
  const cacheKey = `${slotId}:${model}`;
  const until = modelCooldowns.get(cacheKey);
  if (until === undefined) return false;
  if (nowMs >= until) {
    modelCooldowns.delete(cacheKey);
    return false;
  }
  return true;
}

function cooldownModel(slotId: string, model: string): void {
  modelCooldowns.set(`${slotId}:${model}`, Date.now() + OPENROUTER_MODEL_COOLDOWN_MS);
}

function describeThrownError(
  err: unknown,
  allSecrets: readonly string[],
): { status: number; errorName: string; errorMessage: string; message: string } {
  if (err && typeof err === "object") {
    const rawName = (err as { name?: unknown }).name;
    const errorName = typeof rawName === "string" && rawName.length > 0 ? rawName : "Error";
    if (errorName === "TimeoutError" || errorName === "AbortError") {
      const msg = "Upstream request timed out";
      return { status: 504, errorName, errorMessage: msg, message: msg };
    }
    const rawMsg = (err as { message?: unknown }).message;
    if (typeof rawMsg === "string" && rawMsg.length > 0) {
      const redacted = truncateAndRedact(rawMsg, allSecrets, FETCH_ERROR_MAX_LEN);
      return { status: 502, errorName, errorMessage: redacted, message: redacted };
    }
    return { status: 502, errorName, errorMessage: errorName, message: errorName };
  }
  const msg = "Upstream network error";
  return { status: 502, errorName: "Error", errorMessage: msg, message: msg };
}

function parseGeminiApiError(
  rawText: string,
  status: number,
  allSecrets: readonly string[],
): {
  geminiCode?: number | string;
  geminiStatus?: string;
  message: string;
} {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: {
        code?: number | string;
        status?: string;
        message?: string;
      };
    };
    if (parsed && parsed.error && typeof parsed.error === "object") {
      const out: {
        geminiCode?: number | string;
        geminiStatus?: string;
        message: string;
      } = {
        message: truncateAndRedact(
          parsed.error.message || "",
          allSecrets,
          ERROR_MESSAGE_MAX_LEN,
        ),
      };
      if (
        typeof parsed.error.code === "number" ||
        typeof parsed.error.code === "string"
      ) {
        out.geminiCode = parsed.error.code;
      }
      if (typeof parsed.error.status === "string" && parsed.error.status.length > 0) {
        out.geminiStatus = parsed.error.status;
      }
      return out;
    }
  } catch {
    // Non-JSON error body; fall through.
  }
  return {
    message:
      truncateAndRedact(rawText || `HTTP ${status}`, allSecrets, ERROR_MESSAGE_MAX_LEN) ||
      `HTTP ${status}`,
  };
}

function formatCompletionErrorDetail(
  provider: ProviderName,
  err: UpstreamCallError,
  allSecrets: readonly string[],
): ProviderErrorDetail {
  const detail: ProviderErrorDetail = {
    provider,
    httpStatus: err.status,
    message: truncateAndRedact(err.message, allSecrets, ERROR_MESSAGE_MAX_LEN),
  };
  if (err.stage) detail.stage = err.stage;
  if (err.geminiCode !== undefined) detail.geminiCode = err.geminiCode;
  if (err.geminiStatus !== undefined) detail.geminiStatus = err.geminiStatus;
  if (err.errorName !== undefined) detail.errorName = err.errorName;
  if (err.errorMessage !== undefined) {
    detail.errorMessage = truncateAndRedact(err.errorMessage, allSecrets, FETCH_ERROR_MAX_LEN);
  }
  return detail;
}

function getModelCacheKey(provider: ProviderName, slotId: string): string {
  return provider === "openrouter" ? provider : slotId;
}

async function discoverModels(
  provider: ProviderName,
  key: string,
  slotId: string,
  forceRefresh: boolean,
  allSecrets: readonly string[],
): Promise<DiscoverySuccess | UpstreamCallError> {
  const cacheKey = getModelCacheKey(provider, slotId);
  const nowMs = Date.now();
  if (!forceRefresh) {
    const cached = modelCache.get(cacheKey);
    if (cached && cached.models.length > 0 && nowMs - cached.fetchedAt < MODEL_CACHE_TTL_MS) {
      return { ok: true, models: cached.models };
    }
  }

  let url: string;
  const headers: Record<string, string> = {};
  let picker: (payload: unknown) => string[];

  switch (provider) {
    case "gemini":
      url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
      picker = pickGeminiModels;
      break;
    case "groq":
      url = "https://api.groq.com/openai/v1/models";
      headers.Authorization = `Bearer ${key}`;
      picker = pickGroqModels;
      break;
    case "mistral":
      url = "https://api.mistral.ai/v1/models";
      headers.Authorization = `Bearer ${key}`;
      picker = pickMistralModels;
      break;
    case "sambanova":
      url = "https://api.sambanova.ai/v1/models";
      headers.Authorization = `Bearer ${key}`;
      picker = pickSambaNovaModels;
      break;
    case "zai":
      url = "https://api.z.ai/api/paas/v4/models";
      headers.Authorization = `Bearer ${key}`;
      picker = pickZaiModels;
      break;
    case "cohere":
      url = "https://api.cohere.com/v1/models";
      headers.Authorization = `Bearer ${key}`;
      picker = pickCohereModels;
      break;
    case "openrouter":
      url = "https://openrouter.ai/api/v1/models";
      picker = pickOpenRouterModels;
      break;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    if (provider === "zai") {
      modelCache.set(cacheKey, { models: [...ZAI_FALLBACK_MODELS], fetchedAt: Date.now() });
      return { ok: true, models: [...ZAI_FALLBACK_MODELS] };
    }
    const described = describeThrownError(err, allSecrets);
    return { ok: false, status: described.status, message: described.message };
  }

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    markCooldownForStatus(slotId, response.status);
    if (
      provider === "zai" &&
      response.status !== 401 &&
      response.status !== 403 &&
      response.status !== 429
    ) {
      modelCache.set(cacheKey, { models: [...ZAI_FALLBACK_MODELS], fetchedAt: Date.now() });
      return { ok: true, models: [...ZAI_FALLBACK_MODELS] };
    }
    if (
      provider === "cohere" &&
      response.status !== 401 &&
      response.status !== 403 &&
      response.status !== 429
    ) {
      return { ok: true, models: [...COHERE_PREFERRED_MODELS] };
    }
    return {
      ok: false,
      status: response.status,
      message: extractErrorMessage(rawText, response.status, allSecrets),
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (provider === "zai") return { ok: true, models: [...ZAI_FALLBACK_MODELS] };
    if (provider === "cohere") return { ok: true, models: [...COHERE_PREFERRED_MODELS] };
    return { ok: false, status: 502, message: "Invalid JSON from model discovery endpoint" };
  }

  const chosen = picker(payload);
  if (chosen.length === 0) {
    if (provider === "gemini") {
      modelCache.set(cacheKey, { models: [...GEMINI_MODEL_PRIORITY], fetchedAt: Date.now() });
      return { ok: true, models: [...GEMINI_MODEL_PRIORITY] };
    }
    if (provider === "zai") {
      modelCache.set(cacheKey, { models: [...ZAI_FALLBACK_MODELS], fetchedAt: Date.now() });
      return { ok: true, models: [...ZAI_FALLBACK_MODELS] };
    }
    if (provider === "cohere") {
      modelCache.set(cacheKey, { models: [...COHERE_PREFERRED_MODELS], fetchedAt: Date.now() });
      return { ok: true, models: [...COHERE_PREFERRED_MODELS] };
    }
    return { ok: false, status: 404, message: "No active compatible model found" };
  }

  modelCache.set(cacheKey, { models: chosen, fetchedAt: Date.now() });
  return { ok: true, models: chosen };
}

async function invokeProviderChat(
  provider: ProviderName,
  key: string,
  model: string,
  messages: readonly ChatMessage[],
  allSecrets: readonly string[],
  attachments?: readonly ChatAttachment[],
): Promise<ChatSuccess | UpstreamCallError> {
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  let url: string;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: unknown;
  let extractor: (payload: unknown) => string | null;
  const timeoutMs =
    provider === "gemini" && hasAttachments ? MULTIMODAL_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;

  switch (provider) {
    case "gemini":
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      body = buildGeminiPayload(messages, attachments);
      extractor = extractGeminiReply;
      break;
    case "groq":
      url = "https://api.groq.com/openai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages };
      extractor = extractOpenAICompatibleReply;
      break;
    case "mistral":
      url = "https://api.mistral.ai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages };
      extractor = extractOpenAICompatibleReply;
      break;
    case "sambanova":
      url = "https://api.sambanova.ai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages };
      extractor = extractOpenAICompatibleReply;
      break;
    case "zai":
      url = "https://api.z.ai/api/paas/v4/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages };
      extractor = extractOpenAICompatibleReply;
      break;
    case "cohere":
      url = "https://api.cohere.com/v2/chat";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages };
      extractor = extractCohereReply;
      break;
    case "openrouter":
      url = "https://openrouter.ai/api/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      headers["HTTP-Referer"] = OPENROUTER_REFERER;
      headers["X-Title"] = OPENROUTER_TITLE;
      body = { model, messages };
      extractor = extractOpenAICompatibleReply;
      break;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const described = describeThrownError(err, allSecrets);
    return {
      ok: false,
      status: described.status,
      stage: "fetch",
      errorName: described.errorName,
      errorMessage: described.errorMessage,
      message: described.message,
    };
  }

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    if (provider === "gemini") {
      const parsedErr = parseGeminiApiError(rawText, response.status, allSecrets);
      return {
        ok: false,
        status: response.status,
        stage: "gemini_api",
        geminiCode: parsedErr.geminiCode,
        geminiStatus: parsedErr.geminiStatus,
        message: parsedErr.message,
      };
    }
    return {
      ok: false,
      status: response.status,
      stage: "provider_api",
      message: extractErrorMessage(rawText, response.status, allSecrets),
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { ok: false, status: 502, message: "Invalid JSON from completion endpoint" };
  }

  const reply = extractor(payload);
  if (!reply) {
    return { ok: false, status: 502, message: "Empty completion response from provider" };
  }
  return { ok: true, reply };
}

async function runWithRotation(
  messages: readonly ChatMessage[],
  env: Env,
  attachments?: readonly ChatAttachment[],
): Promise<
  | { ok: true; result: GatewaySuccessResponse }
  | { ok: false; error: string; details: ProviderErrorDetail[] }
> {
  const allSecrets = getAllSecrets(env);
  if (allSecrets.length === 0) {
    return {
      ok: false,
      error: "No AI provider API keys configured",
      details: [],
    };
  }

  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const details: ProviderErrorDetail[] = [];

  for (const provider of PROVIDER_ORDER) {
    const keys = getProviderKeys(env, provider);
    if (keys.length === 0) continue;

    if (hasAttachments && provider !== "gemini") {
      details.push({
        provider,
        stage: "provider_filter",
        httpStatus: 415,
        message: "Skipped (text-only provider; multimodal attachments require Gemini)",
      });
      continue;
    }

    for (const key of keys) {
      const slotId = `${provider}:${fingerprintKey(key)}`;
      const keyState = getKeyStatus(slotId, key, Date.now());
      if (keyState.status === "invalid") {
        details.push({
          provider,
          stage: "key_check",
          httpStatus: 401,
          message: "Key skipped (invalid)",
        });
        continue;
      }
      if (keyState.status === "cooldown") {
        details.push({
          provider,
          stage: "key_check",
          httpStatus: 429,
          message: "Key temporarily skipped (cooldown active)",
        });
        continue;
      }

      const keyStart = Date.now();
      let discovery = await discoverModels(provider, key, slotId, false, allSecrets);
      if (!discovery.ok) {
        details.push({
          provider,
          stage: "discovery",
          httpStatus: discovery.status,
          message: truncateAndRedact(discovery.message, allSecrets),
        });
        continue;
      }

      if (provider === "openrouter") {
        const ordered: string[] = [];
        for (const candidate of [...discovery.models, ...OPENROUTER_FALLBACK_MODELS]) {
          if (!ordered.includes(candidate)) ordered.push(candidate);
        }
        const activeCandidates = ordered.filter(
          (candidate) => !isModelInCooldown(slotId, candidate, Date.now()),
        );
        if (activeCandidates.length === 0) {
          details.push({
            provider,
            stage: "key_check",
            httpStatus: 429,
            message: "Key/models temporarily skipped (cooldown active)",
          });
          continue;
        }
        let lastError: UpstreamCallError | null = null;
        let hitRateLimitOnAll = true;
        let stopKey = false;
        for (const candidate of activeCandidates) {
          const completion = await invokeProviderChat(
            provider,
            key,
            candidate,
            messages,
            allSecrets,
          );
          if (completion.ok) {
            return {
              ok: true,
              result: {
                reply: completion.reply,
                provider,
                model: candidate,
                latencyMs: Math.max(0, Date.now() - keyStart),
              },
            };
          }
          lastError = completion;
          if (completion.status === 429) {
            cooldownModel(slotId, candidate);
            continue;
          }
          hitRateLimitOnAll = false;
          if (completion.status === 404) {
            cooldownModel(slotId, candidate);
            continue;
          }
          if (completion.status === 503 || completion.status === 504) {
            stopKey = true;
            break;
          }
          markCooldownForStatus(slotId, completion.status);
          stopKey = true;
          break;
        }
        if (lastError && !stopKey && hitRateLimitOnAll && lastError.status === 429) {
          keyCooldowns.set(slotId, {
            kind: "cooldown",
            until: Date.now() + OPENROUTER_MODEL_COOLDOWN_MS,
          });
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      if (provider === "gemini") {
        let lastError: UpstreamCallError | null = null;
        let refreshedOnce = false;
        let candidates = orderGeminiModels(discovery.models, GEMINI_MODEL_PRIORITY);
        for (let i = 0; i < candidates.length; i++) {
          const model = candidates[i];
          const completion = await invokeProviderChat(
            provider,
            key,
            model,
            messages,
            allSecrets,
            attachments,
          );
          if (!completion.ok && completion.status === 404 && !refreshedOnce) {
            refreshedOnce = true;
            modelCache.delete(getModelCacheKey(provider, slotId));
            const refreshed = await discoverModels(provider, key, slotId, true, allSecrets);
            if (refreshed.ok && refreshed.models.length > 0) {
              discovery = refreshed;
              candidates = orderGeminiModels(discovery.models, GEMINI_MODEL_PRIORITY);
              i = -1;
              continue;
            }
          }
          if (completion.ok) {
            return {
              ok: true,
              result: {
                reply: completion.reply,
                provider,
                model,
                latencyMs: Math.max(0, Date.now() - keyStart),
              },
            };
          }
          lastError = completion;
          if (completion.status === 404 || completion.status === 503) continue;
          if (completion.status === 504) break;
          markCooldownForStatus(slotId, completion.status);
          break;
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      if (provider === "zai") {
        let lastError: UpstreamCallError | null = null;
        for (const model of discovery.models) {
          const completion = await invokeProviderChat(
            provider,
            key,
            model,
            messages,
            allSecrets,
          );
          if (completion.ok) {
            return {
              ok: true,
              result: {
                reply: completion.reply,
                provider,
                model,
                latencyMs: Math.max(0, Date.now() - keyStart),
              },
            };
          }
          lastError = completion;
          if (completion.status === 404 || completion.status === 503) continue;
          markCooldownForStatus(slotId, completion.status);
          break;
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      let model = discovery.models[0];
      let completion = await invokeProviderChat(
        provider,
        key,
        model,
        messages,
        allSecrets,
      );
      if (!completion.ok && completion.status === 404) {
        modelCache.delete(getModelCacheKey(provider, slotId));
        discovery = await discoverModels(provider, key, slotId, true, allSecrets);
        if (!discovery.ok) {
          details.push({
            provider,
            stage: "discovery",
            httpStatus: discovery.status,
            message: truncateAndRedact(discovery.message, allSecrets),
          });
          continue;
        }
        model = discovery.models[0];
        completion = await invokeProviderChat(
          provider,
          key,
          model,
          messages,
          allSecrets,
        );
      }
      if (completion.ok) {
        return {
          ok: true,
          result: {
            reply: completion.reply,
            provider,
            model,
            latencyMs: Math.max(0, Date.now() - keyStart),
          },
        };
      }
      markCooldownForStatus(slotId, completion.status);
      details.push(formatCompletionErrorDetail(provider, completion, allSecrets));
    }
  }

  return {
    ok: false,
    error: hasAttachments
      ? "Gemini is unavailable to process multimodal attachments"
      : "All AI providers are currently unavailable or rate-limited",
    details,
  };
}

interface ParsedSseDelta {
  text: string;
  error?: string;
}

type ProviderStreamOutcome =
  | { ok: true; latencyMs: number }
  | (UpstreamCallError & { emittedTokens: boolean });

function extractGeminiStreamDelta(payload: unknown): ParsedSseDelta {
  if (!payload || typeof payload !== "object") return { text: "" };
  const record = payload as Record<string, unknown>;
  if (record.error && typeof record.error === "object") {
    const errMsg = (record.error as { message?: unknown }).message;
    return {
      text: "",
      error: typeof errMsg === "string" && errMsg.length > 0 ? errMsg : "Gemini stream error",
    };
  }
  const candidates = record.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return { text: "" };
  const parts = (candidates[0] as { content?: { parts?: Array<{ text?: unknown }> } })?.content
    ?.parts;
  if (!Array.isArray(parts)) return { text: "" };
  const text = parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("");
  return { text };
}

function extractOpenAIStreamDelta(payload: unknown): ParsedSseDelta {
  if (!payload || typeof payload !== "object") return { text: "" };
  const record = payload as Record<string, unknown>;
  if (record.error !== undefined) {
    if (typeof record.error === "string" && record.error.length > 0) {
      return { text: "", error: record.error };
    }
    if (
      record.error &&
      typeof record.error === "object" &&
      typeof (record.error as { message?: unknown }).message === "string"
    ) {
      return { text: "", error: (record.error as { message: string }).message };
    }
    return { text: "", error: "Provider stream error" };
  }
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) return { text: "" };
  const choice = choices[0] as {
    delta?: { content?: unknown };
    message?: { content?: unknown };
    text?: unknown;
  };
  const rawContent = choice?.delta?.content ?? choice?.message?.content ?? choice?.text;
  if (typeof rawContent === "string") {
    return { text: rawContent };
  }
  if (Array.isArray(rawContent)) {
    const text = rawContent
      .map((item) => {
        if (typeof item === "string") return item;
        if (
          item &&
          typeof item === "object" &&
          typeof (item as { text?: unknown }).text === "string"
        ) {
          return (item as { text: string }).text;
        }
        return "";
      })
      .join("");
    return { text };
  }
  return { text: "" };
}

function extractCohereStreamDelta(payload: unknown): ParsedSseDelta {
  if (!payload || typeof payload !== "object") return { text: "" };
  const p = payload as Record<string, unknown>;
  if (p.type === "error" || p.error !== undefined) {
    const msg =
      typeof p.message === "string"
        ? p.message
        : typeof p.error === "string"
          ? p.error
          : typeof (p.error as { message?: unknown })?.message === "string"
            ? (p.error as { message: string }).message
            : "Cohere stream error";
    return { text: "", error: msg };
  }
  if (p.type === "content-delta") {
    const delta = p.delta as Record<string, unknown> | undefined;
    const msg = delta?.message as Record<string, unknown> | undefined;
    const content = msg?.content;
    if (content && typeof content === "object" && !Array.isArray(content)) {
      const t = (content as { text?: unknown }).text;
      if (typeof t === "string") return { text: t };
    }
    if (Array.isArray(content)) {
      const t = content
        .map((c) =>
          c && typeof c === "object" && typeof (c as { text?: unknown }).text === "string"
            ? (c as { text: string }).text
            : "",
        )
        .join("");
      return { text: t };
    }
    if (typeof delta?.text === "string") return { text: delta.text };
  }
  if (p.type === "text-generation" && typeof p.text === "string") {
    return { text: p.text };
  }
  return { text: "" };
}

async function consumeProviderSseStream(
  response: Response,
  provider: ProviderName,
  extractor: (payload: unknown) => ParsedSseDelta,
  allSecrets: readonly string[],
  onDelta: (text: string) => void,
  startMs: number,
): Promise<ProviderStreamOutcome> {
  if (!response.body) {
    return {
      ok: false,
      emittedTokens: false,
      status: 502,
      stage: "stream",
      message: "Empty response stream from provider",
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let dataLines: string[] = [];
  let emittedTokens = false;
  let streamError: string | null = null;

  const handleEventData = (rawEventData: string): void => {
    const trimmed = rawEventData.trim();
    if (trimmed.length === 0 || trimmed === "[DONE]") return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    const extracted = extractor(parsed);
    if (extracted.error) {
      streamError = truncateAndRedact(extracted.error, allSecrets, ERROR_MESSAGE_MAX_LEN);
      return;
    }
    if (extracted.text.length > 0) {
      emittedTokens = true;
      onDelta(extracted.text);
    }
  };

  const processChunkLines = (lines: readonly string[]): boolean => {
    for (const rawLine of lines) {
      const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
      if (line === "") {
        if (dataLines.length > 0) {
          handleEventData(dataLines.join("\n"));
          dataLines = [];
          if (streamError !== null) return false;
        }
        continue;
      }
      if (line.startsWith(":")) continue;
      if (line.startsWith("data:")) {
        const value = line.slice(5);
        dataLines.push(value.startsWith(" ") ? value.slice(1) : value);
      }
    }
    return true;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n");
        buffer = parts.pop() ?? "";
        if (!processChunkLines(parts)) {
          await reader.cancel().catch(() => undefined);
          return {
            ok: false,
            emittedTokens,
            status: 502,
            stage: provider === "gemini" ? "gemini_api" : "provider_api",
            message: streamError || "Upstream stream error",
          };
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.length > 0) {
      const tail = buffer.split("\n");
      if (!processChunkLines(tail)) {
        return {
          ok: false,
          emittedTokens,
          status: 502,
          stage: provider === "gemini" ? "gemini_api" : "provider_api",
          message: streamError || "Upstream stream error",
        };
      }
    }
    if (dataLines.length > 0) {
      handleEventData(dataLines.join("\n"));
      dataLines = [];
    } else if (!emittedTokens && buffer.trim().startsWith("{")) {
      handleEventData(buffer);
    }
    if (streamError !== null) {
      return {
        ok: false,
        emittedTokens,
        status: 502,
        stage: provider === "gemini" ? "gemini_api" : "provider_api",
        message: streamError,
      };
    }
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    const described = describeThrownError(err, allSecrets);
    return {
      ok: false,
      emittedTokens,
      status: described.status,
      stage: "stream",
      errorName: described.errorName,
      errorMessage: described.errorMessage,
      message: described.message,
    };
  }

  if (!emittedTokens) {
    return {
      ok: false,
      emittedTokens: false,
      status: 502,
      stage: "stream",
      message: "Empty completion stream from provider",
    };
  }

  return { ok: true, latencyMs: Math.max(0, Date.now() - startMs) };
}

async function invokeProviderChatStream(
  provider: ProviderName,
  key: string,
  model: string,
  messages: readonly ChatMessage[],
  allSecrets: readonly string[],
  onDelta: (text: string) => void,
  attachments?: readonly ChatAttachment[],
): Promise<ProviderStreamOutcome> {
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  let url: string;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: unknown;
  let extractor: (payload: unknown) => ParsedSseDelta;
  const timeoutMs =
    provider === "gemini" && hasAttachments ? MULTIMODAL_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;

  switch (provider) {
    case "gemini":
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`;
      body = buildGeminiPayload(messages, attachments);
      extractor = extractGeminiStreamDelta;
      break;
    case "groq":
      url = "https://api.groq.com/openai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages, stream: true };
      extractor = extractOpenAIStreamDelta;
      break;
    case "mistral":
      url = "https://api.mistral.ai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages, stream: true };
      extractor = extractOpenAIStreamDelta;
      break;
    case "sambanova":
      url = "https://api.sambanova.ai/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages, stream: true };
      extractor = extractOpenAIStreamDelta;
      break;
    case "zai":
      url = "https://api.z.ai/api/paas/v4/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages, stream: true };
      extractor = extractOpenAIStreamDelta;
      break;
    case "cohere":
      url = "https://api.cohere.com/v2/chat";
      headers.Authorization = `Bearer ${key}`;
      body = { model, messages, stream: true };
      extractor = extractCohereStreamDelta;
      break;
    case "openrouter":
      url = "https://openrouter.ai/api/v1/chat/completions";
      headers.Authorization = `Bearer ${key}`;
      headers["HTTP-Referer"] = OPENROUTER_REFERER;
      headers["X-Title"] = OPENROUTER_TITLE;
      body = { model, messages, stream: true };
      extractor = extractOpenAIStreamDelta;
      break;
  }

  const startMs = Date.now();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const described = describeThrownError(err, allSecrets);
    return {
      ok: false,
      emittedTokens: false,
      status: described.status,
      stage: "fetch",
      errorName: described.errorName,
      errorMessage: described.errorMessage,
      message: described.message,
    };
  }

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    if (provider === "gemini") {
      const parsedErr = parseGeminiApiError(rawText, response.status, allSecrets);
      return {
        ok: false,
        emittedTokens: false,
        status: response.status,
        stage: "gemini_api",
        geminiCode: parsedErr.geminiCode,
        geminiStatus: parsedErr.geminiStatus,
        message: parsedErr.message,
      };
    }
    return {
      ok: false,
      emittedTokens: false,
      status: response.status,
      stage: "provider_api",
      message: extractErrorMessage(rawText, response.status, allSecrets),
    };
  }

  return consumeProviderSseStream(response, provider, extractor, allSecrets, onDelta, startMs);
}

function sendSseEvent(
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  payload: unknown,
): void {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
}

async function runWithRotationStream(
  messages: readonly ChatMessage[],
  env: Env,
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  attachments?: readonly ChatAttachment[],
): Promise<void> {
  const allSecrets = getAllSecrets(env);
  if (allSecrets.length === 0) {
    sendSseEvent(controller, encoder, {
      type: "error",
      error: "No AI provider API keys configured",
      details: [],
    });
    return;
  }

  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const details: ProviderErrorDetail[] = [];

  const streamAttempt = async (
    provider: ProviderName,
    key: string,
    model: string,
    keyStart: number,
  ): Promise<
    | { status: "done" }
    | { status: "aborted_mid_stream" }
    | { status: "failed_before_token"; err: UpstreamCallError }
  > => {
    let metaSent = false;
    const outcome = await invokeProviderChatStream(
      provider,
      key,
      model,
      messages,
      allSecrets,
      (text) => {
        if (!metaSent) {
          metaSent = true;
          sendSseEvent(controller, encoder, { type: "meta", provider, model });
        }
        sendSseEvent(controller, encoder, { type: "delta", text });
      },
      provider === "gemini" ? attachments : undefined,
    );

    if (outcome.ok) {
      sendSseEvent(controller, encoder, {
        type: "done",
        provider,
        model,
        latencyMs: Math.max(0, Date.now() - keyStart),
      });
      return { status: "done" };
    }

    if (outcome.emittedTokens) {
      const detail = formatCompletionErrorDetail(provider, outcome, allSecrets);
      details.push(detail);
      sendSseEvent(controller, encoder, {
        type: "error",
        error: detail.message || "Upstream stream interrupted",
        details,
      });
      return { status: "aborted_mid_stream" };
    }

    return { status: "failed_before_token", err: outcome };
  };

  for (const provider of PROVIDER_ORDER) {
    const keys = getProviderKeys(env, provider);
    if (keys.length === 0) continue;

    if (hasAttachments && provider !== "gemini") {
      details.push({
        provider,
        stage: "provider_filter",
        httpStatus: 415,
        message: "Skipped (text-only provider; multimodal attachments require Gemini)",
      });
      continue;
    }

    for (const key of keys) {
      const slotId = `${provider}:${fingerprintKey(key)}`;
      const keyState = getKeyStatus(slotId, key, Date.now());
      if (keyState.status === "invalid") {
        details.push({
          provider,
          stage: "key_check",
          httpStatus: 401,
          message: "Key skipped (invalid)",
        });
        continue;
      }
      if (keyState.status === "cooldown") {
        details.push({
          provider,
          stage: "key_check",
          httpStatus: 429,
          message: "Key temporarily skipped (cooldown active)",
        });
        continue;
      }

      const keyStart = Date.now();
      let discovery = await discoverModels(provider, key, slotId, false, allSecrets);
      if (!discovery.ok) {
        details.push({
          provider,
          stage: "discovery",
          httpStatus: discovery.status,
          message: truncateAndRedact(discovery.message, allSecrets),
        });
        continue;
      }

      if (provider === "openrouter") {
        const ordered: string[] = [];
        for (const candidate of [...discovery.models, ...OPENROUTER_FALLBACK_MODELS]) {
          if (!ordered.includes(candidate)) ordered.push(candidate);
        }
        const activeCandidates = ordered.filter(
          (candidate) => !isModelInCooldown(slotId, candidate, Date.now()),
        );
        if (activeCandidates.length === 0) {
          details.push({
            provider,
            stage: "key_check",
            httpStatus: 429,
            message: "Key/models temporarily skipped (cooldown active)",
          });
          continue;
        }
        let lastError: UpstreamCallError | null = null;
        let hitRateLimitOnAll = true;
        let stopKey = false;
        for (const candidate of activeCandidates) {
          const attempt = await streamAttempt(provider, key, candidate, keyStart);
          if (attempt.status === "done" || attempt.status === "aborted_mid_stream") return;
          const completion = attempt.err;
          lastError = completion;
          if (completion.status === 429) {
            cooldownModel(slotId, candidate);
            continue;
          }
          hitRateLimitOnAll = false;
          if (completion.status === 404) {
            cooldownModel(slotId, candidate);
            continue;
          }
          if (completion.status === 503 || completion.status === 504) {
            stopKey = true;
            break;
          }
          markCooldownForStatus(slotId, completion.status);
          stopKey = true;
          break;
        }
        if (lastError && !stopKey && hitRateLimitOnAll && lastError.status === 429) {
          keyCooldowns.set(slotId, {
            kind: "cooldown",
            until: Date.now() + OPENROUTER_MODEL_COOLDOWN_MS,
          });
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      if (provider === "gemini") {
        let lastError: UpstreamCallError | null = null;
        let refreshedOnce = false;
        let candidates = orderGeminiModels(discovery.models, GEMINI_MODEL_PRIORITY);
        for (let i = 0; i < candidates.length; i++) {
          const model = candidates[i];
          const attempt = await streamAttempt(provider, key, model, keyStart);
          if (attempt.status === "done" || attempt.status === "aborted_mid_stream") return;
          const completion = attempt.err;
          if (completion.status === 404 && !refreshedOnce) {
            refreshedOnce = true;
            modelCache.delete(getModelCacheKey(provider, slotId));
            const refreshed = await discoverModels(provider, key, slotId, true, allSecrets);
            if (refreshed.ok && refreshed.models.length > 0) {
              discovery = refreshed;
              candidates = orderGeminiModels(discovery.models, GEMINI_MODEL_PRIORITY);
              i = -1;
              continue;
            }
          }
          lastError = completion;
          if (completion.status === 404 || completion.status === 503) continue;
          if (completion.status === 504) break;
          markCooldownForStatus(slotId, completion.status);
          break;
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      if (provider === "zai") {
        let lastError: UpstreamCallError | null = null;
        for (const model of discovery.models) {
          const attempt = await streamAttempt(provider, key, model, keyStart);
          if (attempt.status === "done" || attempt.status === "aborted_mid_stream") return;
          const completion = attempt.err;
          lastError = completion;
          if (completion.status === 404 || completion.status === 503) continue;
          markCooldownForStatus(slotId, completion.status);
          break;
        }
        if (lastError) {
          details.push(formatCompletionErrorDetail(provider, lastError, allSecrets));
        }
        continue;
      }

      let model = discovery.models[0];
      let attempt = await streamAttempt(provider, key, model, keyStart);
      if (attempt.status === "done" || attempt.status === "aborted_mid_stream") return;
      let completion = attempt.err;
      if (completion.status === 404) {
        modelCache.delete(getModelCacheKey(provider, slotId));
        discovery = await discoverModels(provider, key, slotId, true, allSecrets);
        if (!discovery.ok) {
          details.push({
            provider,
            stage: "discovery",
            httpStatus: discovery.status,
            message: truncateAndRedact(discovery.message, allSecrets),
          });
          continue;
        }
        model = discovery.models[0];
        attempt = await streamAttempt(provider, key, model, keyStart);
        if (attempt.status === "done" || attempt.status === "aborted_mid_stream") return;
        completion = attempt.err;
      }
      markCooldownForStatus(slotId, completion.status);
      details.push(formatCompletionErrorDetail(provider, completion, allSecrets));
    }
  }

  sendSseEvent(controller, encoder, {
    type: "error",
    error: hasAttachments
      ? "Gemini is unavailable to process multimodal attachments"
      : "All AI providers are currently unavailable or rate-limited",
    details,
  });
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !out.includes(trimmed)) {
        out.push(trimmed);
      }
    }
  }
  return out;
}

function safeJsonParse(raw: string, fallback: unknown): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeIntentPayload(raw: unknown): unknown {
  let current: unknown = raw ?? {};
  for (let i = 0; i < 3; i++) {
    if (typeof current !== "string") break;
    const trimmed = current.trim();
    if (trimmed.length === 0) return {};
    try {
      current = JSON.parse(trimmed) as unknown;
    } catch {
      return { text: current };
    }
  }
  if (current === null || current === undefined) return {};
  if (typeof current === "object") return current;
  return { value: current };
}

function parseIntentPayload(raw: string): unknown {
  return normalizeIntentPayload(raw);
}

function validateBusAnnounce(
  payload: unknown,
  nowMs: number,
): { ok: true; data: BusAnnouncement } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.app !== "string" || record.app.trim().length === 0) {
    return { ok: false, error: "app must be a non-empty string" };
  }
  if (typeof record.name !== "string" || record.name.trim().length === 0) {
    return { ok: false, error: "name must be a non-empty string" };
  }
  const app = record.app.trim();
  const name = record.name.trim();
  if (app.length > 128 || name.length > 128) {
    return { ok: false, error: "app and name must be 128 characters or fewer" };
  }
  return {
    ok: true,
    data: {
      app,
      name,
      capabilities: normalizeStringArray(record.capabilities),
      listensTo: normalizeStringArray(record.listensTo),
      lastSeen: nowMs,
    },
  };
}

function validateBusIntent(
  payload: unknown,
  nowMs: number,
): { ok: true; data: BusIntentInput } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  const record = payload as Record<string, unknown>;
  const requiredFields = ["id", "from", "to", "type"] as const;
  for (const field of requiredFields) {
    const val = record[field];
    if (typeof val !== "string" || val.trim().length === 0) {
      return { ok: false, error: `${field} must be a non-empty string` };
    }
  }
  const id = (record.id as string).trim();
  const from = (record.from as string).trim();
  const to = (record.to as string).trim();
  const type = (record.type as string).trim();
  const ts =
    typeof record.ts === "number" && Number.isFinite(record.ts) && record.ts > 0
      ? Math.floor(record.ts)
      : nowMs;
  const defaultTtl = to === "*" ? BUS_BROADCAST_TTL_MS : BUS_TTL_MS;
  const ttl =
    typeof record.ttl === "number" && Number.isFinite(record.ttl) && record.ttl > 0
      ? Math.floor(record.ttl)
      : defaultTtl;
  const priority =
    typeof record.priority === "string" && record.priority.trim().length > 0
      ? record.priority.trim()
      : typeof record.priority === "number" && Number.isFinite(record.priority)
        ? String(record.priority)
        : "normal";

  return {
    ok: true,
    data: {
      id,
      from,
      to,
      type,
      payload: normalizeIntentPayload(record.payload),
      requiresConfirm: Boolean(record.requiresConfirm),
      priority,
      ts,
      ttl,
    },
  };
}

function validateBusConfirm(
  payload: unknown,
): { ok: true; data: BusConfirmInput } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.intentId !== "string" || record.intentId.trim().length === 0) {
    return { ok: false, error: "intentId must be a non-empty string" };
  }
  if (typeof record.confirmed !== "boolean") {
    return { ok: false, error: "confirmed must be a boolean" };
  }
  return {
    ok: true,
    data: {
      intentId: record.intentId.trim(),
      confirmed: record.confirmed,
    },
  };
}

export class BusHub implements DurableObject {
  private readonly sql: SqlStorageLike;

  constructor(state: DurableObjectStateLike, env: Env) {
    void env;
    this.sql = state.storage.sql;
    this.ensureTables();
  }

  private ensureTables(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS intents (
        id TEXT PRIMARY KEY,
        to_app TEXT,
        from_app TEXT,
        type TEXT,
        payload TEXT,
        requires_confirm INTEGER,
        priority TEXT,
        ts INTEGER,
        ttl INTEGER,
        delivered INTEGER DEFAULT 0
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS registry (
        app TEXT PRIMARY KEY,
        name TEXT,
        capabilities TEXT,
        listens_to TEXT,
        last_seen INTEGER
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS confirmations (
        intent_id TEXT PRIMARY KEY,
        confirmed INTEGER,
        ts INTEGER
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS intent_deliveries (
        intent_id TEXT NOT NULL,
        app TEXT NOT NULL,
        PRIMARY KEY (intent_id, app)
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_messages (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        from_app TEXT,
        payload TEXT,
        ts INTEGER,
        ttl INTEGER
      )
    `);
    this.sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_room_ts ON room_messages(room_id, ts)
    `);
  }

  private pruneExpired(nowMs: number): void {
    this.sql.exec(
      `DELETE FROM intent_deliveries
       WHERE intent_id IN (SELECT id FROM intents WHERE (ts + ttl) <= ?)`,
      nowMs,
    );
    this.sql.exec(`DELETE FROM intents WHERE (ts + ttl) <= ?`, nowMs);
    this.sql.exec(`DELETE FROM room_messages WHERE (ts + ttl) <= ?`, nowMs);
  }

  async fetch(request: Request): Promise<Response> {
    try {
      this.ensureTables();
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method.toUpperCase();
      const nowMs = Date.now();

      if (method === "OPTIONS") {
        return preflightResponse();
      }

      if (path === "/bus/relay" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, BUS_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 10KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        const validation = validateBusIntent(parsed, nowMs);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, 400);
        }
        const intent = validation.data;
        this.pruneExpired(nowMs);
        this.sql.exec(
          `INSERT OR IGNORE INTO intents
             (id, to_app, from_app, type, payload, requires_confirm, priority, ts, ttl, delivered)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          intent.id,
          intent.to,
          intent.from,
          intent.type,
          JSON.stringify(intent.payload ?? {}),
          intent.requiresConfirm ? 1 : 0,
          intent.priority,
          intent.ts,
          intent.ttl,
        );
        return jsonResponse({ status: "queued", intentId: intent.id }, 200);
      }

      if (path === "/bus/poll" && method === "GET") {
        const app = (url.searchParams.get("app") ?? "").trim();
        if (app.length === 0) {
          return jsonResponse({ error: "app query parameter is required" }, 400);
        }
        const rawSince = url.searchParams.get("since");
        const since =
          rawSince !== null && Number.isFinite(Number(rawSince)) ? Number(rawSince) : 0;
        const rawLimit = url.searchParams.get("limit");
        let limit =
          rawLimit !== null && Number.isFinite(Number(rawLimit))
            ? Math.floor(Number(rawLimit))
            : BUS_DEFAULT_POLL_LIMIT;
        if (limit < 1) limit = 1;
        if (limit > BUS_MAX_POLL_LIMIT) limit = BUS_MAX_POLL_LIMIT;

        this.pruneExpired(nowMs);
        const rows = this.sql
          .exec<BusIntentRow>(
            `SELECT id, to_app, from_app, type, payload, requires_confirm, priority, ts, ttl, delivered
             FROM intents
             WHERE (to_app = ? OR (to_app = '*' AND from_app != ?))
               AND ts > ?
               AND delivered = 0
               AND (ts + ttl) > ?
               AND NOT EXISTS (
                 SELECT 1 FROM intent_deliveries d
                 WHERE d.intent_id = intents.id AND d.app = ?
               )
             ORDER BY ts ASC
             LIMIT ?`,
            app,
            app,
            since,
            nowMs,
            app,
            limit,
          )
          .toArray();

        const intents = rows.map((row) => {
          if (row.to_app === app) {
            this.sql.exec(`UPDATE intents SET delivered = 1 WHERE id = ?`, row.id);
          } else if (row.to_app === "*") {
            this.sql.exec(
              `INSERT OR IGNORE INTO intent_deliveries (intent_id, app) VALUES (?, ?)`,
              row.id,
              app,
            );
          }
          return {
            id: row.id,
            from: row.from_app,
            to: row.to_app,
            type: row.type,
            payload: parseIntentPayload(row.payload),
            requiresConfirm: Boolean(row.requires_confirm),
            priority: row.priority,
            ts: Number(row.ts),
            ttl: Number(row.ttl),
          };
        });

        return jsonResponse({ app, intents, ts: nowMs }, 200);
      }

      if (path === "/bus/intent" && method === "GET") {
        const intentId = (url.searchParams.get("id") ?? "").trim();
        if (intentId.length === 0) {
          return jsonResponse({ error: "id query parameter is required" }, 400);
        }
        this.pruneExpired(nowMs);
        const rows = this.sql
          .exec<BusIntentRow>(
            `SELECT id, to_app, from_app, type, payload, requires_confirm, priority, ts, ttl, delivered
             FROM intents
             WHERE id = ? AND (ts + ttl) > ?
             LIMIT 1`,
            intentId,
            nowMs,
          )
          .toArray();
        if (rows.length === 0) {
          return jsonResponse({ intent: null }, 200);
        }
        const row = rows[0];
        const confRows = this.sql
          .exec<{ confirmed: number }>(
            `SELECT confirmed FROM confirmations WHERE intent_id = ? LIMIT 1`,
            intentId,
          )
          .toArray();
        const confirmation: 0 | 1 | null =
          confRows.length === 0 ? null : confRows[0].confirmed ? 1 : 0;
        return jsonResponse(
          {
            intent: {
              id: row.id,
              from: row.from_app,
              to: row.to_app,
              type: row.type,
              payload: parseIntentPayload(row.payload),
              requiresConfirm: Boolean(row.requires_confirm),
              priority: row.priority,
              ts: Number(row.ts),
              ttl: Number(row.ttl),
            },
            confirmation,
          },
          200,
        );
      }

      if (path === "/bus/confirm" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, BUS_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 10KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        const validation = validateBusConfirm(parsed);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, 400);
        }
        const { intentId, confirmed } = validation.data;
        this.sql.exec(
          `INSERT INTO confirmations (intent_id, confirmed, ts)
           VALUES (?, ?, ?)
           ON CONFLICT(intent_id) DO UPDATE SET
             confirmed = excluded.confirmed,
             ts = excluded.ts`,
          intentId,
          confirmed ? 1 : 0,
          nowMs,
        );
        this.sql.exec(
          `UPDATE intents SET delivered = 1 WHERE id = ? AND to_app != '*'`,
          intentId,
        );
        return jsonResponse({ ok: true, intentId, confirmed }, 200);
      }

      if (path === "/bus/confirmations" && method === "GET") {
        const rawSince = url.searchParams.get("since");
        const since =
          rawSince !== null && Number.isFinite(Number(rawSince)) ? Number(rawSince) : 0;
        const rows = this.sql
          .exec<BusConfirmationRow>(
            `SELECT intent_id, confirmed, ts
             FROM confirmations
             WHERE ts > ?
             ORDER BY ts ASC
             LIMIT ?`,
            since,
            BUS_MAX_POLL_LIMIT,
          )
          .toArray();
        const confirmations = rows.map((row) => ({
          intentId: row.intent_id,
          confirmed: Boolean(row.confirmed),
          ts: Number(row.ts),
        }));
        return jsonResponse({ confirmations, ts: nowMs }, 200);
      }

      if (path === "/bus/announce" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, BUS_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 10KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        const validation = validateBusAnnounce(parsed, nowMs);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, 400);
        }
        const entry = validation.data;
        this.sql.exec(
          `INSERT INTO registry (app, name, capabilities, listens_to, last_seen)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(app) DO UPDATE SET
             name = excluded.name,
             capabilities = excluded.capabilities,
             listens_to = excluded.listens_to,
             last_seen = excluded.last_seen`,
          entry.app,
          entry.name,
          JSON.stringify(entry.capabilities),
          JSON.stringify(entry.listensTo),
          entry.lastSeen,
        );
        return jsonResponse({ status: "ok" }, 200);
      }

      if (path === "/bus/registry" && method === "GET") {
        const cutoff = nowMs - BUS_TTL_MS;
        this.sql.exec(`DELETE FROM registry WHERE last_seen <= ?`, cutoff);
        const rows = this.sql
          .exec<BusRegistryRow>(
            `SELECT app, name, capabilities, listens_to, last_seen
             FROM registry
             WHERE last_seen > ?
             ORDER BY last_seen DESC`,
            cutoff,
          )
          .toArray();
        const apps: BusAnnouncement[] = rows.map((row) => ({
          app: row.app,
          name: row.name,
          capabilities: normalizeStringArray(safeJsonParse(row.capabilities, [])),
          listensTo: normalizeStringArray(safeJsonParse(row.listens_to, [])),
          lastSeen: Number(row.last_seen),
        }));
        return jsonResponse({ status: "ok", apps }, 200);
      }

      if (path === "/bus/room/post" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, BUS_ROOM_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 16KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        const validation = validateBusRoomPost(parsed, nowMs);
        if (!validation.ok) {
          return jsonResponse({ error: validation.error }, validation.status);
        }
        const msg = validation.data;
        this.pruneExpired(nowMs);
        this.sql.exec(
          `INSERT OR IGNORE INTO room_messages
             (id, room_id, from_app, payload, ts, ttl)
           VALUES (?, ?, ?, ?, ?, ?)`,
          msg.id,
          msg.roomId,
          msg.from,
          msg.payloadJson,
          msg.ts,
          msg.ttl,
        );
        return jsonResponse(
          { ok: true, id: msg.id, roomId: msg.roomId, ts: msg.ts },
          200,
        );
      }

      if (path === "/bus/room/poll" && method === "GET") {
        const roomId = (url.searchParams.get("roomId") ?? "").trim();
        if (!BUS_ROOM_ID_REGEX.test(roomId)) {
          return jsonResponse(
            { error: "roomId must match [a-zA-Z0-9_.-]{1,64}" },
            400,
          );
        }
        const rawSince = url.searchParams.get("since");
        const since =
          rawSince !== null && Number.isFinite(Number(rawSince)) ? Number(rawSince) : 0;
        const rawLimit = url.searchParams.get("limit");
        let limit =
          rawLimit !== null && Number.isFinite(Number(rawLimit))
            ? Math.floor(Number(rawLimit))
            : BUS_DEFAULT_POLL_LIMIT;
        if (limit < 1) limit = 1;
        if (limit > BUS_MAX_POLL_LIMIT) limit = BUS_MAX_POLL_LIMIT;

        this.pruneExpired(nowMs);
        const rows = this.sql
          .exec<BusRoomMessageRow>(
            `SELECT id, room_id, from_app, payload, ts, ttl
             FROM room_messages
             WHERE room_id = ?
               AND ts > ?
               AND (ts + ttl) > ?
             ORDER BY ts ASC
             LIMIT ?`,
            roomId,
            since,
            nowMs,
            limit,
          )
          .toArray();

        const messages = rows.map((row) => ({
          id: row.id,
          roomId: row.room_id,
          from: row.from_app,
          payload: parseIntentPayload(row.payload),
          ts: Number(row.ts),
        }));

        return jsonResponse({ roomId, messages }, 200);
      }

      if (path === "/bus/room/info" && method === "GET") {
        const roomId = (url.searchParams.get("roomId") ?? "").trim();
        if (!BUS_ROOM_ID_REGEX.test(roomId)) {
          return jsonResponse(
            { error: "roomId must match [a-zA-Z0-9_.-]{1,64}" },
            400,
          );
        }
        this.pruneExpired(nowMs);
        const rows = this.sql
          .exec<{ cnt: number; last_ts: number | null }>(
            `SELECT COUNT(*) AS cnt, MAX(ts) AS last_ts
             FROM room_messages
             WHERE room_id = ? AND (ts + ttl) > ?`,
            roomId,
            nowMs,
          )
          .toArray();
        const count = rows.length > 0 ? Number(rows[0].cnt) : 0;
        const lastTs =
          rows.length > 0 && rows[0].last_ts !== null ? Number(rows[0].last_ts) : 0;
        return jsonResponse({ roomId, count, lastTs }, 200);
      }

      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      return jsonResponse({ error: truncateAndRedact(err) || "BusHub error" }, 500);
    }
  }
}

function validateBusRoomPost(
  payload: unknown,
  nowMs: number,
):
  | { ok: true; data: BusRoomMessageInput }
  | { ok: false; status: number; error: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object" };
  }
  const record = payload as Record<string, unknown>;
  const roomId = typeof record.roomId === "string" ? record.roomId.trim() : "";
  if (!BUS_ROOM_ID_REGEX.test(roomId)) {
    return {
      ok: false,
      status: 400,
      error: "roomId must match [a-zA-Z0-9_.-]{1,64}",
    };
  }
  const from = typeof record.from === "string" ? record.from.trim() : "";
  if (from.length === 0) {
    return { ok: false, status: 400, error: "from must be a non-empty string" };
  }
  const id =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id.trim()
      : crypto.randomUUID();
  const ts =
    typeof record.ts === "number" && Number.isFinite(record.ts) && record.ts > 0
      ? Math.floor(record.ts)
      : nowMs;
  const ttl =
    typeof record.ttl === "number" && Number.isFinite(record.ttl) && record.ttl > 0
      ? Math.floor(record.ttl)
      : BUS_TTL_MS;
  const normalizedPayload = normalizeIntentPayload(record.payload);
  const payloadJson = JSON.stringify(normalizedPayload ?? {});
  if (new TextEncoder().encode(payloadJson).byteLength > BUS_ROOM_MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "payload exceeds 12KB limit",
    };
  }
  return {
    ok: true,
    data: { id, roomId, from, payloadJson, ts, ttl },
  };
}

function normalizeSilaPhone(raw: string): string | null {
  let cleaned = raw.trim().replace(/[\s\-().\/]+/g, "");
  if (cleaned.length === 0) return null;
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (cleaned.startsWith("+")) {
    const digits = cleaned.slice(1).replace(/\D/g, "");
    if (digits.length < 4 || digits.length > 20) return null;
    return `+${digits}`;
  }
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 4 || digits.length > 20) return null;
  if (/^01\d{9}$/.test(digits)) {
    return `+20${digits.slice(1)}`;
  }
  if (/^201\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  return digits;
}

function extractSilaReportPrefix(normalizedPhone: string): string {
  const digits = normalizedPhone.startsWith("+")
    ? normalizedPhone.slice(1)
    : normalizedPhone;
  if (digits.startsWith("20") && digits.length >= 6) {
    const local = `0${digits.slice(2)}`;
    return local.slice(0, 4);
  }
  if (digits.length >= 6) return digits.slice(0, 4);
  return digits.slice(0, Math.min(3, digits.length));
}

function buildSilaLookupPrefixes(normalizedPhone: string): string[] {
  const digits = normalizedPhone.startsWith("+")
    ? normalizedPhone.slice(1)
    : normalizedPhone;
  const bases = [digits];
  if (digits.startsWith("20") && digits.length > 4) {
    bases.push(`0${digits.slice(2)}`);
  }
  const prefixes: string[] = [];
  for (const base of bases) {
    const maxLen = Math.min(6, base.length);
    for (let len = 2; len <= maxLen; len++) {
      const candidate = base.slice(0, len);
      if (!prefixes.includes(candidate)) {
        prefixes.push(candidate);
      }
    }
  }
  return prefixes;
}

function computeSilaSpamScore(
  spamReports: number,
  confirmVotes: number,
  hasConfirmedName: boolean,
): number {
  const raw = spamReports * 12;
  const discount = confirmVotes * 10 + (hasConfirmedName ? 15 : 0);
  return Math.max(0, Math.min(100, raw - discount));
}

function mergeSilaTags(existing: string[], additions: readonly string[]): string[] {
  const out = [...existing];
  for (const item of additions) {
    const trimmed = item.trim().slice(0, SILA_MAX_TAG_LEN);
    if (trimmed.length > 0 && !out.includes(trimmed) && out.length < SILA_MAX_TAGS) {
      out.push(trimmed);
    }
  }
  return out;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const arr = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export class SilaHub implements DurableObject {
  private readonly sql: SqlStorageLike;

  constructor(state: DurableObjectStateLike, env: Env) {
    void env;
    this.sql = state.storage.sql;
    this.ensureTables();
  }

  private ensureTables(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sila_numbers (
        phone TEXT PRIMARY KEY,
        phone_hash TEXT,
        name TEXT,
        tags TEXT,
        spam_reports INTEGER DEFAULT 0,
        confirm_votes INTEGER DEFAULT 0,
        spam_score INTEGER DEFAULT 0,
        last_reported INTEGER,
        last_seen INTEGER
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sila_prefixes (
        prefix TEXT PRIMARY KEY,
        spam_reports INTEGER DEFAULT 0,
        last_reported INTEGER
      )
    `);
  }

  private ensureSeededPrefixes(nowMs: number): void {
    const countRows = this.sql
      .exec<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM sila_prefixes`)
      .toArray();
    const count = countRows.length > 0 ? Number(countRows[0].cnt) : 0;
    if (count > 0) return;
    for (const entry of SILA_DEFAULT_PREFIXES) {
      this.sql.exec(
        `INSERT OR IGNORE INTO sila_prefixes (prefix, spam_reports, last_reported)
         VALUES (?, ?, ?)`,
        entry.prefix,
        entry.spamReports,
        nowMs,
      );
    }
  }

  private findHighestPrefixMatch(
    normalizedPhone: string,
  ): { prefix: string; spamReports: number } | null {
    const candidates = buildSilaLookupPrefixes(normalizedPhone);
    if (candidates.length === 0) return null;
    let best: { prefix: string; spamReports: number } | null = null;
    for (const candidate of candidates) {
      const rows = this.sql
        .exec<SilaPrefixRow>(
          `SELECT prefix, spam_reports, last_reported
           FROM sila_prefixes
           WHERE prefix = ?
           LIMIT 1`,
          candidate,
        )
        .toArray();
      if (rows.length > 0) {
        const spamReports = Number(rows[0].spam_reports);
        if (!best || spamReports > best.spamReports) {
          best = { prefix: rows[0].prefix, spamReports };
        }
      }
    }
    return best;
  }

  async fetch(request: Request): Promise<Response> {
    try {
      this.ensureTables();
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method.toUpperCase();
      const nowMs = Date.now();

      if (method === "OPTIONS") {
        return preflightResponse();
      }

      if (path === "/sila/lookup" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, SILA_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 10KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return jsonResponse({ error: "Request body must be a JSON object" }, 400);
        }
        const record = parsed as Record<string, unknown>;
        if (record.consent !== true) {
          return jsonResponse({ error: "CONSENT_REQUIRED" }, 400);
        }
        if (typeof record.phone !== "string") {
          return jsonResponse({ error: "INVALID_PHONE" }, 400);
        }
        const normalizedPhone = normalizeSilaPhone(record.phone);
        if (!normalizedPhone) {
          return jsonResponse({ error: "INVALID_PHONE" }, 400);
        }

        this.ensureSeededPrefixes(nowMs);
        const phoneHash = await sha256Hex(normalizedPhone);
        const prefixMatch = this.findHighestPrefixMatch(normalizedPhone);

        const rows = this.sql
          .exec<SilaNumberRow>(
            `SELECT phone, phone_hash, name, tags, spam_reports, confirm_votes, spam_score, last_reported, last_seen
             FROM sila_numbers
             WHERE phone = ?
             LIMIT 1`,
            normalizedPhone,
          )
          .toArray();

        if (rows.length === 0) {
          return jsonResponse(
            {
              found: false,
              phoneHash,
              spamScore: 0,
              reportsCount: 0,
              prefixMatch,
              source: "community",
            },
            200,
          );
        }

        const row = rows[0];
        this.sql.exec(
          `UPDATE sila_numbers SET last_seen = ? WHERE phone = ?`,
          nowMs,
          normalizedPhone,
        );
        const tags = normalizeStringArray(safeJsonParse(row.tags, []));
        const responseBody: Record<string, unknown> = {
          found: true,
          phoneHash: row.phone_hash || phoneHash,
          tags,
          spamScore: Number(row.spam_score),
          reportsCount: Number(row.spam_reports),
          prefixMatch,
          source: "community",
        };
        if (typeof row.name === "string" && row.name.trim().length > 0) {
          responseBody.name = row.name;
        }
        return jsonResponse(responseBody, 200);
      }

      if (path === "/sila/report" && method === "POST") {
        const bodyResult = await readTextWithByteLimit(request, SILA_MAX_BODY_BYTES);
        if (!bodyResult.ok) {
          return jsonResponse(
            {
              error:
                bodyResult.status === 413
                  ? "Request body exceeds 10KB limit"
                  : bodyResult.error,
            },
            bodyResult.status,
          );
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyResult.text);
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return jsonResponse({ error: "Request body must be a JSON object" }, 400);
        }
        const record = parsed as Record<string, unknown>;
        if (record.consent !== true) {
          return jsonResponse({ error: "CONSENT_REQUIRED" }, 400);
        }
        if (typeof record.phone !== "string") {
          return jsonResponse({ error: "INVALID_PHONE" }, 400);
        }
        const normalizedPhone = normalizeSilaPhone(record.phone);
        if (!normalizedPhone) {
          return jsonResponse({ error: "INVALID_PHONE" }, 400);
        }
        const action = record.action;
        if (
          action !== "spam" &&
          action !== "block" &&
          action !== "name" &&
          action !== "confirm"
        ) {
          return jsonResponse(
            { error: 'action must be "spam", "block", "name", or "confirm"' },
            400,
          );
        }
        const silaAction: SilaAction = action;
        const providedName =
          typeof record.name === "string" && record.name.trim().length > 0
            ? record.name.trim().slice(0, SILA_MAX_NAME_LEN)
            : null;
        const providedReason =
          typeof record.reason === "string" && record.reason.trim().length > 0
            ? record.reason.trim().slice(0, SILA_MAX_TAG_LEN)
            : null;

        this.ensureSeededPrefixes(nowMs);
        const phoneHash = await sha256Hex(normalizedPhone);
        const existingRows = this.sql
          .exec<SilaNumberRow>(
            `SELECT phone, phone_hash, name, tags, spam_reports, confirm_votes, spam_score, last_reported, last_seen
             FROM sila_numbers
             WHERE phone = ?
             LIMIT 1`,
            normalizedPhone,
          )
          .toArray();

        let name: string | null = existingRows.length > 0 ? existingRows[0].name : null;
        let tags: string[] =
          existingRows.length > 0
            ? normalizeStringArray(safeJsonParse(existingRows[0].tags, []))
            : [];
        let spamReports =
          existingRows.length > 0 ? Number(existingRows[0].spam_reports) : 0;
        let confirmVotes =
          existingRows.length > 0 ? Number(existingRows[0].confirm_votes) : 0;
        let lastReported =
          existingRows.length > 0 ? Number(existingRows[0].last_reported) : nowMs;

        const tagAdditions: string[] = [];
        if (silaAction === "spam" || silaAction === "block") {
          spamReports += 1;
          lastReported = nowMs;
          tagAdditions.push(silaAction);
          if (providedReason) tagAdditions.push(providedReason);

          const prefix = extractSilaReportPrefix(normalizedPhone);
          if (prefix.length >= 2) {
            this.sql.exec(
              `INSERT INTO sila_prefixes (prefix, spam_reports, last_reported)
               VALUES (?, 1, ?)
               ON CONFLICT(prefix) DO UPDATE SET
                 spam_reports = spam_reports + 1,
                 last_reported = excluded.last_reported`,
              prefix,
              nowMs,
            );
          }
        } else if (silaAction === "name") {
          if (providedName) name = providedName;
          if (providedReason) tagAdditions.push(providedReason);
        } else if (silaAction === "confirm") {
          confirmVotes += 1;
          if (providedName) name = providedName;
          if (providedReason) tagAdditions.push(providedReason);
        }

        tags = mergeSilaTags(tags, tagAdditions);
        const hasConfirmedName =
          confirmVotes > 0 && typeof name === "string" && name.trim().length > 0;
        const spamScore = computeSilaSpamScore(
          spamReports,
          confirmVotes,
          hasConfirmedName,
        );

        this.sql.exec(
          `INSERT INTO sila_numbers
             (phone, phone_hash, name, tags, spam_reports, confirm_votes, spam_score, last_reported, last_seen)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(phone) DO UPDATE SET
             phone_hash = excluded.phone_hash,
             name = excluded.name,
             tags = excluded.tags,
             spam_reports = excluded.spam_reports,
             confirm_votes = excluded.confirm_votes,
             spam_score = excluded.spam_score,
             last_reported = excluded.last_reported,
             last_seen = excluded.last_seen`,
          normalizedPhone,
          phoneHash,
          name,
          JSON.stringify(tags),
          spamReports,
          confirmVotes,
          spamScore,
          lastReported,
          nowMs,
        );

        return jsonResponse(
          { ok: true, spamScore, reportsCount: spamReports },
          200,
        );
      }

      if (path === "/sila/prefixes" && method === "GET") {
        this.ensureSeededPrefixes(nowMs);
        const rows = this.sql
          .exec<SilaPrefixRow>(
            `SELECT prefix, spam_reports, last_reported
             FROM sila_prefixes
             ORDER BY spam_reports DESC
             LIMIT 100`,
          )
          .toArray();
        const prefixes = rows.map((row) => ({
          prefix: row.prefix,
          spamReports: Number(row.spam_reports),
          lastReported: Number(row.last_reported),
        }));
        return jsonResponse({ prefixes, count: prefixes.length }, 200);
      }

      if (path === "/sila/stats" && method === "GET") {
        const countRows = this.sql
          .exec<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM sila_numbers`)
          .toArray();
        const totalNumbers = countRows.length > 0 ? Number(countRows[0].cnt) : 0;

        const reportRows = this.sql
          .exec<{ total: number }>(
            `SELECT COALESCE(SUM(spam_reports), 0) AS total FROM sila_numbers`,
          )
          .toArray();
        const totalReports = reportRows.length > 0 ? Number(reportRows[0].total) : 0;

        const tagRows = this.sql
          .exec<{ tags: string }>(`SELECT tags FROM sila_numbers`)
          .toArray();
        const tagCounts = new Map<string, number>();
        for (const row of tagRows) {
          const parsedTags = normalizeStringArray(safeJsonParse(row.tags, []));
          for (const tag of parsedTags) {
            tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
          }
        }
        const topTags = Array.from(tagCounts.entries())
          .map(([tag, count]) => ({ tag, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 20);

        return jsonResponse({ totalNumbers, totalReports, topTags }, 200);
      }

      return jsonResponse({ error: "Not found" }, 404);
    } catch (err) {
      return jsonResponse({ error: truncateAndRedact(err) || "SilaHub error" }, 500);
    }
  }
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContextLike): Promise<Response> {
    void ctx;
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      return preflightResponse();
    }

    if (path.startsWith("/bus/")) {
      const id = env.BUS_HUB.idFromName("global");
      const stub = env.BUS_HUB.get(id);
      return stub.fetch(request);
    }

    const clientIp = request.headers.get("cf-connecting-ip")?.trim() || "unknown";
    if (!checkRateLimit(ipRateLimits, clientIp, MAX_IP_REQUESTS_PER_MIN, Date.now())) {
      return jsonResponse({ error: "Rate limit exceeded for IP" }, 429);
    }

    if (path.startsWith("/sila/")) {
      if (path === "/sila/stats" && method === "GET") {
        if (!isAuthorizedDebugToken(url, env)) {
          return jsonResponse({ error: "Unauthorized" }, 401);
        }
      }
      const id = env.SILA_HUB.idFromName("global");
      const stub = env.SILA_HUB.get(id);
      return stub.fetch(request);
    }

    if (path === "/health" && method === "GET") {
      const providers = getConfiguredProviders(env);
      const totalKeys = providers.reduce(
        (sum, provider) => sum + getProviderKeys(env, provider).length,
        0,
      );
      return jsonResponse(
        {
          status: "ok",
          providers,
          totalKeys,
          geminiModelPriority: [...GEMINI_MODEL_PRIORITY],
        },
        200,
      );
    }

    if (path === "/admin/status" && method === "GET") {
      if (!isAuthorizedDebugToken(url, env)) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      return jsonResponse(buildKeyStatusSummary(env), 200);
    }

    if (path === "/test" && method === "GET") {
      if (!isAuthorizedDebugToken(url, env)) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const result = await runWithRotation([{ role: "user", content: TEST_PROMPT }], env);
      if (!result.ok) {
        return jsonResponse({ error: result.error, details: result.details }, 503);
      }
      return jsonResponse(result.result, 200);
    }

    if (path === "/debug/attachment" && method === "POST") {
      if (!isAuthorizedDebugToken(url, env)) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const bodyResult = await readTextWithByteLimit(request, MAX_BODY_BYTES);
      if (!bodyResult.ok) {
        return jsonResponse(
          {
            valid: false,
            stage: "size_check",
            reason: bodyResult.error,
            cleanLength: MAX_BODY_BYTES + 1,
            normalizedMime: null,
            base64Valid: false,
          },
          bodyResult.status,
        );
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(bodyResult.text);
      } catch {
        return jsonResponse(
          {
            valid: false,
            stage: "base64_decode",
            reason: "Invalid JSON body",
            cleanLength: 0,
            normalizedMime: null,
            base64Valid: false,
          },
          400,
        );
      }
      const report = debugInspectAttachment(parsed);
      return jsonResponse(report, report.valid ? 200 : report.stage === "size_check" ? 413 : 400);
    }

    if ((path === "/chat" || path === "/chat/stream") && method === "POST") {
      const bodyResult = await readTextWithByteLimit(request, MAX_BODY_BYTES);
      if (!bodyResult.ok) {
        if (bodyResult.status === 413) {
          const contentLen = Number(request.headers.get("content-length") ?? "0");
          return payloadTooLargeResponse(
            5,
            Number.isFinite(contentLen) && contentLen > 0 ? contentLen : MAX_BODY_BYTES + 1,
            "Request body exceeds 5MB limit",
          );
        }
        return jsonResponse(
          {
            error: bodyResult.error,
            details: [{ stage: "body_read", reason: bodyResult.error }],
          },
          bodyResult.status,
        );
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(bodyResult.text);
      } catch {
        return jsonResponse(
          {
            error: "Invalid JSON body",
            details: [{ stage: "parse", reason: "Invalid JSON body" }],
          },
          400,
        );
      }
      const validation = validateChatRequest(parsed);
      if (!validation.ok) {
        if (validation.details) {
          return jsonResponse(
            { error: validation.error, details: validation.details },
            validation.status,
          );
        }
        return jsonResponse({ error: validation.error }, validation.status);
      }
      if (
        !checkRateLimit(
          appRateLimits,
          validation.data.appId,
          MAX_APP_REQUESTS_PER_MIN,
          Date.now(),
        )
      ) {
        return jsonResponse(
          {
            error: "Rate limit exceeded for appId",
            details: [{ stage: "rate_limit", field: "appId", reason: "Rate limit exceeded" }],
          },
          429,
        );
      }
      const effectiveSystemPrompt = appendModesDirective(
        validation.data.systemPrompt,
        validation.data.modes,
      );
      const messages = applySystemPrompt(
        validation.data.messages,
        effectiveSystemPrompt,
      );

      if (path === "/chat/stream") {
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              await runWithRotationStream(
                messages,
                env,
                controller,
                encoder,
                validation.data.attachments,
              );
            } catch (err) {
              const message = truncateAndRedact(err, getAllSecrets(env)) || "Stream error";
              sendSseEvent(controller, encoder, {
                type: "error",
                error: message,
                details: [{ stage: "stream", message }],
              });
            } finally {
              try {
                controller.close();
              } catch {
                // Stream already closed.
              }
            }
          },
        });
        return new Response(stream, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          },
        });
      }

      const result = await runWithRotation(messages, env, validation.data.attachments);
      if (!result.ok) {
        return jsonResponse({ error: result.error, details: result.details }, 503);
      }
      return jsonResponse(result.result, 200);
    }

    return jsonResponse({ error: "Not found" }, 404);
  },
};
