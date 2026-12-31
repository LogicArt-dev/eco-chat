import { useEffect, useMemo, useRef, useState } from "react";
import {
  APP_CONFIG,
  DEFAULT_APP_ID,
  FALLBACK_APP_ID,
  type AppsRegistry,
} from "./appConfig";
import {
  getMergedRedirects,
  loadApps,
  resolveAppConfig,
} from "./lib/appsLoader";
import {
  OWNER_CLAIM_FIXED_REPLY,
  clearFaceSessionContext,
  formatRetryBannerText,
  isOwnerSelfClaimText,
  loadFaceSessionContext,
  requestWithRetry,
  updateFaceSessionFromImage,
} from "./lib/chatClient";
import {
  prependFaceMatchTag,
  resolveAttachmentFaceMatchTag,
  stripFaceMatchMetadata,
  type FaceMatchTag,
} from "./lib/faceId/tags";
import { ChatHeader } from "./components/ChatHeader";
import { Composer } from "./components/Composer";
import { ErrorBanner } from "./components/ErrorBanner";
import { ImagePromptModal } from "./components/ImagePromptModal";
import { MessageList } from "./components/MessageList";
import { SettingsModal, type SettingsTab } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { MAX_STORED_MESSAGES } from "./config";
import { useOnlineStatus } from "./hooks/usePWAInstall";
import { getCopy } from "./i18n";
import {
  ATTACHMENTS_OVER_4MB_AR,
  composeMessageWithAttachments,
  exceedsTotalAttachmentLimit,
  hasInvalidAttachments,
  logAttachmentSendStats,
  sanitizeAttachmentsForGateway,
  toStoredAttachmentPreviews,
  type ChatAttachment,
  type GatewayAttachment,
} from "./utils/attachments";
import {
  buildGatewayPayload,
  createId,
  createSessionMeta,
  deleteSessionMessages,
  deriveChatTitle,
  loadSessionMessages,
  loadSessionsIndex,
  loadStoredMode,
  parseUrlParams,
  resolveAppId,
  saveSessionMessages,
  saveSessionsIndex,
  saveStoredMode,
  trimMessages,
  type BrandMode,
  type ChatErrorState,
  type ChatMessage,
  type ChatSessionMeta,
} from "./utils/chat";
import { parseGeneratedImages } from "./utils/mediaGen";
import {
  dispatchBusAction,
  initRafeeqBus,
  parseOrchestratorActions,
  resolveActionAppDisplayName,
  type ExecutedActionBadge,
} from "./utils/orchestrator";
import {
  MEMORY_CAPS,
  buildMemoryContext,
  capLru,
  detectCorrection,
  detectExplicitFact,
  detectPreferenceRule,
  emptyMemorySnapshot,
  loadMemorySnapshot,
  parseSummaryJson,
  saveMemorySnapshot,
  type MemorySnapshot,
} from "./utils/memory";
import {
  buildDiagnosticsMessage,
  composeSystemPrompt,
  isDiagnosticsMessage,
  loadSettings,
  resolveEffectiveDialect,
  saveSettings,
  type Dialect,
  type UserSettings,
} from "./utils/settings";
import { prefersReducedMotion, speakText, stopSpeaking } from "./utils/speech";

function initWorkspaceState(
  initialAppId: string,
  defaultTitle: string,
  isExplicitApp: boolean,
  registry: AppsRegistry
) {
  const existing = loadSessionsIndex();
  let sessions = existing.slice();
  let activeSession: ChatSessionMeta;

  if (isExplicitApp) {
    const matching = existing.find((s) => s.appId === initialAppId);
    if (matching) {
      activeSession = matching;
    } else {
      activeSession = createSessionMeta(
        initialAppId,
        `${registry[initialAppId]?.name ?? defaultTitle}`,
        Date.now(),
        undefined,
        registry
      );
      sessions = [activeSession, ...sessions];
      saveSessionsIndex(sessions);
    }
  } else if (existing.length > 0) {
    activeSession = existing[0];
  } else {
    activeSession = createSessionMeta(initialAppId, defaultTitle, Date.now(), undefined, registry);
    sessions = [activeSession];
    saveSessionsIndex(sessions);
  }

  return {
    sessions,
    activeSessionId: activeSession.id,
    messages: loadSessionMessages(activeSession.id),
  };
}

interface PendingRequestMeta {
  history: ChatMessage[];
  systemPromptOverride?: string;
  dialect: Dialect;
  attachments?: GatewayAttachment[];
  faceMatchTag?: FaceMatchTag | null;
}

export function App() {
  const [registry, setRegistry] = useState<AppsRegistry>(APP_CONFIG);
  const [mergedRedirects, setMergedRedirects] = useState<Record<string, string>>({});
  const [registryLoaded, setRegistryLoaded] = useState(false);

  const urlParams = useMemo(
    () => parseUrlParams(window.location.search, registry),
    [registry]
  );
  const requestedRawApp = useMemo(
    () => new URLSearchParams(window.location.search).get("app")?.trim() || null,
    []
  );
  const resolvedRequest = useMemo(
    () => resolveAppConfig(requestedRawApp, registry, mergedRedirects),
    [requestedRawApp, registry, mergedRedirects]
  );
  const copy = useMemo(() => getCopy(urlParams.lang), [urlParams.lang]);
  const initialAppId = urlParams.appId;
  const isExplicitApp = urlParams.appStatus === "valid" || urlParams.appStatus === "unknown";
  const isEmbed = urlParams.embed;
  const isOnline = useOnlineStatus();

  const initialData = useMemo(
    () =>
      initWorkspaceState(
        initialAppId,
        copy.untitledChat,
        isExplicitApp || isEmbed,
        APP_CONFIG
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [sessions, setSessions] = useState<ChatSessionMeta[]>(initialData.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialData.activeSessionId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialData.messages);
  const [mode, setMode] = useState<BrandMode>(() => loadStoredMode());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    !isEmbed && typeof window !== "undefined" ? window.innerWidth > 820 : false
  );

  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [memory, setMemory] = useState<MemorySnapshot>(() => emptyMemorySnapshot());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [imageModalOpen, setImageModalOpen] = useState(false);

  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [focusSignal, setFocusSignal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState<ChatMessage | null>(null);
  const [retryStatus, setRetryStatus] = useState<{ attempt: number; maxAttempts: number } | null>(null);
  const [error, setError] = useState<ChatErrorState | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dialectHintPending, setDialectHintPending] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastAttemptRef = useRef<PendingRequestMeta | null>(null);
  const memoryRef = useRef<MemorySnapshot>(memory);
  const toastTimerRef = useRef<number | null>(null);
  const summaryInFlightRef = useRef<Set<string>>(new Set());
  const activeSessionIdRef = useRef<string>(activeSessionId);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    memoryRef.current = memory;
  }, [memory]);

  const showToast = (text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(text);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  // Initialize LogicArt Bus SDK once on mount (works after defer script loads)
  useEffect(() => {
    initRafeeqBus();
    const timer = window.setTimeout(() => initRafeeqBus(), 350);
    return () => window.clearTimeout(timer);
  }, []);

  // Load personal memory snapshot from IndexedDB (with localStorage fallback) on mount
  useEffect(() => {
    let active = true;
    void loadMemorySnapshot().then((snap) => {
      if (!active) return;
      memoryRef.current = snap;
      setMemory(snap);
    });
    return () => {
      active = false;
    };
  }, []);

  // Runtime fetch /apps.json once (cache: no-store) and merge with built-in defaults
  useEffect(() => {
    let active = true;
    void loadApps().then((merged) => {
      if (!active) return;
      const redirects = getMergedRedirects();
      setRegistry(merged);
      setMergedRedirects(redirects);
      setRegistryLoaded(true);

      const rawApp = new URLSearchParams(window.location.search).get("app")?.trim() || null;
      const resolved = resolveAppConfig(rawApp, merged, redirects);
      if (
        resolved.requestedAppId &&
        (resolved.status === "valid" || resolved.status === "merged" || resolved.status === "unknown")
      ) {
        const targetAppId =
          resolved.status === "unknown" ? FALLBACK_APP_ID : resolved.appId;
        const stored = loadSessionsIndex();
        const existingMatch = stored.find((s) => s.appId === targetAppId);
        if (existingMatch) {
          setSessions(stored);
          setActiveSessionId(existingMatch.id);
          setMessages(loadSessionMessages(existingMatch.id));
        } else {
          const created = createSessionMeta(
            targetAppId,
            merged[targetAppId]?.name ?? copy.untitledChat,
            Date.now(),
            undefined,
            merged
          );
          const next = [created, ...stored];
          saveSessionsIndex(next);
          setSessions(next);
          setActiveSessionId(created.id);
          setMessages([]);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [copy.untitledChat]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;
  const fallbackTarget =
    resolvedRequest.status === "unknown" ? FALLBACK_APP_ID : DEFAULT_APP_ID;
  const activeAppId =
    resolvedRequest.status === "merged"
      ? resolvedRequest.appId
      : resolvedRequest.status === "unknown" && isExplicitApp
        ? FALLBACK_APP_ID
        : resolveAppId(activeSession?.appId ?? initialAppId, registry, fallbackTarget);
  const activeAppConfig = resolveAppConfig(activeAppId, registry, mergedRedirects).config;

  // Reliably sync Logic/Art mode, language, and direction on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.lang = urlParams.lang;
    root.dir = urlParams.lang === "en" ? "ltr" : "rtl";
    root.dataset.mode = mode;
    saveStoredMode(mode);
  }, [mode, urlParams.lang]);

  useEffect(() => {
    document.title =
      activeAppId === "logicart"
        ? "رفيق Rafeeq — LogicArt"
        : `${activeAppConfig.name} · رفيق Rafeeq`;
  }, [activeAppConfig.name, activeAppId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeaking();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const persistSessions = (next: ChatSessionMeta[]) => {
    const sorted = [...next].sort((a, b) => b.updatedAt - a.updatedAt);
    setSessions(sorted);
    saveSessionsIndex(sorted);
  };

  const commitMemory = (next: MemorySnapshot) => {
    const clean: MemorySnapshot = {
      profile: { ...next.profile, updatedAt: Date.now() },
      facts: capLru(next.facts, MEMORY_CAPS.facts),
      corrections: capLru(next.corrections, MEMORY_CAPS.corrections),
      rules: capLru(next.rules, MEMORY_CAPS.rules),
      summaries: capLru(next.summaries, MEMORY_CAPS.summaries),
    };
    memoryRef.current = clean;
    setMemory(clean);
    void saveMemorySnapshot(clean);
  };

  const handleUpdateSettings = (patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
    if (patch.userName !== undefined) {
      commitMemory({
        ...memoryRef.current,
        profile: { ...memoryRef.current.profile, name: patch.userName.trim() || undefined },
      });
    }
    if (patch.dialect === "ar-msr") {
      setDialectHintPending(false);
    }
  };

  const handleUpdateMemory = (next: MemorySnapshot) => {
    commitMemory(next);
  };

  const handleClearMemory = () => {
    commitMemory(emptyMemorySnapshot());
  };

  const openSettings = (tab: SettingsTab = "general") => {
    closeOnMobile();
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const closeOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth <= 820) {
      setSidebarOpen(false);
    }
  };

  const stopSpeechIfActive = () => {
    stopSpeaking();
    setSpeakingId(null);
  };

  const handleToggleSpeak = (messageId: string, content: string) => {
    if (speakingId === messageId) {
      stopSpeechIfActive();
      return;
    }
    const ok = speakText(content, settings.dialect, {
      onStart: () => setSpeakingId(messageId),
      onEnd: () => setSpeakingId((cur) => (cur === messageId ? null : cur)),
      onError: () => setSpeakingId((cur) => (cur === messageId ? null : cur)),
    });
    if (ok) {
      setSpeakingId(messageId);
    }
  };

  const cancelInFlight = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastAttemptRef.current = null;
    setLoading(false);
    setStreamingMessage(null);
    setRetryStatus(null);
  };

  const maybeSummarizeConversation = (
    targetSessionId: string,
    targetAppId: string,
    nextMessages: ChatMessage[]
  ) => {
    if (nextMessages.length === 0 || nextMessages.length % 10 !== 0) return;
    const lockKey = `${targetSessionId}:${nextMessages.length}`;
    if (summaryInFlightRef.current.has(lockKey)) return;
    summaryInFlightRef.current.add(lockKey);

    const transcript = nextMessages
      .slice(-10)
      .map((m) => `${m.role === "user" ? "المستخدم" : "رفيق"}: ${m.content.slice(0, 300)}`)
      .join("\n");

    const promptMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content: `لخّص المحادثة التالية في جملتين واذكر 3 مواضيع رئيسية بصيغة JSON: {summary, topics}\n\n${transcript}`,
    };

    const summaryPayload = buildGatewayPayload(targetAppId, [promptMessage], registry, {
      systemPromptOverride: "أرجع كائن JSON صالح فقط بالشكل: {\"summary\":\"...\",\"topics\":[\"...\",\"...\",\"...\"]}",
    });

    void requestWithRetry(summaryPayload, false, {
      errorCopy: copy.gatewayError,
    })
      .then((res) => {
        if (!res.ok) return;
        const parsed = parseSummaryJson(res.data.reply);
        if (!parsed) return;
        const current = memoryRef.current;
        commitMemory({
          ...current,
          summaries: [
            ...current.summaries,
            {
              id: createId(),
              chatId: targetSessionId,
              summary: parsed.summary,
              topics: parsed.topics,
              ts: Date.now(),
            },
          ],
        });
      })
      .finally(() => {
        summaryInFlightRef.current.delete(lockKey);
      });
  };

  const finalizeAssistantReply = async (
    targetSessionId: string,
    targetAppId: string,
    meta: PendingRequestMeta,
    replyData: { reply: string },
    executeActions = true
  ) => {
    const parsed = parseOrchestratorActions(replyData.reply);
    const parsedImages = parseGeneratedImages(parsed.cleanedText);
    let executedBadges: ExecutedActionBadge[] | undefined;

    if (executeActions && parsed.actions.length > 0) {
      const results = await Promise.all(
        parsed.actions.map(async (act) => {
          const emitRes = await dispatchBusAction(act);
          const badge: ExecutedActionBadge = {
            id: emitRes.intentId || createId(),
            to: act.to,
            type: act.type,
            appName: resolveActionAppDisplayName(act.to, registry),
            status: emitRes.sent ? "sent" : "failed",
          };
          return badge;
        })
      );
      executedBadges = results;
    }

    const assistantMessage: ChatMessage = {
      id: createId(),
      role: "assistant",
      content: parsedImages.cleanedText,
      ...(parsedImages.images.length > 0 ? { generatedImages: parsedImages.images } : {}),
      ...(executedBadges && executedBadges.length > 0 ? { actions: executedBadges } : {}),
    };

    const nextMessages = trimMessages(
      [...meta.history, assistantMessage],
      MAX_STORED_MESSAGES
    );
    saveSessionMessages(targetSessionId, nextMessages);
    if (activeSessionIdRef.current === targetSessionId) {
      setMessages(nextMessages);
    }

    const now = Date.now();
    setSessions((prev) => {
      const updated = prev
        .map((s) => (s.id === targetSessionId ? { ...s, updatedAt: now } : s))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      saveSessionsIndex(updated);
      return updated;
    });

    if (executeActions && settings.autoSpeak && !prefersReducedMotion() && assistantMessage.content) {
      const ok = speakText(assistantMessage.content, meta.dialect, {
        onStart: () => setSpeakingId(assistantMessage.id),
        onEnd: () => setSpeakingId((cur) => (cur === assistantMessage.id ? null : cur)),
        onError: () => setSpeakingId((cur) => (cur === assistantMessage.id ? null : cur)),
      });
      if (ok) setSpeakingId(assistantMessage.id);
    }

    maybeSummarizeConversation(targetSessionId, targetAppId, nextMessages);
  };

  const dispatchRequest = async (
    targetSessionId: string,
    targetAppId: string,
    meta: PendingRequestMeta
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastAttemptRef.current = meta;

    const streamMsgId = createId();
    setStreamingMessage(null);
    setRetryStatus(null);
    setLoading(true);
    setError(null);

    const rawPayload = buildGatewayPayload(targetAppId, meta.history, registry, {
      systemPromptOverride: meta.systemPromptOverride,
      dialect: meta.dialect,
      attachments: meta.attachments,
    });

    const payload =
      meta.faceMatchTag && rawPayload.messages.length > 0
        ? {
            ...rawPayload,
            messages: rawPayload.messages.map((msg, idx) => {
              const isLastUser =
                msg.role === "user" && idx === rawPayload.messages.length - 1;
              if (!isLastUser) return msg;
              return {
                ...msg,
                content: prependFaceMatchTag(msg.content, meta.faceMatchTag),
              };
            }),
          }
        : rawPayload;

    const result = await requestWithRetry(payload, true, {
      signal: controller.signal,
      errorCopy: copy.gatewayError,
      faceMatchTag: meta.faceMatchTag,
      chatId: targetSessionId,
      onRetry: (attempt, maxAttempts) => {
        if (abortRef.current !== controller) return;
        setRetryStatus({ attempt, maxAttempts });
      },
      onStreamReset: () => {
        if (abortRef.current !== controller) return;
        setStreamingMessage(null);
      },
      onDelta: (_delta, accumulated) => {
        if (abortRef.current !== controller) return;
        setRetryStatus(null);
        setStreamingMessage({
          id: streamMsgId,
          role: "assistant",
          content: accumulated,
        });
      },
    });

    const isCurrentController = abortRef.current === controller;
    if (isCurrentController) {
      abortRef.current = null;
      setLoading(false);
      setRetryStatus(null);
    }
    setStreamingMessage(null);

    if (result.ok) {
      await finalizeAssistantReply(
        targetSessionId,
        targetAppId,
        meta,
        { reply: result.data.reply },
        true
      );
      if (isCurrentController) {
        lastAttemptRef.current = null;
      }
      return;
    }

    if (result.partialReply && result.partialReply.trim()) {
      await finalizeAssistantReply(
        targetSessionId,
        targetAppId,
        meta,
        { reply: result.partialReply },
        false
      );
    }

    if (!result.aborted && isCurrentController) {
      setError(result.error);
    }
  };

  const applyAutoLearning = (rawText: string, prevAssistantText: string): MemorySnapshot => {
    let next = memoryRef.current;
    let changed = false;

    const explicitFact = detectExplicitFact(rawText);
    if (explicitFact) {
      next = {
        ...next,
        facts: [
          ...next.facts,
          {
            id: createId(),
            text: explicitFact,
            ts: Date.now(),
            source: "user",
            confidence: 1,
          },
        ],
      };
      changed = true;
      showToast("تم حفظ المعلومة في ذاكرة رفيق");
    }

    const correction = detectCorrection(rawText);
    if (correction) {
      next = {
        ...next,
        corrections: [
          ...next.corrections,
          {
            id: createId(),
            wrong: prevAssistantText.slice(0, 200),
            correct: correction,
            ts: Date.now(),
          },
        ],
      };
      changed = true;
      showToast(copy.memoryLearnedToast);
    }

    const prefRule = detectPreferenceRule(rawText);
    if (prefRule && !next.rules.some((r) => r.rule === prefRule)) {
      next = {
        ...next,
        rules: [
          ...next.rules,
          {
            id: createId(),
            rule: prefRule,
            ts: Date.now(),
          },
        ],
      };
      changed = true;
    }

    if (changed) {
      commitMemory(next);
    }
    return next;
  };

  const sendMessageText = (rawText: string, overrideAttachments?: ChatAttachment[]) => {
    const activeAttachments = overrideAttachments ?? attachments;
    const trimmed = rawText.trim();
    if ((!trimmed && activeAttachments.length === 0) || loading) return;

    if (exceedsTotalAttachmentLimit(activeAttachments)) {
      setError({ message: ATTACHMENTS_OVER_4MB_AR });
      showToast(ATTACHMENTS_OVER_4MB_AR);
      return;
    }

    if (hasInvalidAttachments(activeAttachments)) {
      showToast("بيانات المرفق غير صالحة أو تحتوي صيغة غير مدعومة — احذفه قبل الإرسال.");
      return;
    }

    if (activeAttachments.length > 0) {
      logAttachmentSendStats(activeAttachments);
    }

    const prevAssistantText =
      [...messages].reverse().find((m) => m.role === "assistant")?.content ?? "";
    const updatedMemory = applyAutoLearning(trimmed, prevAssistantText);

    const { dialect: effectiveDialect, autoSwitched } = resolveEffectiveDialect(
      trimmed,
      settings.dialect
    );
    if (autoSwitched) {
      setDialectHintPending(true);
    }

    const composedContent = composeMessageWithAttachments(trimmed, activeAttachments);
    const storedPreviews = toStoredAttachmentPreviews(activeAttachments);
    const gatewayAttachments = sanitizeAttachmentsForGateway(activeAttachments);
    const faceMatchTag = resolveAttachmentFaceMatchTag(activeAttachments);
    const hasImageAttachment = activeAttachments.some((a) => a.type === "image");

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content: composedContent,
      attachments: storedPreviews.length > 0 ? storedPreviews : undefined,
    };

    const nextMessages = trimMessages([...messages, userMessage], MAX_STORED_MESSAGES);
    setMessages(nextMessages);
    saveSessionMessages(activeSessionId, nextMessages);
    if (!overrideAttachments) {
      setDraft("");
      setAttachments([]);
    }

    const now = Date.now();
    const shouldRetitle = messages.length === 0;
    const titleSeed = trimmed || activeAttachments[0]?.name || copy.untitledChat;
    const updatedSessions = sessions.map((s) => {
      if (s.id !== activeSessionId) return s;
      return {
        ...s,
        title: shouldRetitle ? deriveChatTitle(titleSeed, copy.untitledChat) : s.title,
        updatedAt: now,
      };
    });
    persistSessions(updatedSessions);

    if (hasImageAttachment) {
      updateFaceSessionFromImage(
        activeSessionId,
        faceMatchTag === "OWNER" ? "owner" : "unknown",
        now
      );
    } else if (
      isOwnerSelfClaimText(trimmed) &&
      loadFaceSessionContext(activeSessionId).currentOwnerMatch === "unknown"
    ) {
      // Do NOT flip face_ctx to "owner" on text claim; return fixed refusal directly
      const fixedAssistant: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: OWNER_CLAIM_FIXED_REPLY,
      };
      const withFixed = trimMessages([...nextMessages, fixedAssistant], MAX_STORED_MESSAGES);
      setMessages(withFixed);
      saveSessionMessages(activeSessionId, withFixed);
      return;
    }

    const systemPromptOverride = composeSystemPrompt({
      basePrompt: activeAppConfig.systemPrompt,
      dialect: effectiveDialect,
      userName: settings.userName,
      codeMode: settings.codeMode,
      memoryContext: buildMemoryContext(updatedMemory, trimmed),
      diagnosticsMode: isDiagnosticsMessage(trimmed),
    });

    void dispatchRequest(activeSessionId, activeAppId, {
      history: nextMessages,
      systemPromptOverride,
      dialect: effectiveDialect,
      attachments: gatewayAttachments.length > 0 ? gatewayAttachments : undefined,
      faceMatchTag,
    });
  };

  const handleSend = () => sendMessageText(draft);

  const handleRetry = () => {
    if (loading) return;
    if (lastAttemptRef.current) {
      void dispatchRequest(activeSessionId, activeAppId, lastAttemptRef.current);
      return;
    }
    if (messages.length === 0) return;
    const systemPromptOverride = composeSystemPrompt({
      basePrompt: activeAppConfig.systemPrompt,
      dialect: settings.dialect,
      userName: settings.userName,
      codeMode: settings.codeMode,
      memoryContext: buildMemoryContext(memoryRef.current, messages[messages.length - 1]?.content ?? ""),
    });
    void dispatchRequest(activeSessionId, activeAppId, {
      history: messages,
      systemPromptOverride,
      dialect: settings.dialect,
    });
  };

  const handleRetryWithoutAttachments = () => {
    if (loading) return;
    const baseHistory = lastAttemptRef.current?.history ?? messages;
    if (baseHistory.length === 0) return;

    const textOnlyHistory = baseHistory.map((m) =>
      m.attachments ? { ...m, attachments: undefined } : m
    );
    const lastUserText =
      [...textOnlyHistory].reverse().find((m) => m.role === "user")?.content ?? "";
    const { dialect: effectiveDialect } = resolveEffectiveDialect(lastUserText, settings.dialect);
    const systemPromptOverride = composeSystemPrompt({
      basePrompt: activeAppConfig.systemPrompt,
      dialect: effectiveDialect,
      userName: settings.userName,
      codeMode: settings.codeMode,
      memoryContext: buildMemoryContext(memoryRef.current, lastUserText),
      diagnosticsMode: isDiagnosticsMessage(lastUserText),
    });

    setError(null);
    setMessages(textOnlyHistory);
    saveSessionMessages(activeSessionId, textOnlyHistory);
    setAttachments([]);
    void dispatchRequest(activeSessionId, activeAppId, {
      history: textOnlyHistory,
      systemPromptOverride,
      dialect: effectiveDialect,
    });
  };

  const handleDiagnose = () => {
    if (!error || loading) return;
    const lastUserMessage =
      [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const diagText = buildDiagnosticsMessage({
      error,
      lastUserMessage,
      appId: activeAppId,
      dialect: settings.dialect,
    });
    setError(null);
    sendMessageText(diagText, []);
  };

  const handleRegenerate = () => {
    if (loading || messages.length === 0) return;
    stopSpeechIfActive();
    let trimIndex = messages.length;
    while (trimIndex > 0 && messages[trimIndex - 1].role === "assistant") {
      trimIndex -= 1;
    }
    const historyWithoutLastAssistant = messages.slice(0, trimIndex);
    if (historyWithoutLastAssistant.length === 0) return;

    setMessages(historyWithoutLastAssistant);
    saveSessionMessages(activeSessionId, historyWithoutLastAssistant);

    const lastUserText =
      [...historyWithoutLastAssistant].reverse().find((m) => m.role === "user")?.content ?? "";
    const { dialect: effectiveDialect } = resolveEffectiveDialect(lastUserText, settings.dialect);
    const systemPromptOverride = composeSystemPrompt({
      basePrompt: activeAppConfig.systemPrompt,
      dialect: effectiveDialect,
      userName: settings.userName,
      codeMode: settings.codeMode,
      memoryContext: buildMemoryContext(memoryRef.current, lastUserText),
      diagnosticsMode: isDiagnosticsMessage(lastUserText),
    });

    void dispatchRequest(activeSessionId, activeAppId, {
      history: historyWithoutLastAssistant,
      systemPromptOverride,
      dialect: effectiveDialect,
    });
  };

  const handleEditMessage = (messageId: string) => {
    const targetIndex = messages.findIndex((m) => m.id === messageId && m.role === "user");
    if (targetIndex === -1) return;

    cancelInFlight();
    stopSpeechIfActive();
    setError(null);

    const targetMessage = messages[targetIndex];
    const remaining = messages.slice(0, targetIndex);
    setMessages(remaining);
    if (remaining.length === 0) {
      deleteSessionMessages(activeSessionId);
    } else {
      saveSessionMessages(activeSessionId, remaining);
    }
    setDraft(stripFaceMatchMetadata(targetMessage.content));
    setFocusSignal((n) => n + 1);
  };

  const handleAddAttachments = (items: ChatAttachment[]) => {
    const flaggedItems = items.map((item) =>
      item.type === "image" && !item.error
        ? { ...item, faceChecking: true, faceMatch: null as "owner" | "unknown" | null }
        : item
    );
    setAttachments((prev) => [...prev, ...flaggedItems]);

    const imagesToScan = flaggedItems.filter((item) => item.type === "image" && !item.error);
    if (imagesToScan.length === 0) return;

    void import("./lib/faceId")
      .then(({ analyzeImageForFaces }) => {
        for (const item of imagesToScan) {
          const sourceUrl =
            item.previewUrl ||
            (item.dataBase64 ? `data:image/jpeg;base64,${item.dataBase64}` : "");
          if (!sourceUrl) {
            setAttachments((prev) =>
              prev.map((a) =>
                a.id === item.id ? { ...a, faceChecking: false, faceMatch: null } : a
              )
            );
            continue;
          }
          void analyzeImageForFaces(sourceUrl)
            .then((res) => {
              setAttachments((prev) =>
                prev.map((a) =>
                  a.id === item.id
                    ? { ...a, faceChecking: false, faceMatch: res.faceMatch }
                    : a
                )
              );
            })
            .catch((err) => {
              console.warn("[FaceID] Background face scan failed:", err);
              setAttachments((prev) =>
                prev.map((a) =>
                  a.id === item.id ? { ...a, faceChecking: false, faceMatch: null } : a
                )
              );
            });
        }
      })
      .catch((err) => {
        console.warn("[FaceID] Lazy module load failed:", err);
        const ids = new Set(imagesToScan.map((i) => i.id));
        setAttachments((prev) =>
          prev.map((a) => (ids.has(a.id) ? { ...a, faceChecking: false, faceMatch: null } : a))
        );
      });
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleNewChat = () => {
    cancelInFlight();
    stopSpeechIfActive();
    setError(null);
    setDraft("");
    setAttachments([]);
    const newSession = createSessionMeta(activeAppId, copy.untitledChat, Date.now(), undefined, registry);
    persistSessions([newSession, ...sessions]);
    setActiveSessionId(newSession.id);
    setMessages([]);
    closeOnMobile();
  };

  const handleSelectSession = (sessionId: string) => {
    if (sessionId === activeSessionId) {
      closeOnMobile();
      return;
    }
    cancelInFlight();
    stopSpeechIfActive();
    setError(null);
    setDraft("");
    setAttachments([]);
    setActiveSessionId(sessionId);
    setMessages(loadSessionMessages(sessionId));
    closeOnMobile();
  };

  const handleRenameSession = (sessionId: string, newTitle: string) => {
    persistSessions(
      sessions.map((s) => (s.id === sessionId ? { ...s, title: newTitle } : s))
    );
  };

  const handleDeleteSession = (sessionId: string) => {
    deleteSessionMessages(sessionId);
    clearFaceSessionContext(sessionId);
    const remaining = sessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      const fresh = createSessionMeta(activeAppId, copy.untitledChat, Date.now(), undefined, registry);
      persistSessions([fresh]);
      setActiveSessionId(fresh.id);
      setMessages([]);
      cancelInFlight();
      stopSpeechIfActive();
      setError(null);
      return;
    }

    persistSessions(remaining);
    if (sessionId === activeSessionId) {
      cancelInFlight();
      stopSpeechIfActive();
      setError(null);
      setActiveSessionId(remaining[0].id);
      setMessages(loadSessionMessages(remaining[0].id));
    }
  };

  const handleClearCurrent = () => {
    cancelInFlight();
    stopSpeechIfActive();
    setError(null);
    setDraft("");
    setAttachments([]);
    setMessages([]);
    deleteSessionMessages(activeSessionId);
    clearFaceSessionContext(activeSessionId);
  };

  const handleToggleMode = (nextMode: BrandMode) => {
    setMode(nextMode);
    document.documentElement.dataset.mode = nextMode;
    saveStoredMode(nextMode);
  };

  return (
    <div className={`workspace ${isEmbed ? "workspace-embed" : ""}`}>
      <div className="ambient-mesh" aria-hidden="true" />

      {!isEmbed && (
        <Sidebar
          open={sidebarOpen}
          sessions={sessions}
          activeSessionId={activeSessionId}
          registry={registry}
          copy={copy}
          onClose={() => setSidebarOpen(false)}
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
          onClearCurrent={handleClearCurrent}
          onOpenAbout={() => openSettings("general")}
        />
      )}

      <div className="chat-main-shell">
        <ChatHeader
          appName={activeAppConfig.name}
          mode={mode}
          copy={copy}
          sidebarOpen={sidebarOpen}
          hideSidebarToggle={isEmbed}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          onToggleMode={handleToggleMode}
          onOpenSettings={() => openSettings("general")}
        />

        {!isOnline && (
          <div className="offline-banner" role="status">
            {copy.offlineBanner}
          </div>
        )}

        {registryLoaded &&
          resolvedRequest.status === "merged" &&
          resolvedRequest.requestedAppId && (
            <div className="app-notice" role="status">
              {copy.mergedAppNotice(resolvedRequest.requestedAppId, activeAppConfig.name)}
            </div>
          )}

        {registryLoaded &&
          resolvedRequest.status === "unknown" &&
          resolvedRequest.requestedAppId && (
            <div className="app-notice" role="status">
              {copy.unknownAppNotice(resolvedRequest.requestedAppId)}
            </div>
          )}

        {dialectHintPending && settings.dialect !== "ar-msr" && (
          <div className="dialect-suggest-banner" role="status">
            <span>{copy.dialectDetectedHint}</span>
            <div className="dialect-suggest-actions">
              <button
                type="button"
                className="dialect-suggest-btn"
                onClick={() => handleUpdateSettings({ dialect: "ar-msr" })}
              >
                {copy.savePreference}
              </button>
              <button
                type="button"
                className="dialect-suggest-dismiss"
                onClick={() => setDialectHintPending(false)}
                aria-label={copy.dismiss}
              >
                ×
              </button>
            </div>
          </div>
        )}

        {retryStatus && (
          <div className="retry-banner" role="status" aria-live="polite">
            <span className="retry-spinner" aria-hidden="true" />
            <span>{formatRetryBannerText(retryStatus.attempt, retryStatus.maxAttempts)}</span>
          </div>
        )}

        {error && (
          <ErrorBanner
            error={error}
            copy={copy}
            hasAttachments={Boolean(
              (lastAttemptRef.current?.attachments && lastAttemptRef.current.attachments.length > 0) ||
                attachments.length > 0 ||
                messages.some((m) => m.role === "user" && m.attachments && m.attachments.length > 0)
            )}
            onRetry={handleRetry}
            onRetryWithoutAttachments={handleRetryWithoutAttachments}
            onDiagnose={handleDiagnose}
            onDismiss={() => setError(null)}
            retrying={loading}
          />
        )}

        <MessageList
          appName={activeAppConfig.name}
          welcome={activeAppConfig.welcome}
          suggestions={activeAppConfig.suggestions ?? []}
          mode={mode}
          messages={messages}
          streamingMessage={streamingMessage}
          registry={registry}
          loading={loading}
          copy={copy}
          speakingId={speakingId}
          onToggleSpeak={handleToggleSpeak}
          onRegenerate={handleRegenerate}
          onEditMessage={handleEditMessage}
          onQuickPrompt={(prompt) => sendMessageText(prompt)}
          onToast={showToast}
        />

        <Composer
          value={draft}
          loading={loading}
          dialect={settings.dialect}
          copy={copy}
          attachments={attachments}
          onChange={setDraft}
          onAddAttachments={handleAddAttachments}
          onRemoveAttachment={handleRemoveAttachment}
          onSubmit={handleSend}
          onStop={cancelInFlight}
          onOpenImageGen={() => setImageModalOpen(true)}
          onToast={showToast}
          focusSignal={focusSignal}
        />
      </div>

      {toast && (
        <div className="toast-notice" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      <ImagePromptModal
        open={imageModalOpen}
        onClose={() => setImageModalOpen(false)}
        onSubmit={(desc) => sendMessageText(`ارسم: ${desc}`)}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        mode={mode}
        memory={memory}
        copy={copy}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onToggleMode={handleToggleMode}
        onUpdateMemory={handleUpdateMemory}
        onClearMemory={handleClearMemory}
      />
    </div>
  );
}

export default App;
