const PROVIDER_ORDER = [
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

const CORS_HEADERS = {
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
];

const GROQ_PREFERRED_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3-32b",
];

const MISTRAL_PREFERRED_MODELS = [
  "mistral-small-latest",
  "open-mistral-nemo",
  "pixtral-12b-2409",
];

const SAMBANOVA_PREFERRED_MODELS = [
  "Meta-Llama-3.1-8B-Instruct",
  "Llama-3.3-70B-Instruct",
  "Meta-Llama-3.3-70B-Instruct",
];

const ZAI_FALLBACK_MODELS = ["glm-4.5-flash", "glm-4-flash"];
const ZAI_PREFERRED_MODELS = ["glm-4.5-flash", "glm-4-flash", "glm-4-air"];

const COHERE_PREFERRED_MODELS = [
  "command-a-03-2025",
  "command-r-plus-08-2024",
  "command-r7b-12-2024",
  "command-r",
];

const OPENROUTER_FALLBACK_MODELS = [
  "deepseek/deepseek-chat-v3-0324:free",
  "google/gemma-3-27b-it:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "meta-llama/llama-3.3-70b-instruct:free",
];

const modelCache = new Map();
const keyCooldowns = new Map();
const modelCooldowns = new Map();
const ipRateLimits = new Map();
const appRateLimits = new Map();

function parseKeys(raw) {
  if (typeof raw !== "string" || raw.length === 0) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function getProviderKeys(env, provider) {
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
    default:
      return [];
  }
}

function getConfiguredProviders(env) {
  return PROVIDER_ORDER.filter((provider) => getProviderKeys(env, provider).length > 0);
}

function getAllSecrets(env) {
  const secrets = [];
  for (const provider of PROVIDER_ORDER) {
    secrets.push(...getProviderKeys(env, provider));
  }
  return secrets;
}

function isValidLookingKey(key) {
  return key.length >= 10 && !/\s/.test(key);
}

function fingerprintKey(key) {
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

function getKeySuffix(key) {
  return key.length <= 4 ? "****" : key.slice(-4);
}

function redactSecrets(input, extraSecrets) {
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

function truncateAndRedact(input, extraSecrets, maxLen = ERROR_MESSAGE_MAX_LEN) {
  const redacted = redactSecrets(input, extraSecrets).replace(/\s+/g, " ").trim();
  if (redacted.length <= maxLen) return redacted;
  if (maxLen <= 3) return redacted.slice(0, maxLen);
  return `${redacted.slice(0, maxLen - 3)}...`;
}

function timingSafeEqual(a, b) {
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

function isAuthorizedDebugToken(url, env) {
  const expected = typeof env.DEBUG_TOKEN === "string" ? env.DEBUG_TOKEN : "";
  const provided = url.searchParams.get("token") ?? "";
  return expected.length > 0 && timingSafeEqual(provided, expected);
}

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function preflightResponse() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS },
  });
}

function checkRateLimit(buckets, key, limit, nowMs) {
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

async function readTextWithByteLimit(request, maxBytes) {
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
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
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

function validateChatRequest(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  if (typeof payload.appId !== "string" || payload.appId.trim().length === 0) {
    return { ok: false, error: "appId must be a non-empty string" };
  }
  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return { ok: false, error: "messages must be a non-empty array" };
  }
  const messages = [];
  let hasNonSystem = false;
  for (let i = 0; i < payload.messages.length; i++) {
    const msg = payload.messages[i];
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
      return { ok: false, error: `messages[${i}] must be an object` };
    }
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
  let systemPrompt;
  if (payload.systemPrompt !== undefined) {
    if (typeof payload.systemPrompt !== "string") {
      return { ok: false, error: "systemPrompt must be a string when provided" };
    }
    if (payload.systemPrompt.trim().length > 0) {
      systemPrompt = payload.systemPrompt;
    }
  }
  return {
    ok: true,
    data: { appId: payload.appId.trim(), messages, systemPrompt },
  };
}

function applySystemPrompt(messages, systemPrompt) {
  if (typeof systemPrompt === "string" && systemPrompt.length > 0) {
    return [{ role: "system", content: systemPrompt }, ...messages];
  }
  return [...messages];
}

function extractArrayField(payload, key) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const value = payload[key];
  return Array.isArray(value) ? value : [];
}

function orderByPreference(ids, preferred) {
  const ordered = [];
  for (const name of preferred) {
    if (ids.includes(name) && !ordered.includes(name)) ordered.push(name);
  }
  for (const id of ids) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
}

function isLikelyChatModel(id) {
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

function isDisallowedGeminiModel(id) {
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

function pickGeminiModels(payload) {
  const models = extractArrayField(payload, "models");
  const candidates = [];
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
  const ordered = [];
  for (const preferred of GEMINI_PREFERRED_MODELS) {
    if (candidates.includes(preferred)) ordered.push(preferred);
  }
  const nonSpecialized = (id) => {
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

function extractActiveIds(payload) {
  const models = extractArrayField(payload, "data");
  const ids = [];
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

function pickGroqModels(payload) {
  const activeIds = extractActiveIds(payload);
  if (activeIds.length === 0) return [];
  const chatIds = activeIds.filter(isLikelyChatModel);
  return orderByPreference(chatIds.length > 0 ? chatIds : activeIds, GROQ_PREFERRED_MODELS);
}

function pickMistralModels(payload) {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  const chatIds = ids.filter(isLikelyChatModel);
  return orderByPreference(chatIds.length > 0 ? chatIds : ids, MISTRAL_PREFERRED_MODELS);
}

function pickSambaNovaModels(payload) {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  return orderByPreference(ids, SAMBANOVA_PREFERRED_MODELS);
}

function pickZaiModels(payload) {
  const ids = extractActiveIds(payload);
  if (ids.length === 0) return [];
  return orderByPreference(ids, ZAI_PREFERRED_MODELS);
}

function pickCohereModels(payload) {
  const entries = [
    ...extractArrayField(payload, "models"),
    ...extractArrayField(payload, "data"),
  ];
  const ids = [];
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

function supportsTextOutput(model) {
  const out = model?.architecture?.output_modalities;
  if (Array.isArray(out)) return out.includes("text");
  const modality = model?.architecture?.modality;
  if (typeof modality === "string" && modality.length > 0) {
    const parts = modality.split("->");
    const outPart = parts.length > 1 ? parts[1] : parts[0];
    return outPart.toLowerCase().includes("text");
  }
  return true;
}

function pickOpenRouterModels(payload) {
  const models = extractArrayField(payload, "data");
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
  const chatIds = textFree.map((m) => m.id.trim()).filter(isLikelyChatModel);
  const pool = chatIds.length > 0 ? chatIds : textFree.map((m) => m.id.trim());
  return orderByPreference(pool, OPENROUTER_FALLBACK_MODELS);
}

function buildGeminiPayload(messages, model) {
  const systemParts = [];
  const contents = [];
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
  const generationConfig = {
    temperature: GEMINI_TEMPERATURE,
    maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
  };
  if (typeof model === "string" && model.toLowerCase().includes("2.5")) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }
  const body = { contents, generationConfig };
  if (systemParts.length > 0) {
    body.systemInstruction = {
      parts: [{ text: systemParts.join("\n\n") }],
    };
  }
  return body;
}

function extractGeminiReply(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("");
  return text.trim().length > 0 ? text : null;
}

function extractOpenAICompatibleReply(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content.trim().length > 0 ? content : null;
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && typeof item.text === "string") {
          return item.text;
        }
        return "";
      })
      .join("");
    return joined.trim().length > 0 ? joined : null;
  }
  return null;
}

function extractCohereReply(payload) {
  const content = payload?.message?.content;
  if (!Array.isArray(content) || content.length === 0) return null;
  if (typeof content[0]?.text === "string" && content[0].text.trim().length > 0) {
    return content[0].text;
  }
  const joined = content
    .map((item) => (typeof item?.text === "string" ? item.text : ""))
    .join("");
  return joined.trim().length > 0 ? joined : null;
}

function extractErrorMessage(rawText, status, allSecrets) {
  const fallback = `HTTP ${status}`;
  if (!rawText) return fallback;
  try {
    const parsed = JSON.parse(rawText);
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

function getKeyStatus(slotId, key, nowMs) {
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

function buildKeyStatusSummary(env) {
  const nowMs = Date.now();
  const keys = [];
  const providers = [];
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

function markCooldownForStatus(slotId, status) {
  if (status === 503 || status === 504) return;
  const nowMs = Date.now();
  if (status === 401 || status === 403) {
    keyCooldowns.set(slotId, { kind: "invalid", until: nowMs + INVALID_COOLDOWN_MS });
  } else if (status === 429 || (status >= 500 && status <= 599)) {
    keyCooldowns.set(slotId, { kind: "cooldown", until: nowMs + EXHAUSTED_COOLDOWN_MS });
  }
}

function isModelInCooldown(slotId, model, nowMs) {
  const cacheKey = `${slotId}:${model}`;
  const until = modelCooldowns.get(cacheKey);
  if (until === undefined) return false;
  if (nowMs >= until) {
    modelCooldowns.delete(cacheKey);
    return false;
  }
  return true;
}

function cooldownModel(slotId, model) {
  modelCooldowns.set(`${slotId}:${model}`, Date.now() + OPENROUTER_MODEL_COOLDOWN_MS);
}

function describeThrownError(err, allSecrets) {
  if (err && typeof err === "object") {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { status: 504, message: "Upstream request timed out" };
    }
    if (typeof err.message === "string" && err.message.length > 0) {
      return { status: 502, message: truncateAndRedact(err.message, allSecrets) };
    }
  }
  return { status: 502, message: "Upstream network error" };
}

function getModelCacheKey(provider, slotId) {
  return provider === "openrouter" ? provider : slotId;
}

async function discoverModels(provider, key, slotId, forceRefresh, allSecrets) {
  const cacheKey = getModelCacheKey(provider, slotId);
  const nowMs = Date.now();
  if (!forceRefresh) {
    const cached = modelCache.get(cacheKey);
    if (cached && cached.models.length > 0 && nowMs - cached.fetchedAt < MODEL_CACHE_TTL_MS) {
      return { ok: true, models: cached.models };
    }
  }

  let url;
  const headers = {};
  let picker;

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
    default:
      return { ok: false, status: 500, message: "Unknown provider" };
  }

  let response;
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

  let payload;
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

async function invokeProviderChat(provider, key, model, messages, allSecrets) {
  let url;
  const headers = { "Content-Type": "application/json" };
  let body;
  let extractor;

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
    default:
      return { ok: false, status: 500, message: "Unknown provider" };
  }

  let response;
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

  let payload;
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

async function runWithRotation(messages, env) {
  const allSecrets = getAllSecrets(env);
  if (allSecrets.length === 0) {
    return {
      ok: false,
      error: "No AI provider API keys configured",
      details: [],
    };
  }

  const details = [];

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
        const ordered = [];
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
        let lastError = null;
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
        let lastError = null;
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
        let lastError = null;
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

export default {
  async fetch(request, env, ctx) {
    void ctx;
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      return preflightResponse();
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
      const result = await runWithRotation(
        [{ role: "user", content: TEST_PROMPT }],
        env,
      );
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
      let parsed;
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
