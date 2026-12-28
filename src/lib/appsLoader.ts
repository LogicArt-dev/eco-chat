import {
  APP_ALIASES,
  APP_CONFIG,
  DEFAULT_APP_ID,
  FALLBACK_APP_ID,
  PUBLIC_WHITELIST,
  getCachedAppsRegistry,
  loadAppsRegistry,
  mergeAppsRegistry,
  resetAppsRegistryCache,
  type AppConfig,
  type AppsRegistry,
} from "../appConfig";

export interface AppsRegistryMeta {
  version: number | null;
  updatedAt: string | null;
  count: number;
  privateApps: string[];
  hiddenApps: string[];
  deprecatedApps: string[];
  mergedApps: Record<string, string>;
  disabledApps: string[];
}

export interface ResolvedAppConfig {
  appId: string;
  requestedAppId: string | null;
  status: "defaulted" | "valid" | "merged" | "unknown";
  mergedInto?: string;
  deprecated?: boolean;
  config: AppConfig;
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function emptyMeta(): AppsRegistryMeta {
  return {
    version: null,
    updatedAt: null,
    count: Object.keys(APP_CONFIG).length,
    privateApps: [],
    hiddenApps: [],
    deprecatedApps: [],
    mergedApps: {},
    disabledApps: [],
  };
}

const CANONICAL_MERGED_REDIRECTS: Record<string, string> = {
  siraj: "dar",
  siraaj: "dar",
};

let registryMeta: AppsRegistryMeta = emptyMeta();
let mergedRedirects: Record<string, string> = {};
let cachedMerged: AppsRegistry | null = null;
let inflightLoad: Promise<AppsRegistry> | null = null;

function hasKey(obj: AppsRegistry, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isSafeKey(key: string): boolean {
  return Boolean(key) && !UNSAFE_KEYS.has(key);
}

function extractAppsMeta(raw: unknown, fallbackCount: number): AppsRegistryMeta {
  const meta: AppsRegistryMeta = {
    version: null,
    updatedAt: null,
    count: fallbackCount,
    privateApps: [],
    hiddenApps: [],
    deprecatedApps: [],
    mergedApps: {},
    disabledApps: [],
  };

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return meta;
  }

  const rec = raw as Record<string, unknown>;
  if (typeof rec.version === "number" && Number.isFinite(rec.version)) {
    meta.version = rec.version;
  }
  if (typeof rec.updatedAt === "string" && rec.updatedAt.trim()) {
    meta.updatedAt = rec.updatedAt.trim();
  }

  const source =
    rec.apps && typeof rec.apps === "object" && !Array.isArray(rec.apps)
      ? (rec.apps as Record<string, unknown>)
      : !Array.isArray(raw)
        ? rec
        : null;

  if (!source) return meta;

  const keys = Object.keys(source).filter((k) => isSafeKey(k) && PUBLIC_WHITELIST.has(k));
  meta.count = keys.length;

  for (const id of keys) {
    const entry = source[id];
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (e.visibility === "private" || e.personal === true) {
      meta.privateApps.push(id);
    }
    if (e.visibility === "hidden") {
      meta.hiddenApps.push(id);
    }
    if (e.deprecated === true) {
      meta.deprecatedApps.push(id);
    }
    if (e.disabled === true) {
      meta.disabledApps.push(id);
    }
    if (
      (e.status === "merged" || e.deprecated === true || e.mergedInto) &&
      typeof e.mergedInto === "string" &&
      isSafeKey(e.mergedInto.trim()) &&
      PUBLIC_WHITELIST.has(e.mergedInto.trim())
    ) {
      meta.mergedApps[id] = e.mergedInto.trim();
    }
  }

  return meta;
}

/**
 * Resolves an app ID taking ecosystem aliases into account (e.g. "logicart" -> "rafeeq").
 */
export function resolveCanonicalAppId(
  rawId: string | null | undefined,
  registry: AppsRegistry
): string | null {
  const trimmed = (rawId ?? "").trim();
  if (!trimmed || !isSafeKey(trimmed) || !PUBLIC_WHITELIST.has(trimmed)) return null;
  // Always map "logicart" and "rafeeq" to the official Rafeeq assistant config when loaded
  if (trimmed === "logicart" || trimmed === "rafeeq") {
    if (hasKey(registry, "rafeeq")) return "rafeeq";
    if (hasKey(registry, "logicart")) return "logicart";
  }
  if (hasKey(registry, trimmed)) return trimmed;
  const aliasTarget = APP_ALIASES[trimmed];
  if (aliasTarget && PUBLIC_WHITELIST.has(aliasTarget) && hasKey(registry, aliasTarget)) {
    return aliasTarget;
  }
  return null;
}

/**
 * Returns only whitelisted public, active apps suitable for any public directory UI inside eco-chat.
 * Excludes private/personal, hidden, disabled, deprecated, merged, internal fallback ("default"),
 * non-whitelisted IDs, and duplicate alias entries.
 */
export function getPublicApps(
  registry: AppsRegistry = getLoadedAppsRegistry()
): AppConfig[] {
  const seenIds = new Set<string>();
  const results: AppConfig[] = [];

  for (const [key, app] of Object.entries(registry)) {
    if (key === FALLBACK_APP_ID) continue;
    if (!PUBLIC_WHITELIST.has(key)) continue;
    if (key in APP_ALIASES && hasKey(registry, APP_ALIASES[key])) continue;
    if (
      app.visibility === "private" ||
      app.visibility === "hidden" ||
      app.personal === true ||
      app.disabled === true ||
      app.deprecated === true ||
      app.status === "merged"
    ) {
      continue;
    }
    const dedupeKey = app.id || key;
    if (!PUBLIC_WHITELIST.has(dedupeKey)) continue;
    if (seenIds.has(dedupeKey)) continue;
    seenIds.add(dedupeKey);
    results.push(app);
  }

  return results;
}

/**
 * Fetches /apps.json at runtime with cache: "no-store", merges it onto built-in
 * APP_CONFIG defaults (which act as fallback), skips disabled entries, records
 * mergedInto redirects, and caches the merged registry in memory.
 */
export async function loadApps(url = "/apps.json"): Promise<AppsRegistry> {
  if (cachedMerged) return cachedMerged;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        cachedMerged = { ...APP_CONFIG };
        mergedRedirects = {};
        registryMeta = emptyMeta();
        return cachedMerged;
      }

      const raw: unknown = await response.json();
      const merged = mergeAppsRegistry(APP_CONFIG, raw);
      const meta = extractAppsMeta(raw, Object.keys(merged).length);

      cachedMerged = merged;
      mergedRedirects = { ...CANONICAL_MERGED_REDIRECTS, ...meta.mergedApps };
      registryMeta = meta;
      return cachedMerged;
    } catch {
      cachedMerged = await loadAppsRegistry(url);
      mergedRedirects = {};
      registryMeta = emptyMeta();
      return cachedMerged;
    } finally {
      inflightLoad = null;
    }
  })();

  return inflightLoad;
}

export function getLoadedAppsRegistry(): AppsRegistry {
  return cachedMerged ?? getCachedAppsRegistry();
}

export function getAppsRegistryMeta(): AppsRegistryMeta {
  return registryMeta;
}

export function getMergedRedirects(): Record<string, string> {
  return { ...mergedRedirects };
}

export function resetAppsLoaderCache(): void {
  cachedMerged = null;
  inflightLoad = null;
  mergedRedirects = {};
  registryMeta = emptyMeta();
  resetAppsRegistryCache();
}

/**
 * Resolves the AppConfig for any requested ?app=<id> using the merged whitelist-only registry:
 * - Empty id -> defaults to "rafeeq" (or "logicart")
 * - "logicart" or "rafeeq" -> official Rafeeq assistant config
 * - Merged whitelisted app -> resolves to whitelisted target with status: "merged"
 * - Unknown or non-whitelisted id -> falls back to "default" with status: "unknown"
 */
export function resolveAppConfig(
  appId: string | null | undefined,
  registry: AppsRegistry = getLoadedAppsRegistry(),
  redirects: Record<string, string> = mergedRedirects
): ResolvedAppConfig {
  const trimmed = (appId ?? "").trim();

  if (!trimmed) {
    const defaultKey = hasKey(registry, "rafeeq")
      ? "rafeeq"
      : hasKey(registry, DEFAULT_APP_ID)
        ? DEFAULT_APP_ID
        : FALLBACK_APP_ID;
    return {
      appId: defaultKey,
      requestedAppId: null,
      status: "defaulted",
      config: registry[defaultKey] ?? APP_CONFIG[DEFAULT_APP_ID],
    };
  }

  const effectiveRedirectTarget =
    isSafeKey(trimmed) && PUBLIC_WHITELIST.has(trimmed)
      ? Object.prototype.hasOwnProperty.call(redirects, trimmed)
        ? redirects[trimmed]
        : Object.prototype.hasOwnProperty.call(CANONICAL_MERGED_REDIRECTS, trimmed)
          ? CANONICAL_MERGED_REDIRECTS[trimmed]
          : null
      : null;

  if (effectiveRedirectTarget) {
    const resolvedTarget = resolveCanonicalAppId(effectiveRedirectTarget, registry);
    if (resolvedTarget) {
      return {
        appId: resolvedTarget,
        requestedAppId: trimmed,
        status: "merged",
        mergedInto: resolvedTarget,
        deprecated:
          registryMeta.deprecatedApps.includes(trimmed) ||
          Object.prototype.hasOwnProperty.call(CANONICAL_MERGED_REDIRECTS, trimmed),
        config: registry[resolvedTarget],
      };
    }
  }

  const matched = resolveCanonicalAppId(trimmed, registry);
  if (matched) {
    return {
      appId: matched,
      requestedAppId: trimmed,
      status: "valid",
      config: registry[matched],
    };
  }

  const fallbackKey = hasKey(registry, FALLBACK_APP_ID) ? FALLBACK_APP_ID : DEFAULT_APP_ID;
  return {
    appId: fallbackKey,
    requestedAppId: trimmed,
    status: "unknown",
    config: registry[fallbackKey] ?? APP_CONFIG[FALLBACK_APP_ID] ?? APP_CONFIG[DEFAULT_APP_ID],
  };
}
