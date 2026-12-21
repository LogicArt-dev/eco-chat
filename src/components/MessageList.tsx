import { useEffect, useRef, useState } from "react";
import type { UiCopy } from "../i18n";
import { formatAssistantMeta, type BrandMode, type ChatMessage } from "../utils/chat";
import { BrandLogo } from "./BrandLogo";
import { MarkdownContent } from "./MarkdownContent";

interface MessageListProps {
  appName: string;
  welcome: string;
  suggestions: string[];
  mode: BrandMode;
  messages: ChatMessage[];
  loading: boolean;
  copy: UiCopy;
  onRegenerate: () => void;
  onQuickPrompt: (prompt: string) => void;
}

export function MessageList({
  appName,
  welcome,
  suggestions,
  mode,
  messages,
  loading,
  copy,
  onRegenerate,
  onQuickPrompt,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (messages.length === 0 && !loading) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    bottomRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, loading]);

  const lastAssistantIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return i;
    }
    return -1;
  })();

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1500);
    } catch {
      // Ignore clipboard failures in sandboxed frames
    }
  };

  const showWelcomeHero = messages.length === 0 && !loading;

  return (
    <main className="messages-scroll" aria-label={copy.messageListLabel}>
      {showWelcomeHero ? (
        <section className="welcome-hero" aria-label={copy.welcomeGreeting}>
          <div className="welcome-visual">
            <div className="welcome-logo-frame">
              <BrandLogo size={68} className="welcome-logo-img" />
            </div>
            <img
              src="/bot-avatar.svg"
              alt=""
              width="34"
              height="34"
              className="welcome-avatar-badge"
              aria-hidden="true"
            />
          </div>

          <p className="welcome-mode-kicker">
            {mode === "art" ? copy.modeBadgeArt : copy.modeBadgeLogic}
          </p>

          <h2 className="welcome-title">{appName}</h2>
          <p className="welcome-subtitle">{copy.tagline}</p>
          <p className="welcome-greeting" dir="auto">
            {welcome}
          </p>

          {suggestions.length > 0 && (
            <div className="welcome-suggestions" role="group" aria-label={copy.quickPromptsLabel}>
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="suggestion-chip"
                  onClick={() => onQuickPrompt(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div
          className="messages-container"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.map((msg, index) => {
            const isUser = msg.role === "user";
            if (isUser) {
              return (
                <article key={msg.id} className="message-row message-row-user msg-enter">
                  <div className="bubble bubble-user">
                    <p className="message-text" dir="auto">
                      {msg.content}
                    </p>
                  </div>
                </article>
              );
            }

            const meta = formatAssistantMeta(msg);
            const isLastAssistant = index === lastAssistantIndex;

            return (
              <article key={msg.id} className="message-row message-row-assistant msg-enter">
                <img
                  src="/bot-avatar.svg"
                  alt=""
                  width="34"
                  height="34"
                  className="bot-avatar"
                  aria-hidden="true"
                />
                <div className="assistant-stack">
                  <div className="bubble bubble-assistant">
                    <MarkdownContent content={msg.content} copy={copy} />
                  </div>

                  <div className="assistant-footer">
                    {meta && (
                      <span className="message-meta" dir="ltr">
                        {meta}
                      </span>
                    )}

                    <div className="message-actions">
                      <button
                        type="button"
                        className="msg-action-btn"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        aria-label={copy.copyMessage}
                      >
                        {copiedId === msg.id ? copy.copied : copy.copyMessage}
                      </button>

                      {isLastAssistant && !loading && (
                        <button
                          type="button"
                          className="msg-action-btn"
                          onClick={onRegenerate}
                          aria-label={copy.regenerate}
                        >
                          {copy.regenerate}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {loading && (
            <div
              className="message-row message-row-assistant msg-enter"
              role="status"
              aria-label={copy.typing}
            >
              <img
                src="/bot-avatar.svg"
                alt=""
                width="34"
                height="34"
                className="bot-avatar"
                aria-hidden="true"
              />
              <div className="assistant-stack">
                <div className="bubble bubble-assistant bubble-typing">
                  <span className="typing-dots" aria-hidden="true">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </span>
                  <span className="sr-only">{copy.typing}</span>
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} className="scroll-anchor" aria-hidden="true" />
        </div>
      )}
    </main>
  );
}
