import { MEMORY_FALLBACK_KEY } from "../config";
import { createId } from "./chat";

export interface UserProfile {
  name?: string;
  lang?: string;
  tone?: string;
  preferences: string[];
  updatedAt: number;
}

export interface MemoryFact {
  id: string;
  text: string;
  ts: number;
  source: "user" | "rafeeq";
  confidence: number;
}

export interface MemoryCorrection {
  id: string;
  wrong: string;
  correct: string;
  ts: number;
}

export interface MemoryRule {
  id: string;
  rule: string;
  ts: number;
}

export interface MemorySummary {
  id: string;
  chatId: string;
  summary: string;
  topics: string[];
  ts: number;
}

export interface MemorySnapshot {
  profile: UserProfile;
  facts: MemoryFact[];
  corrections: MemoryCorrection[];
  rules: MemoryRule[];
  summaries: MemorySummary[];
}

export const MEMORY_CAPS = {
  facts: 200,
  corrections: 100,
  rules: 50,
  summaries: 100,
} as const;

const DB_NAME = "logicart_rafeeq_memory_db";
const DB_VERSION = 1;
const STORES = ["profile", "facts", "corrections", "rules", "summaries"] as const;

export function emptyMemorySnapshot(): MemorySnapshot {
  return {
    profile: { preferences: [], updatedAt: Date.now() },
    facts: [],
    corrections: [],
    rules: [],
    summaries: [],
  };
}

export function capLru<T extends { ts: number }>(items: readonly T[], max: number): T[] {
  if (items.length <= max) return [...items].sort((a, b) => a.ts - b.ts);
  return [...items].sort((a, b) => a.ts - b.ts).slice(items.length - max);
}

// ============================================================================
// Pure Auto-Learning Detectors & Retrieval Helpers
// ============================================================================

const FACT_PREFIX_RE = /^(?:احفظ\s+[أا]ن|افتكر\s+[أا]ن|متنساش(?:\s+[أا]ن)?|لا\s+تنسَ?\s+[أا]ن|تذكر\s+[أا]ن)\s+(.{3,})/i;
const CORRECTION_PREFIX_RE = /^(?:لا[،,:\s]+|مش\s+كده[،,:\s]+|مش\s+كدة[،,:\s]+|الصح\s+هو[،,:\s]*|غلط[،,:\s]+)(.{3,})/i;

export function detectExplicitFact(text: string): string | null {
  const trimmed = text.trim();
  const match = FACT_PREFIX_RE.exec(trimmed);
  if (!match?.[1]) return null;
  const fact = match[1].trim().slice(0, 240);
  return fact.length >= 3 ? fact : null;
}

export function detectCorrection(text: string): string | null {
  const trimmed = text.trim();
  if (/^(?:لا\s+شكر|لا\s+بأس|لا\s+تقلق|لا\s+يوجد|لا\s+أعرف|لا\s+اعرف)/.test(trimmed)) {
    return null;
  }
  const match = CORRECTION_PREFIX_RE.exec(trimmed);
  if (!match?.[1]) return null;
  const correction = match[1].trim().slice(0, 240);
  return correction.length >= 4 ? correction : null;
}

export function detectPreferenceRule(text: string): string | null {
  const t = text.trim();
  if (/(?:يفضل|أفضل|عايز|خلي|خلّي|اجعل).*(?:إجابات|ردود|اجابات)\s*(?:قصيرة|مختصرة)/.test(t)) {
    return "يفضل إجابات قصيرة ومختصرة";
  }
  if (/(?:يفضل|أفضل|عايز|خلي|خلّي|اجعل).*(?:شرح|إجابات|ردود)\s*(?:مفصلة|مفصّل|تفصيلية)/.test(t)) {
    return "يفضل شروحات مفصلة ومنظمة";
  }
  if (/(?:يفضل|أفضل|عايز|خلي|خلّي).*(?:كود\s+فقط|بدون\s+شرح\s+طويل)/.test(t)) {
    return "يفضل كود كامل بدون شرح طويل";
  }
  return null;
}

function tokenizeKeywords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(words);
}

export function matchRelevantSummaries(
  summaries: readonly MemorySummary[],
  userMessage: string,
  topN = 3
): MemorySummary[] {
  if (!summaries.length) return [];
  const queryTokens = tokenizeKeywords(userMessage);
  if (queryTokens.size === 0) {
    return [...summaries].sort((a, b) => b.ts - a.ts).slice(0, topN);
  }

  const scored = summaries
    .map((s) => {
      const targetTokens = tokenizeKeywords(`${s.summary} ${s.topics.join(" ")}`);
      let score = 0;
      for (const tok of queryTokens) {
        if (targetTokens.has(tok)) score += 1;
      }
      return { item: s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.item.ts - a.item.ts)
    .slice(0, topN)
    .map((x) => x.item);

  return scored;
}

export function buildMemoryContext(snapshot: MemorySnapshot, userMessage: string): string {
  const recentFacts = [...snapshot.facts].sort((a, b) => b.ts - a.ts).slice(0, 10);
  const recentCorrections = [...snapshot.corrections].sort((a, b) => b.ts - a.ts).slice(0, 5);
  const allRules = [...snapshot.rules].sort((a, b) => b.ts - a.ts);
  const relevantSummaries = matchRelevantSummaries(snapshot.summaries, userMessage, 3);

  const prefs = snapshot.profile.preferences ?? [];
  if (
    recentFacts.length === 0 &&
    recentCorrections.length === 0 &&
    allRules.length === 0 &&
    relevantSummaries.length === 0 &&
    prefs.length === 0 &&
    !snapshot.profile.name
  ) {
    return "";
  }

  const factsParts = [
    ...(snapshot.profile.name ? [`الاسم: ${snapshot.profile.name}`] : []),
    ...prefs.map((p) => `تفضيل: ${p}`),
    ...recentFacts.map((f) => f.text),
  ];

  const factsText = factsParts.length ? factsParts.join(" | ") : "لا يوجد";
  const correctionsText = recentCorrections.length
    ? recentCorrections.map((c) => `بدلاً من "${c.wrong.slice(0, 60)}" -> "${c.correct}"`).join(" | ")
    : "لا يوجد";
  const rulesText = allRules.length ? allRules.map((r) => r.rule).join(" | ") : "لا يوجد";
  const summariesText = relevantSummaries.length
    ? relevantSummaries.map((s) => `${s.summary} [${s.topics.join("، ")}]`).join(" | ")
    : "لا يوجد";

  return `\n[ذاكرة رفيق]\nما تعرفه عن المستخدم: ${factsText}\nتصحيحات سابقة: ${correctionsText}\nقواعد استخلصتها: ${rulesText}\nملخصات ذات صلة: ${summariesText}`;
}

export function parseSummaryJson(rawReply: string): { summary: string; topics: string[] } | null {
  const cleaned = rawReply.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    if (typeof parsed.summary !== "string" || !parsed.summary.trim()) return null;
    const topics = Array.isArray(parsed.topics)
      ? parsed.topics.filter((t): t is string => typeof t === "string" && Boolean(t.trim())).slice(0, 5)
      : [];
    return { summary: parsed.summary.trim(), topics };
  } catch {
    return null;
  }
}

export function sanitizeSnapshot(raw: unknown): MemorySnapshot {
  const base = emptyMemorySnapshot();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;

  if (r.profile && typeof r.profile === "object") {
    const p = r.profile as Record<string, unknown>;
    base.profile = {
      name: typeof p.name === "string" ? p.name.slice(0, 80) : undefined,
      lang: typeof p.lang === "string" ? p.lang.slice(0, 20) : undefined,
      tone: typeof p.tone === "string" ? p.tone.slice(0, 40) : undefined,
      preferences: Array.isArray(p.preferences)
        ? p.preferences.filter((x): x is string => typeof x === "string" && Boolean(x.trim())).slice(0, 30)
        : [],
      updatedAt: typeof p.updatedAt === "number" && Number.isFinite(p.updatedAt) ? p.updatedAt : Date.now(),
    };
  }

  if (Array.isArray(r.facts)) {
    const items: MemoryFact[] = [];
    for (const f of r.facts) {
      if (!f || typeof f !== "object") continue;
      const rec = f as Record<string, unknown>;
      if (typeof rec.text !== "string" || !rec.text.trim()) continue;
      items.push({
        id: typeof rec.id === "string" && rec.id ? rec.id : createId(),
        text: rec.text.trim(),
        ts: typeof rec.ts === "number" && Number.isFinite(rec.ts) ? rec.ts : Date.now(),
        source: rec.source === "rafeeq" ? "rafeeq" : "user",
        confidence: typeof rec.confidence === "number" && Number.isFinite(rec.confidence) ? rec.confidence : 0.9,
      });
    }
    base.facts = capLru(items, MEMORY_CAPS.facts);
  }

  if (Array.isArray(r.corrections)) {
    const items: MemoryCorrection[] = [];
    for (const c of r.corrections) {
      if (!c || typeof c !== "object") continue;
      const rec = c as Record<string, unknown>;
      if (typeof rec.correct !== "string" || !rec.correct.trim()) continue;
      items.push({
        id: typeof rec.id === "string" && rec.id ? rec.id : createId(),
        wrong: typeof rec.wrong === "string" ? rec.wrong : "",
        correct: rec.correct.trim(),
        ts: typeof rec.ts === "number" && Number.isFinite(rec.ts) ? rec.ts : Date.now(),
      });
    }
    base.corrections = capLru(items, MEMORY_CAPS.corrections);
  }

  if (Array.isArray(r.rules)) {
    const items: MemoryRule[] = [];
    for (const x of r.rules) {
      if (!x || typeof x !== "object") continue;
      const rec = x as Record<string, unknown>;
      if (typeof rec.rule !== "string" || !rec.rule.trim()) continue;
      items.push({
        id: typeof rec.id === "string" && rec.id ? rec.id : createId(),
        rule: rec.rule.trim(),
        ts: typeof rec.ts === "number" && Number.isFinite(rec.ts) ? rec.ts : Date.now(),
      });
    }
    base.rules = capLru(items, MEMORY_CAPS.rules);
  }

  if (Array.isArray(r.summaries)) {
    const items: MemorySummary[] = [];
    for (const s of r.summaries) {
      if (!s || typeof s !== "object") continue;
      const rec = s as Record<string, unknown>;
      if (typeof rec.summary !== "string" || !rec.summary.trim()) continue;
      items.push({
        id: typeof rec.id === "string" && rec.id ? rec.id : createId(),
        chatId: typeof rec.chatId === "string" ? rec.chatId : "",
        summary: rec.summary.trim(),
        topics: Array.isArray(rec.topics)
          ? rec.topics.filter((t): t is string => typeof t === "string" && Boolean(t.trim())).slice(0, 5)
          : [],
        ts: typeof rec.ts === "number" && Number.isFinite(rec.ts) ? rec.ts : Date.now(),
      });
    }
    base.summaries = capLru(items, MEMORY_CAPS.summaries);
  }

  return base;
}

// ============================================================================
// IndexedDB Storage Layer with localStorage Fallback
// ============================================================================

function openMemoryDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: "id" });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function saveFallback(snapshot: MemorySnapshot): void {
  try {
    window.localStorage.setItem(MEMORY_FALLBACK_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function loadFallback(): MemorySnapshot {
  try {
    const raw = window.localStorage.getItem(MEMORY_FALLBACK_KEY);
    if (!raw) return emptyMemorySnapshot();
    return sanitizeSnapshot(JSON.parse(raw));
  } catch {
    return emptyMemorySnapshot();
  }
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbReplaceAll(db: IDBDatabase, snapshot: MemorySnapshot): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([...STORES], "readwrite");
      for (const name of STORES) {
        tx.objectStore(name).clear();
      }
      tx.objectStore("profile").put({ id: "main", ...snapshot.profile });
      for (const f of snapshot.facts) tx.objectStore("facts").put(f);
      for (const c of snapshot.corrections) tx.objectStore("corrections").put(c);
      for (const r of snapshot.rules) tx.objectStore("rules").put(r);
      for (const s of snapshot.summaries) tx.objectStore("summaries").put(s);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadMemorySnapshot(): Promise<MemorySnapshot> {
  const db = await openMemoryDb();
  if (!db) return loadFallback();
  try {
    const [profiles, facts, corrections, rules, summaries] = await Promise.all([
      idbGetAll<UserProfile & { id: string }>(db, "profile"),
      idbGetAll<MemoryFact>(db, "facts"),
      idbGetAll<MemoryCorrection>(db, "corrections"),
      idbGetAll<MemoryRule>(db, "rules"),
      idbGetAll<MemorySummary>(db, "summaries"),
    ]);
    db.close();
    const profileRow = profiles.find((p) => p.id === "main") ?? profiles[0];
    const snap = sanitizeSnapshot({
      profile: profileRow
        ? {
            name: profileRow.name,
            lang: profileRow.lang,
            tone: profileRow.tone,
            preferences: profileRow.preferences,
            updatedAt: profileRow.updatedAt,
          }
        : undefined,
      facts,
      corrections,
      rules,
      summaries,
    });
    if (
      snap.facts.length === 0 &&
      snap.corrections.length === 0 &&
      snap.rules.length === 0 &&
      snap.summaries.length === 0 &&
      snap.profile.preferences.length === 0 &&
      !snap.profile.name
    ) {
      return loadFallback();
    }
    return snap;
  } catch {
    db.close();
    return loadFallback();
  }
}

export async function saveMemorySnapshot(snapshot: MemorySnapshot): Promise<void> {
  const clean: MemorySnapshot = {
    profile: { ...snapshot.profile, updatedAt: Date.now() },
    facts: capLru(snapshot.facts, MEMORY_CAPS.facts),
    corrections: capLru(snapshot.corrections, MEMORY_CAPS.corrections),
    rules: capLru(snapshot.rules, MEMORY_CAPS.rules),
    summaries: capLru(snapshot.summaries, MEMORY_CAPS.summaries),
  };
  saveFallback(clean);
  const db = await openMemoryDb();
  if (!db) return;
  await idbReplaceAll(db, clean);
  db.close();
}

export function exportMemoryJson(snapshot: MemorySnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function importMemoryJson(raw: string): MemorySnapshot {
  const parsed: unknown = JSON.parse(raw);
  return sanitizeSnapshot(parsed);
}
