import { useEffect, useRef } from "react";
import type { UiCopy } from "../i18n";
import { formatAssistantMeta, type ChatMessage } from "../utils/chat";

interface MessageListProps {
  welcome: string;
  messages: ChatMessage[];
  loading: boolean;
  copy: UiCopy;
}

export function MessageList({ welcome, messages, loading, copy }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    bottomRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, loading]);

  return (
    <main className="messages-scroll" aria-label={copy.messageListLabel}>
      <div className="messages-container" role="log" aria-live="polite" aria-relevant="additions text">
        <article className="message-row message-row-assistant">
          <div className="bubble bubble-assistant bubble-welcome">
            <p className="message-text" dir="auto">
              {welcome}
            </p>
          </div>
        </article>

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const meta = !isUser ? formatAssistantMeta(msg) : null;

          return (
            <article
              key={msg.id}
              className={`message-row ${isUser ? "message-row-user" : "message-row-assistant"}`}
            >
              <div className={`bubble ${isUser ? "bubble-user" : "bubble-assistant"}`}>
                <p className="message-text" dir="auto">
                  {msg.content}
                </p>
              </div>
              {meta && (
                <div className="message-meta" dir="ltr">
                  {meta}
                </div>
              )}
            </article>
          );
        })}

        {loading && (
          <div className="message-row message-row-assistant" role="status" aria-label={copy.typing}>
            <div className="bubble bubble-assistant bubble-typing">
              <span className="typing-dots" aria-hidden="true">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </span>
              <span className="sr-only">{copy.typing}</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} className="scroll-anchor" aria-hidden="true" />
      </div>
    </main>
  );
}
