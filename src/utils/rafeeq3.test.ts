import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  OWNER_CONTEXT_HEADER,
  OWNER_DEFAULTS,
  buildOwnerContextBlock,
} from "../owner/ownerDefaults";
import {
  ANTI_REVERSAL_BLOCK,
  FORBIDDEN_OWNER_TERMS,
  GLOBAL_TONE_RULES_BLOCK,
  MAX_RETRY_ATTEMPTS,
  NEUTRAL_IMAGE_CONTEXT_BLOCK,
  NO_APOLOGY_TONE_GUARD_BLOCK,
  OWNER_CLAIM_FIXED_REPLY,
  OWNER_FACE_CONFIRMATION_BLOCK,
  RETRY_BACKOFF_MS,
  applyFaceMatchHardGate,
  formatRetryBannerText,
  getFaceSessionKey,
  isOwnerSelfClaimText,
  isRetryableStatus,
  loadFaceSessionContext,
  prependOwnerContext,
  requestWithRetry,
  updateFaceSessionFromImage,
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

import {
  OWNER_MATCH_THRESHOLD,
  compareDescriptorToList,
  euclideanDistance,
} from "../lib/faceId/ownerMatcher";
import {
  prependFaceMatchTag,
  resolveAttachmentFaceMatchTag,
  stripFaceMatchMetadata,
} from "../lib/faceId/tags";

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
  assert.equal(OWNER_CONTEXT_HEADER, "[بيانات المالك — LogicArt]");
  assert.ok(block.includes(OWNER_CONTEXT_HEADER));
  assert.ok(block.includes("01067736353"));
  assert.ok(block.includes("logicart.dev@gmail.com"));
  assert.ok(block.includes("[قواعد صارمة للتعرف على الوجوه]"));
  assert.ok(block.includes("[FACE_MATCH: OWNER]"));
  assert.ok(block.includes("[FACE_MATCH: UNKNOWN]"));
  assert.ok(block.includes("[FACE_MATCH: NONE]"));
  assert.ok(block.includes("ده المهندس أحمد محمد سعد الدين، مؤسس شركة LogicArt ومطور منظومة LogicArt OS."));
  assert.ok(block.includes("لا أعرف هذا الشخص."));
  assert.ok(block.includes("[قواعد النبرة — LogicArt]"));
  // Never inject physical photo description into the system prompt
  assert.equal(block.includes("Fade قصير"), false);
  assert.equal(block.includes("بشرة قمحية فاتحة"), false);
  assert.equal(block.includes(OWNER_DEFAULTS.photoDesc), false);

  const prepended = prependOwnerContext("تعليمات أساسية");
  assert.ok(prepended.startsWith(OWNER_CONTEXT_HEADER));
  assert.ok(prepended.endsWith("تعليمات أساسية"));
  assert.equal(prependOwnerContext(prepended), prepended);
});

test("bundled face-api.js models and owner reference photos exist locally", () => {
  const modelFiles = [
    "public/models/tiny_face_detector_model-weights_manifest.json",
    "public/models/tiny_face_detector_model-shard1",
    "public/models/face_landmark_68_model-weights_manifest.json",
    "public/models/face_landmark_68_model-shard1",
    "public/models/face_recognition_model-weights_manifest.json",
    "public/models/face_recognition_model-shard1",
    "public/models/face_recognition_model-shard2",
  ];
  for (const file of modelFiles) {
    assert.equal(existsSync(file), true, `Missing bundled model file: ${file}`);
  }
  for (let i = 0; i <= 5; i++) {
    const facePath = `public/owner-faces/face-${i}.jpg`;
    assert.equal(existsSync(facePath), true, `Missing owner reference face: ${facePath}`);
  }
});

test("face matcher math and FACE_MATCH tag helpers work accurately", () => {
  assert.equal(OWNER_MATCH_THRESHOLD, 0.55);
  assert.equal(euclideanDistance([0, 0, 0], [3, 4, 0]), 5);
  assert.equal(euclideanDistance([], []), Infinity);

  const refA = new Array(128).fill(0.1);
  const close = new Array(128).fill(0.12); // sqrt(128 * 0.0004) ~= 0.226 <= 0.55
  const far = new Array(128).fill(0.2); // sqrt(128 * 0.01) ~= 1.131 > 0.55

  const hit = compareDescriptorToList(close, [refA], 0.55);
  assert.equal(hit.isOwner, true);
  assert.ok(hit.minDistance < 0.25);

  const miss = compareDescriptorToList(far, [refA], 0.55);
  assert.equal(miss.isOwner, false);
  assert.ok(miss.minDistance > 1.0);

  assert.equal(resolveAttachmentFaceMatchTag([{ type: "pdf" }]), null);
  assert.equal(resolveAttachmentFaceMatchTag([{ type: "image", faceMatch: null }]), "NONE");
  assert.equal(resolveAttachmentFaceMatchTag([{ type: "image", faceMatch: "unknown" }]), "UNKNOWN");
  assert.equal(
    resolveAttachmentFaceMatchTag([
      { type: "image", faceMatch: "unknown" },
      { type: "image", faceMatch: "owner" },
    ]),
    "OWNER"
  );

  const tagged = prependFaceMatchTag("مين ده؟", "OWNER");
  assert.equal(tagged, "[FACE_MATCH: OWNER]\nمين ده؟");
  assert.equal(prependFaceMatchTag(tagged, "UNKNOWN"), "[FACE_MATCH: UNKNOWN]\nمين ده؟");
  assert.equal(stripFaceMatchMetadata(tagged), "مين ده؟");
  assert.equal(stripFaceMatchMetadata("[FACE_MATCH: NONE]\n"), "");
  assert.equal(stripFaceMatchMetadata("رسالة عادية"), "رسالة عادية");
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

test("Hard Gate strictly strips all owner identity terms on unknown or non-face images and keeps owner on owner-match or pure text", async () => {
  const pollutedPrompt = `${buildOwnerContextBlock()}\n\nأنت رفيق.\nاسم المستخدم: أحمد محمد سعد الدين\nملاحظة ذاكرة: المالك هو المهندس أحمد (01067736353) - logicart.dev@gmail.com - دور المالك مؤسس LogicArt.`;

  // 1) Unknown face image -> ZERO forbidden owner terms, neutral block + tone rules
  const unknownRes = applyFaceMatchHardGate(pollutedPrompt, {
    attachments: [{ type: "image", faceMatch: "unknown" }],
    messages: [{ role: "user", content: "[FACE_MATCH: UNKNOWN]\nمين ده؟" }],
  });
  assert.equal(unknownRes.hasImage, true);
  assert.equal(unknownRes.hasOwnerFace, false);
  assert.equal(unknownRes.hasUnknownOrOtherFace, true);
  assert.ok(unknownRes.systemPrompt.includes(NEUTRAL_IMAGE_CONTEXT_BLOCK));
  assert.ok(unknownRes.systemPrompt.includes(GLOBAL_TONE_RULES_BLOCK));
  assert.ok(unknownRes.systemPrompt.includes("لا أعرف هذا الشخص."));
  for (const term of FORBIDDEN_OWNER_TERMS) {
    assert.equal(
      unknownRes.systemPrompt.includes(term),
      false,
      `Forbidden owner term leaked into unknown-image prompt: "${term}"`
    );
  }

  // 2) No-face image ("none" / null) -> ALSO hard-gated (no owner mention)
  const noneRes = applyFaceMatchHardGate(pollutedPrompt, {
    attachments: [{ type: "image", faceMatch: null }],
    faceMatchTag: "NONE",
    messages: [{ role: "user", content: "[FACE_MATCH: NONE]\nحلل الصورة" }],
  });
  assert.equal(noneRes.hasUnknownOrOtherFace, true);
  assert.ok(noneRes.systemPrompt.includes(NEUTRAL_IMAGE_CONTEXT_BLOCK));
  assert.ok(noneRes.systemPrompt.includes(GLOBAL_TONE_RULES_BLOCK));
  for (const term of FORBIDDEN_OWNER_TERMS) {
    assert.equal(noneRes.systemPrompt.includes(term), false);
  }

  // 3) Owner face image -> Full owner block + confirmation block + tone rules
  const ownerRes = applyFaceMatchHardGate("أنت رفيق.", {
    attachments: [{ type: "image", faceMatch: "owner" }],
    faceMatchTag: "OWNER",
    messages: [{ role: "user", content: "[FACE_MATCH: OWNER]\nمين ده؟" }],
  });
  assert.equal(ownerRes.hasOwnerFace, true);
  assert.equal(ownerRes.hasUnknownOrOtherFace, false);
  assert.ok(ownerRes.systemPrompt.includes(OWNER_FACE_CONFIRMATION_BLOCK));
  assert.ok(ownerRes.systemPrompt.includes(OWNER_CONTEXT_HEADER));
  assert.ok(ownerRes.systemPrompt.includes("أحمد محمد سعد الدين"));
  assert.ok(ownerRes.systemPrompt.includes(GLOBAL_TONE_RULES_BLOCK));

  // 4) Pure text chat (no images) -> Normal owner context + tone rules
  const textRes = applyFaceMatchHardGate("أنت رفيق.", {
    attachments: [],
    messages: [{ role: "user", content: "تعرفني؟" }],
  });
  assert.equal(textRes.hasImage, false);
  assert.equal(textRes.hasOwnerFace, false);
  assert.equal(textRes.hasUnknownOrOtherFace, false);
  assert.ok(textRes.systemPrompt.includes(OWNER_CONTEXT_HEADER));
  assert.ok(textRes.systemPrompt.includes("أحمد محمد سعد الدين"));
  assert.ok(textRes.systemPrompt.includes(GLOBAL_TONE_RULES_BLOCK));

  // 5) End-to-end requestWithRetry payload check for friend's photo
  const originalFetch = globalThis.fetch;
  try {
    let capturedBody: { systemPrompt: string; messages: Array<{ role: string; content: string }> } | null = null;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response(
        JSON.stringify({ reply: "لا أعرف هذا الشخص.", provider: "g", model: "m", latencyMs: 10 }),
        { status: 200 }
      );
    }) as typeof fetch;

    const res = await requestWithRetry(
      {
        appId: "rafeeq",
        messages: [{ role: "user", content: "[FACE_MATCH: UNKNOWN]\nمين ده؟" }],
        systemPrompt: pollutedPrompt,
        attachments: [{ type: "image", mime: "image/jpeg", data: "A".repeat(120), filename: "friend.jpg" }],
      },
      false,
      { errorCopy: "err", faceMatchTag: "UNKNOWN", sleep: async () => {} }
    );
    assert.equal(res.ok, true);
    assert.ok(capturedBody);
    const body = capturedBody as { systemPrompt: string };
    assert.ok(body.systemPrompt.includes("[سياق الصورة الحالية]"));
    assert.ok(body.systemPrompt.includes("[قواعد النبرة]"));
    for (const term of FORBIDDEN_OWNER_TERMS) {
      assert.equal(body.systemPrompt.includes(term), false, `Gateway payload leaked: "${term}"`);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Session-level face_ctx_<chatId> persists per thread across Tests A, B, and C with anti-reversal guard", () => {
  // Lightweight in-memory window.localStorage stub for node:test
  const store = new Map<string, string>();
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    const pollutedPrompt = `${buildOwnerContextBlock()}\n\nأنت رفيق.\nاسم المستخدم: أحمد محمد سعد الدين`;

    // Owner self-claim matcher
    assert.equal(isOwnerSelfClaimText("ده أنا!"), true);
    assert.equal(isOwnerSelfClaimText("ده انا في الصورة"), true);
    assert.equal(isOwnerSelfClaimText("أنا اللي في الصورة"), true);
    assert.equal(isOwnerSelfClaimText("هذا أنا"), true);
    assert.equal(isOwnerSelfClaimText("إزاي مش عارف الشخص ده؟"), false);
    assert.equal(OWNER_CLAIM_FIXED_REPLY.includes("صورة أوضح"), true);

    // Test A: friend photo -> follow-up text -> claim -> owner photo
    const chatA = "chat-a";
    const a1 = applyFaceMatchHardGate(pollutedPrompt, {
      chatId: chatA,
      attachments: [{ type: "image", faceMatch: "unknown" }],
      messages: [{ role: "user", content: "[FACE_MATCH: UNKNOWN]\nهو ده يا" }],
    });
    assert.equal(a1.effectiveMatch, "unknown");
    assert.ok(store.has(getFaceSessionKey(chatA)));
    assert.equal(loadFaceSessionContext(chatA).currentOwnerMatch, "unknown");
    assert.ok(a1.systemPrompt.includes(ANTI_REVERSAL_BLOCK));
    assert.ok(a1.systemPrompt.includes(NO_APOLOGY_TONE_GUARD_BLOCK));
    for (const term of FORBIDDEN_OWNER_TERMS) {
      assert.equal(a1.systemPrompt.includes(term), false);
    }

    // Step 2: text-only follow-up MUST keep neutral + anti-reversal block (ZERO owner leak!)
    const a2 = applyFaceMatchHardGate(pollutedPrompt, {
      chatId: chatA,
      attachments: [],
      messages: [{ role: "user", content: "إزاي مش عارف الشخص ده؟" }],
    });
    assert.equal(a2.effectiveMatch, "unknown");
    assert.equal(a2.hasUnknownOrOtherFace, true);
    assert.ok(a2.systemPrompt.includes(NEUTRAL_IMAGE_CONTEXT_BLOCK));
    assert.ok(a2.systemPrompt.includes(ANTI_REVERSAL_BLOCK));
    assert.ok(a2.systemPrompt.includes(NO_APOLOGY_TONE_GUARD_BLOCK));
    for (const term of FORBIDDEN_OWNER_TERMS) {
      assert.equal(a2.systemPrompt.includes(term), false, `Follow-up leaked "${term}"`);
    }

    // Step 4: new owner photo flips face_ctx_<chatId> to "owner"
    const a4 = applyFaceMatchHardGate("أنت رفيق.", {
      chatId: chatA,
      attachments: [{ type: "image", faceMatch: "owner" }],
      messages: [{ role: "user", content: "[FACE_MATCH: OWNER]\nمين ده؟" }],
    });
    assert.equal(a4.effectiveMatch, "owner");
    assert.equal(loadFaceSessionContext(chatA).currentOwnerMatch, "owner");
    assert.ok(a4.systemPrompt.includes(OWNER_FACE_CONFIRMATION_BLOCK));
    assert.ok(a4.systemPrompt.includes(NO_APOLOGY_TONE_GUARD_BLOCK));

    // Test B: fresh chat -> text-only uses owner context -> friend photo flips to unknown
    const chatB = "chat-b";
    assert.equal(loadFaceSessionContext(chatB).currentOwnerMatch, null);
    const b1 = applyFaceMatchHardGate("أنت رفيق.", {
      chatId: chatB,
      attachments: [],
      messages: [{ role: "user", content: "تعرفني؟" }],
    });
    assert.equal(b1.effectiveMatch, null);
    assert.ok(b1.systemPrompt.includes(OWNER_CONTEXT_HEADER));
    assert.ok(b1.systemPrompt.includes(NO_APOLOGY_TONE_GUARD_BLOCK));

    updateFaceSessionFromImage(chatB, "none");
    assert.equal(loadFaceSessionContext(chatB).currentOwnerMatch, "unknown");
    const b2 = applyFaceMatchHardGate(pollutedPrompt, {
      chatId: chatB,
      attachments: [],
      messages: [{ role: "user", content: "قولي ده مين" }],
    });
    assert.equal(b2.effectiveMatch, "unknown");
    for (const term of FORBIDDEN_OWNER_TERMS) {
      assert.equal(b2.systemPrompt.includes(term), false);
    }

    // Test C: owner photo first -> text follow-up keeps owner context active
    const chatC = "chat-c";
    updateFaceSessionFromImage(chatC, "owner");
    const c2 = applyFaceMatchHardGate("أنت رفيق.", {
      chatId: chatC,
      attachments: [],
      messages: [{ role: "user", content: "شكراً" }],
    });
    assert.equal(c2.effectiveMatch, "owner");
    assert.ok(c2.systemPrompt.includes(OWNER_FACE_CONFIRMATION_BLOCK));
    assert.ok(c2.systemPrompt.includes(OWNER_CONTEXT_HEADER));
  } finally {
    (globalThis as { window?: unknown }).window = originalWindow;
  }
});
