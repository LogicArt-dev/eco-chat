import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { APP_VERSION } from "../config";
import type { UiCopy } from "../i18n";
import { OWNER_DEFAULTS } from "../owner/ownerDefaults";
import type { BrandMode } from "../utils/chat";
import {
  exportMemoryJson,
  importMemoryJson,
  type MemorySnapshot,
} from "../utils/memory";
import type { Dialect, UserSettings } from "../utils/settings";
import { BrandLogo } from "./BrandLogo";

export type SettingsTab = "general" | "memory" | "appearance" | "about";

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  settings: UserSettings;
  mode: BrandMode;
  memory: MemorySnapshot;
  copy: UiCopy;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onToggleMode: (mode: BrandMode) => void;
  onUpdateMemory: (next: MemorySnapshot) => void;
  onClearMemory: () => void;
}

export function SettingsModal({
  open,
  initialTab = "general",
  settings,
  mode,
  memory,
  copy,
  onClose,
  onUpdateSettings,
  onToggleMode,
  onUpdateMemory,
  onClearMemory,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [confirmClear, setConfirmClear] = useState(false);
  const [memNotice, setMemNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setConfirmClear(false);
      setMemNotice(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalMemoryCount =
    memory.facts.length +
    memory.corrections.length +
    memory.rules.length +
    memory.summaries.length;

  const handleExport = () => {
    const json = exportMemoryJson(memory);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rafeeq-memory-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMemNotice("تم تصدير النسخة الاحتياطية بنجاح.");
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importMemoryJson(text);
      onUpdateMemory(imported);
      setMemNotice("تم استيراد الذاكرة بنجاح.");
    } catch {
      setMemNotice("ملف JSON غير صالح.");
    } finally {
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  const deleteFact = (id: string) =>
    onUpdateMemory({ ...memory, facts: memory.facts.filter((f) => f.id !== id) });
  const deleteCorrection = (id: string) =>
    onUpdateMemory({
      ...memory,
      corrections: memory.corrections.filter((c) => c.id !== id),
    });
  const deleteRule = (id: string) =>
    onUpdateMemory({ ...memory, rules: memory.rules.filter((r) => r.id !== id) });
  const deleteSummary = (id: string) =>
    onUpdateMemory({
      ...memory,
      summaries: memory.summaries.filter((s) => s.id !== id),
    });

  const dialectOptions: Array<{ value: Dialect; label: string }> = [
    { value: "ar-msr", label: copy.dialectMsr },
    { value: "ar-fusha", label: copy.dialectFusha },
    { value: "en", label: copy.dialectEn },
  ];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2 id="settings-modal-title" className="settings-title">
            {copy.settingsLabel}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={copy.dismiss}
            title={copy.dismiss}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <nav className="settings-tabs" aria-label={copy.settingsLabel}>
          <button
            type="button"
            className={`settings-tab-btn ${tab === "general" ? "is-active" : ""}`}
            onClick={() => setTab("general")}
          >
            {copy.settingsGeneral}
          </button>
          <button
            type="button"
            className={`settings-tab-btn ${tab === "memory" ? "is-active" : ""}`}
            onClick={() => setTab("memory")}
          >
            {copy.settingsMemory}
            {totalMemoryCount > 0 && <span className="settings-count">{totalMemoryCount}</span>}
          </button>
          <button
            type="button"
            className={`settings-tab-btn ${tab === "appearance" ? "is-active" : ""}`}
            onClick={() => setTab("appearance")}
          >
            {copy.settingsAppearance}
          </button>
          <button
            type="button"
            className={`settings-tab-btn ${tab === "about" ? "is-active" : ""}`}
            onClick={() => setTab("about")}
          >
            {copy.settingsAbout}
          </button>
        </nav>

        <div className="settings-body">
          {tab === "general" && (
            <div className="settings-section">
              <label className="settings-field">
                <span className="settings-label">{copy.userNameLabel}</span>
                <input
                  type="text"
                  className="settings-input"
                  value={settings.userName}
                  onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                  placeholder={copy.userNamePlaceholder}
                  maxLength={80}
                />
              </label>

              <div className="settings-field">
                <span className="settings-label">{copy.dialectLabel}</span>
                <div className="settings-segment" role="group" aria-label={copy.dialectLabel}>
                  {dialectOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`settings-seg-btn ${settings.dialect === opt.value ? "is-active" : ""}`}
                      aria-pressed={settings.dialect === opt.value}
                      onClick={() => onUpdateSettings({ dialect: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="settings-toggle-row">
                <span>{copy.autoSpeakLabel}</span>
                <input
                  type="checkbox"
                  checked={settings.autoSpeak}
                  onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
                />
              </label>

              <label className="settings-toggle-row">
                <span>{copy.codeModeLabel}</span>
                <input
                  type="checkbox"
                  checked={settings.codeMode}
                  onChange={(e) => onUpdateSettings({ codeMode: e.target.checked })}
                />
              </label>
            </div>
          )}

          {tab === "memory" && (
            <div className="settings-section">
              <div className="memory-toolbar">
                <button type="button" className="memory-tool-btn" onClick={handleExport}>
                  {copy.memoryBackupExport}
                </button>
                <button
                  type="button"
                  className="memory-tool-btn"
                  onClick={() => importInputRef.current?.click()}
                >
                  {copy.memoryImport}
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  onChange={(e) => void handleImportFile(e)}
                />
                {!confirmClear ? (
                  <button
                    type="button"
                    className="memory-tool-btn is-danger"
                    onClick={() => setConfirmClear(true)}
                  >
                    {copy.memoryClearAll}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="memory-tool-btn is-danger-solid"
                    onClick={() => {
                      onClearMemory();
                      setConfirmClear(false);
                      setMemNotice("تم مسح كل الذاكرة.");
                    }}
                  >
                    {copy.memoryClearConfirm}
                  </button>
                )}
              </div>

              {memNotice && <p className="memory-notice">{memNotice}</p>}

              {totalMemoryCount === 0 ? (
                <p className="memory-empty">{copy.memoryEmpty}</p>
              ) : (
                <div className="memory-groups">
                  {memory.facts.length > 0 && (
                    <div className="memory-group">
                      <h4>حقائق محفوظة ({memory.facts.length})</h4>
                      {memory.facts.map((f) => (
                        <div key={f.id} className="memory-item">
                          <span className="memory-item-text">{f.text}</span>
                          <button
                            type="button"
                            className="memory-del-btn"
                            onClick={() => deleteFact(f.id)}
                            aria-label={copy.deleteChat}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {memory.corrections.length > 0 && (
                    <div className="memory-group">
                      <h4>تصحيحات ({memory.corrections.length})</h4>
                      {memory.corrections.map((c) => (
                        <div key={c.id} className="memory-item">
                          <span className="memory-item-text">
                            <strong>الصح:</strong> {c.correct}
                          </span>
                          <button
                            type="button"
                            className="memory-del-btn"
                            onClick={() => deleteCorrection(c.id)}
                            aria-label={copy.deleteChat}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {memory.rules.length > 0 && (
                    <div className="memory-group">
                      <h4>قواعد مستخلصة ({memory.rules.length})</h4>
                      {memory.rules.map((r) => (
                        <div key={r.id} className="memory-item">
                          <span className="memory-item-text">{r.rule}</span>
                          <button
                            type="button"
                            className="memory-del-btn"
                            onClick={() => deleteRule(r.id)}
                            aria-label={copy.deleteChat}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {memory.summaries.length > 0 && (
                    <div className="memory-group">
                      <h4>ملخصات المحادثات ({memory.summaries.length})</h4>
                      {memory.summaries.map((s) => (
                        <div key={s.id} className="memory-item">
                          <div className="memory-item-text">
                            <div>{s.summary}</div>
                            {s.topics.length > 0 && (
                              <small className="memory-topics">{s.topics.join(" · ")}</small>
                            )}
                          </div>
                          <button
                            type="button"
                            className="memory-del-btn"
                            onClick={() => deleteSummary(s.id)}
                            aria-label={copy.deleteChat}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "appearance" && (
            <div className="settings-section">
              <div className="settings-field">
                <span className="settings-label">{copy.modeToggleLabel}</span>
                <div className="mode-pill-toggle" role="group" aria-label={copy.modeToggleLabel}>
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
                <p className="settings-help">
                  {mode === "art" ? copy.modeBadgeArt : copy.modeBadgeLogic}
                </p>
              </div>
            </div>
          )}

          {tab === "about" && (
            <div className="settings-section settings-about-panel">
              <div className="about-logo-wrap">
                <BrandLogo size={76} className="about-logo" />
              </div>
              <h3 className="about-title">رفيق Rafeeq</h3>
              <p className="about-tagline">{copy.aboutTagline}</p>
              <p className="about-version" dir="ltr">
                {copy.aboutVersionLabel} {APP_VERSION}
              </p>

              <div className="owner-about-card">
                <img
                  src={OWNER_DEFAULTS.photoUrl}
                  alt={`${OWNER_DEFAULTS.title} ${OWNER_DEFAULTS.name}`}
                  className="owner-about-avatar"
                />
                <div className="owner-about-info">
                  <div className="owner-about-name">
                    {OWNER_DEFAULTS.title} {OWNER_DEFAULTS.name}
                  </div>
                  <div className="owner-about-role">{OWNER_DEFAULTS.role}</div>
                  <div className="owner-about-bio">{OWNER_DEFAULTS.bio}</div>
                  <div className="owner-about-meta" dir="ltr">
                    {OWNER_DEFAULTS.email} · {OWNER_DEFAULTS.phone}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
