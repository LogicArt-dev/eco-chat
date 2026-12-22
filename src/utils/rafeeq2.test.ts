import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiagnosticsMessage,
  buildDialectPrompt,
  composeSystemPrompt,
  detectEgyptianDialect,
  dialectToSpeechLang,
  ECOSYSTEM_KNOWLEDGE_PROMPT,
  isDiagnosticsMessage,
  resolveEffectiveDialect,
} from "./settings";
import {
  buildMemoryContext,
  capLru,
  detectCorrection,
  detectExplicitFact,
  detectPreferenceRule,
  emptyMemorySnapshot,
  importMemoryJson,
  matchRelevantSummaries,
  parseSummaryJson,
} from "./memory";
import {
  calcTotalAttachmentBytes,
  composeMessageWithAttachments,
  exceedsTotalAttachmentLimit,
  isValidBase64,
  sanitizeAttachmentsForGateway,
  stripDataUrlPrefix,
  validateAttachment,
  type ChatAttachment,
} from "./attachments";
import { cleanTextForSpeech, pickSpeechVoice } from "./speech";
import {
  buildSandboxSrcDoc,
  getFileExtension,
  isRunnableLang,
  normalizeCodeLang,
} from "./codeTools";
import { buildGatewayPayload, parseGatewayErrorPayload } from "./chat";
import { APP_CONFIG } from "../appConfig";

test("Egyptian dialect detection and resolution", () => {
  assert.equal(detectEgyptianDialect("إزاي أنظم وقتي يا صديقي؟"), true);
  assert.equal(detectEgyptianDialect("عايز أتعلم برمجة كده"), true);
  assert.equal(detectEgyptianDialect("ما هي عاصمة مصر؟"), false);

  const auto = resolveEffectiveDialect("إزاي أعمل ده؟", "ar-fusha");
  assert.equal(auto.dialect, "ar-msr");
  assert.equal(auto.autoSwitched, true);

  const enKeep = resolveEffectiveDialect("إزاي", "en");
  assert.equal(enKeep.dialect, "en");
  assert.equal(enKeep.autoSwitched, false);

  assert.equal(dialectToSpeechLang("ar-msr"), "ar-EG");
  assert.equal(dialectToSpeechLang("ar-fusha"), "ar-SA");
  assert.equal(dialectToSpeechLang("en"), "en-US");
});

test("buildDialectPrompt includes 6 Egyptian few-shot examples", () => {
  const prompt = buildDialectPrompt("ar-msr");
  const count = (prompt.match(/- المستخدم:/g) ?? []).length;
  assert.equal(count, 6);
});

test("composeSystemPrompt includes ecosystem, code directives, memory, and diagnostics", () => {
  const base = composeSystemPrompt({
    basePrompt: "أنت رفيق.",
    dialect: "ar-msr",
    userName: "أحمد",
    codeMode: true,
    memoryContext: "[ذاكرة رفيق]\nما تعرفه عن المستخدم: يحب Rust",
    diagnosticsMode: true,
  });
  assert.ok(base.includes("أنت رفيق."));
  assert.ok(base.includes("أحمد"));
  assert.ok(base.includes(ECOSYSTEM_KNOWLEDGE_PROMPT));
  assert.ok(base.includes("بلا شرح طويل"));
  assert.ok(base.includes("وضع التشخيص"));
  assert.ok(base.includes("يحب Rust"));
});

test("diagnostics message builder & detector", () => {
  const msg = buildDiagnosticsMessage({
    error: {
      message: "فشل الاتصال",
      details: [{ provider: "cohere", httpStatus: 500, message: "boom" }],
    },
    lastUserMessage: "مرحبا",
    appId: "logicart",
    dialect: "ar-msr",
  });
  assert.equal(isDiagnosticsMessage(msg), true);
  assert.ok(msg.includes("cohere"));
  assert.ok(msg.includes("logicart"));
  assert.equal(isDiagnosticsMessage("مرحبا"), false);
});

test("memory auto-learning detectors", () => {
  assert.equal(detectExplicitFact("احفظ أن اسمي كريم"), "اسمي كريم");
  assert.equal(detectExplicitFact("افتكر أن عندي اجتماع غداً"), "عندي اجتماع غداً");
  assert.equal(detectExplicitFact("متنساش المشروع يخلص الجمعة"), "المشروع يخلص الجمعة");
  assert.equal(detectExplicitFact("السلام عليكم"), null);

  assert.equal(detectCorrection("الصح هو إن الملف في src/main.ts"), "إن الملف في src/main.ts");
  assert.equal(detectCorrection("لا شكراً يا صديقي"), null);
  assert.equal(detectCorrection("مش كده، استخدم TypeScript"), "استخدم TypeScript");

  assert.ok(detectPreferenceRule("خلي الإجابات قصيرة دايماً")?.includes("قصيرة"));
  assert.equal(detectPreferenceRule("اشرح لي البرمجة"), null);
});

test("memory LRU cap, retrieval context, summary JSON, and import/export", () => {
  const capped = capLru(
    [
      { ts: 10, id: "a" },
      { ts: 30, id: "c" },
      { ts: 20, id: "b" },
    ],
    2
  );
  assert.deepEqual(
    capped.map((x) => x.id),
    ["b", "c"]
  );

  const snap = emptyMemorySnapshot();
  snap.facts.push({ id: "f1", text: "يعمل بـ TypeScript", ts: 1, source: "user", confidence: 1 });
  snap.corrections.push({ id: "c1", wrong: "JS", correct: "TS", ts: 2 });
  snap.rules.push({ id: "r1", rule: "إجابات مختصرة", ts: 3 });
  snap.summaries.push(
    { id: "s1", chatId: "1", summary: "مناقشة إعداد React و Vite", topics: ["react", "vite"], ts: 4 },
    { id: "s2", chatId: "2", summary: "وصفة كشري مصري", topics: ["طبخ", "كشري"], ts: 5 }
  );

  const matched = matchRelevantSummaries(snap.summaries, "عايز أعدل إعدادات vite", 1);
  assert.equal(matched[0]?.id, "s1");

  const ctx = buildMemoryContext(snap, "vite");
  assert.ok(ctx.includes("[ذاكرة رفيق]"));
  assert.ok(ctx.includes("يعمل بـ TypeScript"));
  assert.ok(ctx.includes("إجابات مختصرة"));
  assert.ok(ctx.includes("React و Vite"));

  const parsed = parseSummaryJson('```json\n{"summary":"ملخص قصير","topics":["أ","ب","ج"]}\n```');
  assert.deepEqual(parsed, { summary: "ملخص قصير", topics: ["أ", "ب", "ج"] });

  const imported = importMemoryJson(JSON.stringify(snap));
  assert.equal(imported.facts.length, 1);
  assert.equal(imported.corrections.length, 1);
});

test("attachments base64 stripping, message composing, and limits", () => {
  assert.equal(stripDataUrlPrefix("data:image/png;base64,iVBORw0KGgo="), "iVBORw0KGgo=");
  assert.equal(stripDataUrlPrefix("rawBase64=="), "rawBase64==");
  // URL-safe base64 conversion + padding
  assert.equal(stripDataUrlPrefix("data:image/jpeg;base64,ab-c_d\nef"), "ab+c/def");
  assert.equal(stripDataUrlPrefix("ab-c_"), "ab+c/===");

  const validImgB64 = "A".repeat(120);
  const validFrameB64 = "B".repeat(120);
  const atts: ChatAttachment[] = [
    {
      id: "1",
      type: "image",
      name: "shot.png",
      mimeType: "image/png",
      sizeBytes: 1024,
      dataBase64: `data:image/png;base64,${validImgB64}`,
    },
    {
      id: "2",
      type: "doc",
      name: "notes.txt",
      mimeType: "text/plain",
      sizeBytes: 10,
      dataBase64: "",
      textContent: "Hello world",
    },
    {
      id: "3",
      type: "video_frame",
      name: "clip.mp4 #1",
      mimeType: "image/jpeg",
      sizeBytes: 512,
      dataBase64: validFrameB64,
      metaNote: "🎬 فيديو (5.0s, 640x360, 1.2MB)",
    },
  ];

  assert.equal(calcTotalAttachmentBytes(atts), 240);
  assert.equal(exceedsTotalAttachmentLimit(atts), false);

  const gw = sanitizeAttachmentsForGateway(atts);
  assert.equal(gw.length, 2);
  assert.equal(gw[0].type, "image");
  assert.equal(gw[0].mime, "image/jpeg");
  assert.equal(gw[0].data, validImgB64);
  assert.equal(gw[0].filename, "shot.png");
  assert.equal(gw[1].type, "video_frame");
  assert.equal(gw[1].mime, "image/jpeg");
  assert.equal(gw[1].data, validFrameB64);
  assert.equal(gw[1].filename, "clip.mp4 #1");

  const composed = composeMessageWithAttachments("انظر المرفقات", atts);
  assert.ok(composed.includes("📄 notes.txt:"));
  assert.ok(composed.includes("Hello world"));
  assert.ok(composed.includes("🎬 فيديو (5.0s, 640x360, 1.2MB)"));

  const payload = buildGatewayPayload("logicart", [{ id: "m1", role: "user", content: composed }], undefined, {
    dialect: "ar-msr",
    attachments: gw,
  });
  assert.deepEqual(payload.modes, { dialect: "ar-msr" });
  assert.equal(payload.attachments?.length, 2);
});

test("attachment strict validation, >=100 atob check, 1.5MB image cap, 4MB total cap", () => {
  assert.equal(stripDataUrlPrefix("data:image/jpeg;base64,data:image/jpeg;base64,QUJD"), "QUJD");
  assert.equal(isValidBase64("data:image/png;base64," + "A".repeat(120)), false);
  assert.equal(isValidBase64("A".repeat(40)), false); // < 100 chars rejected
  assert.equal(isValidBase64("ab-c_".repeat(30)), false); // URL-safe chars rejected
  assert.equal(isValidBase64("not base64!@#".repeat(12)), false);
  assert.equal(isValidBase64("A".repeat(120)), true);

  assert.equal(
    validateAttachment({
      id: "bad-mime",
      type: "image",
      name: "weird.exe",
      mimeType: "application/x-msdownload",
      sizeBytes: 120,
      dataBase64: "A".repeat(120),
    }) !== null,
    true
  );

  const bigImageB64 = "AAAA".repeat(420_000); // 1.68M valid base64 chars (> 1.5MB)
  const bigErr = validateAttachment({
    id: "big-img",
    type: "image",
    name: "huge.jpg",
    mimeType: "image/jpeg",
    sizeBytes: bigImageB64.length,
    dataBase64: bigImageB64,
  });
  assert.equal(bigErr, "الصورة كبيرة جدًا بعد الضغط. اختر صورة أصغر.");

  const over4Mb: ChatAttachment[] = [
    { id: "a", type: "pdf", name: "1.pdf", mimeType: "application/pdf", sizeBytes: 0, dataBase64: "A".repeat(2.5 * 1024 * 1024) },
    { id: "b", type: "pdf", name: "2.pdf", mimeType: "application/pdf", sizeBytes: 0, dataBase64: "B".repeat(2.0 * 1024 * 1024) },
  ];
  assert.equal(exceedsTotalAttachmentLimit(over4Mb), true);
});

test("error banner payload expands details for 400/413/503, handles all detail shapes and HTML 413", () => {
  for (const status of [400, 413, 503]) {
    const err = parseGatewayErrorPayload(
      {
        error: "bad payload",
        details: [
          { stage: "image_decode", httpStatus: status, message: "Invalid base64" },
          { stage: "mime_check", mime: "image/heic", reason: "unsupported mime" },
          { field: "attachments[0].data", reason: "must not start with data:" },
          { stage: "gateway_validate", reason: "too large" },
        ],
      },
      "تعذّر إتمام الطلب",
      status
    );
    assert.equal(err.httpStatus, status);
    assert.equal(err.expandDetails, true);
    assert.equal(err.details?.length, 4);
    assert.equal(err.details?.[1].mime, "image/heic");
    assert.equal(err.details?.[2].field, "attachments[0].data");
    assert.equal(err.details?.[3].reason, "too large");
    assert.ok(err.rawBody);
  }

  const cfHtml = "<html><body><h1>413 Request Entity Too Large</h1><p>" + "x".repeat(300) + "</p></body></html>";
  const htmlErr = parseGatewayErrorPayload(null, "تعذّر إتمام الطلب", 413, cfHtml);
  assert.equal(htmlErr.message, "حجم الطلب كبير على البوابة. صغّر الصور.");
  assert.equal(htmlErr.httpStatus, 413);
  assert.equal(htmlErr.expandDetails, true);
  assert.equal(htmlErr.rawText?.length, 200);
});

test("personality block and image analysis protocol injected into ALL apps without duplication", () => {
  for (const id of ["logicart", "lulu", "sakina", "hasem", "default"]) {
    const sp = APP_CONFIG[id].systemPrompt;
    assert.ok(sp.includes("[الشخصية والنبرة — رفيق Rafeeq]"), `${id} missing personality block`);
    assert.ok(sp.includes("نبرهن، لا نعد."), `${id} missing golden rule`);
    assert.ok(sp.includes("بيان (Bayan)"), `${id} missing Bayan note`);
    assert.ok(sp.includes("[تحليل الصور والترجمة]"), `${id} missing image protocol`);
    const composed = composeSystemPrompt({ basePrompt: sp, dialect: "ar-msr" });
    assert.equal(composed.split("[الشخصية والنبرة — رفيق Rafeeq]").length - 1, 1, `${id} duplicated personality`);
    assert.equal(composed.split("[تحليل الصور والترجمة]").length - 1, 1, `${id} duplicated image protocol`);
  }

  const runtimeAppPrompt = composeSystemPrompt({
    basePrompt: "أنت مساعد تطبيق جديد.",
    dialect: "ar-fusha",
  });
  assert.ok(runtimeAppPrompt.includes("[الشخصية والنبرة — رفيق Rafeeq]"));
  assert.ok(runtimeAppPrompt.includes("[تحليل الصور والترجمة]"));
});

test("speech cleanup & voice picker", () => {
  const cleaned = cleanTextForSpeech(
    "مرحباً **يا صديقي**! زر [الموقع](https://example.com) أو https://test.dev\n```js\nconsole.log(1)\n```\n`code`"
  );
  assert.equal(cleaned.includes("console.log"), false);
  assert.equal(cleaned.includes("https://"), false);
  assert.ok(cleaned.includes("مرحباً يا صديقي!"));
  assert.ok(cleaned.includes("الموقع"));

  const voices = [
    { lang: "en-US", name: "US" },
    { lang: "ar-SA", name: "SA" },
    { lang: "ar-EG", name: "EG" },
  ] as unknown as SpeechSynthesisVoice[];
  assert.equal(pickSpeechVoice(voices, "ar-msr")?.lang, "ar-EG");
  assert.equal(pickSpeechVoice(voices, "ar-fusha")?.lang, "ar-SA");
  assert.equal(pickSpeechVoice(voices, "en")?.lang, "en-US");
});

test("code tools helpers & CSP-safe Web Worker JS sandbox", () => {
  assert.equal(normalizeCodeLang("JS highlight"), "js");
  assert.equal(getFileExtension("python"), "py");
  assert.equal(getFileExtension("unknown-lang"), "txt");
  assert.equal(isRunnableLang("html"), true);
  assert.equal(isRunnableLang("css"), true);
  assert.equal(isRunnableLang("javascript"), true);
  assert.equal(isRunnableLang("python"), false);

  const jsDoc = buildSandboxSrcDoc("js", "console.log('hi')");
  assert.ok(jsDoc.includes("new Worker"));
  assert.equal(jsDoc.includes("eval("), false);
  assert.equal(jsDoc.includes("new Function"), false);

  const cssDoc = buildSandboxSrcDoc("css", ".demo-box { color: cyan; }");
  assert.ok(cssDoc.includes(".demo-box { color: cyan; }"));
});
