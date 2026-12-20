import { useEffect, useMemo, useRef, useState } from "react";
import { APP_CONFIG, DEFAULT_ACCENT } from "./appConfig";
import { ChatHeader } from "./components/ChatHeader";
import { Composer } from "./components/Composer";
import { ErrorBanner } from "./components/ErrorBanner";
import { MessageList } from "./components/MessageList";
import { MissingAppView } from "./components/MissingAppView";
import { MAX_STORED_MESSAGES } from "./config";
import { getCopy } from "./i18n";
import {
  clearStoredMessages,
  createMessageId,
  loadMessages,
  parseUrlParams,
  resolveAppId,
  saveMessages,
  sendChatRequest,
  trimMessages,
  type ChatErrorState,
  type ChatMessage,
  type Theme,
} from "./utils/chat";

export function App() {
  const urlParams = useMemo(() => parseUrlParams(window.location.search), []);
  const copy = useMemo(() => getCopy(urlParams.lang), [urlParams.lang]);
  const appId = resolveAppId(urlParams.appId);
  const appConfig = APP_CONFIG[appId];
  const accent = appConfig.accent ?? DEFAULT_ACCENT;

  const [theme, setTheme] = useState<Theme>(urlParams.theme);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    urlParams.appStatus === "missing" ? [] : loadMessages(appId)
  );
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ChatErrorState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastAttemptRef = useRef<ChatMessage[] | null>(null);

  // Sync document direction, language, theme, accent variable, and page title.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = urlParams.lang;
    root.dir = urlParams.lang === "en" ? "ltr" : "rtl";
    root.setAttribute("data-theme", theme);
    root.style.setProperty("--accent", accent);
  }, [accent, theme, urlParams.lang]);

  useEffect(() => {
    document.title =
      urlParams.appStatus === "missing" ? "eco-chat" : `${appConfig.name} · eco-chat`;
  }, [appConfig.name, urlParams.appStatus]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const dispatchRequest = async (historyToSend: ChatMessage[]) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastAttemptRef.current = historyToSend;

    setLoading(true);
    setError(null);

    const result = await sendChatRequest(appId, historyToSend, {
      signal: controller.signal,
      fallbackMessages: {
        networkError: copy.networkError,
        timeoutError: copy.timeoutError,
        invalidResponseError: copy.invalidResponseError,
        genericError: copy.genericError,
      },
    });

    if (abortRef.current !== controller) {
      return;
    }
    abortRef.current = null;
    setLoading(false);

    if (result.ok) {
      const assistantMessage: ChatMessage = {
        id: createMessageId(),
        role: "assistant",
        content: result.data.reply,
        provider: result.data.provider,
        model: result.data.model,
        latencyMs: result.data.latencyMs,
      };
      setMessages((prev) => {
        const next = trimMessages([...prev, assistantMessage], MAX_STORED_MESSAGES);
        saveMessages(appId, next);
        return next;
      });
      lastAttemptRef.current = null;
      return;
    }

    if (!result.aborted) {
      setError(result.error);
    }
  };

  const handleSend = () => {
    const content = draft.trim();
    if (!content || loading) return;

    const userMessage: ChatMessage = {
      id: createMessageId(),
      role: "user",
      content,
    };

    const nextMessages = trimMessages([...messages, userMessage], MAX_STORED_MESSAGES);
    setMessages(nextMessages);
    saveMessages(appId, nextMessages);
    setDraft("");

    void dispatchRequest(nextMessages);
  };

  const handleRetry = () => {
    if (loading) return;
    const retryMessages = lastAttemptRef.current ?? messages;
    if (retryMessages.length === 0) return;
    void dispatchRequest(retryMessages);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastAttemptRef.current = null;
    setLoading(false);
    setError(null);
    setDraft("");
    setMessages([]);
    clearStoredMessages(appId);
  };

  if (urlParams.appStatus === "missing") {
    return (
      <MissingAppView
        theme={theme}
        lang={urlParams.lang}
        copy={copy}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div className="app-shell">
      <ChatHeader
        appName={appConfig.name}
        theme={theme}
        copy={copy}
        canClear={messages.length > 0 || error !== null || loading}
        onClear={handleClear}
        onToggleTheme={toggleTheme}
      />

      {urlParams.appStatus === "unknown" && urlParams.requestedAppId && (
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
        welcome={appConfig.welcome}
        messages={messages}
        loading={loading}
        copy={copy}
      />

      <Composer
        value={draft}
        loading={loading}
        copy={copy}
        onChange={setDraft}
        onSubmit={handleSend}
      />
    </div>
  );
}
export default App;
