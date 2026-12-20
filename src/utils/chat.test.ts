import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAppHref,
  buildGatewayPayload,
  formatAssistantMeta,
  getStorageKey,
  parseGatewayErrorPayload,
  parseGatewaySuccessPayload,
  parseStoredMessages,
  parseUrlParams,
  resolveAppId,
  trimMessages,
  type ChatMessage,
} from "./chat";
import { APP_CONFIG } from "../appConfig";

test("parseUrlParams handles missing and empty app param without falling back to active chat", () => {
  const empty = parseUrlParams("");
  assert.equal(empty.appStatus, "missing");
  assert.equal(empty.requestedAppId, null);
  assert.equal(empty.theme, "dark");
  assert.equal(empty.lang, "ar");

  const blank = parseUrlParams("?app=%20%20&theme=light&lang=en");
  assert.equal(blank.appStatus, "missing");
  assert.equal(blank.theme, "light");
  assert.equal(blank.lang, "en");
});

test("parseUrlParams validates known apps and flags unknown or prototype keys", () => {
  for (const id of ["lulu", "sakina", "hasem", "default"]) {
    const res = parseUrlParams(`?app=${id}`);
    assert.equal(res.appStatus, "valid");
    assert.equal(res.appId, id);
  }

  const unknown = parseUrlParams("?app=not-real&theme=invalid&lang=fr");
  assert.equal(unknown.appStatus, "unknown");
  assert.equal(unknown.requestedAppId, "not-real");
  assert.equal(unknown.appId, "default");
  assert.equal(unknown.theme, "dark");
  assert.equal(unknown.lang, "ar");

  const proto = parseUrlParams("?app=constructor");
  assert.equal(proto.appStatus, "unknown");
  assert.equal(proto.appId, "default");
  assert.equal(resolveAppId("toString"), "default");
});

test("getStorageKey uses validated appId with eco_chat_ prefix", () => {
  assert.equal(getStorageKey("sakina"), "eco_chat_sakina");
  assert.equal(getStorageKey("unknown-app"), "eco_chat_default");
});

test("trimMessages drops oldest messages beyond cap", () => {
  const items = Array.from({ length: 65 }, (_, i) => i + 1);
  const trimmed = trimMessages(items, 50);
  assert.equal(trimmed.length, 50);
  assert.equal(trimmed[0], 16);
  assert.equal(trimmed[49], 65);
});

test("parseStoredMessages validates entries, drops corrupted rows, and caps at 50", () => {
  assert.deepEqual(parseStoredMessages(null), []);
  assert.deepEqual(parseStoredMessages("not json"), []);
  assert.deepEqual(parseStoredMessages("{}"), []);

  const many: unknown[] = [
    { role: "system", content: "ignored" },
    { role: "user", content: 123 },
    ...Array.from({ length: 55 }, (_, i) => ({
      id: `m-${i}`,
      role: i % 2 === 0 ? "user" : "assistant",
      content: `msg-${i}`,
      provider: i % 2 === 1 ? "gemini" : undefined,
      model: i % 2 === 1 ? "gemini-2.5-flash" : undefined,
      latencyMs: i % 2 === 1 ? 250 : undefined,
    })),
  ];

  const parsed = parseStoredMessages(JSON.stringify(many));
  assert.equal(parsed.length, 50);
  assert.equal(parsed[0].content, "msg-5");
  assert.equal(parsed[49].content, "msg-54");
});

test("buildGatewayPayload sends only last 20 role/content pairs and validates appId", () => {
  const history: ChatMessage[] = Array.from({ length: 30 }, (_, i) => ({
    id: `id-${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `hello ${i}`,
    provider: "groq",
    model: "llama-3.3-70b-versatile",
    latencyMs: 120,
  }));

  const payload = buildGatewayPayload("hasem", history);
  assert.equal(payload.appId, "hasem");
  assert.equal(payload.systemPrompt, APP_CONFIG.hasem.systemPrompt);
  assert.equal(payload.messages.length, 20);
  assert.deepEqual(payload.messages[0], { role: "user", content: "hello 10" });
  assert.deepEqual(payload.messages[19], { role: "assistant", content: "hello 29" });
  assert.equal("provider" in payload.messages[0], false);

  const fallbackPayload = buildGatewayPayload("bad-id", history);
  assert.equal(fallbackPayload.appId, "default");
  assert.equal(fallbackPayload.systemPrompt, APP_CONFIG.default.systemPrompt);
});

test("parseGatewayErrorPayload and parseGatewaySuccessPayload handle valid and partial shapes", () => {
  const err = parseGatewayErrorPayload(
    {
      error: "All providers failed",
      details: [
        { provider: "gemini", httpStatus: 429, message: "Rate limited" },
        { provider: "groq", httpStatus: 503, message: "Unavailable" },
      ],
    },
    "Fallback"
  );
  assert.equal(err.message, "All providers failed");
  assert.equal(err.details?.length, 2);
  assert.equal(err.details?.[0].provider, "gemini");
  assert.equal(err.details?.[0].httpStatus, 429);

  const fallback = parseGatewayErrorPayload(null, "Fallback");
  assert.deepEqual(fallback, { message: "Fallback" });

  assert.equal(parseGatewaySuccessPayload({}), null);
  const ok = parseGatewaySuccessPayload({
    reply: "مرحباً",
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 312.7,
  });
  assert.deepEqual(ok, {
    reply: "مرحباً",
    provider: "gemini",
    model: "gemini-2.5-flash",
    latencyMs: 313,
  });
});

test("formatAssistantMeta formats provider, model, and latency concisely", () => {
  assert.equal(formatAssistantMeta({}), null);
  assert.equal(
    formatAssistantMeta({
      provider: "gemini",
      model: "gemini-2.5-flash",
      latencyMs: 420,
    }),
    "gemini · gemini-2.5-flash · 420ms"
  );
});

test("buildAppHref preserves theme and language parameters", () => {
  assert.equal(buildAppHref("lulu", "light", "en"), "?app=lulu&theme=light&lang=en");
});
