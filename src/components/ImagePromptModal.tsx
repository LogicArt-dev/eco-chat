import { useEffect, useRef, useState, type FormEvent } from "react";

interface ImagePromptModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (description: string) => void;
}

export function ImagePromptModal({ open, onClose, onSubmit }: ImagePromptModalProps) {
  const [desc, setDesc] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDesc("");
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = desc.trim();
    if (!cleaned) return;
    onSubmit(cleaned);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-prompt-modal-title"
      onClick={onClose}
    >
      <div className="image-prompt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2 id="image-prompt-modal-title" className="settings-title">
            صف الصورة
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="إغلاق"
            title="إغلاق"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form className="image-prompt-form" onSubmit={handleSubmit}>
          <textarea
            ref={inputRef}
            className="image-prompt-textarea"
            rows={4}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="مثال: قطة صغيرة تلعب في حديقة مضيئة وقت الغروب بأسلوب سينمائي..."
            maxLength={500}
          />
          <div className="image-prompt-footer">
            <button type="button" className="memory-tool-btn" onClick={onClose}>
              إلغاء
            </button>
            <button
              type="submit"
              className="image-prompt-submit"
              disabled={!desc.trim()}
            >
              توليد الصورة
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
