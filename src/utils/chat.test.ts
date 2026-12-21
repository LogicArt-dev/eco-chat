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
  parseStoredMessages,
  parseUrlParams,
  resolveAppId,
  trimMessages,
  type ChatMessage,
} from "./chat";
import { APP_CONFIG } from "../appConfig";
import { LOGICART_GATEWAY_ERROR_AR } from "../i18n";

test("parseUrlParams defaults to logicart (رفيق Rafeeq) and preserves lulu/sakina/hasem/default", () => {
  const empty = parseUrlParams("");
  assert.equal(empty.appStatus, "defaulted");
  assert.equal(empty.appId, "logicart");
  assert.equal(empty.lang, "ar");
  assert.equal(APP_CONFIG.logicart.name, "رفيق Rafeeq");
  assert.equal(
    APP_CONFIG.logicart.welcome,
    "أهلاً بك! أنا رفيق، المساعد الرسمي لشركة LogicArt. كيف أساعدك اليوم؟"
  );
  assert.equal(
    APP_CONFIG.logicart.systemPrompt.includes("أنا رفيق، المساعد الرسمي لشركة LogicArt."),
    true
  );

  for (const id of ["logicart", "lulu", "sakina", "hasem", "default"]) {
    const res = parseUrlParams(`?app=${id}`);
    assert.equal(res.appStatus, "valid");
    assert.equal(res.appId, id);
  }

  const unknown = parseUrlParams("?app=unknown-xyz&lang=en");
  assert.equal(unknown.appStatus, "unknown");
  assert.equal(unknown.requestedAppId, "unknown-xyz");
  assert.equal(unknown.appId, "logicart");
  assert.equal(unknown.lang, "en");

  assert.equal(resolveAppId("constructor"), "logicart");
});

test("session index and storage keys follow logicart_chat_<id> convention", () => {
  assert.equal(getSessionStorageKey("abc-123"), "logicart_chat_abc-123");
  const s1 = createSessionMeta("lulu", "ألعاب", 100, "id-1");
  const s2 = createSessionMeta("sakina", "أذكار الصباح", 200, "id-2");
  const parsed = parseSessionsIndex(JSON.stringify([s1, s2, { invalid: true }]));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, "id-2");
  assert.equal(filterSessions(parsed, "أذكار").length, 1);
  assert.equal(deriveChatTitle("   مرحباً   بكم في  تجربة   جديدة  "), "مرحباً بكم في تجربة جديدة");
});

test("trimMessages and parseStoredMessages cap stored messages at 50", () => {
  const items = Array.from({ length: 65 }, (_, i) => ({
    id: `m-${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `msg-${i}`,
  }));
  assert.equal(trimMessages(items, 50).length, 50);
  const parsed = parseStoredMessages(JSON.stringify(items));
  assert.equal(parsed.length, 50);
  assert.equal(parsed[0].content, "msg-15");
  assert.equal(parsed[49].content, "msg-64");
});

test("buildGatewayPayload sends last 20 messages and validates appId", () => {
  const history: ChatMessage[] = Array.from({ length: 30 }, (_, i) => ({
    id: `id-${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `hello ${i}`,
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 120,
  }));

  const payload = buildGatewayPayload("hasem", history);
  assert.equal(payload.appId, "hasem");
  assert.equal(payload.systemPrompt, APP_CONFIG.hasem.systemPrompt);
  assert.equal(payload.messages.length, 20);
  assert.deepEqual(payload.messages[0], { role: "user", content: "hello 10" });
  assert.equal("provider" in payload.messages[0], false);

  const fallback = buildGatewayPayload("not-found", history);
  assert.equal(fallback.appId, "logicart");
  assert.equal(fallback.systemPrompt, APP_CONFIG.logicart.systemPrompt);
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
