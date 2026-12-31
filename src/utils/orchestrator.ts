import { PUBLIC_WHITELIST, type AppsRegistry } from "../appConfig";
import { GATEWAY_URL } from "../config";

export interface OrchestratorAction {
  to: string;
  type: string;
  payload: Record<string, unknown>;
  raw: string;
}

export interface ExecutedActionBadge {
  id: string;
  to: string;
  type: string;
  appName: string;
  status: "sent" | "failed";
}

export const SUPPORTED_ORCHESTRATOR_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  nasaq: ["note.toMission", "mission.reminder.create"],
  nabd: ["cleanup.request", "storage.stats.request"],
  bayan: ["translate.request"],
  reesha: ["image.edit.request", "video.edit.request"],
  dar: ["store.open.request", "family.open.request", "light.on", "light.off"],
  midan: ["chat.open"],
  daleel: ["place.save", "location.request", "compass.request"],
  sila: ["contact.lookup", "callerid.request", "call.screen.request"],
  atheer: ["audio.play", "podcast.open"],
  rawy: ["knowledge.search", "news.brief"],
  wejha: ["trip.plan", "route.request"],
  afya: ["wellness.track", "focus.start"],
  hisn: ["vault.check", "security.audit"],
  bari: ["file.organize", "storage.scan"],
};

const FALLBACK_APP_NAMES_AR: Readonly<Record<string, string>> = {
  rafeeq: "رفيق",
  logicart: "رفيق",
  home: "LogicArt Home",
  bari: "بارع",
  bayan: "بيان",
  nasaq: "نسق",
  afya: "عافية",
  nabd: "نبض",
  hisn: "حصن",
  daleel: "دليل",
  atheer: "أثير",
  midan: "ميدان",
  reesha: "ريشة",
  dar: "دار",
  wejha: "وجهة",
  rawy: "راوي",
  sama: "سما",
  sawn: "صون",
  mizan: "ميزان",
  burhaan: "برهان",
  mirsal: "مرسال",
  sigha: "صيغة",
  wiam: "وئام",
  zad: "زاد",
  souq: "سوق",
  lazza: "لذة",
  nsour: "نسور",
  wafra: "وفرة",
  rawnaq: "رونق",
  sila: "صلة",
};

export const ORCHESTRATOR_DIRECTIVE =
  "إذا طلب المستخدم تنفيذاً يخص تطبيقاً من العائلة، أضف سطراً واحداً بالصيغة: [[ACTION: to=<appId> type=<intentType> payload=<json>]] ثم اشرح بلطف أن الطلب أُرسل. لا تستخدم الصيغة إلا عند طلب تنفيذي واضح.";

export const ORCHESTRATOR_ACTIONS_MAP_PROMPT = `[أوامر العائلة عبر LogicArt Bus]
${ORCHESTRATOR_DIRECTIVE}
التطبيقات والأوامر المدعومة:
- nasaq -> note.toMission, mission.reminder.create
- nabd -> cleanup.request, storage.stats.request
- bayan -> translate.request
- reesha -> image.edit.request, video.edit.request
- dar -> store.open.request, family.open.request, light.on, light.off
- midan -> chat.open
- daleel -> place.save, location.request, compass.request
- sila -> contact.lookup, callerid.request, call.screen.request
- atheer -> audio.play, podcast.open
- rawy -> knowledge.search, news.brief
- wejha -> trip.plan, route.request
- afya -> wellness.track, focus.start
- hisn -> vault.check, security.audit
- bari -> file.organize, storage.scan`;

const ACTION_TAG_SOURCE =
  "\\[\\[ACTION:\\s*to=([a-z0-9_-]+)\\s+type=([a-zA-Z0-9_.-]+)\\s+payload=(\\{[\\s\\S]*?\\})\\]\\]";

export function createActionTagRegex(): RegExp {
  return new RegExp(ACTION_TAG_SOURCE, "g");
}

export function resolveActionAppDisplayName(
  appId: string,
  registry?: AppsRegistry
): string {
  const entry = registry && Object.prototype.hasOwnProperty.call(registry, appId)
    ? registry[appId]
    : undefined;
  const rawName = entry?.nameAr ?? entry?.name ?? FALLBACK_APP_NAMES_AR[appId] ?? appId;
  // Use concise leading title before em-dash if merged long title is present
  return rawName.split("—")[0]?.trim() || rawName;
}

export function formatActionBadgeText(appId: string, registry?: AppsRegistry): string {
  const appName = resolveActionAppDisplayName(appId, registry);
  return `تم إرسال الطلب إلى ${appName}`;
}

export function parseOrchestratorActions(text: string): {
  actions: OrchestratorAction[];
  cleanedText: string;
} {
  if (!text || !text.includes("[[ACTION:")) {
    return { actions: [], cleanedText: text };
  }

  const actions: OrchestratorAction[] = [];
  const regex = createActionTagRegex();
  const cleanedText = text
    .replace(regex, (raw, toRaw: string, typeRaw: string, payloadRaw: string) => {
      const to = toRaw.trim().toLowerCase();
      const type = typeRaw.trim();
      if (!PUBLIC_WHITELIST.has(to)) {
        return "";
      }
      try {
        const parsed: unknown = JSON.parse(payloadRaw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          actions.push({
            to,
            type,
            payload: parsed as Record<string, unknown>,
            raw,
          });
        }
      } catch {
        // Ignore malformed JSON payloads safely
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { actions, cleanedText };
}

/**
 * Replaces complete [[ACTION: ...]] tags inline with badge labels and hides trailing incomplete tags while streaming.
 */
export function formatStreamingDisplayText(
  text: string,
  registry?: AppsRegistry
): string {
  if (!text) return "";
  let out = text.replace(createActionTagRegex(), (_raw, toRaw: string) => {
    const to = toRaw.trim().toLowerCase();
    if (!PUBLIC_WHITELIST.has(to)) return "";
    return `\n\n✓ ${formatActionBadgeText(to, registry)}\n\n`;
  });
  const incompleteActionIdx = out.lastIndexOf("[[ACTION:");
  if (incompleteActionIdx !== -1 && out.indexOf("]]", incompleteActionIdx) === -1) {
    out = out.slice(0, incompleteActionIdx);
  }
  out = out.replace(/\[\[IMAGE:\s*[^\]]+\]\]/g, "");
  const incompleteImageIdx = out.lastIndexOf("[[IMAGE:");
  if (incompleteImageIdx !== -1 && out.indexOf("]]", incompleteImageIdx) === -1) {
    out = out.slice(0, incompleteImageIdx);
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export interface BusEmitResult {
  sent: boolean;
  via: "bus" | "relay" | "failed";
  intentId?: string;
}

interface GlobalBusLike {
  init?: (manifest: Record<string, unknown>) => unknown;
  emit?: (intent: Record<string, unknown>) => string;
}

function getGlobalBus(): GlobalBusLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { LogicArtBus?: GlobalBusLike };
  return w.LogicArtBus ?? null;
}

export function initRafeeqBus(): void {
  const bus = getGlobalBus();
  if (!bus || typeof bus.init !== "function") return;
  try {
    bus.init({
      id: "rafeeq",
      app: "rafeeq",
      name: "رفيق Rafeeq",
      capabilities: ["chat", "orchestrate", "vision", "voice"],
      listensTo: [
        "bus.confirm",
        "bus.response",
        "cleanup.done",
        "mission.created",
        "reminder.created",
      ],
    });
  } catch {
    // Ignore bus init failures in restricted environments
  }
}

export async function dispatchBusAction(
  action: OrchestratorAction
): Promise<BusEmitResult> {
  if (!PUBLIC_WHITELIST.has(action.to)) {
    return { sent: false, via: "failed" };
  }

  const bus = getGlobalBus();
  const envelope = {
    from: "rafeeq",
    to: action.to,
    type: action.type,
    payload: action.payload,
    requiresConfirm: action.type === "cleanup.request",
    priority: "normal",
    offlineCapable: true,
  };

  if (bus && typeof bus.emit === "function") {
    try {
      const intentId = bus.emit(envelope);
      return { sent: true, via: "bus", intentId };
    } catch {
      // Fall through to direct relay POST
    }
  }

  try {
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `rfq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await fetch(`${GATEWAY_URL}/bus/relay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...envelope,
        id,
        ts: Date.now(),
        ttl: 60000,
      }),
    });
    if (res.ok) {
      return { sent: true, via: "relay", intentId: id };
    }
    return { sent: false, via: "failed" };
  } catch {
    return { sent: false, via: "failed" };
  }
}
