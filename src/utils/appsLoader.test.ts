import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { APP_CONFIG, mergeAppsRegistry } from "../appConfig";
import {
  getAppsRegistryMeta,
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

function readAppsJson(): {
  version: number;
  updatedAt: string;
  apps: Record<string, Record<string, string>>;
} {
  const filePath = path.resolve(process.cwd(), "public/apps.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("public/apps.json contains exact 60 LogicArt apps with required fields and safeMode rules", () => {
  const data = readAppsJson();
  assert.equal(data.version, 1);
  assert.equal(data.updatedAt, "2025-12-22");
  const ids = Object.keys(data.apps);
  assert.equal(ids.length, 60, `Expected 60 apps, found ${ids.length}`);

  for (const id of EXPECTED_IDS) {
    assert.ok(Object.prototype.hasOwnProperty.call(data.apps, id), `Missing app id: ${id}`);
    const entry = data.apps[id];
    assert.equal(entry.id, id);
    assert.ok(entry.nameAr && entry.nameAr.length > 0, `${id} missing nameAr`);
    assert.ok(entry.nameEn && entry.nameEn.length > 0, `${id} missing nameEn`);
    assert.ok(entry.category && entry.category.length > 0, `${id} missing category`);
    assert.ok(entry.welcome && entry.welcome.length > 0, `${id} missing welcome`);
    assert.ok(entry.accent && /^#[0-9A-Fa-f]{6}$/.test(entry.accent), `${id} invalid accent`);
    assert.ok(entry.safeMode && entry.safeMode.length > 0, `${id} missing safeMode`);
    assert.ok(
      entry.systemPrompt.includes("رفيق، المساعد الرسمي لشركة LogicArt"),
      `${id} systemPrompt missing LogicArt Rafeeq identity`
    );
  }

  // Safe mode rule checks
  assert.equal(data.apps.sakina.safeMode, "strict");
  assert.ok(data.apps.sakina.systemPrompt.includes("والله أعلم، وراجع مع شيخ متخصص"));
  assert.equal(data.apps.afya.safeMode, "medical");
  assert.ok(data.apps.afya.systemPrompt.includes("طبيب"));
  assert.equal(data.apps.zad.safeMode, "finance");
  assert.ok(data.apps.zad.systemPrompt.includes("مستشار مالي"));
  assert.equal(data.apps.sawn.safeMode, "warning");
  assert.ok(data.apps.sawn.systemPrompt.includes("غير قانوني"));
  assert.equal(data.apps.sirr.safeMode, "legal");
  assert.ok(data.apps.sirr.systemPrompt.includes("القوانين المحلية"));
  assert.equal(data.apps.hisn.safeMode, "strict_privacy");
  assert.ok(data.apps.hisn.systemPrompt.includes("لا تطلب أبداً"));
});

test("appsLoader unwraps versioned apps.json, uses cache: no-store, and resolves aliases/fallback", async () => {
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
    assert.equal(getAppsRegistryMeta().count, 60);
    assert.equal(getAppsRegistryMeta().version, 1);

    const bayan = resolveAppConfig("bayan", loaded);
    assert.equal(bayan.status, "valid");
    assert.equal(bayan.appId, "bayan");
    assert.equal(bayan.config.nameAr, "بيان");

    const sakina = resolveAppConfig("sakina", loaded);
    assert.equal(sakina.status, "valid");
    assert.equal(sakina.config.safeMode, "strict");

    const rafeeq = resolveAppConfig("rafeeq", loaded);
    assert.equal(rafeeq.status, "valid");
    assert.equal(rafeeq.appId, "rafeeq");

    const logicart = resolveAppConfig("logicart", loaded);
    assert.equal(logicart.status, "valid");

    const unknown = resolveAppConfig("nonexistent-app-xyz", loaded);
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.appId, "default");

    const merged = mergeAppsRegistry(APP_CONFIG, data);
    assert.equal(merged.rawnaq.nameEn, "Rawnaq");
    assert.equal(merged.rawi, undefined);
    assert.equal(merged.rawy.nameAr, "راوي");
  } finally {
    globalThis.fetch = originalFetch;
    resetAppsLoaderCache();
  }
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
