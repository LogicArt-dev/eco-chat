import type { UiCopy } from "../i18n";
import type { BrandMode } from "../utils/chat";
import { BotAvatar } from "./BotAvatar";

interface ChatHeaderProps {
  appName: string;
  mode: BrandMode;
  copy: UiCopy;
  sidebarOpen: boolean;
  hideSidebarToggle?: boolean;
  onToggleSidebar: () => void;
  onToggleMode: (mode: BrandMode) => void;
  onOpenSettings: () => void;
}

export function ChatHeader({
  appName,
  mode,
  copy,
  sidebarOpen,
  hideSidebarToggle = false,
  onToggleSidebar,
  onToggleMode,
  onOpenSettings,
}: ChatHeaderProps) {
  return (
    <header className="chat-header">
      <div className="header-start">
        {!hideSidebarToggle && (
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSidebar}
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? copy.closeSidebar : copy.openSidebar}
            title={sidebarOpen ? copy.closeSidebar : copy.openSidebar}
          >
            <svg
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
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}

        <div className="header-brand">
          <BotAvatar size={32} className="header-logo" alt="رفيق Rafeeq" />
          <h1 className="header-title">{appName}</h1>
        </div>
      </div>

      <div className="header-end">
        <div
          className="mode-pill-toggle"
          role="group"
          aria-label={copy.modeToggleLabel}
        >
          <button
            type="button"
            className={`mode-pill-btn ${mode === "logic" ? "is-active is-logic" : ""}`}
            aria-pressed={mode === "logic"}
            onClick={() => onToggleMode("logic")}
          >
            {copy.modeLogic}
          </button>
          <button
            type="button"
            className={`mode-pill-btn ${mode === "art" ? "is-active is-art" : ""}`}
            aria-pressed={mode === "art"}
            onClick={() => onToggleMode("art")}
          >
            {copy.modeArt}
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          aria-label={copy.settingsLabel}
          title={copy.settingsLabel}
        >
          <svg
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
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
