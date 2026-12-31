import { GATEWAY_URL, REQUEST_TIMEOUT_MS } from "../config";
import { OWNER_CONTEXT_HEADER, buildOwnerContextBlock } from "../owner/ownerDefaults";
import {
  parseGatewayErrorPayload,
  parseGatewaySuccessPayload,
  parseSseLine,
  type ChatErrorState,
  type GatewayRequestBody,
  type GatewaySuccessResponse,
  type SseEvent,
} from "../utils/chat";

export const MAX_RETRY_ATTEMPTS = 3;
export const RETRY_BACKOFF_MS: readonly number[] = [1000, 3000, 7000];
export const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([429, 500, 502, 503, 504]);
export const NON_RETRYABLE_STATUSES: ReadonlySet<number> = new Set([400, 401, 403, 413]);

export const NEUTRAL_IMAGE_CONTEXT_BLOCK = `[سياق الصورة الحالية]
الصورة المرفقة لا تطابق المالك.
أنت لا تعرف الشخص الموجود في الصورة إطلاقاً.
قواعد صارمة:
- ممنوع منعاً باتاً أن تقول إن الشخص في الصورة هو المالك أو المبرمج.
- إذا سأل المستخدم "مين ده؟" أو "من هذا؟":
  * إذا كان الشخص المشهور في الصورة معروفاً (ميسي، رونالدو، فنان، عالم...) فعرّفه باختصار.
  * إذا كان شخصاً عادياً → رد فقط: "لا أعرف هذا الشخص."
- ممنوع وصف ملامح الوجه أو التعليق على شكل الشخص.
- لا تفترض أن مرسل الرسالة هو الشخص الموجود في الصورة.`;

export const OWNER_FACE_CONFIRMATION_BLOCK = `[تأكيد بصمة الوجه]
بصمة الوجه في الصورة تطابق المالك: المهندس أحمد محمد سعد الدين.
إذا سأل "مين ده؟" → "ده المهندس أحمد محمد سعد الدين، مؤسس شركة LogicArt ومطور منظومة LogicArt OS."
إذا قال "ده أنا" → "أهلاً يا أحمد، تشرفنا!"`;

export const GLOBAL_TONE_RULES_BLOCK = `[قواعد النبرة]
- كن ذكياً، ودوداً، مباشراً، ومختصراً.
- ممنوع المبالغة المصرية: لا "منور"، لا "عاشت الأسامي"، لا "يا باشمهندس"، لا "يا هندسة"، لا "عبقري البرمجة"، لا "منور الدنيا"، لا "يا صديقي" في كل جملة.
- ممنوع التعليق على الطعام أو الملابس أو المكان في الصورة إلا إذا طلب المستخدم ذلك صراحة.`;

export const FORBIDDEN_OWNER_TERMS: readonly string[] = [
  "أحمد",
  "سعد الدين",
  "المهندس",
  "مؤسس LogicArt",
  "01067736353",
  "logicart.dev@gmail.com",
  "دور المالك",
];

function appendGlobalToneRules(prompt: string): string {
  const base = prompt.trim();
  if (base.includes("[قواعد النبرة]")) return base;
  return base ? `${base}\n\n${GLOBAL_TONE_RULES_BLOCK}` : GLOBAL_TONE_RULES_BLOCK;
}

/**
 * Removes every owner-identity block and forbidden owner keyword from systemPrompt.
 * Used as a strict hard gate when an image attachment does not match the owner face.
 */
export function stripOwnerIdentityFromPrompt(systemPrompt: string): string {
  let text = systemPrompt ?? "";

  // Drop the entire baked-in owner block up to the next non-owner section marker or end
  text = text.replace(
    /\[بيانات المالك\s*[—–-]\s*LogicArt\][\s\S]*?(?=\n\n\[(?!قواعد صارمة للتعرف على الوجوه|قواعد النبرة\s*[—–-]\s*LogicArt|تأكيد بصمة الوجه)|$)/g,
    ""
  );
  // Drop standalone owner/face/tone blocks if present elsewhere
  text = text.replace(
    /\[تأكيد بصمة الوجه\][\s\S]*?(?=\n\n\[|$)/g,
    ""
  );
  text = text.replace(
    /\[قواعد صارمة للتعرف على الوجوه\][\s\S]*?(?=\n\n\[|$)/g,
    ""
  );
  text = text.replace(
    /\[قواعد النبرة\s*[—–-]\s*LogicArt\][\s\S]*?(?=\n\n\[|$)/g,
    ""
  );
  // Drop explicit user name / memory lines mentioning the owner
  text = text
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("اسم المستخدم:")) return false;
      if (
        /(?:أحمد|احمد|سعد الدين|المهندس|مؤسس\s+(?:شركة\s+)?LogicArt|01067736353|logicart\.dev@gmail\.com|دور المالك)/i.test(
          trimmed
        )
      ) {
        return false;
      }
      return true;
    })
    .join("\n");

  // Defense-in-depth literal scrubbing
  const literalPatterns = [
    /مؤسس\s+شركة\s+LogicArt/gi,
    /مؤسس\s+LogicArt/gi,
    /أحمد\s+محمد\s+سعد\s+الدين/g,
    /سعد\s+الدين/g,
    /أحمد/g,
    /احمد/g,
    /المهندس/g,
    /01067736353/g,
    /logicart\.dev@gmail\.com/gi,
    /دور\s+المالك/g,
  ];
  for (const re of literalPatterns) {
    text = text.replace(re, "");
  }

  return text.replace(/\n{3,}/g, "\n\n").trim();
}

export interface HardGateAttachmentInput {
  type: string;
  faceMatch?: "owner" | "unknown" | "none" | null;
}

export interface HardGateResolution {
  systemPrompt: string;
  hasImage: boolean;
  hasOwnerFace: boolean;
  hasUnknownOrOtherFace: boolean;
}

export function applyFaceMatchHardGate(
  rawSystemPrompt: string,
  context?: {
    attachments?: ReadonlyArray<HardGateAttachmentInput>;
    faceMatchTag?: "OWNER" | "UNKNOWN" | "NONE" | null;
    messages?: ReadonlyArray<{ role: string; content: string }>;
  }
): HardGateResolution {
  const attachments = context?.attachments ?? [];
  const hasImage = attachments.some((a) => a.type === "image");

  const faceMatches = attachments
    .filter((a) => a.type === "image")
    .map((a) => a.faceMatch);

  const lastUserContent = (() => {
    const msgs = context?.messages ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") return msgs[i].content ?? "";
    }
    return "";
  })();

  const tagFromMsg = /^\s*\[FACE_MATCH:\s*(OWNER|UNKNOWN|NONE)\]/.exec(lastUserContent)?.[1] as
    | "OWNER"
    | "UNKNOWN"
    | "NONE"
    | undefined;
  const effectiveTag = context?.faceMatchTag ?? tagFromMsg ?? null;

  const hasOwnerFace =
    hasImage && (faceMatches.includes("owner") || effectiveTag === "OWNER");
  const hasUnknownOrOtherFace = hasImage && !hasOwnerFace;

  let systemPrompt: string;

  if (hasUnknownOrOtherFace) {
    const stripped = stripOwnerIdentityFromPrompt(rawSystemPrompt);
    systemPrompt = appendGlobalToneRules(
      stripped
        ? `${NEUTRAL_IMAGE_CONTEXT_BLOCK}\n\n${stripped}`
        : NEUTRAL_IMAGE_CONTEXT_BLOCK
    );
  } else if (hasOwnerFace) {
    const baseWithOwner = prependOwnerContext(rawSystemPrompt);
    const withConfirm = baseWithOwner.includes("[تأكيد بصمة الوجه]")
      ? baseWithOwner
      : `${OWNER_FACE_CONFIRMATION_BLOCK}\n\n${baseWithOwner}`;
    systemPrompt = appendGlobalToneRules(withConfirm);
  } else {
    systemPrompt = appendGlobalToneRules(prependOwnerContext(rawSystemPrompt));
  }

  return {
    systemPrompt,
    hasImage,
    hasOwnerFace,
    hasUnknownOrOtherFace,
  };
}

export function prependOwnerContext(systemPrompt: string): string {
  const base = (systemPrompt ?? "").trim();
  if (base.startsWith(OWNER_CONTEXT_HEADER) || base.includes(OWNER_CONTEXT_HEADER)) {
    return base;
  }
  const ownerBlock = buildOwnerContextBlock();
  return base ? `${ownerBlock}\n\n${base}` : ownerBlock;
}

export function isRetryableStatus(status: number | undefined): boolean {
  if (typeof status !== "number") return false;
  if (NON_RETRYABLE_STATUSES.has(status)) return false;
  return RETRYABLE_STATUSES.has(status);
}

export function isRetryableError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "TimeoutError") return true;
    if (/network|fetch|timeout|timed out|ECONNRESET/i.test(err.message)) return true;
  }
  return false;
}

export function getFriendlyArabicError(
  status: number | undefined,
  fallback: string,
  isNetwork = false
): string {
  if (status === 429) {
    return "الخدمة مزدحمة الآن (ضغط طلبات مؤقت). جرّب مرة أخرى بعد لحظات.";
  }
  if (status === 503 || status === 502) {
    return "الخادم غير متاح مؤقتاً الآن. جرّب إعادة المحاولة بعد قليل.";
  }
  if (status === 504) {
    return "انتهت مهلة الرد من الخادم. جرّب إعادة المحاولة.";
  }
  if (status === 413) {
    return "حجم الطلب كبير على البوابة. صغّر الصور.";
  }
  if (isNetwork) {
    return "تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم اضغط إعادة المحاولة.";
  }
  return fallback;
}

export function formatRetryBannerText(attempt: number, maxAttempts = MAX_RETRY_ATTEMPTS): string {
  return `جاري إعادة المحاولة تلقائياً... (محاولة ${attempt}/${maxAttempts})`;
}

export interface RetryRequestOptions {
  signal?: AbortSignal;
  errorCopy: string;
  onRetry?: (attempt: number, maxAttempts: number) => void;
  onDelta?: (delta: string, accumulated: string) => void;
  onStreamReset?: () => void;
  backoffMs?: readonly number[];
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  timeoutMs?: number;
  faceMatchTag?: "OWNER" | "UNKNOWN" | "NONE" | null;
}

export type RetryRequestResult =
  | { ok: true; data: GatewaySuccessResponse; attempts: number }
  | { ok: false; aborted: true; partialReply?: string; attempts: number }
  | { ok: false; aborted: false; error: ChatErrorState; partialReply?: string; attempts: number };

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function executeNonStreamOnce(
  payload: GatewayRequestBody,
  externalSignal: AbortSignal | undefined,
  errorCopy: string,
  timeoutMs: number
): Promise<
  | { kind: "ok"; data: GatewaySuccessResponse }
  | { kind: "aborted" }
  | { kind: "error"; error: ChatErrorState; retryable: boolean }
> {
  if (externalSignal?.aborted) return { kind: "aborted" };

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${GATEWAY_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
      const friendly = getFriendlyArabicError(response.status, errorCopy, false);
      return {
        kind: "error",
        error: parseGatewayErrorPayload(
          parsed,
          friendly,
          response.status,
          parsed === null ? rawText : undefined
        ),
        retryable: isRetryableStatus(response.status),
      };
    }

    const success = parseGatewaySuccessPayload(parsed);
    if (!success) {
      return {
        kind: "error",
        error: { message: errorCopy },
        retryable: true,
      };
    }

    return { kind: "ok", data: success };
  } catch (err) {
    if (controller.signal.aborted && !timedOut) {
      return { kind: "aborted" };
    }
    const isTimeout = timedOut || (err instanceof Error && err.name === "TimeoutError");
    const isNetwork = !isTimeout && isRetryableError(err);
    return {
      kind: "error",
      error: {
        message: getFriendlyArabicError(isTimeout ? 504 : undefined, errorCopy, isNetwork),
        ...(isTimeout ? { httpStatus: 504 } : {}),
      },
      retryable: isTimeout || isRetryableError(err),
    };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

async function executeStreamOnce(
  payload: GatewayRequestBody,
  options: RetryRequestOptions,
  timeoutMs: number
): Promise<
  | { kind: "ok"; data: GatewaySuccessResponse }
  | { kind: "aborted"; partialReply?: string }
  | { kind: "pre_delta_error"; error: ChatErrorState; retryable: boolean }
  | { kind: "mid_stream_error"; error: ChatErrorState; partialReply: string }
> {
  if (options.signal?.aborted) return { kind: "aborted" };

  const controller = new AbortController();
  let timedOut = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  const cancelActiveReader = () => {
    if (reader) {
      try {
        void reader.cancel();
      } catch {
        // Ignore cancel failures
      }
    }
  };

  const onExternalAbort = () => {
    controller.abort();
    cancelActiveReader();
  };
  options.signal?.addEventListener("abort", onExternalAbort, { once: true });

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
    cancelActiveReader();
  }, timeoutMs * 2);

  let accumulated = "";
  let receivedDelta = false;
  let provider = "unknown";
  let model = "unknown";
  let latencyMs = 0;
  let streamError: ChatErrorState | null = null;
  let streamErrorStatus: number | undefined;
  const startedAt = Date.now();

  try {
    const response = await fetch(`${GATEWAY_URL}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      const rawText = await response.text().catch(() => "");
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = null;
        }
      }
      const friendly = getFriendlyArabicError(response.status, options.errorCopy, false);
      return {
        kind: "pre_delta_error",
        error: parseGatewayErrorPayload(
          parsed,
          friendly,
          response.status,
          parsed === null ? rawText : undefined
        ),
        retryable: isRetryableStatus(response.status) || response.status === 404 || response.status === 405,
      };
    }

    reader = response.body.getReader();
    if (controller.signal.aborted) {
      cancelActiveReader();
      return { kind: "aborted", partialReply: accumulated || undefined };
    }

    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const handleEvent = (ev: SseEvent | null) => {
      if (!ev) return;
      if (ev.type === "meta") {
        provider = ev.provider;
        model = ev.model;
      } else if (ev.type === "delta") {
        if (ev.text.length > 0) {
          receivedDelta = true;
          accumulated += ev.text;
          options.onDelta?.(ev.text, accumulated);
        }
      } else if (ev.type === "done") {
        if (ev.provider) provider = ev.provider;
        if (ev.model) model = ev.model;
        if (ev.latencyMs > 0) latencyMs = ev.latencyMs;
        if (!accumulated && ev.reply) {
          receivedDelta = true;
          accumulated = ev.reply;
          options.onDelta?.(ev.reply, accumulated);
        }
      } else if (ev.type === "error") {
        streamErrorStatus = ev.httpStatus;
        const friendly = getFriendlyArabicError(ev.httpStatus, options.errorCopy, false);
        streamError = parseGatewayErrorPayload(ev.errorPayload, friendly, ev.httpStatus);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        handleEvent(parseSseLine(line));
        if (streamError) break;
      }
      if (streamError) break;
    }

    if (controller.signal.aborted && !timedOut) {
      return { kind: "aborted", partialReply: accumulated || undefined };
    }

    if (!streamError) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const rem of buffer.split("\n")) {
          handleEvent(parseSseLine(rem));
        }
      }
    }

    if (streamError) {
      if (!receivedDelta) {
        return {
          kind: "pre_delta_error",
          error: streamError,
          retryable:
            streamErrorStatus === undefined || isRetryableStatus(streamErrorStatus),
        };
      }
      return {
        kind: "mid_stream_error",
        error: streamError,
        partialReply: accumulated,
      };
    }

    if (!accumulated) {
      return {
        kind: "pre_delta_error",
        error: { message: options.errorCopy },
        retryable: true,
      };
    }

    return {
      kind: "ok",
      data: {
        reply: accumulated,
        provider,
        model,
        latencyMs: latencyMs || Math.max(0, Date.now() - startedAt),
      },
    };
  } catch (err) {
    if (controller.signal.aborted && !timedOut) {
      cancelActiveReader();
      return { kind: "aborted", partialReply: accumulated || undefined };
    }
    const isTimeout = timedOut || (err instanceof Error && err.name === "TimeoutError");
    const isNetwork = !isTimeout && isRetryableError(err);
    const errorState: ChatErrorState = {
      message: getFriendlyArabicError(isTimeout ? 504 : undefined, options.errorCopy, isNetwork),
      ...(isTimeout ? { httpStatus: 504 } : {}),
    };
    if (!receivedDelta) {
      return {
        kind: "pre_delta_error",
        error: errorState,
        retryable: isTimeout || isRetryableError(err),
      };
    }
    return {
      kind: "mid_stream_error",
      error: errorState,
      partialReply: accumulated,
    };
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Bulletproof request wrapper for /chat and /chat/stream:
 * - Always prepends baked-in owner context to systemPrompt
 * - Retries up to 3 attempts total on 429/500/502/503/504, network TypeError, timeout AbortError
 * - Never retries 400/401/403/413
 * - Backoff delays: 1000ms, 3000ms, 7000ms
 * - If streaming fails before any delta, falls back automatically to non-streaming /chat
 */
export async function requestWithRetry(
  rawPayload: GatewayRequestBody,
  isStream: boolean,
  options: RetryRequestOptions
): Promise<RetryRequestResult> {
  const gated = applyFaceMatchHardGate(rawPayload.systemPrompt, {
    attachments: rawPayload.attachments as ReadonlyArray<HardGateAttachmentInput> | undefined,
    faceMatchTag: options.faceMatchTag,
    messages: rawPayload.messages,
  });

  if (typeof console !== "undefined") {
    console.log("[HardGate]", {
      hasImage: gated.hasImage,
      hasOwnerFace: gated.hasOwnerFace,
      hasUnknownOrOtherFace: gated.hasUnknownOrOtherFace,
      containsAhmed: gated.systemPrompt.includes("أحمد"),
      systemPromptLength: gated.systemPrompt.length,
    });
  }

  const payload: GatewayRequestBody = {
    ...rawPayload,
    systemPrompt: gated.systemPrompt,
  };

  const backoff = options.backoffMs ?? RETRY_BACKOFF_MS;
  const sleepFn = options.sleep ?? defaultSleep;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  let useStream = isStream;
  let lastError: ChatErrorState = { message: options.errorCopy };

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    if (options.signal?.aborted) {
      return { ok: false, aborted: true, attempts: attempt - 1 };
    }

    if (useStream) {
      const streamRes = await executeStreamOnce(payload, options, timeoutMs);
      if (streamRes.kind === "ok") {
        return { ok: true, data: streamRes.data, attempts: attempt };
      }
      if (streamRes.kind === "aborted") {
        return {
          ok: false,
          aborted: true,
          partialReply: streamRes.partialReply,
          attempts: attempt,
        };
      }
      if (streamRes.kind === "mid_stream_error") {
        return {
          ok: false,
          aborted: false,
          error: streamRes.error,
          partialReply: streamRes.partialReply,
          attempts: attempt,
        };
      }

      // Pre-delta error: never retry non-retryable client errors (400/401/403/413)
      lastError = streamRes.error;
      if (NON_RETRYABLE_STATUSES.has(streamRes.error.httpStatus ?? 0)) {
        return { ok: false, aborted: false, error: lastError, attempts: attempt };
      }

      // Switch to non-streaming /chat fallback before next retry attempt
      useStream = false;
      options.onStreamReset?.();

      // Immediate fallback to non-streaming /chat on attempt 1 if stream endpoint itself is missing (404/405)
      if (streamRes.error.httpStatus === 404 || streamRes.error.httpStatus === 405) {
        const directRes = await executeNonStreamOnce(payload, options.signal, options.errorCopy, timeoutMs);
        if (directRes.kind === "ok") {
          return { ok: true, data: directRes.data, attempts: attempt };
        }
        if (directRes.kind === "aborted") {
          return { ok: false, aborted: true, attempts: attempt };
        }
        lastError = directRes.error;
        if (!directRes.retryable) {
          return { ok: false, aborted: false, error: lastError, attempts: attempt };
        }
      }
    } else {
      const nonStreamRes = await executeNonStreamOnce(
        payload,
        options.signal,
        options.errorCopy,
        timeoutMs
      );
      if (nonStreamRes.kind === "ok") {
        return { ok: true, data: nonStreamRes.data, attempts: attempt };
      }
      if (nonStreamRes.kind === "aborted") {
        return { ok: false, aborted: true, attempts: attempt };
      }
      lastError = nonStreamRes.error;
      if (!nonStreamRes.retryable) {
        return { ok: false, aborted: false, error: lastError, attempts: attempt };
      }
    }

    if (attempt < MAX_RETRY_ATTEMPTS) {
      options.onRetry?.(attempt + 1, MAX_RETRY_ATTEMPTS);
      const delay = backoff[attempt - 1] ?? backoff[backoff.length - 1] ?? 1000;
      await sleepFn(delay, options.signal);
      if (options.signal?.aborted) {
        return { ok: false, aborted: true, attempts: attempt };
      }
    }
  }

  return {
    ok: false,
    aborted: false,
    error: lastError,
    attempts: MAX_RETRY_ATTEMPTS,
  };
}
