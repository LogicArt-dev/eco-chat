import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { APP_CONFIG, mergeAppsRegistry } from "../appConfig";
import { FEATURE_FLAGS } from "../config";
import {
  getAppsRegistryMeta,
  getMergedRedirects,
  getPublicApps,
  loadApps,
  resetAppsLoaderCache,
  resolveAppConfig,
} from "../lib/appsLoader";

const EXPECTED_DEPRECATED_MERGED: Record<string, string> = {
  wamda: "nasaq",
  mawqiz: "nasaq",
  nafas: "afya",
  lamsa: "nabd",
  maladh: "hisn",
  sabeel: "daleel",
  rased: "daleel",
  hams: "atheer",
  ufuq: "atheer",
  darb: "midan",
  qurb: "midan",
  tarf: "reesha",
  sard: "reesha",
  sada: "reesha",
  athar: "reesha",
  jawhar: "dar",
  qiwam: "dar",
  wasl: "wejha",
  sahm: "wejha",
  fikr: "rawy",
  mojaz: "rawy",
  lamma: "lulu",
};

const EXPECTED_PRIVATE = ["lamha", "laqta", "sayd", "sirr", "wanas"];

const EXPECTED_CORE_MERGED: Record<string, string> = {
  nasaq: "نسق — الملاحظات والمهام والتذكيرات",
  afya: "عافية — الصحة واللياقة والتركيز",
  nabd: "نبض — تشخيص النظام والأداء والتنظيف",
  hisn: "حصن — الخزنة الآمنة للملفات وكلمات المرور",
  daleel: "دليل — الأماكن والملاحة والرادار",
  atheer: "أثير — الراديو والبودكاست والقنوات",
  midan: "ميدان — المجتمع والدردشة",
  reesha: "ريشة — استوديو الوسائط",
  dar: "دار — مركز النظام والمتجر والإعدادات",
  wejha: "وجهة — السفر والمواصلات والتوصيل",
  rawy: "راوي — المعرفة والثقافة والأخبار",
};

const EXPECTED_STANDALONE_BUILT = [
  "rafeeq", "bari", "sama", "rawnaq", "zad", "wafra", "lazza", "burhaan",
  "sigha", "naqsh", "sawn", "mizan", "mirsal", "souq", "wiam", "nsour",
  "home", "lulu", "sakina", "hasem", "bayan", "siraj",
];

function readAppsJson(): {
  version: number;
  updatedAt: string;
  apps: Record<string, Record<string, unknown>>;
} {
  const filePath = path.resolve(process.cwd(), "public/apps.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("public/apps.json implements FINAL LogicArt OS merged architecture (61 entries: 34 public, 22 deprecated/hidden, 5 private)", () => {
  const data = readAppsJson();
  assert.equal(data.version, 2);
  assert.equal(Object.keys(data.apps).length, 61);

  // Every app retains Rafeeq identity line
  for (const [id, entry] of Object.entries(data.apps)) {
    assert.ok(
      typeof entry.systemPrompt === "string" &&
        entry.systemPrompt.includes("أنت رفيق، المساعد الرسمي لشركة LogicArt"),
      `${id} missing Rafeeq identity line`
    );
  }

  // 22 deprecated merged hidden apps
  for (const [id, target] of Object.entries(EXPECTED_DEPRECATED_MERGED)) {
    const e = data.apps[id];
    assert.ok(e, `Missing deprecated app ${id}`);
    assert.equal(e.deprecated, true, `${id} must be deprecated: true`);
    assert.equal(e.disabled, true, `${id} must be disabled: true`);
    assert.equal(e.visibility, "hidden", `${id} must be visibility: hidden`);
    assert.equal(e.status, "merged", `${id} must be status: merged`);
    assert.equal(e.mergedInto, target, `${id} mergedInto mismatch`);
    assert.equal(e.built, false, `${id} must be built: false`);
  }

  // 5 private personal apps
  for (const id of EXPECTED_PRIVATE) {
    const e = data.apps[id];
    assert.ok(e, `Missing private app ${id}`);
    assert.equal(e.visibility, "private", `${id} must be visibility: private`);
    assert.equal(e.personal, true, `${id} must be personal: true`);
  }

  // 11 core merged apps
  for (const [id, nameAr] of Object.entries(EXPECTED_CORE_MERGED)) {
    const e = data.apps[id];
    assert.ok(e, `Missing core app ${id}`);
    assert.equal(e.nameAr, nameAr, `${id} nameAr mismatch`);
    assert.equal(e.visibility, "public");
    assert.equal(e.built, true);
    assert.equal(e.status, "live");
    assert.equal(e.url, `https://${id}.logicart.workers.dev`);
  }

  // Standalone public apps
  for (const id of EXPECTED_STANDALONE_BUILT) {
    const e = data.apps[id];
    assert.equal(e.visibility, "public");
    assert.equal(e.built, true);
    assert.equal(e.status, "live");
    const expectedUrl =
      id === "rafeeq"
        ? "https://eco-chat.logicart.workers.dev"
        : `https://${id}.logicart.workers.dev`;
    assert.equal(e.url, expectedUrl);
  }
  assert.equal(data.apps.sila.visibility, "public");
  assert.equal(data.apps.sila.status, "planned");
  assert.equal(data.apps.sila.built, false);

  // Safe mode rules preserved
  assert.equal(data.apps.sakina.safeMode, "strict");
  assert.ok(String(data.apps.sakina.systemPrompt).includes("والله أعلم، وراجع مع شيخ متخصص"));
  assert.equal(data.apps.afya.safeMode, "medical");
  assert.ok(String(data.apps.afya.systemPrompt).includes("طبيب"));
  assert.equal(data.apps.hisn.safeMode, "strict_privacy");
  assert.ok(String(data.apps.hisn.systemPrompt).includes("لا تطلب أبداً"));
  assert.equal(data.apps.zad.safeMode, "finance");
  assert.ok(String(data.apps.zad.systemPrompt).includes("مستشار مالي"));
  assert.equal(data.apps.sawn.safeMode, "warning");
  assert.ok(String(data.apps.sawn.systemPrompt).includes("غير قانوني"));
  assert.equal(data.apps.sirr.safeMode, "legal");
  assert.ok(String(data.apps.sirr.systemPrompt).includes("القوانين المحلية"));
});

test("appsLoader resolves all deprecated apps to mergedInto targets and hides disabled/hidden/private from getPublicApps()", async () => {
  const data = readAppsJson();
  const originalFetch = globalThis.fetch;
  let capturedCacheMode: RequestCache | undefined;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedCacheMode = init?.cache;
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    resetAppsLoaderCache();
    const loaded = await loadApps("/apps.json");
    assert.equal(capturedCacheMode, "no-store");

    const meta = getAppsRegistryMeta();
    assert.equal(meta.count, 61);
    assert.equal(meta.deprecatedApps.length, 22);
    assert.equal(meta.hiddenApps.length, 22);
    assert.deepEqual([...meta.privateApps].sort(), EXPECTED_PRIVATE);

    const redirects = getMergedRedirects();
    const publicApps = getPublicApps(loaded);
    const publicIds = publicApps.map((a) => a.id).filter(Boolean) as string[];
    assert.equal(publicIds.length, 34, `Expected 34 deduplicated active public apps, found ${publicIds.length}`);
    assert.ok(publicIds.includes("hasem"));
    assert.ok(publicIds.includes("sila"));

    // Every deprecated/hidden app is omitted from active registry & public directory and redirects cleanly
    for (const [oldId, targetId] of Object.entries(EXPECTED_DEPRECATED_MERGED)) {
      assert.equal(loaded[oldId], undefined, `${oldId} should be excluded from active registry`);
      assert.ok(!publicIds.includes(oldId), `${oldId} must not appear in getPublicApps()`);

      const resolved = resolveAppConfig(oldId, loaded, redirects);
      assert.equal(resolved.status, "merged", `${oldId} should resolve with status merged`);
      assert.equal(resolved.deprecated, true, `${oldId} should mark deprecated: true`);
      assert.equal(resolved.appId, targetId, `${oldId} should redirect to ${targetId}`);
      assert.equal(resolved.mergedInto, targetId);
      assert.equal(resolved.config.nameAr, loaded[targetId].nameAr);
    }

    // Every private app is excluded from public directory, still allowed directly
    for (const privId of EXPECTED_PRIVATE) {
      assert.ok(!publicIds.includes(privId), `Private app ${privId} must not appear in getPublicApps()`);
      const resolved = resolveAppConfig(privId, loaded, redirects);
      assert.equal(resolved.status, "valid");
      assert.equal(resolved.config.visibility, "private");
    }

    // Both logicart and rafeeq resolve to official Rafeeq config
    assert.equal(resolveAppConfig("logicart", loaded).appId, "rafeeq");
    assert.equal(resolveAppConfig("rafeeq", loaded).appId, "rafeeq");
    assert.equal(resolveAppConfig("logicart", loaded).config.url, "https://eco-chat.logicart.workers.dev");

    // Unknown app falls back to default
    const unknown = resolveAppConfig("nonexistent-xyz", loaded, redirects);
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.appId, "default");

    // mergeAppsRegistry skips deprecated entries
    const directMerge = mergeAppsRegistry(APP_CONFIG, data);
    assert.equal(directMerge.wamda, undefined);
    assert.equal(directMerge.lamsa, undefined);
    assert.equal(directMerge.hasem.built, true);
  } finally {
    globalThis.fetch = originalFetch;
    resetAppsLoaderCache();
  }
});

test("FEATURE_FLAGS.imageAnalysis remains false", () => {
  assert.equal(FEATURE_FLAGS.imageAnalysis, false);
});

test("public/rafeeq-widget.js uses Shadow DOM, /bot-avatar.png, and embed=1&theme=dark&lang=ar", () => {
  const widgetPath = path.resolve(process.cwd(), "public/rafeeq-widget.js");
  const code = fs.readFileSync(widgetPath, "utf8");
  assert.ok(code.includes('attachShadow({ mode: "open" })'));
  assert.ok(code.includes("/bot-avatar.png"));
  assert.ok(code.includes("&embed=1&theme="));
  assert.ok(code.includes('|| "dark"'));
  assert.ok(code.includes("&lang="));
});
