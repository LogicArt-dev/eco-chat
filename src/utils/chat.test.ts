import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGatewayPayload,
  createSessionMeta,
  deriveChatTitle,
  filterSessions,
  getSessionStorageKey,
  parseGatewayErrorPayload,
  parseGatewaySuccessPayload,
  parseSessionsIndex,
  parseUrlParams,
  resolveAppId,
  trimMessages,
  type ChatMessage,
} from "./chat";
import { APP_CONFIG, mergeAppsRegistry } from "../appConfig";
import { LOGICART_GATEWAY_ERROR_AR } from "../i18n";

test("parseUrlParams defaults to logicart, falls back unknown to default, and parses embed=1", () => {
  const empty = parseUrlParams("");
  assert.equal(empty.appStatus, "defaulted");
  assert.equal(empty.appId, "logicart");
  assert.equal(empty.lang, "ar");
  assert.equal(empty.embed, false);
  assert.equal(APP_CONFIG.logicart.name, "رفيق Rafeeq");
  assert.equal(
    APP_CONFIG.logicart.welcome,
    "أهلاً بك! أنا رفيق، المساعد الرسمي لشركة LogicArt. كيف أساعدك اليوم؟"
  );
  assert.equal(
    APP_CONFIG.logicart.systemPrompt.includes("أنا رفيق، المساعد الرسمي لشركة LogicArt."),
    true
  );

  for (const id of ["logicart", "default"]) {
    const res = parseUrlParams(`?app=${id}`);
    assert.equal(res.appStatus, "valid");
    assert.equal(res.appId, id);
  }

  const unknown = parseUrlParams("?app=unknown-xyz&lang=en&embed=1");
  assert.equal(unknown.appStatus, "unknown");
  assert.equal(unknown.requestedAppId, "unknown-xyz");
  assert.equal(unknown.appId, "default");
  assert.equal(unknown.lang, "en");
  assert.equal(unknown.embed, true);

  assert.equal(resolveAppId("constructor"), "logicart");
});

test("mergeAppsRegistry merges whitelisted runtime /apps.json entries and blocks non-whitelisted or unsafe keys", () => {
  const merged = mergeAppsRegistry(APP_CONFIG, [
    {
      id: "logicart",
      name: "رفيق Rafeeq",
      welcome: "أهلاً بك! أنا رفيق، المساعد الرسمي لشركة LogicArt. كيف أساعدك اليوم؟",
      systemPrompt: APP_CONFIG.logicart.systemPrompt,
      accent: "#00E5FF",
    },
    {
      id: "bayan",
      name: "بيان",
      welcome: "مرحباً بك في تطبيق بيان!",
      systemPrompt: "أنت مساعد تطبيق بيان للترجمة.",
      accent: "#7C3AED",
    },
    {
      id: "unlisted-demo-app",
      name: "تطبيق غير مدرج",
      welcome: "blocked",
      systemPrompt: "blocked",
    },
    {
      id: "__proto__",
      name: "bad",
      welcome: "bad",
      systemPrompt: "bad",
    },
  ]);

  assert.equal(Object.prototype.hasOwnProperty.call(merged, "bayan"), true);
  assert.equal(merged.bayan.name, "بيان");
  assert.equal(Array.isArray(merged.logicart.suggestions), true);
  assert.equal(Object.prototype.hasOwnProperty.call(merged, "unlisted-demo-app"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(merged, "__proto__"), false);

  const parsed = parseUrlParams("?app=bayan&embed=1", merged);
  assert.equal(parsed.appStatus, "valid");
  assert.equal(parsed.appId, "bayan");
  assert.equal(parsed.embed, true);

  const payload = buildGatewayPayload("bayan", [{ id: "1", role: "user", content: "مرحباً" }], merged);
  assert.equal(payload.appId, "bayan");
  assert.equal(payload.systemPrompt, "أنت مساعد تطبيق بيان للترجمة.");
});

test("session index and storage keys follow logicart_chat_<id> convention", () => {
  assert.equal(getSessionStorageKey("abc-123"), "logicart_chat_abc-123");
  const s1 = createSessionMeta("nasaq", "مهام اليوم", 100, "id-1");
  const s2 = createSessionMeta("bayan", "ترجمة نص", 200, "id-2");
  const parsed = parseSessionsIndex(JSON.stringify([s1, s2, { invalid: true }]));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, "id-2");
  assert.equal(filterSessions(parsed, "ترجمة").length, 1);
  assert.equal(deriveChatTitle("   مرحباً   بكم في  تجربة   جديدة  "), "مرحباً بكم في تجربة جديدة");
});

test("trimMessages caps stored messages at 50", () => {
  const items = Array.from({ length: 65 }, (_, i) => ({
    id: `m-${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `msg-${i}`,
  }));
  assert.equal(trimMessages(items, 50).length, 50);
});

test("buildGatewayPayload sends last 20 messages and falls back unknown appId to default", () => {
  const history: ChatMessage[] = Array.from({ length: 30 }, (_, i) => ({
    id: `id-${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `hello ${i}`,
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 120,
  }));

  const payload = buildGatewayPayload("logicart", history);
  assert.equal(payload.appId, "logicart");
  assert.equal(payload.systemPrompt, APP_CONFIG.logicart.systemPrompt);
  assert.equal(payload.messages.length, 20);
  assert.deepEqual(payload.messages[0], { role: "user", content: "hello 10" });
  assert.equal("provider" in payload.messages[0], false);

  const fallback = buildGatewayPayload("not-found", history);
  assert.equal(fallback.appId, "default");
  assert.equal(fallback.systemPrompt, APP_CONFIG.default.systemPrompt);
});

test("parseGatewayErrorPayload uses LogicArt Arabic copy and preserves technical details", () => {
  const err = parseGatewayErrorPayload(
    {
      error: "raw upstream error",
      details: [{ provider: "gemini", httpStatus: 429, message: "Rate limited" }],
    },
    LOGICART_GATEWAY_ERROR_AR
  );
  assert.equal(err.message, LOGICART_GATEWAY_ERROR_AR);
  assert.equal(err.details?.length, 1);
  assert.equal(err.details?.[0].provider, "gemini");

  assert.equal(parseGatewaySuccessPayload({}), null);
  const ok = parseGatewaySuccessPayload({
    reply: "نبرهن، لا نعد.",
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 280.4,
  });
  assert.deepEqual(ok, {
    reply: "نبرهن، لا نعد.",
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 280,
  });
});
