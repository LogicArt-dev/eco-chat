import { useEffect, useMemo, useRef, useState } from "react";
import {
  APP_CONFIG,
  DEFAULT_APP_ID,
  FALLBACK_APP_ID,
  loadAppsRegistry,
  type AppsRegistry,
} from "./appConfig";
import { AboutModal } from "./components/AboutModal";
import { ChatHeader } from "./components/ChatHeader";
import { Composer } from "./components/Composer";
import { ErrorBanner } from "./components/ErrorBanner";
import { MessageList } from "./components/MessageList";
import { Sidebar } from "./components/Sidebar";
import { MAX_STORED_MESSAGES } from "./config";
import { useOnlineStatus } from "./hooks/usePWAInstall";
import { getCopy } from "./i18n";
import {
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
  sendChatRequest,
  trimMessages,
  type BrandMode,
  type ChatErrorState,
  type ChatMessage,
  type ChatSessionMeta,
} from "./utils/chat";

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

export function App() {
  const [registry, setRegistry] = useState<AppsRegistry>(APP_CONFIG);
  const [registryLoaded, setRegistryLoaded] = useState(false);

  const urlParams = useMemo(
    () => parseUrlParams(window.location.search, registry),
    [registry]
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

  const [draft, setDraft] = useState("");
  const [focusSignal, setFocusSignal] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ChatErrorState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastAttemptRef = useRef<ChatMessage[] | null>(null);

  // Runtime fetch /apps.json once and merge with built-in defaults
  useEffect(() => {
    let active = true;
    void loadAppsRegistry().then((merged) => {
      if (!active) return;
      setRegistry(merged);
      setRegistryLoaded(true);

      const resolved = parseUrlParams(window.location.search, merged);
      if (resolved.requestedAppId && (resolved.appStatus === "valid" || resolved.appStatus === "unknown")) {
        const targetAppId =
          resolved.appStatus === "valid" ? resolved.requestedAppId : FALLBACK_APP_ID;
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
    urlParams.appStatus === "unknown" ? FALLBACK_APP_ID : DEFAULT_APP_ID;
  const activeAppId =
    urlParams.appStatus === "unknown" && isExplicitApp
      ? FALLBACK_APP_ID
      : resolveAppId(activeSession?.appId ?? initialAppId, registry, fallbackTarget);
  const activeAppConfig = registry[activeAppId] ?? registry[FALLBACK_APP_ID] ?? APP_CONFIG[DEFAULT_APP_ID];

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
    };
  }, []);

  const persistSessions = (next: ChatSessionMeta[]) => {
    const sorted = [...next].sort((a, b) => b.updatedAt - a.updatedAt);
    setSessions(sorted);
    saveSessionsIndex(sorted);
  };

  const closeOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth <= 820) {
      setSidebarOpen(false);
    }
  };

  const cancelInFlight = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastAttemptRef.current = null;
    setLoading(false);
  };

  const dispatchRequest = async (
    targetSessionId: string,
    targetAppId: string,
    historyToSend: ChatMessage[]
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastAttemptRef.current = historyToSend;

    setLoading(true);
    setError(null);

    const result = await sendChatRequest(targetAppId, historyToSend, {
      signal: controller.signal,
      errorCopy: copy.gatewayError,
      registry,
    });

    if (abortRef.current !== controller) {
      return;
    }
    abortRef.current = null;
    setLoading(false);

    if (result.ok) {
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: result.data.reply,
        provider: result.data.provider,
        model: result.data.model,
        latencyMs: result.data.latencyMs,
      };

      const nextMessages = trimMessages(
        [...historyToSend, assistantMessage],
        MAX_STORED_MESSAGES
      );
      saveSessionMessages(targetSessionId, nextMessages);
      if (activeSessionId === targetSessionId) {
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
      lastAttemptRef.current = null;
      return;
    }

    if (!result.aborted) {
      setError(result.error);
    }
  };

  const sendMessageText = (rawText: string) => {
    const content = rawText.trim();
    if (!content || loading) return;

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content,
    };

    const nextMessages = trimMessages([...messages, userMessage], MAX_STORED_MESSAGES);
    setMessages(nextMessages);
    saveSessionMessages(activeSessionId, nextMessages);
    setDraft("");

    const now = Date.now();
    const shouldRetitle = messages.length === 0;
    const updatedSessions = sessions.map((s) => {
      if (s.id !== activeSessionId) return s;
      return {
        ...s,
        title: shouldRetitle ? deriveChatTitle(content, copy.untitledChat) : s.title,
        updatedAt: now,
      };
    });
    persistSessions(updatedSessions);

    void dispatchRequest(activeSessionId, activeAppId, nextMessages);
  };

  const handleSend = () => sendMessageText(draft);

  const handleRetry = () => {
    if (loading) return;
    const history = lastAttemptRef.current ?? messages;
    if (history.length === 0) return;
    void dispatchRequest(activeSessionId, activeAppId, history);
  };

  const handleRegenerate = () => {
    if (loading || messages.length === 0) return;
    let trimIndex = messages.length;
    while (trimIndex > 0 && messages[trimIndex - 1].role === "assistant") {
      trimIndex -= 1;
    }
    const historyWithoutLastAssistant = messages.slice(0, trimIndex);
    if (historyWithoutLastAssistant.length === 0) return;

    setMessages(historyWithoutLastAssistant);
    saveSessionMessages(activeSessionId, historyWithoutLastAssistant);
    void dispatchRequest(activeSessionId, activeAppId, historyWithoutLastAssistant);
  };

  const handleEditMessage = (messageId: string) => {
    const targetIndex = messages.findIndex((m) => m.id === messageId && m.role === "user");
    if (targetIndex === -1) return;

    cancelInFlight();
    setError(null);

    const targetMessage = messages[targetIndex];
    const remaining = messages.slice(0, targetIndex);
    setMessages(remaining);
    if (remaining.length === 0) {
      deleteSessionMessages(activeSessionId);
    } else {
      saveSessionMessages(activeSessionId, remaining);
    }
    setDraft(targetMessage.content);
    setFocusSignal((n) => n + 1);
  };

  const handleNewChat = () => {
    cancelInFlight();
    setError(null);
    setDraft("");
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
    setError(null);
    setDraft("");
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
    const remaining = sessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      const fresh = createSessionMeta(activeAppId, copy.untitledChat, Date.now(), undefined, registry);
      persistSessions([fresh]);
      setActiveSessionId(fresh.id);
      setMessages([]);
      cancelInFlight();
      setError(null);
      return;
    }

    persistSessions(remaining);
    if (sessionId === activeSessionId) {
      cancelInFlight();
      setError(null);
      setActiveSessionId(remaining[0].id);
      setMessages(loadSessionMessages(remaining[0].id));
    }
  };

  const handleClearCurrent = () => {
    cancelInFlight();
    setError(null);
    setDraft("");
    setMessages([]);
    deleteSessionMessages(activeSessionId);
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
          onOpenAbout={() => {
            closeOnMobile();
            setAboutOpen(true);
          }}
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
        />

        {!isOnline && (
          <div className="offline-banner" role="status">
            {copy.offlineBanner}
          </div>
        )}

        {registryLoaded && urlParams.appStatus === "unknown" && urlParams.requestedAppId && (
          <div className="app-notice" role="status">
            {copy.unknownAppNotice(urlParams.requestedAppId)}
          </div>
        )}

        {error && (
          <ErrorBanner
            error={error}
            copy={copy}
            onRetry={handleRetry}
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
          loading={loading}
          copy={copy}
          onRegenerate={handleRegenerate}
          onEditMessage={handleEditMessage}
          onQuickPrompt={sendMessageText}
        />

        <Composer
          value={draft}
          loading={loading}
          lang={urlParams.lang}
          copy={copy}
          onChange={setDraft}
          onSubmit={handleSend}
          focusSignal={focusSignal}
        />
      </div>

      <AboutModal
        open={aboutOpen}
        copy={copy}
        onClose={() => setAboutOpen(false)}
      />
    </div>
  );
}

export default App;
