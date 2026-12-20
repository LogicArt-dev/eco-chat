import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import type { UiCopy } from "../i18n";

interface ComposerProps {
  value: string;
  loading: boolean;
  copy: UiCopy;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

const MAX_TEXTAREA_HEIGHT = 160;

export function Composer({ value, loading, copy, onChange, onSubmit }: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canSend = !loading && value.trim().length > 0;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [value]);

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSend) {
      onSubmit();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <footer className="composer-shell">
      <form className="composer-form" onSubmit={handleFormSubmit}>
        <textarea
          ref={textareaRef}
          className="composer-input"
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={copy.composerPlaceholder}
          aria-label={copy.composerLabel}
          autoComplete="off"
          enterKeyHint="send"
        />
        <button
          type="submit"
          className="send-btn"
          disabled={!canSend}
          aria-label={copy.send}
          title={copy.send}
        >
          <svg
            className="icon-send"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M22 2L11 13" />
            <path d="M22 2l-7 20-4-9-9-4 20-7z" />
          </svg>
        </button>
      </form>
      <p className="composer-hint">{copy.composerHint}</p>
    </footer>
  );
}
