import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { APP_CONFIG, PUBLIC_WHITELIST, mergeAppsRegistry } from "../appConfig";
import { FEATURE_FLAGS } from "../config";
import {
  getAppsRegistryMeta,
  getPublicApps,
  loadApps,
  resetAppsLoaderCache,
  resolveAppConfig,
} from "../lib/appsLoader";

const EXPECTED_PUBLIC_APP_ENTRIES = [
  "rafeeq",
  "home",
  "bari",
  "bayan",
  "nasaq",
  "afya",
  "nabd",
  "hisn",
  "daleel",
  "atheer",
  "midan",
  "reesha",
  "dar",
  "wejha",
  "rawy",
  "siraaj",
  "sama",
  "sawn",
  "mizan",
  "burhaan",
  "mirsal",
  "sigha",
  "wiam",
  "zad",
  "souq",
  "lazza",
  "nsour",
  "wafra",
  "rawnaq",
  "sila",
];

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

function readAppsJson(): {
  version: number;
  updatedAt: string;
  apps: Record<string, Record<string, unknown>>;
} {
  const filePath = path.resolve(process.cwd(), "public/apps.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("public/apps.json contains ONLY PUBLIC_WHITELIST entries (30 public apps)", () => {
  const data = readAppsJson();
  assert.equal(data.version, 3);

  const ids = Object.keys(data.apps);
  assert.equal(ids.length, 30);
  assert.deepEqual([...ids].sort(), [...EXPECTED_PUBLIC_APP_ENTRIES].sort());

  // Every key in apps.json must be in PUBLIC_WHITELIST, public, and carry Rafeeq identity line
  for (const [id, entry] of Object.entries(data.apps)) {
    assert.ok(PUBLIC_WHITELIST.has(id), `${id} must be in PUBLIC_WHITELIST`);
    assert.equal(entry.visibility, "public", `${id} must be public`);
    assert.equal(entry.deprecated, undefined, `${id} must not have deprecated field`);
    assert.equal(entry.disabled, undefined, `${id} must not have disabled field`);
    assert.ok(
      typeof entry.systemPrompt === "string" &&
        entry.systemPrompt.includes("أنت رفيق، المساعد الرسمي لشركة LogicArt"),
      `${id} missing Rafeeq identity line`
    );
  }

  // Core merged apps stay active and built
  for (const [id, nameAr] of Object.entries(EXPECTED_CORE_MERGED)) {
    const e = data.apps[id];
    assert.ok(e, `Missing core app ${id}`);
    assert.equal(e.nameAr, nameAr, `${id} nameAr mismatch`);
    assert.equal(e.built, true);
    assert.equal(e.status, "live");
    assert.equal(e.url, `https://${id}.logicart.workers.dev`);
  }

  // Live vs planned apps
  for (const id of EXPECTED_PUBLIC_APP_ENTRIES) {
    const e = data.apps[id];
    if (id === "sila") {
      assert.equal(e.status, "planned");
      assert.equal(e.built, false);
    } else {
      assert.equal(e.status, "live");
      assert.equal(e.built, true);
      const expectedUrl =
        id === "rafeeq"
          ? "https://eco-chat.logicart.workers.dev"
          : `https://${id}.logicart.workers.dev`;
      assert.equal(e.url, expectedUrl);
    }
  }

  // Safe mode rules preserved for kept apps
  assert.equal(data.apps.afya.safeMode, "medical");
  assert.ok(String(data.apps.afya.systemPrompt).includes("طبيب"));
  assert.equal(data.apps.hisn.safeMode, "strict_privacy");
  assert.ok(String(data.apps.hisn.systemPrompt).includes("لا تطلب أبداً"));
  assert.equal(data.apps.zad.safeMode, "finance");
  assert.ok(String(data.apps.zad.systemPrompt).includes("مستشار مالي"));
  assert.equal(data.apps.sawn.safeMode, "warning");
  assert.ok(String(data.apps.sawn.systemPrompt).includes("غير قانوني"));
});

test("appsLoader enforces PUBLIC_WHITELIST and maps unknown apps cleanly to default", async () => {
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
    assert.equal(meta.count, 30);

    const publicApps = getPublicApps(loaded);
    const publicIds = publicApps.map((a) => a.id).filter(Boolean) as string[];
    assert.equal(publicIds.length, 30, `Expected 30 active public apps, found ${publicIds.length}`);
    assert.ok(publicIds.includes("siraaj"));
    assert.ok(publicIds.includes("sila"));

    // Both logicart and rafeeq resolve to official Rafeeq config
    assert.equal(resolveAppConfig("logicart", loaded).appId, "rafeeq");
    assert.equal(resolveAppConfig("rafeeq", loaded).appId, "rafeeq");
    assert.equal(resolveAppConfig("logicart", loaded).config.url, "https://eco-chat.logicart.workers.dev");

    // Unknown/unlisted app falls back to default
    const unknown = resolveAppConfig("nonexistent-xyz", loaded);
    assert.equal(unknown.status, "unknown");
    assert.equal(unknown.appId, "default");

    // mergeAppsRegistry filters out any non-whitelisted entry and keeps built-in logicart/default
    const directMerge = mergeAppsRegistry(APP_CONFIG, {
      apps: {
        ...data.apps,
        "unlisted-external-app": {
          id: "unlisted-external-app",
          nameAr: "تطبيق خارجي",
          welcome: "blocked",
          systemPrompt: "blocked",
        },
      },
    });
    assert.equal(directMerge["unlisted-external-app"], undefined);
    assert.equal(Object.keys(APP_CONFIG).length, 2);
    assert.ok(APP_CONFIG.logicart);
    assert.ok(APP_CONFIG.default);
    assert.equal(directMerge.siraaj.built, true);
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
