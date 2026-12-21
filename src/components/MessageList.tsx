import { useEffect, useRef, useState } from "react";
import type { UiCopy } from "../i18n";
import { formatAssistantMeta, type ChatMessage } from "../utils/chat";
import { MarkdownContent } from "./MarkdownContent";

interface MessageListProps {
  welcome: string;
  messages: ChatMessage[];
  loading: boolean;
  copy: UiCopy;
  onRegenerate: () => void;
}

export function MessageList({
  welcome,
  messages,
  loading,
  copy,
  onRegenerate,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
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

  return (
    <main className="messages-scroll" aria-label={copy.messageListLabel}>
      <div
        className="messages-container"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
      >
        <article className="message-row message-row-assistant">
          <img
            src="/bot-avatar.svg"
            alt=""
            width="32"
            height="32"
            className="bot-avatar"
            aria-hidden="true"
          />
          <div className="assistant-stack">
            <div className="bubble bubble-assistant bubble-welcome">
              <p className="message-text" dir="auto">
                {welcome}
              </p>
            </div>
          </div>
        </article>

        {messages.map((msg, index) => {
          const isUser = msg.role === "user";
          if (isUser) {
            return (
              <article key={msg.id} className="message-row message-row-user">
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
            <article key={msg.id} className="message-row message-row-assistant">
              <img
                src="/bot-avatar.svg"
                alt=""
                width="32"
                height="32"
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
            className="message-row message-row-assistant"
            role="status"
            aria-label={copy.typing}
          >
            <img
              src="/bot-avatar.svg"
              alt=""
              width="32"
              height="32"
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
    </main>
  );
}
