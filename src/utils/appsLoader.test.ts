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

const EXPECTED_IDS = [
  "home", "bayan", "rased", "sigha", "sakina", "rafeeq", "wanas", "lamsa", "bari", "laqta",
  "lamha", "atheer", "sama", "nasaq", "wamda", "sada", "athar", "sawn", "mizan", "jawhar",
  "midan", "daleel", "burhaan", "qurb", "nabd", "qiwam", "mirsal", "mawqiz", "sayd", "ufuq",
  "tarf", "afya", "hisn", "darb", "wiam", "zad", "reesha", "sard", "siraj", "souq",
  "hams", "sirr", "sabeel", "sila", "dar", "wejha", "sahm", "naqsh", "fikr", "lazza",
  "lamma", "maladh", "nafas", "wasl", "nsour", "wafra", "rawy", "mojaz", "lulu", "rawnaq",
];

const EXPECTED_PRIVATE = ["lamha", "laqta", "wanas"];

function readAppsJson(): {
  version: number;
  updatedAt: string;
  apps: Record<string, Record<string, unknown>>;
} {
  const filePath = path.resolve(process.cwd(), "public/apps.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("public/apps.json contains exact 60 LogicArt apps with required metadata, visibility, merge, and safeMode rules", () => {
  const data = readAppsJson();
  assert.equal(data.version, 1);
  assert.ok(typeof data.updatedAt === "string" && data.updatedAt.length > 0);
  const ids = Object.keys(data.apps);
  assert.equal(ids.length, 60, `Expected 60 apps, found ${ids.length}`);

  const builtLive = [
    "bari", "lamsa", "wamda", "nasaq", "mawqiz", "dar", "qiwam", "burhaan",
    "nabd", "bayan", "siraj", "sabeel", "sama", "hisn", "sada", "lazza",
    "reesha", "tarf", "zad", "afya", "nafas", "sigha", "rased", "naqsh",
    "fikr", "rawnaq", "athar", "atheer", "wiam", "lamha", "laqta", "wanas",
  ];

  for (const id of EXPECTED_IDS) {
    assert.ok(Object.prototype.hasOwnProperty.call(data.apps, id), `Missing app id: ${id}`);
    const entry = data.apps[id];
    assert.equal(entry.id, id);
    assert.ok(typeof entry.nameAr === "string" && entry.nameAr.length > 0, `${id} missing nameAr`);
    assert.ok(typeof entry.nameEn === "string" && entry.nameEn.length > 0, `${id} missing nameEn`);
    assert.ok(typeof entry.category === "string" && entry.category.length > 0, `${id} missing category`);
    assert.ok(typeof entry.welcome === "string" && entry.welcome.length > 0, `${id} missing welcome`);
    assert.ok(typeof entry.accent === "string" && /^#[0-9A-Fa-f]{6}$/.test(entry.accent), `${id} invalid accent`);
    assert.ok(typeof entry.safeMode === "string" && entry.safeMode.length > 0, `${id} missing safeMode`);
    assert.ok(entry.visibility === "public" || entry.visibility === "private", `${id} invalid visibility`);
    assert.equal(typeof entry.personal, "boolean", `${id} personal must be boolean`);
    assert.equal(typeof entry.built, "boolean", `${id} built must be boolean`);
    assert.ok(
      typeof entry.systemPrompt === "string" &&
        entry.systemPrompt.includes("أنت رفيق، المساعد الرسمي لشركة LogicArt"),
      `${id} systemPrompt missing LogicArt Rafeeq identity`
    );
  }

  // Private personal apps
  for (const id of EXPECTED_PRIVATE) {
    assert.equal(data.apps[id].visibility, "private");
    assert.equal(data.apps[id].personal, true);
    assert.equal(data.apps[id].built, true);
    assert.equal(data.apps[id].url, `https://${id}.logicart.workers.dev`);
  }

  // Rafeeq official URL
  assert.equal(data.apps.rafeeq.built, true);
  assert.equal(data.apps.rafeeq.status, "live");
  assert.equal(data.apps.rafeeq.url, "https://eco-chat.logicart.workers.dev");

  // Built deployed apps
  for (const id of builtLive) {
    assert.equal(data.apps[id].built, true, `${id} should be built: true`);
    assert.equal(data.apps[id].status, "live", `${id} should be status: live`);
    assert.equal(data.apps[id].url, `https://${id}.logicart.workers.dev`);
  }

  // Merged & disabled app
  assert.equal(data.apps.lamma.status, "merged");
  assert.equal(data.apps.lamma.mergedInto, "lulu");
  assert.equal(data.apps.lamma.disabled, true);
  assert.equal(data.apps.lamma.built, false);
  assert.equal(data.apps.lamma.url, null);

  // Sila planned
  assert.equal(data.apps.sila.status, "planned");
  assert.equal(data.apps.sila.built, false);

  // lulu and sakina (no deployed URLs found in repo)
  assert.equal(data.apps.lulu.status, "planned");
  assert.equal(data.apps.lulu.built, false);
  assert.equal(data.apps.sakina.status, "planned");
  assert.equal(data.apps.sakina.built, false);

  // Safe mode rule checks
  assert.equal(data.apps.sakina.safeMode, "strict");
  assert.ok(String(data.apps.sakina.systemPrompt).includes("والله أعلم، وراجع مع شيخ متخصص"));
  assert.equal(data.apps.afya.safeMode, "medical");
  assert.ok(String(data.apps.afya.systemPrompt).includes("طبيب"));
  assert.equal(data.apps.zad.safeMode, "finance");
  assert.ok(String(data.apps.zad.systemPrompt).includes("مستشار مالي"));
  assert.equal(data.apps.sawn.safeMode, "warning");
  assert.ok(String(data.apps.sawn.systemPrompt).includes("غير قانوني"));
  assert.equal(data.apps.sirr.safeMode, "legal");
  assert.ok(String(data.apps.sirr.systemPrompt).includes("القوانين المحلية"));
  assert.equal(data.apps.hisn.safeMode, "strict_privacy");
  assert.ok(String(data.apps.hisn.systemPrompt).includes("لا تطلب أبداً"));
});

test("appsLoader respects disabled, mergedInto, visibility, logicart/rafeeq alias, and cache: no-store", async () => {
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
    assert.equal(meta.count, 60);
    assert.equal(meta.version, 1);
    assert.deepEqual([...meta.privateApps].sort(), EXPECTED_PRIVATE);
    assert.deepEqual(meta.disabledApps, ["lamma"]);
    assert.deepEqual(meta.mergedApps, { lamma: "lulu" });

    // Disabled app is excluded from active registry
    assert.equal(loaded.lamma, undefined);

    // Public directory excludes private apps
    const publicIds = getPublicApps(loaded).map((a) => a.id).filter(Boolean);
    for (const privId of EXPECTED_PRIVATE) {
      assert.ok(!publicIds.includes(privId), `Private app ${privId} must not appear in getPublicApps()`);
    }
    assert.ok(!publicIds.includes("lamma"), "Disabled/merged app lamma must not appear in getPublicApps()");
    assert.ok(publicIds.includes("bayan"), "Public app bayan should appear in getPublicApps()");

    // Merged app redirects to lulu with status: "merged"
    const mergedRes = resolveAppConfig("lamma", loaded, getMergedRedirects());
    assert.equal(mergedRes.status, "merged");
    assert.equal(mergedRes.appId, "lulu");
    assert.equal(mergedRes.mergedInto, "lulu");
    assert.equal(mergedRes.requestedAppId, "lamma");
    assert.equal(mergedRes.config.nameAr, "لؤلؤ");

    // Private app still accessible directly via ?app=<id>
    const wanas = resolveAppConfig("wanas", loaded, getMergedRedirects());
    assert.equal(wanas.status, "valid");
    assert.equal(wanas.config.visibility, "private");
    assert.equal(wanas.config.personal, true);

    // Both "logicart" and "rafeeq" resolve to official Rafeeq config
    const rafeeq = resolveAppConfig("rafeeq", loaded);
    const logicart = resolveAppConfig("logicart", loaded);
    assert.equal(rafeeq.status, "valid");
    assert.equal(logicart.status, "valid");
    assert.equal(rafeeq.appId, "rafeeq");
    assert.equal(logicart.appId, "rafeeq");
    assert.equal(rafeeq.config.url, "https://eco-chat.logicart.workers.dev");
    assert.equal(logicart.config.url, "https://eco-chat.logicart.workers.dev");

    // Unknown app falls back to default
    const unknown = resolveAppConfig("nonexistent-app-xyz", loaded);
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.appId, "default");

    const merged = mergeAppsRegistry(APP_CONFIG, data);
    assert.equal(merged.rawnaq.nameEn, "Rawnaq");
    assert.equal(merged.rawy.nameAr, "راوي");
    assert.equal(merged.lamma, undefined);
  } finally {
    globalThis.fetch = originalFetch;
    resetAppsLoaderCache();
  }
});

test("FEATURE_FLAGS.imageAnalysis is false", () => {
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
