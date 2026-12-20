import { APP_CONFIG } from "../appConfig";
import type { Lang, UiCopy } from "../i18n";
import { buildAppHref, type Theme } from "../utils/chat";

interface MissingAppViewProps {
  theme: Theme;
  lang: Lang;
  copy: UiCopy;
  onToggleTheme: () => void;
}

export function MissingAppView({ theme, lang, copy, onToggleTheme }: MissingAppViewProps) {
  const entries = Object.entries(APP_CONFIG);

  return (
    <div className="app-shell">
      <header className="chat-header">
        <div className="header-brand">
          <span className="brand-mark brand-mark-neutral" aria-hidden="true">
            e
          </span>
          <h1 className="header-title">eco-chat</h1>
        </div>

        <div className="header-actions">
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

      <main className="missing-app-main">
        <div className="missing-app-card">
          <div className="missing-app-icon" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <h2 className="missing-app-title">
            <span>يرجى تحديد التطبيق عبر </span>
            <span dir="ltr" className="missing-app-code">
              ?app=
            </span>
          </h2>
          <p className="missing-app-hint">{copy.missingAppHint}</p>
          <nav className="missing-app-links" aria-label={copy.missingAppHint}>
            {entries.map(([id, cfg]) => (
              <a
                key={id}
                className="missing-app-link"
                href={buildAppHref(id, theme, lang)}
              >
                <span className="missing-app-link-name">{cfg.name}</span>
                <span className="missing-app-link-param" dir="ltr">
                  ?app={id}
                </span>
              </a>
            ))}
          </nav>
        </div>
      </main>
    </div>
  );
}
