import { useState } from "react";
import { APP_CONFIG, type AppsRegistry } from "../appConfig";
import { usePWAInstall } from "../hooks/usePWAInstall";
import type { UiCopy } from "../i18n";
import { filterSessions, type ChatSessionMeta } from "../utils/chat";
import { BotAvatar } from "./BotAvatar";

interface SidebarProps {
  open: boolean;
  sessions: ChatSessionMeta[];
  activeSessionId: string;
  registry?: AppsRegistry;
  copy: UiCopy;
  onClose: () => void;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearCurrent: () => void;
  onOpenAbout: () => void;
}

export function Sidebar({
  open,
  sessions,
  activeSessionId,
  registry = APP_CONFIG,
  copy,
  onClose,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onClearCurrent,
  onOpenAbout,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const visibleSessions = filterSessions(sessions, query);

  const startRename = (session: ChatSessionMeta) => {
    setEditingId(session.id);
    setDraftTitle(session.title);
  };

  const commitRename = (sessionId: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameSession(sessionId, trimmed);
    }
    setEditingId(null);
    setDraftTitle("");
  };

  return (
    <>
      {open && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      <aside
        className={`sidebar ${open ? "sidebar-open" : "sidebar-closed"}`}
        aria-label={copy.chatsHeading}
      >
        <div className="sidebar-head">
          <div className="sidebar-brand">
            <BotAvatar size={36} className="sidebar-logo" alt="رفيق Rafeeq" />
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-name">{copy.brandName}</span>
              <span className="sidebar-tagline">{copy.tagline}</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close-btn"
            onClick={onClose}
            aria-label={copy.closeSidebar}
            title={copy.closeSidebar}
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
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="sidebar-top-actions">
          <button type="button" className="btn-primary sidebar-new-btn" onClick={onNewChat}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>{copy.newChat}</span>
          </button>

          <div className="sidebar-search-wrap">
            <svg
              className="sidebar-search-icon"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="sidebar-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchLabel}
            />
          </div>
        </div>

        <div className="sidebar-list-wrap">
          <p className="sidebar-section-label">{copy.chatsHeading}</p>

          {visibleSessions.length === 0 ? (
            <p className="sidebar-empty">{copy.noChatsFound}</p>
          ) : (
            <ul className="sidebar-list">
              {visibleSessions.map((session) => {
                const isActive = session.id === activeSessionId;
                const isEditing = editingId === session.id;
                const appLabel = registry[session.appId]?.name ?? session.appId;

                return (
                  <li
                    key={session.id}
                    className={`sidebar-item ${isActive ? "sidebar-item-active" : ""}`}
                  >
                    {isEditing ? (
                      <form
                        className="rename-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(session.id);
                        }}
                      >
                        <input
                          type="text"
                          className="rename-input"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          autoFocus
                          aria-label={copy.renameChat}
                        />
                        <button type="submit" className="rename-btn rename-save">
                          {copy.save}
                        </button>
                        <button
                          type="button"
                          className="rename-btn"
                          onClick={() => setEditingId(null)}
                        >
                          {copy.cancel}
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="sidebar-session-btn"
                          onClick={() => onSelectSession(session.id)}
                          aria-current={isActive ? "true" : undefined}
                        >
                          <span className="session-title">{session.title}</span>
                          <span className="session-meta">{appLabel}</span>
                        </button>
                        <div className="sidebar-item-actions">
                          <button
                            type="button"
                            className="session-action-btn"
                            onClick={() => startRename(session)}
                            aria-label={`${copy.renameChat} ${session.title}`}
                            title={copy.renameChat}
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="session-action-btn session-delete-btn"
                            onClick={() => onDeleteSession(session.id)}
                            aria-label={`${copy.deleteChat} ${session.title}`}
                            title={copy.deleteChat}
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14H6L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                            </svg>
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="sidebar-foot">
          <button
            type="button"
            className="sidebar-foot-btn"
            onClick={onClearCurrent}
          >
            <svg
              width="15"
              height="15"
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
            </svg>
            <span>{copy.clearChat}</span>
          </button>

          <button
            type="button"
            className="sidebar-foot-btn"
            onClick={onOpenAbout}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>{copy.settingsLabel}</span>
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              className="sidebar-foot-btn sidebar-install-btn"
              onClick={() => void install()}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>{copy.installApp}</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              className="sidebar-foot-btn sidebar-install-btn"
              onClick={() => setShowIOSGuide((v) => !v)}
            >
              <span>{copy.installIOS}</span>
            </button>
          )}

          {showIOSGuide && (
            <div className="ios-guide-box" role="note">
              <strong>{copy.installIOSTitle}</strong>
              <p>{copy.installIOSStep1}</p>
              <p>{copy.installIOSStep2}</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
