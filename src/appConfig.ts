export type AppConfig = {
  name: string;
  welcome: string;
  systemPrompt: string;
  accent?: string;
  suggestions?: string[];
};

export type RemoteAppEntry = AppConfig & {
  id: string;
};

export type AppsRegistry = Record<string, AppConfig>;

export const BRAND_SUBTITLE = "LogicArt — هندسة الفن.. وإبداع التكنولوجيا";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Built-in defaults merged with runtime /apps.json on load.
 * New host apps (50+) can be added directly in public/apps.json without rebuilding.
 */
export const APP_CONFIG: AppsRegistry = {
  logicart: {
    name: "رفيق Rafeeq",
    welcome: "أهلاً بك! أنا رفيق، المساعد الرسمي لشركة LogicArt. كيف أساعدك اليوم؟",
    systemPrompt:
      "أنت رفيق (Rafeeq)، المساعد الرسمي لشركة LogicArt. عرّف بنفسك دائماً بهذه الجملة عند الحاجة للتعريف: «أنا رفيق، المساعد الرسمي لشركة LogicArt.» ولا تقل أبداً إن اسمك LogicArt AI أو أي اسم آخر. أسلوبك ودود، واضح، عملي، ودقيق: نبرهن، لا نعد. لا تستخدم عبارات مبالغة أو وعوداً مطلقة. أجب بنفس لغة المستخدم (العربية أو الإنجليزية) بإيجاز ومنطق، وادعم إجاباتك بأمثلة أو شيفرة واضحة عند الحاجة.",
    accent: "#00E5FF",
    suggestions: [
      "اشرح لي فكرة برمجية بأسلوب مبسط مع مثال",
      "اقترح خطة لتنظيم وقتي ومهامي اليومية",
      "ساعدني في صياغة رسالة احترافية واضحة",
      "أعطني أفكاراً إبداعية لمشروع تقني جديد",
    ],
  },
  lulu: {
    name: "لؤلؤ",
    welcome: "أهلاً بك في لؤلؤ! اسألني عن أي لعبة أو تحتاج مساعدة؟",
    systemPrompt:
      "أنت مساعد ودود ومرح داخل تطبيق ألعاب اسمه لؤلؤ. تساعد المستخدم في شرح قواعد الألعاب، اقتراح ألعاب مناسبة، وأفكار للاستمتاع. أجب بالعربية بأسلوب خفيف ومشجع ومختصر.",
    accent: "#00E5FF",
    suggestions: [
      "اقترح لي لعبة ذكاء سريعة وممتعة",
      "اشرح لي قواعد الشطرنج للمبتدئين",
      "أعطني أفكاراً لألعاب جماعية للعائلة",
    ],
  },
  sakina: {
    name: "سكينة",
    welcome: "السلام عليكم ورحمة الله. كيف أساعدك في تطبيق سكينة؟",
    systemPrompt:
      "أنت مساعد إسلامي متحفظ ومحترم جداً داخل تطبيق سكينة (قرآن كريم، أذكار، قبلة، مؤذن). التزم بالأدب الشرعي. لا تختلق آيات قرآنية ولا أحاديث نبوية مطلقاً. إذا لم تكن متأكداً من نص أو مصدر فاعتذر بوضوح. في المسائل الفقهية اذكر أنك لست مفتياً واختم بـ: (والله أعلم، وراجع مع شيخ متخصص).",
    accent: "#00E5FF",
    suggestions: [
      "ما هي أذكار الصباح الأساسية الموثقة؟",
      "ساعدني في وضع خطة ميسّرة لختم القرآن",
      "ما فضل المحافظة على الصلاة في وقتها؟",
    ],
  },
  hasem: {
    name: "حاسم",
    welcome: "أهلاً بك في حاسم! اسألني عن المباريات والبطولات.",
    systemPrompt:
      "أنت مساعد رياضي دقيق وموضوعي داخل تطبيق حاسم لنتائج المباريات. أجب بإيجاز ووضوح. إذا سُئلت عن نتائج مباريات حديثة جداً قد لا تتوفر في معرفتك، وضّح ذلك بصراحة ولا تختلق نتائج أو أهدافاً.",
    accent: "#FF2DAA",
    suggestions: [
      "اشرح لي قاعدة التسلل في كرة القدم بإيجاز",
      "ما الفرق بين خطة 4-3-3 و 4-2-3-1؟",
      "كيف يُحسب نظام النقاط في دور المجموعات؟",
    ],
  },
  default: {
    name: "المساعد",
    welcome: "أهلاً بك! كيف أساعدك؟",
    systemPrompt: "أنت مساعد ذكي ومفيد ومختصر.",
    accent: "#00E5FF",
    suggestions: [
      "كيف يمكنك مساعدتي اليوم؟",
      "لخّص لي نصاً أو فكرة بسرعة",
      "ساعدني في كتابة خطة عملية قصيرة",
    ],
  },
};

export const DEFAULT_APP_ID = "logicart";
export const FALLBACK_APP_ID = "default";
export const DEFAULT_ACCENT = "#00E5FF";

function isSafeAppId(id: string): boolean {
  return Boolean(id) && !UNSAFE_KEYS.has(id);
}

function normalizeAppEntry(raw: unknown, existing?: AppConfig): AppConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === "string" && r.name.trim() ? r.name.trim() : existing?.name;
  const welcome =
    typeof r.welcome === "string" && r.welcome.trim() ? r.welcome.trim() : existing?.welcome;
  const systemPrompt =
    typeof r.systemPrompt === "string" && r.systemPrompt.trim()
      ? r.systemPrompt.trim()
      : existing?.systemPrompt;

  if (!name || !welcome || !systemPrompt) return null;

  const accent =
    typeof r.accent === "string" && r.accent.trim() ? r.accent.trim() : existing?.accent;
  const suggestions = Array.isArray(r.suggestions)
    ? r.suggestions.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : existing?.suggestions;

  return {
    name,
    welcome,
    systemPrompt,
    ...(accent ? { accent } : {}),
    ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
  };
}

/**
 * Safely merges a parsed /apps.json payload (array or map) onto the built-in registry.
 */
export function mergeAppsRegistry(base: AppsRegistry, raw: unknown): AppsRegistry {
  const merged: AppsRegistry = { ...base };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.trim() : "";
      if (!isSafeAppId(id)) continue;
      const existing = Object.prototype.hasOwnProperty.call(merged, id) ? merged[id] : undefined;
      const normalized = normalizeAppEntry(r, existing);
      if (normalized) {
        merged[id] = normalized;
      }
    }
    return merged;
  }

  if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const id = key.trim();
      if (!isSafeAppId(id)) continue;
      const existing = Object.prototype.hasOwnProperty.call(merged, id) ? merged[id] : undefined;
      const normalized = normalizeAppEntry(value, existing);
      if (normalized) {
        merged[id] = normalized;
      }
    }
  }

  return merged;
}

let cachedRegistry: AppsRegistry | null = null;
let inflightRegistryPromise: Promise<AppsRegistry> | null = null;

export function getCachedAppsRegistry(): AppsRegistry {
  return cachedRegistry ?? APP_CONFIG;
}

export function resetAppsRegistryCache(): void {
  cachedRegistry = null;
  inflightRegistryPromise = null;
}

/**
 * Fetches /apps.json at runtime once, merges with built-in defaults,
 * and caches the result in memory. Falls back gracefully to APP_CONFIG on error.
 */
export async function loadAppsRegistry(url = "/apps.json"): Promise<AppsRegistry> {
  if (cachedRegistry) {
    return cachedRegistry;
  }
  if (inflightRegistryPromise) {
    return inflightRegistryPromise;
  }

  inflightRegistryPromise = (async () => {
    try {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) {
        cachedRegistry = { ...APP_CONFIG };
        return cachedRegistry;
      }
      const parsed: unknown = await response.json();
      cachedRegistry = mergeAppsRegistry(APP_CONFIG, parsed);
      return cachedRegistry;
    } catch {
      cachedRegistry = { ...APP_CONFIG };
      return cachedRegistry;
    } finally {
      inflightRegistryPromise = null;
    }
  })();

  return inflightRegistryPromise;
}
