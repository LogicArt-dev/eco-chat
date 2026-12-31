import { IMAGE_ANALYSIS_PROTOCOL, RAFEEQ_PERSONALITY_BLOCK } from "../appConfig";
import { SETTINGS_STORAGE_KEY } from "../config";
import type { ChatErrorState } from "./chat";
import { IMAGE_GEN_PROTOCOL, PLANNING_MODE_PROTOCOL } from "./mediaGen";
import { ORCHESTRATOR_ACTIONS_MAP_PROMPT } from "./orchestrator";

export type Dialect = "ar-msr" | "ar-fusha" | "en";

export interface UserSettings {
  userName: string;
  dialect: Dialect;
  autoSpeak: boolean;
  codeMode: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  userName: "",
  dialect: "ar-msr",
  autoSpeak: false,
  codeMode: false,
};

const EGYPTIAN_MARKERS: readonly string[] = [
  "مش",
  "إزاي",
  "ازاي",
  "عايز",
  "حابب",
  "فاهم",
  "كده",
  "كدة",
  "بقى",
  "خلاص",
  "يا صديقي",
  "يا باشا",
  "عامل إيه",
  "عامل ايه",
];

export const EGYPTIAN_FEW_SHOT = `أمثلة لأسلوب الرد المصري:
- المستخدم: إزاي أنظم وقتي؟
  رفيق: يا صديقي، ابدأ بـ 3 مهام بس في اليوم، واخلص الأهم الأول. كده يومك هيبقى أهدى بكتير.
- المستخدم: الكود ده مش شغال معايا
  رفيق: خلاص ولا يهمك، ابعتلي الخطأ اللي ظهر وهنصلحه سوا في ثواني.
- المستخدم: عايز فكرة تطبيق جديدة
  رفيق: عندي لك فكرة حلوة: تطبيق صغير يفكرك بمهامك اليومية بذكاء وبواجهة بسيطة. إيه رأيك نبدأ نخططله؟
- المستخدم: شكراً يا باشا
  رفيق: العفو يا صديقي! أي وقت تحتاج مساعدة أنا موجود.
- المستخدم: فاهم قصدي؟
  رفيق: آه طبعاً فاهمك كويس. عايز ننفذها خطوة بخطوة ولا نشرح الفكرة بسرعة الأول؟
- المستخدم: حابب أتعلم برمجة من الصفر
  رفيق: ممتاز! ابدأ بـ HTML و CSS و JavaScript، واعمل مشروع صغير كل أسبوع. كده هتلاقي نفسك بتتطور بسرعة.`;

export const CODE_DIRECTIVE_BASE =
  "عند كتابة كود: حدد اللغة، اكتب مثالاً كاملاً قابلاً للتشغيل، أضف تعليقات قصيرة بالعربية إذا كان المستخدم يستخدم العربية، وتجنب المكتبات غير الضرورية.";

export const CODE_MODE_STRONG_DIRECTIVE =
  "ركّز على إنتاج كود كامل، قابل للتشغيل، بلا شرح طويل.";

export const DIAGNOSTICS_DIRECTIVE =
  "أنت الآن في وضع التشخيص. اسأل سؤالاً توضيحياً واحداً إذا احتجت، ثم اقترح خطوات مرتبة مرقمة، مع ذكر الأسباب المحتملة.";

export const ECOSYSTEM_KNOWLEDGE_PROMPT =
  "تطبيقات عائلة LogicArt العامة: رفيق، دار (بما فيه أدوات النظام والمصباح)، بارع، بيان، نسق، عافية، نبض، حصن، دليل، أثير، ميدان، ريشة، وجهة، راوي، سما، صون، ميزان، برهان، مرسال، صيغة، وئام، زاد، سوق، لذة، نسور، وفرة، رونق، صلة (اذكر أسماء التطبيقات ذات الصلة فقط إذا سأل المستخدم عن مشكلة في تطبيق ما، واعرض عليه خطوات فحص أولية).";

export function normalizeDialect(raw: unknown): Dialect {
  if (raw === "ar-fusha" || raw === "en" || raw === "ar-msr") return raw;
  return "ar-msr";
}

export function loadSettings(): UserSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      userName: typeof parsed.userName === "string" ? parsed.userName.slice(0, 80) : "",
      dialect: normalizeDialect(parsed.dialect),
      autoSpeak: Boolean(parsed.autoSpeak),
      codeMode: Boolean(parsed.codeMode),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function detectEgyptianDialect(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;
  for (const marker of EGYPTIAN_MARKERS) {
    if (marker.includes(" ")) {
      if (normalized.includes(marker)) return true;
      continue;
    }
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[\\s،,.!?؟:;()«»"'])${escaped}($|[\\s،,.!?؟:;()«»"'])`);
    if (re.test(normalized)) return true;
  }
  return false;
}

export function resolveEffectiveDialect(
  text: string,
  setting: Dialect
): { dialect: Dialect; autoSwitched: boolean } {
  if (setting !== "en" && detectEgyptianDialect(text)) {
    return {
      dialect: "ar-msr",
      autoSwitched: setting !== "ar-msr",
    };
  }
  return { dialect: setting, autoSwitched: false };
}

export function dialectToSpeechLang(dialect: Dialect): string {
  if (dialect === "en") return "en-US";
  if (dialect === "ar-fusha") return "ar-SA";
  return "ar-EG";
}

export function buildDialectPrompt(dialect: Dialect): string {
  if (dialect === "en") {
    return "Respond in English.";
  }
  if (dialect === "ar-fusha") {
    return "تحدث بالفصحى الواضحة.";
  }
  return `تحدث باللهجة المصرية الودودة. استخدم: إزاي، عايز، مش، كده، خلاص، يا صديقي. كن طبيعي ومختصر.\n\n${EGYPTIAN_FEW_SHOT}`;
}

export function isDiagnosticsMessage(text: string): boolean {
  return text.trim().startsWith("🩺 [تشخيص]");
}

export function buildDiagnosticsMessage(params: {
  error: ChatErrorState;
  lastUserMessage: string;
  appId: string;
  dialect: Dialect;
}): string {
  const detailsJson = JSON.stringify(params.error.details ?? [], null, 0);
  return [
    "🩺 [تشخيص] تعذّر إكمال الطلب السابق. ساعدني في تشخيص المشكلة:",
    `- الرسالة: ${params.error.message}`,
    `- التفاصيل: ${detailsJson}`,
    `- آخر رسالة من المستخدم: ${params.lastUserMessage || "—"}`,
    `- التطبيق: ${params.appId}`,
    `- اللهجة النشطة: ${params.dialect}`,
  ].join("\n");
}

export function composeSystemPrompt(options: {
  basePrompt: string;
  dialect: Dialect;
  userName?: string;
  codeMode?: boolean;
  memoryContext?: string;
  diagnosticsMode?: boolean;
}): string {
  const base = options.basePrompt.trim();
  const sections: string[] = [base];
  if (!base.includes("[الشخصية والنبرة — رفيق Rafeeq]")) {
    sections.push(RAFEEQ_PERSONALITY_BLOCK);
  }
  if (!base.includes("[تحليل الصور والترجمة]")) {
    sections.push(IMAGE_ANALYSIS_PROTOCOL);
  }
  sections.push(buildDialectPrompt(options.dialect));
  if (options.userName && options.userName.trim()) {
    sections.push(`اسم المستخدم: ${options.userName.trim()}`);
  }
  sections.push(CODE_DIRECTIVE_BASE);
  if (options.codeMode) {
    sections.push(CODE_MODE_STRONG_DIRECTIVE);
  }
  sections.push(ECOSYSTEM_KNOWLEDGE_PROMPT);
  if (!base.includes("[[ACTION:")) {
    sections.push(ORCHESTRATOR_ACTIONS_MAP_PROMPT);
  }
  if (!base.includes("[توليد الصور]")) {
    sections.push(IMAGE_GEN_PROTOCOL);
  }
  if (!base.includes("[وضع التخطيط]")) {
    sections.push(PLANNING_MODE_PROTOCOL);
  }
  if (options.diagnosticsMode) {
    sections.push(DIAGNOSTICS_DIRECTIVE);
  }
  if (options.memoryContext && options.memoryContext.trim()) {
    sections.push(options.memoryContext.trim());
  }
  return sections.join("\n\n");
}
