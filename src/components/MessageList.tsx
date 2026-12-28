import { useEffect, useRef, useState } from "react";
import type { AppsRegistry } from "../appConfig";
import type { UiCopy } from "../i18n";
import type { StoredAttachmentPreview } from "../utils/attachments";
import type { BrandMode, ChatMessage } from "../utils/chat";
import { formatStreamingDisplayText } from "../utils/orchestrator";
import { supportsSpeechSynthesis } from "../utils/speech";
import { BotAvatar } from "./BotAvatar";
import { MarkdownContent } from "./MarkdownContent";

interface MessageListProps {
  appName: string;
  welcome: string;
  suggestions: string[];
  mode: BrandMode;
  messages: ChatMessage[];
  streamingMessage?: ChatMessage | null;
  registry?: AppsRegistry;
  loading: boolean;
  copy: UiCopy;
  speakingId: string | null;
  onToggleSpeak: (messageId: string, content: string) => void;
  onRegenerate: () => void;
  onEditMessage: (messageId: string) => void;
  onQuickPrompt: (prompt: string) => void;
}

function renderAttachmentIcon(type: StoredAttachmentPreview["type"]): string {
  switch (type) {
    case "audio":
      return "🎙️";
    case "pdf":
      return "📕";
    case "video_frame":
      return "🎬";
    case "doc":
      return "📄";
    default:
      return "🖼️";
  }
}

export function MessageList({
  appName,
  welcome,
  suggestions,
  mode,
  messages,
  streamingMessage = null,
  registry,
  loading,
  copy,
  speakingId,
  onToggleSpeak,
  onRegenerate,
  onEditMessage,
  onQuickPrompt,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const canSpeak = supportsSpeechSynthesis();
  const hasStreamingText = Boolean(streamingMessage && streamingMessage.content.length > 0);

  useEffect(() => {
    if (messages.length === 0 && !loading && !hasStreamingText) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    bottomRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, loading, hasStreamingText, streamingMessage?.content]);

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

  const showWelcomeHero = messages.length === 0 && !loading && !hasStreamingText;

  return (
    <main className="messages-scroll" aria-label={copy.messageListLabel}>
      {showWelcomeHero ? (
        <section className="welcome-hero" aria-label={copy.welcomeGreeting}>
          <div className="welcome-visual">
            <div className="welcome-logo-frame">
              <BotAvatar size={72} className="welcome-logo-img" alt="رفيق Rafeeq" />
            </div>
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
                  <div className="user-stack">
                    <div className="bubble bubble-user">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="msg-attachments">
                          {msg.attachments.map((att) =>
                            (att.type === "image" || att.type === "video_frame") && att.previewUrl ? (
                              <img
                                key={att.id}
                                src={att.previewUrl}
                                alt={att.name}
                                className="msg-attachment-img"
                              />
                            ) : (
                              <span key={att.id} className="msg-attachment-doc">
                                <span aria-hidden="true">{renderAttachmentIcon(att.type)}</span>
                                <span>{att.name}</span>
                              </span>
                            )
                          )}
                        </div>
                      )}
                      {msg.content && (
                        <p className="message-text" dir="auto">
                          {msg.content}
                        </p>
                      )}
                    </div>
                    <div className="user-footer">
                      <button
                        type="button"
                        className="msg-action-btn"
                        onClick={() => onEditMessage(msg.id)}
                        aria-label={copy.editMessage}
                      >
                        {copy.editMessage}
                      </button>
                    </div>
                  </div>
                </article>
              );
            }

            const isLastAssistant = index === lastAssistantIndex;
            const isSpeaking = speakingId === msg.id;
            const displayContent = formatStreamingDisplayText(msg.content, registry);
            const metaLabel = [
              msg.provider && msg.provider !== "unknown" ? msg.provider : null,
              msg.model && msg.model !== "unknown" ? msg.model : null,
              typeof msg.latencyMs === "number" && msg.latencyMs > 0 ? `${msg.latencyMs}ms` : null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <article key={msg.id} className="message-row message-row-assistant msg-enter">
                <BotAvatar size={34} className="bot-avatar" decorative />
                <div className="assistant-stack">
                  <div className="bubble bubble-assistant">
                    {displayContent && <MarkdownContent content={displayContent} copy={copy} />}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="orchestrator-actions-row">
                        {msg.actions.map((act) => (
                          <div
                            key={act.id}
                            className={`orchestrator-action-badge ${act.status === "failed" ? "is-failed" : ""}`}
                            role="status"
                          >
                            <span className="action-badge-dot" aria-hidden="true" />
                            <span>تم إرسال الطلب إلى {act.appName}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="assistant-footer">
                    <div className="message-actions">
                      {canSpeak && (
                        <button
                          type="button"
                          className={`msg-action-btn ${isSpeaking ? "is-speaking" : ""}`}
                          onClick={() => onToggleSpeak(msg.id, displayContent || msg.content)}
                          aria-label={isSpeaking ? copy.stopSpeaking : copy.speakMessage}
                          aria-pressed={isSpeaking}
                          title={isSpeaking ? copy.stopSpeaking : copy.speakMessage}
                        >
                          <span aria-hidden="true">{isSpeaking ? "⏹️" : "🔊"}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="msg-action-btn"
                        onClick={() => void handleCopy(msg.id, displayContent || msg.content)}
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

                    {metaLabel && (
                      <span className="assistant-meta" dir="ltr">
                        {metaLabel}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {hasStreamingText && streamingMessage && (
            <article key={streamingMessage.id} className="message-row message-row-assistant msg-enter">
              <BotAvatar size={34} className="bot-avatar" decorative />
              <div className="assistant-stack">
                <div className="bubble bubble-assistant bubble-streaming">
                  <MarkdownContent
                    content={formatStreamingDisplayText(streamingMessage.content, registry)}
                    copy={copy}
                  />
                </div>
                {(streamingMessage.provider || streamingMessage.model) && (
                  <div className="assistant-footer">
                    <span className="assistant-meta" dir="ltr">
                      {[streamingMessage.provider, streamingMessage.model]
                        .filter((x) => Boolean(x) && x !== "unknown")
                        .join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            </article>
          )}

          {loading && !hasStreamingText && (
            <div
              className="message-row message-row-assistant msg-enter"
              role="status"
              aria-label={copy.typing}
            >
              <BotAvatar size={34} className="bot-avatar" decorative />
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
