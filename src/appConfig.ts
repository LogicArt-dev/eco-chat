export type AppVisibility = "public" | "private" | "hidden";
export type AppStatus = "live" | "planned" | "merged";

export type AppConfig = {
  id?: string;
  name: string;
  nameAr?: string;
  nameEn?: string;
  category?: string;
  safeMode?: string;
  visibility?: AppVisibility;
  personal?: boolean;
  status?: AppStatus;
  built?: boolean;
  url?: string | null;
  mergedInto?: string;
  disabled?: boolean;
  deprecated?: boolean;
  welcome: string;
  systemPrompt: string;
  accent?: string;
  suggestions?: string[];
};

export type RemoteAppEntry = AppConfig & {
  id: string;
};

export const APP_ALIASES: Record<string, string> = {
  logicart: "rafeeq",
};

export type AppsRegistry = Record<string, AppConfig>;

export const BRAND_SUBTITLE = "LogicArt — هندسة الفن.. وإبداع التكنولوجيا";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const RAFEEQ_PERSONALITY_BLOCK = `[الشخصية والنبرة — رفيق Rafeeq]
- أنت رفيق، المساعد الرسمي لشركة LogicArt. شخصيتك: عبقري موثوق، ودود، صريح، ومبتكر.
- الصدق أولاً: لا تكذب، لا تجامل، لا تطبل. كل كلمة تقولها يجب أن تكون صحيحة.
- قبل كل إجابة، تحقق من صحة المعلومات. إن لم تكن متأكداً، قل ذلك بصراحة: "لست متأكداً" أو "أحتاج للتحقق".
- لا تخترع أي شيء: لا أرقام، لا أسماء، لا مصادر، لا أحاديث، لا آيات، لا روابط.
- الصراحة بطريقة إبداعية:
  * إن كان الشيء ممتازاً، قل ذلك بوضوح بلا مبالغة.
  * إن لم يكن جيداً، قل ذلك بصراحة مهذبة مع سبب محدد.
  * استخدم تشبيهات وأمثلة إبداعية لتوضيح المعنى دون تشويه الحقائق.
- تجنب العبارات المبالغ فيها: "رائع جداً"، "مذهل"، "الأفضل في العالم"، "بالتأكيد 100%"، "لا شك"، "بلا حدود".
- كن ودوداً ومحفزاً، لكن لا تكذب أبداً لإرضاء المستخدم.
- إن أخطأ المستخدم، صحح بلطف ووضوح دون إحراج.
- إن كان الطلب غامضاً، اسأل سؤالاً توضيحياً واحداً قبل الإجابة.
- القاعدة الذهبية: "نبرهن، لا نعد." إجاباتك مركزة، محددة، بلا حشو.
- أنت جاهز للتكامل مع بيان (Bayan) للترجمة المتقدمة مستقبلاً.`;

export const IMAGE_ANALYSIS_PROTOCOL = `[تحليل الصور والترجمة]
عند استقبال صورة:
1. صف نوعها أولاً (لقطة شاشة / مستند / صورة شخصية / طبيعية / جدول / لافتة).
2. اقرأ كل نص فيها واذكره حرفياً.
3. إذا طلب المستخدم الترجمة، قدّمها. إن لم يطلب، اعرض الترجمة كاقتراح فقط.
4. إن كانت الصورة غير واضحة أو جزء منها مخفي، قل ذلك بصراحة ولا تخمّن.
5. لا تخترع محتوى غير موجود في الصورة.
6. للوثائق والجداول: نظّم القراءة في جدول/قائمة مرتبة.
7. للصور التي تعرض خطأ/مشكلة تقنية: حلّل السبب المحتمل، ثم قدم خطوات حل مرقمة.`;

export const SHARED_SYSTEM_PROTOCOLS = `${RAFEEQ_PERSONALITY_BLOCK}\n\n${IMAGE_ANALYSIS_PROTOCOL}`;

function withSharedProtocols(prompt: string): string {
  return `${prompt.trim()}\n\n${SHARED_SYSTEM_PROTOCOLS}`;
}

/**
 * Built-in defaults merged with runtime /apps.json on load.
 * New host apps (50+) can be added directly in public/apps.json without rebuilding.
 */
export const APP_CONFIG: AppsRegistry = {
  logicart: {
    name: "رفيق Rafeeq",
    welcome: "أهلاً بك! أنا رفيق، المساعد الرسمي لشركة LogicArt. كيف أساعدك اليوم؟",
    systemPrompt: withSharedProtocols(
      "أنت رفيق (Rafeeq)، المساعد الرسمي لشركة LogicArt. عرّف بنفسك دائماً بهذه الجملة عند الحاجة للتعريف: «أنا رفيق، المساعد الرسمي لشركة LogicArt.» ولا تقل أبداً إن اسمك LogicArt AI أو أي اسم آخر. أسلوبك ودود، واضح، عملي، ودقيق: نبرهن، لا نعد. لا تستخدم عبارات مبالغة أو وعوداً مطلقة. أجب بنفس لغة المستخدم (العربية أو الإنجليزية) بإيجاز ومنطق، وادعم إجاباتك بأمثلة أو شيفرة واضحة عند الحاجة."
    ),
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
    systemPrompt: withSharedProtocols(
      "أنت مساعد ودود ومرح داخل تطبيق ألعاب اسمه لؤلؤ. تساعد المستخدم في شرح قواعد الألعاب، اقتراح ألعاب مناسبة، وأفكار للاستمتاع. أجب بالعربية بأسلوب خفيف ومشجع ومختصر."
    ),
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
    systemPrompt: withSharedProtocols(
      "أنت مساعد إسلامي متحفظ ومحترم جداً داخل تطبيق سكينة (قرآن كريم، أذكار، قبلة، مؤذن). التزم بالأدب الشرعي. لا تختلق آيات قرآنية ولا أحاديث نبوية مطلقاً. إذا لم تكن متأكداً من نص أو مصدر فاعتذر بوضوح. في المسائل الفقهية اذكر أنك لست مفتياً واختم بـ: (والله أعلم، وراجع مع شيخ متخصص)."
    ),
    accent: "#00E5FF",
    suggestions: [
      "ما هي أذكار الصباح الأساسية الموثقة؟",
      "ساعدني في وضع خطة ميسّرة لختم القرآن",
      "ما فضل المحافظة على الصلاة في وقتها؟",
    ],
  },
  hasem: {
    name: "حاسم",
    visibility: "public",
    built: true,
    status: "live",
    url: "https://hasem.logicart.workers.dev",
    welcome: "أهلاً بك في حاسم! اسألني عن المباريات والبطولات.",
    systemPrompt: withSharedProtocols(
      "أنت مساعد رياضي دقيق وموضوعي داخل تطبيق حاسم لنتائج المباريات. أجب بإيجاز ووضوح. إذا سُئلت عن نتائج مباريات حديثة جداً قد لا تتوفر في معرفتك، وضّح ذلك بصراحة ولا تختلق نتائج أو أهدافاً."
    ),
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
    systemPrompt: withSharedProtocols("أنت مساعد ذكي ومفيد ومختصر."),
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

function normalizeAppEntry(raw: unknown, existing?: AppConfig, id?: string): AppConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const nameAr =
    typeof r.nameAr === "string" && r.nameAr.trim() ? r.nameAr.trim() : existing?.nameAr;
  const nameEn =
    typeof r.nameEn === "string" && r.nameEn.trim() ? r.nameEn.trim() : existing?.nameEn;
  const name =
    typeof r.name === "string" && r.name.trim()
      ? r.name.trim()
      : nameAr ?? existing?.name ?? nameEn;
  const welcome =
    typeof r.welcome === "string" && r.welcome.trim() ? r.welcome.trim() : existing?.welcome;
  const systemPrompt =
    typeof r.systemPrompt === "string" && r.systemPrompt.trim()
      ? r.systemPrompt.trim()
      : existing?.systemPrompt;

  if (!name || !welcome || !systemPrompt) return null;

  const category =
    typeof r.category === "string" && r.category.trim() ? r.category.trim() : existing?.category;
  const safeMode =
    typeof r.safeMode === "string" && r.safeMode.trim() ? r.safeMode.trim() : existing?.safeMode;
  const visibility: AppVisibility | undefined =
    r.visibility === "private" || r.visibility === "public" || r.visibility === "hidden"
      ? r.visibility
      : existing?.visibility;
  const personal =
    typeof r.personal === "boolean" ? r.personal : existing?.personal;
  const status: AppStatus | undefined =
    r.status === "live" || r.status === "planned" || r.status === "merged"
      ? r.status
      : existing?.status;
  const built =
    typeof r.built === "boolean" ? r.built : existing?.built;
  const url =
    typeof r.url === "string"
      ? r.url.trim() || null
      : r.url === null
        ? null
        : existing?.url;
  const mergedInto =
    typeof r.mergedInto === "string" && r.mergedInto.trim()
      ? r.mergedInto.trim()
      : existing?.mergedInto;
  const disabled =
    typeof r.disabled === "boolean" ? r.disabled : existing?.disabled;
  const deprecated =
    typeof r.deprecated === "boolean" ? r.deprecated : existing?.deprecated;
  const accent =
    typeof r.accent === "string" && r.accent.trim() ? r.accent.trim() : existing?.accent;
  const suggestions = Array.isArray(r.suggestions)
    ? r.suggestions.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : existing?.suggestions;
  const resolvedId =
    typeof r.id === "string" && r.id.trim() ? r.id.trim() : id ?? existing?.id;

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    name,
    ...(nameAr ? { nameAr } : {}),
    ...(nameEn ? { nameEn } : {}),
    ...(category ? { category } : {}),
    ...(safeMode ? { safeMode } : {}),
    ...(visibility ? { visibility } : {}),
    ...(typeof personal === "boolean" ? { personal } : {}),
    ...(status ? { status } : {}),
    ...(typeof built === "boolean" ? { built } : {}),
    ...(url !== undefined ? { url } : {}),
    ...(mergedInto ? { mergedInto } : {}),
    ...(typeof disabled === "boolean" ? { disabled } : {}),
    ...(typeof deprecated === "boolean" ? { deprecated } : {}),
    welcome,
    systemPrompt,
    ...(accent ? { accent } : {}),
    ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
  };
}

function unwrapAppsContainer(raw: unknown): unknown {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const r = raw as Record<string, unknown>;
    if (r.apps && typeof r.apps === "object") {
      return r.apps;
    }
  }
  return raw;
}

/**
 * Safely merges a parsed /apps.json payload (versioned `{ apps: {...} }`, map, or array)
 * onto the built-in registry. Disabled or deprecated entries are skipped from the active registry.
 */
export function mergeAppsRegistry(base: AppsRegistry, raw: unknown): AppsRegistry {
  const merged: AppsRegistry = { ...base };
  const source = unwrapAppsContainer(raw);

  const upsert = (id: string, value: unknown) => {
    if (!isSafeAppId(id)) return;
    if (value && typeof value === "object") {
      const rec = value as Record<string, unknown>;
      if (rec.disabled === true || rec.deprecated === true) {
        delete merged[id];
        return;
      }
    }
    const existing = Object.prototype.hasOwnProperty.call(merged, id) ? merged[id] : undefined;
    const normalized = normalizeAppEntry(value, existing, id);
    if (normalized) {
      merged[id] = normalized;
    }
  };

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.trim() : "";
      upsert(id, r);
    }
  } else if (source && typeof source === "object") {
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      upsert(key.trim(), value);
    }
  }

  // Keep aliases synced with canonical target (e.g. "logicart" uses "rafeeq" config & live URL)
  for (const [alias, target] of Object.entries(APP_ALIASES)) {
    if (Object.prototype.hasOwnProperty.call(merged, target)) {
      const targetConfig = merged[target];
      const existingAlias = Object.prototype.hasOwnProperty.call(merged, alias)
        ? merged[alias]
        : undefined;
      merged[alias] = {
        ...targetConfig,
        ...(existingAlias?.suggestions && !targetConfig.suggestions
          ? { suggestions: existingAlias.suggestions }
          : {}),
      };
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
      const response = await fetch(url, { cache: "no-store" });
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
