import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  OWNER_CONTEXT_HEADER,
  OWNER_DEFAULTS,
  buildOwnerContextBlock,
} from "../owner/ownerDefaults";
import {
  MAX_RETRY_ATTEMPTS,
  RETRY_BACKOFF_MS,
  formatRetryBannerText,
  isRetryableStatus,
  prependOwnerContext,
  requestWithRetry,
} from "../lib/chatClient";
import {
  IMAGE_GEN_PROTOCOL,
  PLANNING_MODE_PROTOCOL,
  buildPollinationsUrl,
  parseGeneratedImages,
  stripImageTagsForDisplay,
} from "./mediaGen";
import { formatStreamingDisplayText } from "./orchestrator";
import { composeSystemPrompt } from "./settings";

test("OWNER_DEFAULTS and public/owner-photo.jpg are baked in accurately", () => {
  assert.equal(OWNER_DEFAULTS.name, "أحمد محمد سعد الدين");
  assert.equal(OWNER_DEFAULTS.shortName, "أحمد");
  assert.equal(OWNER_DEFAULTS.title, "المهندس");
  assert.equal(OWNER_DEFAULTS.phone, "01067736353");
  assert.equal(OWNER_DEFAULTS.email, "logicart.dev@gmail.com");
  assert.equal(OWNER_DEFAULTS.photoUrl, "/owner-photo.jpg");
  assert.ok(OWNER_DEFAULTS.photoDesc.includes("Fade قصير"));
  assert.equal(OWNER_DEFAULTS.programsBuilt.length, 8);
  assert.equal(existsSync("public/owner-photo.jpg"), true);

  const block = buildOwnerContextBlock();
  assert.ok(block.includes(OWNER_CONTEXT_HEADER));
  assert.ok(block.includes("01067736353"));
  assert.ok(block.includes("logicart.dev@gmail.com"));
  assert.ok(block.includes("للتعرف الداخلي فقط"));
  assert.ok(block.includes("لا تكتب هذه الصفات في الردود إطلاقاً."));
  assert.ok(block.includes("[قواعد التعرف على الصور]"));
  assert.ok(block.includes("إذا أرسل المستخدم صورة، لا تفترض أنه هو صاحب الصورة. الصورة مرجع."));
  assert.ok(block.includes("ده المهندس أحمد محمد سعد الدين، مؤسس شركة LogicArt ومطور منظومة LogicArt OS — صديقي ومبرمجي."));
  assert.ok(block.includes("طبعاً يا أحمد، أعرفك كويس."));
  assert.ok(block.includes("لا أعرف هذا الشخص."));
  assert.ok(block.includes("لا تفترض أن كل من يكلمك هو أحمد."));

  const prepended = prependOwnerContext("تعليمات أساسية");
  assert.ok(prepended.startsWith(OWNER_CONTEXT_HEADER));
  assert.ok(prepended.endsWith("تعليمات أساسية"));
  assert.equal(prependOwnerContext(prepended), prepended);
});

test("composeSystemPrompt injects image generation and planning mode protocols", () => {
  const prompt = composeSystemPrompt({
    basePrompt: "أنت رفيق.",
    dialect: "ar-msr",
  });
  assert.ok(prompt.includes(IMAGE_GEN_PROTOCOL));
  assert.ok(prompt.includes(PLANNING_MODE_PROTOCOL));
  assert.ok(prompt.includes("[[IMAGE:"));
  assert.ok(prompt.includes("الخطوة التالية فوراً"));
});

test("parseGeneratedImages builds Pollinations URL and strips raw tags", () => {
  const raw =
    "سأرسم لك قطة لطيفة.\n[[IMAGE: Cute fluffy ginger kitten playing in a sunlit garden, cinematic photography]]\nتم طلب صورة القطة.";
  const parsed = parseGeneratedImages(raw);
  assert.equal(parsed.images.length, 1);
  assert.ok(parsed.images[0].url.startsWith("https://image.pollinations.ai/prompt/"));
  assert.ok(parsed.images[0].url.includes("width=1024&height=1024&nologo=true&seed="));
  assert.equal(parsed.cleanedText.includes("[[IMAGE:"), false);
  assert.ok(parsed.cleanedText.includes("سأرسم لك قطة لطيفة."));
  assert.ok(parsed.cleanedText.includes("تم طلب صورة القطة."));

  assert.equal(
    buildPollinationsUrl("golden sunset over cairo", 123),
    "https://image.pollinations.ai/prompt/golden%20sunset%20over%20cairo?width=1024&height=1024&nologo=true&seed=123"
  );

  assert.equal(stripImageTagsForDisplay("مرحباً [[IMAGE: incomplete prompt"), "مرحباً");
  assert.equal(formatStreamingDisplayText("مرحباً [[IMAGE: incomplete prompt"), "مرحباً");
});

test("retry policy constants and banner formatting", () => {
  assert.equal(MAX_RETRY_ATTEMPTS, 3);
  assert.deepEqual(RETRY_BACKOFF_MS, [1000, 3000, 7000]);
  for (const s of [429, 500, 502, 503, 504]) {
    assert.equal(isRetryableStatus(s), true);
  }
  for (const s of [400, 401, 403, 413]) {
    assert.equal(isRetryableStatus(s), false);
  }
  assert.equal(formatRetryBannerText(2, 3), "جاري إعادة المحاولة تلقائياً... (محاولة 2/3)");
});

test("requestWithRetry prepends owner context, retries 503/429/network, falls back from stream to /chat, and stops on 400/413", async () => {
  const originalFetch = globalThis.fetch;
  try {
    // 1) Stream 503 -> fallback /chat 429 -> /chat 200 (succeeds on 3rd attempt with owner context injected)
    const seenUrls: string[] = [];
    const seenBodies: Array<{ systemPrompt: string }> = [];
    const retryEvents: Array<[number, number]> = [];
    const sleepCalls: number[] = [];

    let callCount = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      callCount++;
      const url = typeof input === "string" ? input : input.toString();
      seenUrls.push(url);
      if (init?.body) {
        seenBodies.push(JSON.parse(String(init.body)) as { systemPrompt: string });
      }
      if (callCount === 1) {
        return new Response(JSON.stringify({ error: "unavailable" }), { status: 503 });
      }
      if (callCount === 2) {
        return new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
      }
      return new Response(
        JSON.stringify({ reply: "أهلاً يا أحمد!", provider: "g", model: "m", latencyMs: 50 }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const okRes = await requestWithRetry(
      {
        appId: "rafeeq",
        messages: [{ role: "user", content: "تعرفني؟" }],
        systemPrompt: "base prompt",
      },
      true,
      {
        errorCopy: "err",
        sleep: async (ms) => {
          sleepCalls.push(ms);
        },
        onRetry: (attempt, max) => {
          retryEvents.push([attempt, max]);
        },
      }
    );

    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.data.reply, "أهلاً يا أحمد!");
      assert.equal(okRes.attempts, 3);
    }
    assert.ok(seenUrls[0].endsWith("/chat/stream"));
    assert.ok(seenUrls[1].endsWith("/chat"));
    assert.ok(seenUrls[2].endsWith("/chat"));
    assert.deepEqual(retryEvents, [
      [2, 3],
      [3, 3],
    ]);
    assert.deepEqual(sleepCalls, [1000, 3000]);
    for (const body of seenBodies) {
      assert.ok(body.systemPrompt.startsWith(OWNER_CONTEXT_HEADER));
      assert.ok(body.systemPrompt.includes("أحمد محمد سعد الدين"));
    }

    // 2) Network TypeError retries and succeeds on 2nd attempt
    let netAttempt = 0;
    globalThis.fetch = (async () => {
      netAttempt++;
      if (netAttempt === 1) {
        throw new TypeError("Failed to fetch");
      }
      return new Response(
        JSON.stringify({ reply: "تمام", provider: "g", model: "m", latencyMs: 20 }),
        { status: 200 }
      );
    }) as typeof fetch;

    const netRes = await requestWithRetry(
      { appId: "rafeeq", messages: [{ role: "user", content: "hi" }], systemPrompt: "sp" },
      false,
      { errorCopy: "err", sleep: async () => {} }
    );
    assert.equal(netRes.ok, true);
    assert.equal(netAttempt, 2);

    // 3) Non-retryable 400 and 413 fail immediately on attempt 1
    for (const status of [400, 413, 401, 403]) {
      let count = 0;
      globalThis.fetch = (async () => {
        count++;
        return new Response(JSON.stringify({ error: "bad" }), { status });
      }) as typeof fetch;

      const failRes = await requestWithRetry(
        { appId: "rafeeq", messages: [{ role: "user", content: "hi" }], systemPrompt: "sp" },
        false,
        { errorCopy: "err", sleep: async () => {} }
      );
      assert.equal(failRes.ok, false);
      assert.equal(count, 1);
      if (!failRes.ok && !failRes.aborted) {
        assert.equal(failRes.error.httpStatus, status);
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
