import type { UiCopy } from "../i18n";
import type { BrandMode, Theme } from "../utils/chat";
import { BrandLogo } from "./BrandLogo";

interface ChatHeaderProps {
  appName: string;
  theme: Theme;
  mode: BrandMode;
  copy: UiCopy;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onToggleMode: (mode: BrandMode) => void;
  onToggleTheme: () => void;
}

export function ChatHeader({
  appName,
  theme,
  mode,
  copy,
  sidebarOpen,
  onToggleSidebar,
  onToggleMode,
  onToggleTheme,
}: ChatHeaderProps) {
  return (
    <header className="chat-header">
      <div className="header-start">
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

        <div className="header-brand">
          <BrandLogo size={28} className="header-logo" />
          <h1 className="header-title">{appName}</h1>
        </div>
      </div>

      <div className="header-end">
        <div
          className="mode-switch"
          role="group"
          aria-label={copy.modeToggleLabel}
        >
          <button
            type="button"
            className={`mode-btn ${mode === "logic" ? "mode-btn-active-logic" : ""}`}
            aria-pressed={mode === "logic"}
            onClick={() => onToggleMode("logic")}
          >
            {copy.modeLogic}
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === "art" ? "mode-btn-active-art" : ""}`}
            aria-pressed={mode === "art"}
            onClick={() => onToggleMode("art")}
          >
            {copy.modeArt}
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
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
              <path d="M19.07 4.93l1.41 1.41" />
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
