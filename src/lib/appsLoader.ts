import {
  APP_ALIASES,
  APP_CONFIG,
  DEFAULT_APP_ID,
  FALLBACK_APP_ID,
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
}

export interface ResolvedAppConfig {
  appId: string;
  requestedAppId: string | null;
  status: "defaulted" | "valid" | "unknown";
  config: AppConfig;
}

let registryMeta: AppsRegistryMeta = {
  version: null,
  updatedAt: null,
  count: Object.keys(APP_CONFIG).length,
};

let cachedMerged: AppsRegistry | null = null;
let inflightLoad: Promise<AppsRegistry> | null = null;

function hasKey(obj: AppsRegistry, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Resolves an app ID taking ecosystem aliases into account (e.g. "logicart" -> "rafeeq").
 */
export function resolveCanonicalAppId(
  rawId: string | null | undefined,
  registry: AppsRegistry
): string | null {
  const trimmed = (rawId ?? "").trim();
  if (!trimmed) return null;
  if (hasKey(registry, trimmed)) return trimmed;
  const aliasTarget = APP_ALIASES[trimmed];
  if (aliasTarget && hasKey(registry, aliasTarget)) return aliasTarget;
  return null;
}

/**
 * Fetches /apps.json at runtime with cache: "no-store", merges it onto built-in
 * APP_CONFIG defaults (which act as fallback), and caches the merged registry.
 */
export async function loadApps(url = "/apps.json"): Promise<AppsRegistry> {
  if (cachedMerged) return cachedMerged;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        cachedMerged = { ...APP_CONFIG };
        registryMeta = {
          version: null,
          updatedAt: null,
          count: Object.keys(cachedMerged).length,
        };
        return cachedMerged;
      }

      const raw: unknown = await response.json();
      const merged = mergeAppsRegistry(APP_CONFIG, raw);
      let version: number | null = null;
      let updatedAt: string | null = null;
      let count = Object.keys(merged).length;

      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const rec = raw as Record<string, unknown>;
        if (typeof rec.version === "number" && Number.isFinite(rec.version)) {
          version = rec.version;
        }
        if (typeof rec.updatedAt === "string" && rec.updatedAt.trim()) {
          updatedAt = rec.updatedAt.trim();
        }
        if (rec.apps && typeof rec.apps === "object" && !Array.isArray(rec.apps)) {
          count = Object.keys(rec.apps as Record<string, unknown>).length;
        }
      }

      cachedMerged = merged;
      registryMeta = { version, updatedAt, count };
      return cachedMerged;
    } catch {
      cachedMerged = await loadAppsRegistry(url);
      registryMeta = {
        version: null,
        updatedAt: null,
        count: Object.keys(cachedMerged).length,
      };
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

export function resetAppsLoaderCache(): void {
  cachedMerged = null;
  inflightLoad = null;
  registryMeta = {
    version: null,
    updatedAt: null,
    count: Object.keys(APP_CONFIG).length,
  };
  resetAppsRegistryCache();
}

/**
 * Resolves the AppConfig for any requested ?app=<id> using the merged registry.
 * - Empty id -> defaults to "logicart" (or "rafeeq")
 * - Known id or alias -> returns that app's merged config
 * - Unknown id -> falls back to "default" with status: "unknown"
 */
export function resolveAppConfig(
  appId: string | null | undefined,
  registry: AppsRegistry = getLoadedAppsRegistry()
): ResolvedAppConfig {
  const trimmed = (appId ?? "").trim();

  if (!trimmed) {
    const defaultKey = hasKey(registry, DEFAULT_APP_ID)
      ? DEFAULT_APP_ID
      : hasKey(registry, "rafeeq")
        ? "rafeeq"
        : FALLBACK_APP_ID;
    return {
      appId: defaultKey,
      requestedAppId: null,
      status: "defaulted",
      config: registry[defaultKey] ?? APP_CONFIG[DEFAULT_APP_ID],
    };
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
