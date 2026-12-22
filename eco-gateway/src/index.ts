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

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequestBody {
  appId: string;
  messages: ChatMessage[];
  systemPrompt?: string;
}

export interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete?(key: string): Promise<void>;
  list?(options?: {
    prefix?: string;
    cursor?: string;
  }): Promise<{
    keys: Array<{ name: string }>;
    list_complete?: boolean;
    cursor?: string;
  }>;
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
  BUS_KV?: KvNamespaceLike;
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
  provider: ProviderName;
  httpStatus: number;
  message: string;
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

interface GeminiPayload {
  contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }>;
  systemInstruction?: {
    parts: Array<{ text: string }>;
  };
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    thinkingConfig?: {
      thinkingBudget: number;
    };
  };
}

interface BusAnnouncement {
  app: string;
  name: string;
  capabilities: string[];
  listensTo: string[];
  lastSeen: number;
}

interface BusMemoryAnnouncement {
  entry: BusAnnouncement;
  expiresAt: number;
}

interface BusIntent {
  id: string;
  from: string;
  to: string;
  type: string;
  payload: unknown;
  requiresConfirm: boolean;
  priority: string | number;
  ts: number;
  ttl: number;
  offlineCapable: boolean;
}

interface StoredBusIntent extends BusIntent {
  _expiresAt?: number;
  _deliveredTo?: string[];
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
const MAX_BODY_BYTES = 50 * 1024;
const MAX_IP_REQUESTS_PER_MIN = 100;
const MAX_APP_REQUESTS_PER_MIN = 120;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MODEL_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const EXHAUSTED_COOLDOWN_MS = 20 * 1000;
const OPENROUTER_MODEL_COOLDOWN_MS = 30 * 1000;
const INVALID_COOLDOWN_MS = 60 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 25000;
const ERROR_MESSAGE_MAX_LEN = 120;
const GEMINI_MAX_OUTPUT_TOKENS = 800;
const GEMINI_TEMPERATURE = 0.7;
const OPENROUTER_REFERER = "https://eco-chat.logicart.workers.dev";
const OPENROUTER_TITLE = "EcoEcosystem";

const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const GEMINI_PREFERRED_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
  "gemini-1.5-flash-8b",
  "gemini-1.5-flash",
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

// LogicArt Family Bus constants & in-memory fallback stores (used when env.BUS_KV is unbound)
const BUS_TTL_SEC = 24 * 60 * 60;
const BUS_TTL_MS = BUS_TTL_SEC * 1000;
const BUS_MAX_BODY_BYTES = 10 * 1024;
const BUS_MAX_QUEUE_SIZE = 100;
const BUS_MAX_IP_REQUESTS_PER_MIN = 120;
const BUS_MAX_APP_REQUESTS_PER_MIN = 240;
const BUS_DEFAULT_POLL_LIMIT = 50;
const BUS_MAX_POLL_LIMIT = 100;
const BUS_REG_PREFIX = "bus:reg:";
const BUS_QUEUE_PREFIX = "bus:queue:";
const BUS_DEDUPE_PREFIX = "bus:dedupe:";

const busIpRateLimits = new Map<string, RateLimitBucket>();
const busAppRateLimits = new Map<string, RateLimitBucket>();
const busRegistry = new Map<string, BusMemoryAnnouncement>();
const busQueues = new Map<string, StoredBusIntent[]>();
const busDedupe = new Map<string, number>();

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
    .replace(/Bearer\s+[^\s"',;)]+/gi, "Bearer [REDACTED]");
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

async function readTextWithByteLimit(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: "Request body exceeds 50KB limit" };
    }
  }
  if (!request.body) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      return { ok: false, status: 413, error: "Request body exceeds 50KB limit" };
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
          return { ok: false, status: 413, error: "Request body exceeds 50KB limit" };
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

function validateChatRequest(
  payload: unknown,
): { ok: true; data: ChatRequestBody } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.appId !== "string" || record.appId.trim().length === 0) {
    return { ok: false, error: "appId must be a non-empty string" };
  }
  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return { ok: false, error: "messages must be a non-empty array" };
  }
  const messages: ChatMessage[] = [];
  let hasNonSystem = false;
  for (let i = 0; i < record.messages.length; i++) {
    const item = record.messages[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: `messages[${i}] must be an object` };
    }
    const msg = item as Record<string, unknown>;
    if (msg.role !== "user" && msg.role !== "assistant" && msg.role !== "system") {
      return {
        ok: false,
        error: `messages[${i}].role must be "user", "assistant", or "system"`,
      };
    }
    if (typeof msg.content !== "string") {
      return { ok: false, error: `messages[${i}].content must be a string` };
    }
    if (msg.role !== "system") hasNonSystem = true;
    messages.push({ role: msg.role, content: msg.content });
  }
  if (!hasNonSystem) {
    return {
      ok: false,
      error: "messages must contain at least one user or assistant message",
    };
  }
  let systemPrompt: string | undefined;
  if (record.systemPrompt !== undefined) {
    if (typeof record.systemPrompt !== "string") {
      return { ok: false, error: "systemPrompt must be a string when provided" };
    }
    if (record.systemPrompt.trim().length > 0) {
      systemPrompt = record.systemPrompt;
    }
  }
  return {
    ok: true,
    data: { appId: record.appId.trim(), messages, systemPrompt },
  };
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
  return (
    lower === "gemini-flash-latest" ||
    lower === "gemini-2.5-pro" ||
    lower.includes("pro") ||
    lower.includes("preview") ||
    lower.includes("latest") ||
    lower.includes("thinking")
  );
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
  const ordered: string[] = [];
  for (const preferred of GEMINI_PREFERRED_MODELS) {
    if (candidates.includes(preferred)) ordered.push(preferred);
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

function buildGeminiPayload(messages: readonly ChatMessage[], model?: string): GeminiPayload {
  const systemParts: string[] = [];
  const contents: GeminiPayload["contents"] = [];
  for (const message of messages) {
    if (message.role === "system") {
      if (message.content.length > 0) systemParts.push(message.content);
      continue;
    }
    contents.push({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    });
  }
  const generationConfig: GeminiPayload["generationConfig"] = {
    temperature: GEMINI_TEMPERATURE,
    maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
  };
  if (typeof model === "string" && model.toLowerCase().includes("2.5")) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }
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
): { status: number; message: string } {
  if (err && typeof err === "object") {
    const name = (err as { name?: unknown }).name;
    if (name === "TimeoutError" || name === "AbortError") {
      return { status: 504, message: "Upstream request timed out" };
    }
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.length > 0) {
      return { status: 502, message: truncateAndRedact(msg, allSecrets) };
    }
  }
  return { status: 502, message: "Upstream network error" };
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
): Promise<ChatSuccess | UpstreamCallError> {
  let url: string;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: unknown;
  let extractor: (payload: unknown) => string | null;

  switch (provider) {
    case "gemini":
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      body = buildGeminiPayload(messages, model);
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
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    const described = describeThrownError(err, allSecrets);
    return { ok: false, status: described.status, message: described.message };
  }

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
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

  const details: ProviderErrorDetail[] = [];

  for (const provider of PROVIDER_ORDER) {
    const keys = getProviderKeys(env, provider);
    if (keys.length === 0) continue;

    for (const key of keys) {
      const slotId = `${provider}:${fingerprintKey(key)}`;
      const keyState = getKeyStatus(slotId, key, Date.now());
      if (keyState.status === "invalid") {
        details.push({ provider, httpStatus: 401, message: "Key skipped (invalid)" });
        continue;
      }
      if (keyState.status === "cooldown") {
        details.push({
          provider,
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
          details.push({
            provider,
            httpStatus: lastError.status,
            message: truncateAndRedact(lastError.message, allSecrets),
          });
        }
        continue;
      }

      if (provider === "gemini") {
        let lastError: UpstreamCallError | null = null;
        let refreshedOnce = false;
        for (let i = 0; i < discovery.models.length; i++) {
          const model = discovery.models[i];
          const completion = await invokeProviderChat(
            provider,
            key,
            model,
            messages,
            allSecrets,
          );
          if (!completion.ok && completion.status === 404 && !refreshedOnce) {
            refreshedOnce = true;
            modelCache.delete(getModelCacheKey(provider, slotId));
            const refreshed = await discoverModels(provider, key, slotId, true, allSecrets);
            if (refreshed.ok && refreshed.models.length > 0) {
              discovery = refreshed;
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
          if (completion.status === 503) continue;
          if (completion.status === 504) break;
          markCooldownForStatus(slotId, completion.status);
          break;
        }
        if (lastError) {
          details.push({
            provider,
            httpStatus: lastError.status,
            message: truncateAndRedact(lastError.message, allSecrets),
          });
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
          details.push({
            provider,
            httpStatus: lastError.status,
            message: truncateAndRedact(lastError.message, allSecrets),
          });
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
      details.push({
        provider,
        httpStatus: completion.status,
        message: truncateAndRedact(completion.message, allSecrets),
      });
    }
  }

  return {
    ok: false,
    error: "All AI providers are currently unavailable or rate-limited",
    details,
  };
}

function getBusKv(env: Env): KvNamespaceLike | null {
  const kv = env?.BUS_KV;
  if (
    kv &&
    typeof kv === "object" &&
    typeof kv.get === "function" &&
    typeof kv.put === "function"
  ) {
    return kv;
  }
  return null;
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

function pruneBusMemoryMaps(nowMs: number): void {
  for (const [app, record] of busRegistry) {
    if (!record || nowMs >= record.expiresAt) {
      busRegistry.delete(app);
    }
  }
  if (busDedupe.size > 4096) {
    for (const [id, expiresAt] of busDedupe) {
      if (nowMs >= expiresAt) {
        busDedupe.delete(id);
      }
    }
  }
}

async function busPutAnnouncement(
  kv: KvNamespaceLike | null,
  entry: BusAnnouncement,
  nowMs: number,
): Promise<void> {
  if (kv) {
    await kv.put(`${BUS_REG_PREFIX}${entry.app}`, JSON.stringify(entry), {
      expirationTtl: BUS_TTL_SEC,
    });
    return;
  }
  pruneBusMemoryMaps(nowMs);
  busRegistry.set(entry.app, { entry, expiresAt: nowMs + BUS_TTL_MS });
}

async function busListAnnouncements(
  kv: KvNamespaceLike | null,
  nowMs: number,
): Promise<BusAnnouncement[]> {
  if (kv && typeof kv.list === "function") {
    const entries: BusAnnouncement[] = [];
    let cursor: string | undefined;
    do {
      const page = await kv.list(
        cursor ? { prefix: BUS_REG_PREFIX, cursor } : { prefix: BUS_REG_PREFIX },
      );
      const keys = Array.isArray(page?.keys) ? page.keys : [];
      for (const meta of keys) {
        if (!meta || typeof meta.name !== "string") continue;
        const raw = await kv.get(meta.name);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as BusAnnouncement;
          if (parsed && typeof parsed.app === "string") {
            entries.push(parsed);
          }
        } catch {
          // Ignore corrupted registry entries.
        }
      }
      cursor = page && !page.list_complete ? page.cursor : undefined;
    } while (cursor);
    return entries.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  }
  pruneBusMemoryMaps(nowMs);
  return Array.from(busRegistry.values())
    .map((record) => record.entry)
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
}

async function busHasDedupe(
  kv: KvNamespaceLike | null,
  id: string,
  nowMs: number,
): Promise<boolean> {
  if (kv) {
    const existing = await kv.get(`${BUS_DEDUPE_PREFIX}${id}`);
    return existing !== null && existing !== undefined;
  }
  const expiresAt = busDedupe.get(id);
  if (expiresAt === undefined) return false;
  if (nowMs >= expiresAt) {
    busDedupe.delete(id);
    return false;
  }
  return true;
}

async function busSetDedupe(
  kv: KvNamespaceLike | null,
  id: string,
  nowMs: number,
): Promise<void> {
  if (kv) {
    await kv.put(`${BUS_DEDUPE_PREFIX}${id}`, "1", {
      expirationTtl: BUS_TTL_SEC,
    });
    return;
  }
  pruneBusMemoryMaps(nowMs);
  busDedupe.set(id, nowMs + BUS_TTL_MS);
}

async function busReadQueue(
  kv: KvNamespaceLike | null,
  target: string,
  nowMs: number,
): Promise<StoredBusIntent[]> {
  let items: StoredBusIntent[] = [];
  if (kv) {
    const raw = await kv.get(`${BUS_QUEUE_PREFIX}${target}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) items = parsed as StoredBusIntent[];
      } catch {
        items = [];
      }
    }
  } else {
    const existing = busQueues.get(target);
    if (Array.isArray(existing)) items = existing;
  }
  return items.filter(
    (item) => item && typeof item === "object" && (!item._expiresAt || nowMs < item._expiresAt),
  );
}

async function busWriteQueue(
  kv: KvNamespaceLike | null,
  target: string,
  items: StoredBusIntent[],
): Promise<void> {
  const trimmed = items.slice(-BUS_MAX_QUEUE_SIZE);
  if (kv) {
    if (trimmed.length === 0 && typeof kv.delete === "function") {
      await kv.delete(`${BUS_QUEUE_PREFIX}${target}`);
    } else {
      await kv.put(`${BUS_QUEUE_PREFIX}${target}`, JSON.stringify(trimmed), {
        expirationTtl: BUS_TTL_SEC,
      });
    }
    return;
  }
  if (trimmed.length === 0) {
    busQueues.delete(target);
  } else {
    busQueues.set(target, trimmed);
  }
}

async function busEnqueue(
  kv: KvNamespaceLike | null,
  target: string,
  storedItem: StoredBusIntent,
  nowMs: number,
): Promise<void> {
  const queue = await busReadQueue(kv, target, nowMs);
  queue.push(storedItem);
  await busWriteQueue(kv, target, queue);
}

function stripInternalBusFields(item: StoredBusIntent): BusIntent {
  return {
    id: item.id,
    from: item.from,
    to: item.to,
    type: item.type,
    payload: item.payload,
    requiresConfirm: item.requiresConfirm,
    priority: item.priority,
    ts: item.ts,
    ttl: item.ttl,
    offlineCapable: item.offlineCapable,
  };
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
  const ts = typeof record.ts === "number" && Number.isFinite(record.ts) ? record.ts : nowMs;
  return {
    ok: true,
    data: {
      app,
      name,
      capabilities: normalizeStringArray(record.capabilities),
      listensTo: normalizeStringArray(record.listensTo),
      lastSeen: ts > 0 ? Math.max(ts, nowMs) : nowMs,
    },
  };
}

function validateBusIntent(
  payload: unknown,
  nowMs: number,
): { ok: true; data: BusIntent } | { ok: false; error: string } {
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
  const ts = typeof record.ts === "number" && Number.isFinite(record.ts) ? record.ts : nowMs;
  const ttl =
    typeof record.ttl === "number" && Number.isFinite(record.ttl) && record.ttl > 0
      ? record.ttl
      : BUS_TTL_SEC;
  const priority =
    typeof record.priority === "string" || typeof record.priority === "number"
      ? record.priority
      : "normal";

  return {
    ok: true,
    data: {
      id,
      from,
      to,
      type,
      payload: record.payload === undefined ? {} : record.payload,
      requiresConfirm: Boolean(record.requiresConfirm),
      priority,
      ts,
      ttl,
      offlineCapable: Boolean(record.offlineCapable),
    },
  };
}

async function handleBusRequest(
  request: Request,
  env: Env,
  url: URL,
  path: string,
  method: string,
): Promise<Response> {
  const nowMs = Date.now();
  const clientIp = request.headers.get("cf-connecting-ip")?.trim() || "unknown";
  if (!checkRateLimit(busIpRateLimits, clientIp, BUS_MAX_IP_REQUESTS_PER_MIN, nowMs)) {
    return jsonResponse({ error: "Rate limit exceeded for IP" }, 429);
  }

  const kv = getBusKv(env);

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
    if (
      !checkRateLimit(
        busAppRateLimits,
        validation.data.app,
        BUS_MAX_APP_REQUESTS_PER_MIN,
        nowMs,
      )
    ) {
      return jsonResponse({ error: "Rate limit exceeded for app" }, 429);
    }
    await busPutAnnouncement(kv, validation.data, nowMs);
    return jsonResponse({ status: "ok" }, 200);
  }

  if (path === "/bus/registry" && method === "GET") {
    const apps = await busListAnnouncements(kv, nowMs);
    return jsonResponse({ status: "ok", apps }, 200);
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
    if (!checkRateLimit(busAppRateLimits, intent.from, BUS_MAX_APP_REQUESTS_PER_MIN, nowMs)) {
      return jsonResponse({ error: "Rate limit exceeded for from app" }, 429);
    }

    if (await busHasDedupe(kv, intent.id, nowMs)) {
      return jsonResponse({ status: "delivered", intentId: intent.id }, 200);
    }
    await busSetDedupe(kv, intent.id, nowMs);

    const stored: StoredBusIntent = { ...intent, _expiresAt: nowMs + BUS_TTL_MS };

    if (intent.to === "*") {
      const registered = await busListAnnouncements(kv, nowMs);
      for (const appEntry of registered) {
        if (appEntry.app !== intent.from) {
          await busEnqueue(kv, appEntry.app, stored, nowMs);
        }
      }
      await busEnqueue(kv, "*", { ...stored, _deliveredTo: [] }, nowMs);
      return jsonResponse({ status: "queued", intentId: intent.id }, 200);
    }

    await busEnqueue(kv, intent.to, stored, nowMs);
    return jsonResponse({ status: "queued", intentId: intent.id }, 200);
  }

  if (path === "/bus/poll" && method === "GET") {
    const app = (url.searchParams.get("app") ?? "").trim();
    if (app.length === 0) {
      return jsonResponse({ error: "app query parameter is required" }, 400);
    }
    const rawSince = url.searchParams.get("since");
    const since = rawSince !== null && Number.isFinite(Number(rawSince)) ? Number(rawSince) : 0;
    const rawLimit = url.searchParams.get("limit");
    let limit =
      rawLimit !== null && Number.isFinite(Number(rawLimit))
        ? Math.floor(Number(rawLimit))
        : BUS_DEFAULT_POLL_LIMIT;
    if (limit < 1) limit = 1;
    if (limit > BUS_MAX_POLL_LIMIT) limit = BUS_MAX_POLL_LIMIT;

    const directQueue = await busReadQueue(kv, app, nowMs);
    const directMatched: StoredBusIntent[] = [];
    const directRemaining: StoredBusIntent[] = [];
    const deliveredIds = new Set<string>();

    for (const item of directQueue) {
      if (item.ts > since && directMatched.length < limit) {
        directMatched.push(item);
        deliveredIds.add(item.id);
      } else {
        directRemaining.push(item);
      }
    }

    if (directMatched.length > 0 || directRemaining.length !== directQueue.length) {
      await busWriteQueue(kv, app, directRemaining);
    }

    const broadcastQueue = await busReadQueue(kv, "*", nowMs);
    const broadcastMatched: StoredBusIntent[] = [];
    let broadcastDirty = false;
    const updatedBroadcast: StoredBusIntent[] = [];

    for (const item of broadcastQueue) {
      const seenBy = Array.isArray(item._deliveredTo) ? item._deliveredTo : [];
      if (deliveredIds.has(item.id) && !seenBy.includes(app)) {
        updatedBroadcast.push({ ...item, _deliveredTo: [...seenBy, app] });
        broadcastDirty = true;
        continue;
      }
      const alreadyDeliveredHere = deliveredIds.has(item.id) || seenBy.includes(app);
      if (
        item.from !== app &&
        !alreadyDeliveredHere &&
        item.ts > since &&
        directMatched.length + broadcastMatched.length < limit
      ) {
        broadcastMatched.push(item);
        deliveredIds.add(item.id);
        updatedBroadcast.push({ ...item, _deliveredTo: [...seenBy, app] });
        broadcastDirty = true;
      } else {
        updatedBroadcast.push(item);
      }
    }

    if (broadcastDirty) {
      await busWriteQueue(kv, "*", updatedBroadcast);
    }

    const intents = [...directMatched, ...broadcastMatched]
      .sort((a, b) => a.ts - b.ts)
      .map(stripInternalBusFields);

    return jsonResponse({ app, intents, ts: nowMs }, 200);
  }

  return jsonResponse({ error: "Not found" }, 404);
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
      return handleBusRequest(request, env, url, path, method);
    }

    const clientIp = request.headers.get("cf-connecting-ip")?.trim() || "unknown";
    if (!checkRateLimit(ipRateLimits, clientIp, MAX_IP_REQUESTS_PER_MIN, Date.now())) {
      return jsonResponse({ error: "Rate limit exceeded for IP" }, 429);
    }

    if (path === "/health" && method === "GET") {
      const providers = getConfiguredProviders(env);
      const totalKeys = providers.reduce(
        (sum, provider) => sum + getProviderKeys(env, provider).length,
        0,
      );
      return jsonResponse({ status: "ok", providers, totalKeys }, 200);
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

    if (path === "/chat" && method === "POST") {
      const bodyResult = await readTextWithByteLimit(request, MAX_BODY_BYTES);
      if (!bodyResult.ok) {
        return jsonResponse({ error: bodyResult.error }, bodyResult.status);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(bodyResult.text);
      } catch {
        return jsonResponse({ error: "Invalid JSON body" }, 400);
      }
      const validation = validateChatRequest(parsed);
      if (!validation.ok) {
        return jsonResponse({ error: validation.error }, 400);
      }
      if (
        !checkRateLimit(
          appRateLimits,
          validation.data.appId,
          MAX_APP_REQUESTS_PER_MIN,
          Date.now(),
        )
      ) {
        return jsonResponse({ error: "Rate limit exceeded for appId" }, 429);
      }
      const messages = applySystemPrompt(
        validation.data.messages,
        validation.data.systemPrompt,
      );
      const result = await runWithRotation(messages, env);
      if (!result.ok) {
        return jsonResponse({ error: result.error, details: result.details }, 503);
      }
      return jsonResponse(result.result, 200);
    }

    return jsonResponse({ error: "Not found" }, 404);
  },
};
