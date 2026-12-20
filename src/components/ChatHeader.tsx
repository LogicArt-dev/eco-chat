import type { UiCopy } from "../i18n";
import type { Theme } from "../utils/chat";

interface ChatHeaderProps {
  appName: string;
  theme: Theme;
  copy: UiCopy;
  canClear: boolean;
  onClear: () => void;
  onToggleTheme: () => void;
}

function getMonogram(appName: string): string {
  const trimmed = appName.trim();
  if (!trimmed) return "؟";
  const withoutAl =
    trimmed.length > 2 && trimmed.startsWith("ال") ? trimmed.slice(2) : trimmed;
  return withoutAl.slice(0, 1);
}

export function ChatHeader({
  appName,
  theme,
  copy,
  canClear,
  onClear,
  onToggleTheme,
}: ChatHeaderProps) {
  const monogram = getMonogram(appName);

  return (
    <header className="chat-header">
      <div className="header-brand">
        <span className="brand-mark" aria-hidden="true">
          {monogram}
        </span>
        <h1 className="header-title">{appName}</h1>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="header-btn"
          onClick={onClear}
          disabled={!canClear}
          aria-label={copy.clearChat}
          title={copy.clearChat}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="M6 6l1 14h10l1-14" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
          </svg>
          <span className="header-btn-label">{copy.clearChat}</span>
        </button>

        <button
          type="button"
          className="header-btn header-btn-icon"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? copy.switchToLight : copy.switchToDark}
          title={theme === "dark" ? copy.switchToLight : copy.switchToDark}
        >
          {theme === "dark" ? (
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="M4.93 4.93l1.41 1.41" />
              <path d="M17.66 17.66l1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="M6.34 17.66l-1.41 1.41" />
              <path d="M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
