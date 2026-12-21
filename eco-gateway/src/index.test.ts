import test from "node:test";
import assert from "node:assert/strict";
import {
  EXHAUSTED_COOLDOWN_MS,
  GEMINI_MAX_OUTPUT_TOKENS,
  INVALID_COOLDOWN_MS,
  MAX_APP_REQUESTS_PER_MIN,
  MAX_BODY_BYTES,
  MAX_IP_REQUESTS_PER_MIN,
  MODEL_CACHE_TTL_MS,
  OPENROUTER_MODEL_COOLDOWN_MS,
  OPENROUTER_REFERER,
  OPENROUTER_TITLE,
  PROVIDER_ORDER,
  TEST_PROMPT,
  UPSTREAM_TIMEOUT_MS,
  buildGeminiPayload,
  createWorkerState,
  extractCohereReply,
  extractGeminiReply,
  extractOpenAICompatibleReply,
  handleRequest,
  isValidLookingKey,
  parseKeys,
  pickCohereModel,
  pickGeminiModel,
  pickGeminiModels,
  pickGroqModel,
  pickMistralModel,
  pickOpenRouterModel,
  pickSambaNovaModel,
  pickZaiModel,
  redactSecrets,
  timingSafeEqual,
  truncateAndRedact,
  validateChatRequest,
  type Env,
} from "./index";

// Construct fake key strings dynamically so automated secret scanners never flag fixtures.
const FAKE_GEMINI_1 = ["AIza", "FakeTestKeyOne00001"].join("");
const FAKE_GEMINI_2 = ["AIza", "FakeTestKeyTwo00002"].join("");
const FAKE_GROQ_1 = ["gsk_", "FakeGroqKey00001"].join("");
const FAKE_MISTRAL_1 = ["mstr", "FakeMistralKey0001"].join("");
const FAKE_SAMBANOVA_1 = ["smbn", "FakeSambaNovaKey01"].join("");
const FAKE_ZAI_1 = ["zaik", "FakeZaiApiKey00001"].join("");
const FAKE_COHERE_1 = ["cohr", "FakeCohereKey00001"].join("");
const FAKE_OPENROUTER_1 = ["sk-or-", "v1-FakeRouterKey0001"].join("");

function jsonMock(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function assertCorsHeaders(res: Response): void {
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(res.headers.get("Access-Control-Allow-Methods"), "GET, POST, OPTIONS");
  assert.equal(res.headers.get("Access-Control-Allow-Headers"), "Content-Type");
}

test("provider order and constants match specification", () => {
  assert.deepEqual(PROVIDER_ORDER, [
    "gemini",
    "groq",
    "mistral",
    "sambanova",
    "zai",
    "cohere",
    "openrouter",
  ]);
  assert.equal(UPSTREAM_TIMEOUT_MS, 25_000);
  assert.equal(EXHAUSTED_COOLDOWN_MS, 20_000);
  assert.equal(OPENROUTER_MODEL_COOLDOWN_MS, 30_000);
  assert.equal(INVALID_COOLDOWN_MS, 60 * 60 * 1000);
  assert.equal(GEMINI_MAX_OUTPUT_TOKENS, 800);
});

test("parseKeys, isValidLookingKey, redactSecrets, truncateAndRedact, and timingSafeEqual", () => {
  assert.deepEqual(parseKeys(" key1 , ,key2 ,  key3  ,"), ["key1", "key2", "key3"]);
  assert.equal(isValidLookingKey(FAKE_GEMINI_1), true);
  assert.equal(isValidLookingKey("short"), false);
  assert.equal(isValidLookingKey("bad key"), false);

  const raw =
    `${FAKE_GEMINI_1} ${FAKE_GROQ_1} ${FAKE_OPENROUTER_1} ${FAKE_MISTRAL_1} ` +
    `${FAKE_COHERE_1} Bearer super-secret-token`;
  const redacted = redactSecrets(raw, [FAKE_MISTRAL_1, FAKE_COHERE_1]);
  for (const secret of [FAKE_GEMINI_1, FAKE_GROQ_1, FAKE_OPENROUTER_1, FAKE_MISTRAL_1, FAKE_COHERE_1, "super-secret-token"]) {
    assert.equal(redacted.includes(secret), false);
  }
  assert.match(redacted, /Bearer \[REDACTED\]/);

  const truncated = truncateAndRedact(`err ${FAKE_GEMINI_1} ` + "x".repeat(200), [FAKE_GEMINI_1]);
  assert.equal(truncated.length <= 120, true);
  assert.equal(truncated.includes("AIza"), false);

  assert.equal(timingSafeEqual("abc", "abc"), true);
  assert.equal(timingSafeEqual("abc", "abd"), false);
  assert.equal(timingSafeEqual("abc", "abcd"), false);
});

test("all 7 provider model selectors respect preference orders and exclusions", () => {
  assert.deepEqual(
    pickGeminiModels({
      models: [
        { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.0-flash-thinking-exp", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-1.5-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      ],
    }),
    ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-1.5-flash", "gemini-2.5-flash"],
  );
  assert.equal(
    pickGeminiModel({
      models: [{ name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] }],
    }),
    null,
  );

  assert.equal(
    pickGroqModel({
      data: [
        { id: "whisper-large-v3", active: true },
        { id: "llama-3.1-8b-instant", active: true },
        { id: "llama-3.3-70b-versatile", active: true },
      ],
    }),
    "llama-3.3-70b-versatile",
  );

  assert.equal(
    pickMistralModel({
      data: [{ id: "pixtral-12b-2409" }, { id: "open-mistral-nemo" }, { id: "mistral-small-latest" }],
    }),
    "mistral-small-latest",
  );

  assert.equal(
    pickSambaNovaModel({
      data: [{ id: "Meta-Llama-3.3-70B-Instruct" }, { id: "Meta-Llama-3.1-8B-Instruct" }],
    }),
    "Meta-Llama-3.1-8B-Instruct",
  );

  assert.equal(
    pickZaiModel({
      data: [{ id: "glm-4-air" }, { id: "glm-4-flash" }, { id: "glm-4.5-flash" }],
    }),
    "glm-4.5-flash",
  );

  assert.equal(
    pickCohereModel({
      models: [{ name: "command-r" }, { name: "command-r7b-12-2024" }, { name: "command-a-03-2025" }],
    }),
    "command-a-03-2025",
  );

  assert.equal(
    pickOpenRouterModel({
      data: [
        { id: "paid/model", pricing: { prompt: "0.001", completion: "0.002" } },
        { id: "meta-llama/llama-3.3-70b-instruct:free", architecture: { output_modalities: ["text"] } },
        { id: "google/gemma-3-27b-it:free", architecture: { output_modalities: ["text"] } },
        { id: "deepseek/deepseek-chat-v3-0324:free", architecture: { output_modalities: ["text"] } },
      ],
    }),
    "deepseek/deepseek-chat-v3-0324:free",
  );
});

test("buildGeminiPayload and response extractors handle Gemini, OpenAI, and Cohere v2", () => {
  const g25 = buildGeminiPayload(
    [
      { role: "system", content: "Sys" },
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
    ],
    "gemini-2.5-flash-lite",
  );
  assert.deepEqual(g25.systemInstruction, { parts: [{ text: "Sys" }] });
  assert.deepEqual(g25.contents, [
    { role: "user", parts: [{ text: "Hi" }] },
    { role: "model", parts: [{ text: "Hello" }] },
  ]);
  assert.deepEqual(g25.generationConfig, {
    temperature: 0.7,
    maxOutputTokens: 800,
    thinkingConfig: { thinkingBudget: 0 },
  });

  const g20 = buildGeminiPayload([{ role: "user", content: "Hi" }], "gemini-2.0-flash-lite");
  assert.equal("thinkingConfig" in g20.generationConfig, false);
  assert.equal(g20.generationConfig.maxOutputTokens, 800);

  assert.equal(extractGeminiReply({ candidates: [{ content: { parts: [{ text: "G" }] } }] }), "G");
  assert.equal(extractOpenAICompatibleReply({ choices: [{ message: { content: "O" } }] }), "O");
  assert.equal(extractCohereReply({ message: { content: [{ type: "text", text: "Cohere OK" }] } }), "Cohere OK");
});

test("GET /health reports only configured providers and totalKeys/validKeys", async () => {
  const state = createWorkerState();
  const env: Env = {
    GEMINI_KEYS: ` ${FAKE_GEMINI_1}, bad `,
    MISTRAL_KEYS: FAKE_MISTRAL_1,
    COHERE_KEYS: FAKE_COHERE_1,
  };
  const res = await handleRequest(new Request("https://eco.test/health"), env, state);
  assert.equal(res.status, 200);
  assertCorsHeaders(res);
  assert.deepEqual(await res.json(), {
    status: "ok",
    providers: ["gemini", "mistral", "cohere"],
    totalKeys: 4,
    validKeys: 3,
  });
});

test("full 7-provider failover skips unconfigured providers, retries next Gemini model on 503 without cooldown, falls back through Z.ai/Cohere v2/OpenRouter", async () => {
  const calls: string[] = [];
  const state = createWorkerState({
    now: () => 1_000_000,
    fetchImpl: async (input, init) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com/v1beta/models?")) {
        return jsonMock({
          models: [
            { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-2.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
          ],
        });
      }
      if (url.includes("generativelanguage.googleapis.com") && url.includes(":generateContent")) {
        calls.push(url.includes("2.5-flash-lite") ? "gemini:2.5-flash-lite" : "gemini:2.0-flash-lite");
        return jsonMock({ error: { message: "High demand" } }, 503);
      }
      if (url.includes("api.groq.com/openai/v1/models")) {
        return jsonMock({ data: [{ id: "llama-3.3-70b-versatile", active: true }] });
      }
      if (url.includes("api.groq.com/openai/v1/chat/completions")) {
        calls.push("groq");
        return jsonMock({ error: { message: "Rate limit" } }, 429);
      }
      if (url.includes("api.mistral.ai/v1/models")) {
        return jsonMock({ data: [{ id: "mistral-small-latest" }] });
      }
      if (url.includes("api.mistral.ai/v1/chat/completions")) {
        calls.push("mistral");
        return jsonMock({ error: { message: "Timeout" } }, 504);
      }
      if (url.includes("api.sambanova.ai/v1/models")) {
        return jsonMock({ data: [{ id: "Meta-Llama-3.1-8B-Instruct" }] });
      }
      if (url.includes("api.sambanova.ai/v1/chat/completions")) {
        calls.push("sambanova");
        return jsonMock({ error: { message: "Unauthorized" } }, 401);
      }
      if (url.includes("api.z.ai/api/paas/v4/models")) {
        // Simulate /models missing so Z.ai falls back to glm-4.5-flash then glm-4-flash directly.
        return jsonMock({ error: "not found" }, 404);
      }
      if (url.includes("api.z.ai/api/paas/v4/chat/completions")) {
        const body = JSON.parse(String(init?.body)) as { model: string };
        calls.push(`zai:${body.model}`);
        return jsonMock({ error: { message: "busy" } }, 503);
      }
      if (url.includes("api.cohere.com/v1/models")) {
        return jsonMock({ models: [{ name: "command-a-03-2025" }] });
      }
      if (url.includes("api.cohere.com/v2/chat")) {
        calls.push("cohere");
        return jsonMock({ error: { message: "rate limit" } }, 429);
      }
      if (url.includes("openrouter.ai/api/v1/models")) {
        return jsonMock({
          data: [{ id: "deepseek/deepseek-chat-v3-0324:free", architecture: { output_modalities: ["text"] } }],
        });
      }
      if (url.includes("openrouter.ai/api/v1/chat/completions")) {
        const headers = init?.headers as Record<string, string>;
        assert.equal(headers["HTTP-Referer"], OPENROUTER_REFERER);
        assert.equal(headers["X-Title"], OPENROUTER_TITLE);
        const body = JSON.parse(String(init?.body)) as { model: string };
        calls.push(`openrouter:${body.model}`);
        if (body.model === "deepseek/deepseek-chat-v3-0324:free") {
          return jsonMock({ error: { message: "Provider returned error" } }, 429);
        }
        return jsonMock({ choices: [{ message: { content: "All-provider failover OK" } }] });
      }
      return jsonMock({ error: "unexpected" }, 500);
    },
  });

  const env: Env = {
    DEBUG_TOKEN: "dbg",
    GEMINI_KEYS: FAKE_GEMINI_1,
    GROQ_KEYS: FAKE_GROQ_1,
    MISTRAL_KEYS: FAKE_MISTRAL_1,
    SAMBANOVA_KEYS: FAKE_SAMBANOVA_1,
    ZAI_KEYS: FAKE_ZAI_1,
    COHERE_KEYS: FAKE_COHERE_1,
    OPENROUTER_KEYS: FAKE_OPENROUTER_1,
  };

  const res = await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "eco", messages: [{ role: "user", content: "Hi" }] }),
    }),
    env,
    state,
  );
  assert.equal(res.status, 200);
  const data = (await res.json()) as { provider: string; model: string; reply: string };
  assert.equal(data.provider, "openrouter");
  assert.equal(data.model, "google/gemma-3-27b-it:free");
  assert.equal(data.reply, "All-provider failover OK");

  assert.deepEqual(calls, [
    "gemini:2.5-flash-lite",
    "gemini:2.0-flash-lite",
    "groq",
    "mistral",
    "sambanova",
    "zai:glm-4.5-flash",
    "zai:glm-4-flash",
    "cohere",
    "openrouter:deepseek/deepseek-chat-v3-0324:free",
    "openrouter:google/gemma-3-27b-it:free",
  ]);

  const admin = (await (
    await handleRequest(new Request("https://eco.test/admin/status?token=dbg"), env, state)
  ).json()) as {
    totalKeys: number;
    validKeys: number;
    keys: Array<{ provider: string; status: string; cooldownRemainingSec: number }>;
  };
  const byProvider = new Map(admin.keys.map((k) => [k.provider, k]));
  assert.equal(byProvider.get("gemini")?.status, "active"); // 503 did NOT cool down
  assert.equal(byProvider.get("groq")?.status, "cooldown");
  assert.equal(byProvider.get("groq")?.cooldownRemainingSec, 20); // 429 = 20s
  assert.equal(byProvider.get("mistral")?.status, "active"); // 504 did NOT cool down
  assert.equal(byProvider.get("sambanova")?.status, "invalid"); // 401 = 1h
  assert.equal(byProvider.get("sambanova")?.cooldownRemainingSec, 3600);
  assert.equal(byProvider.get("zai")?.status, "active"); // 503 did NOT cool down
  assert.equal(byProvider.get("cohere")?.status, "cooldown");
  assert.equal(byProvider.get("cohere")?.cooldownRemainingSec, 20);
  assert.equal(byProvider.get("openrouter")?.status, "active");
});

test("Cohere v2 chat endpoint returns reply and GET /test enforces DEBUG_TOKEN", async () => {
  const state = createWorkerState({
    now: () => 50_000,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("api.cohere.com/v1/models")) {
        return jsonMock({ models: [{ name: "command-r-plus-08-2024" }] });
      }
      if (url.includes("api.cohere.com/v2/chat")) {
        return jsonMock({ message: { content: [{ type: "text", text: "تم الاتصال بنجاح" }] } });
      }
      return jsonMock({ error: "unexpected" }, 500);
    },
  });
  const env: Env = { DEBUG_TOKEN: "tok", COHERE_KEYS: FAKE_COHERE_1 };

  assert.equal((await handleRequest(new Request("https://eco.test/test"), env, state)).status, 401);
  const res = await handleRequest(new Request("https://eco.test/test?token=tok"), env, state);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { reply: string; provider: string; model: string };
  assert.equal(body.provider, "cohere");
  assert.equal(body.model, "command-r-plus-08-2024");
  assert.equal(body.reply, "تم الاتصال بنجاح");
});

test("6h model cache, 404 refresh, validation, 50KB limit, and IP/appId rate limits", async () => {
  let nowMs = 10_000_000;
  let groqDiscoverCalls = 0;
  let groqChatCalls = 0;

  const state = createWorkerState({
    now: () => nowMs,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("api.groq.com/openai/v1/models")) {
        groqDiscoverCalls += 1;
        return jsonMock({ data: [{ id: groqDiscoverCalls === 1 ? "stale-model" : "llama-3.1-8b-instant", active: true }] });
      }
      if (url.includes("api.groq.com/openai/v1/chat/completions")) {
        groqChatCalls += 1;
        if (groqChatCalls === 1) return jsonMock({ error: "not found" }, 404);
        return jsonMock({ choices: [{ message: { content: "OK" } }] });
      }
      return jsonMock({ error: "unexpected" }, 500);
    },
  });

  const env: Env = { GROQ_KEYS: FAKE_GROQ_1 };
  const r1 = await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "app", messages: [{ role: "user", content: TEST_PROMPT }] }),
    }),
    env,
    state,
  );
  assert.equal(r1.status, 200);
  assert.equal(groqDiscoverCalls, 2);

  nowMs += 5_000;
  await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "app", messages: [{ role: "user", content: "2" }] }),
    }),
    env,
    state,
  );
  assert.equal(groqDiscoverCalls, 2);

  nowMs += MODEL_CACHE_TTL_MS + 1;
  await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "app", messages: [{ role: "user", content: "3" }] }),
    }),
    env,
    state,
  );
  assert.equal(groqDiscoverCalls, 3);

  assert.equal(validateChatRequest({ appId: "", messages: [{ role: "user", content: "x" }] }).ok, false);

  const oversized = await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", "cf-connecting-ip": "9.9.9.9" },
      body: JSON.stringify({ appId: "big", messages: [{ role: "user", content: "a".repeat(MAX_BODY_BYTES + 10) }] }),
    }),
    {},
    state,
  );
  assert.equal(oversized.status, 413);
  assertCorsHeaders(oversized);

  for (let i = 0; i < MAX_IP_REQUESTS_PER_MIN; i++) {
    await handleRequest(new Request("https://eco.test/health", { headers: { "cf-connecting-ip": "10.0.0.1" } }), {}, state);
  }
  assert.equal(
    (await handleRequest(new Request("https://eco.test/health", { headers: { "cf-connecting-ip": "10.0.0.1" } }), {}, state)).status,
    429,
  );

  for (let i = 0; i < MAX_APP_REQUESTS_PER_MIN; i++) {
    const r = await handleRequest(
      new Request("https://eco.test/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": `10.1.${Math.floor(i / 50)}.${i % 50}` },
        body: JSON.stringify({ appId: "busy", messages: [{ role: "user", content: "hi" }] }),
      }),
      {},
      state,
    );
    assert.equal(r.status, 503);
  }
  assert.equal(
    (
      await handleRequest(
        new Request("https://eco.test/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", "cf-connecting-ip": "10.2.0.1" },
          body: JSON.stringify({ appId: "busy", messages: [{ role: "user", content: "hi" }] }),
        }),
        {},
        state,
      )
    ).status,
    429,
  );
});

test("POST /chat returns clean 503 when no provider keys are configured", async () => {
  const res = await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "a", messages: [{ role: "user", content: "hi" }] }),
    }),
    {},
    createWorkerState(),
  );
  assert.equal(res.status, 503);
  assertCorsHeaders(res);
  assert.deepEqual(await res.json(), {
    error: "No AI provider API keys configured",
    details: [],
  });
});

test("intra-provider key rotation cools down 429 key for 20s and succeeds with second key", async () => {
  const nowMs = 500_000;
  const usedKeys: string[] = [];
  const state = createWorkerState({
    now: () => nowMs,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com/v1beta/models?")) {
        return jsonMock({
          models: [{ name: "models/gemini-2.0-flash-lite", supportedGenerationMethods: ["generateContent"] }],
        });
      }
      if (url.includes(":generateContent")) {
        if (url.includes(FAKE_GEMINI_1)) {
          usedKeys.push("k1");
          return jsonMock({ error: { message: `Quota exceeded ${FAKE_GEMINI_1}` } }, 429);
        }
        if (url.includes(FAKE_GEMINI_2)) {
          usedKeys.push("k2");
          return jsonMock({ candidates: [{ content: { parts: [{ text: "Key 2 ok" }] } }] });
        }
      }
      return jsonMock({ error: "unexpected" }, 500);
    },
  });

  const env: Env = {
    DEBUG_TOKEN: "dbg2",
    GEMINI_KEYS: `${FAKE_GEMINI_1},${FAKE_GEMINI_2}`,
  };
  const res = await handleRequest(
    new Request("https://eco.test/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appId: "rot", messages: [{ role: "user", content: "Hi" }] }),
    }),
    env,
    state,
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as { provider: string; model: string; reply: string };
  assert.equal(body.provider, "gemini");
  assert.equal(body.model, "gemini-2.0-flash-lite");
  assert.equal(body.reply, "Key 2 ok");
  assert.deepEqual(usedKeys, ["k1", "k2"]);

  const admin = (await (
    await handleRequest(new Request("https://eco.test/admin/status?token=dbg2"), env, state)
  ).json()) as { keys: Array<{ keySuffix: string; status: string; cooldownRemainingSec: number }> };
  assert.deepEqual(admin.keys, [
    { provider: "gemini", keySuffix: "0001", status: "cooldown", cooldownRemainingSec: 20 },
    { provider: "gemini", keySuffix: "0002", status: "active", cooldownRemainingSec: 0 },
  ]);
});

