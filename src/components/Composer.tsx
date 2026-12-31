import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { UiCopy } from "../i18n";
import {
  ATTACHMENTS_OVER_4MB_AR,
  blobToAudioAttachment,
  calcTotalAttachmentBytes,
  exceedsTotalAttachmentLimit,
  formatBytes,
  formatMB,
  IMAGE_TOO_LARGE_AFTER_COMPRESS_AR,
  processUploadedFile,
  validateAttachment,
  type ChatAttachment,
} from "../utils/attachments";
import { dialectToSpeechLang, type Dialect } from "../utils/settings";

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { resultIndex?: number; results: ArrayLike<SpeechRecognitionResultItem> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function supportsMediaRecorder(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

interface ComposerProps {
  value: string;
  loading: boolean;
  dialect: Dialect;
  copy: UiCopy;
  attachments: ChatAttachment[];
  onChange: (value: string) => void;
  onAddAttachments: (items: ChatAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  onOpenImageGen?: () => void;
  onToast?: (message: string) => void;
  focusSignal?: number;
}

const MAX_TEXTAREA_HEIGHT = 160;
const MAX_VOICE_MS = 30000;

function attachmentIcon(type: ChatAttachment["type"]): string {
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

export function Composer({
  value,
  loading,
  dialect,
  copy,
  attachments,
  onChange,
  onAddAttachments,
  onRemoveAttachment,
  onSubmit,
  onStop,
  onOpenImageGen,
  onToast,
  focusSignal = 0,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const baseValueRef = useRef<string>("");

  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [processingFiles, setProcessingFiles] = useState(false);

  const speechCtor = useMemo(() => getSpeechRecognitionCtor(), []);
  const canRecordFallback = useMemo(() => supportsMediaRecorder(), []);
  const hasVoiceSupport = Boolean(speechCtor) || canRecordFallback;

  const totalBytes = useMemo(() => calcTotalAttachmentBytes(attachments), [attachments]);
  const tooLarge = useMemo(() => exceedsTotalAttachmentLimit(attachments), [attachments]);
  const validationErrors = useMemo(() => {
    const map = new Map<string, string>();
    for (const att of attachments) {
      const err = validateAttachment(att);
      if (err) map.set(att.id, err);
    }
    return map;
  }, [attachments]);
  const hasInvalid = validationErrors.size > 0;
  const displayedValue = listening && interimText
    ? `${baseValueRef.current}${baseValueRef.current ? " " : ""}${interimText}`
    : value;
  const canSend =
    !loading &&
    !processingFiles &&
    !tooLarge &&
    !hasInvalid &&
    (value.trim().length > 0 || attachments.length > 0);

  const prevTooLargeRef = useRef(false);
  useEffect(() => {
    if (tooLarge && !prevTooLargeRef.current) {
      onToast?.(ATTACHMENTS_OVER_4MB_AR);
    }
    prevTooLargeRef.current = tooLarge;
  }, [tooLarge, onToast]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [displayedValue]);

  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

  const stopVoice = () => {
    if (voiceTimerRef.current !== null) {
      window.clearTimeout(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setListening(false);
    setInterimText("");
  };

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, []);

  const handleToggleVoice = async () => {
    if (listening) {
      stopVoice();
      return;
    }

    setAttachError(null);
    baseValueRef.current = value.trimEnd();
    setInterimText("");

    // Primary: SpeechRecognition / webkitSpeechRecognition
    if (speechCtor) {
      try {
        const recognition = new speechCtor();
        recognition.lang = dialectToSpeechLang(dialect);
        recognition.interimResults = true;
        recognition.continuous = false;

        let finalTranscript = "";
        recognition.onresult = (event) => {
          let interim = "";
          const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;
          for (let i = startIdx; i < event.results.length; i++) {
            const res = event.results[i];
            const text = res?.[0]?.transcript ?? "";
            if (res?.isFinal) {
              finalTranscript += text;
            } else {
              interim += text;
            }
          }
          setInterimText(interim.trim());
          if (finalTranscript.trim()) {
            const base = baseValueRef.current;
            const merged = base ? `${base} ${finalTranscript.trim()}` : finalTranscript.trim();
            baseValueRef.current = merged;
            onChange(merged);
            finalTranscript = "";
            setInterimText("");
          }
        };
        recognition.onerror = () => {
          stopVoice();
        };
        recognition.onend = () => {
          if (voiceTimerRef.current !== null) {
            window.clearTimeout(voiceTimerRef.current);
            voiceTimerRef.current = null;
          }
          recognitionRef.current = null;
          setListening(false);
          setInterimText("");
        };

        recognitionRef.current = recognition;
        setListening(true);
        recognition.start();
        voiceTimerRef.current = window.setTimeout(stopVoice, MAX_VOICE_MS);
        return;
      } catch {
        stopVoice();
      }
    }

    // Fallback: MediaRecorder audio/webm -> base64 attachment
    if (canRecordFallback) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        const chunks: Blob[] = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          mediaRecorderRef.current = null;
          setListening(false);
          if (chunks.length > 0) {
            try {
              const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
              const att = await blobToAudioAttachment(blob, `voice-${Date.now()}.webm`);
              onAddAttachments([att]);
            } catch (err) {
              setAttachError(err instanceof Error ? err.message : "تعذّر حفظ التسجيل الصوتي.");
            }
          }
        };

        mediaRecorderRef.current = recorder;
        setListening(true);
        recorder.start();
        voiceTimerRef.current = window.setTimeout(stopVoice, MAX_VOICE_MS);
      } catch {
        setListening(false);
        setAttachError("تعذّر الوصول إلى الميكروفون.");
      }
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setAttachError(null);
    setProcessingFiles(true);
    try {
      const collected: ChatAttachment[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        try {
          const items = await processUploadedFile(file);
          for (const item of items) {
            if (item.error === IMAGE_TOO_LARGE_AFTER_COMPRESS_AR) {
              setAttachError(IMAGE_TOO_LARGE_AFTER_COMPRESS_AR);
              onToast?.(IMAGE_TOO_LARGE_AFTER_COMPRESS_AR);
            }
          }
          collected.push(...items);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "تعذّر معالجة الملف.";
          setAttachError(msg);
          onToast?.(msg);
        }
      }
      if (collected.length > 0) {
        onAddAttachments(collected);
      }
    } finally {
      setProcessingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(event.target.files);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (event.currentTarget === event.target) {
      setDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    void handleFiles(event.dataTransfer.files);
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (listening) stopVoice();
    if (tooLarge) {
      setAttachError(ATTACHMENTS_OVER_4MB_AR);
      onToast?.(ATTACHMENTS_OVER_4MB_AR);
      return;
    }
    if (hasInvalid) {
      setAttachError("احذف المرفقات غير الصالحة قبل الإرسال.");
      return;
    }
    if (canSend) {
      setAttachError(null);
      onSubmit();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (listening) stopVoice();
      if (tooLarge) {
        setAttachError(ATTACHMENTS_OVER_4MB_AR);
        onToast?.(ATTACHMENTS_OVER_4MB_AR);
        return;
      }
      if (hasInvalid) {
        setAttachError("احذف المرفقات غير الصالحة قبل الإرسال.");
        return;
      }
      if (canSend) {
        setAttachError(null);
        onSubmit();
      }
    }
  };

  return (
    <footer
      className={`composer-shell ${dragging ? "composer-dragging" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragging && (
        <div className="composer-drop-overlay" role="status">
          {copy.dropFilesHint}
        </div>
      )}

      {(attachError || tooLarge) && (
        <div className="composer-error" role="alert">
          <span>{tooLarge ? ATTACHMENTS_OVER_4MB_AR : attachError}</span>
          {attachError && !tooLarge && (
            <button
              type="button"
              className="composer-error-close"
              onClick={() => setAttachError(null)}
              aria-label={copy.dismiss}
            >
              ×
            </button>
          )}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="attachment-preview-strip" aria-label={copy.attachFile}>
          {attachments.map((att) => {
            const isImg = (att.type === "image" || att.type === "video_frame") && att.previewUrl;
            const itemError = validationErrors.get(att.id);
            return (
              <div key={att.id} className={`attachment-chip ${itemError ? "is-invalid" : ""}`}>
                {isImg ? (
                  <img src={att.previewUrl} alt={att.name} className="attachment-thumb" />
                ) : (
                  <span className="attachment-icon" aria-hidden="true">
                    {attachmentIcon(att.type)}
                  </span>
                )}
                <div className="attachment-meta">
                  <span className="attachment-name">{att.name}</span>
                  <span className="attachment-size">{formatBytes(att.sizeBytes)}</span>
                  {att.type === "image" && !itemError && att.faceChecking && (
                    <span className="face-match-badge is-checking" role="status">
                      <span className="face-match-spinner" aria-hidden="true" />
                      <span>جاري التعرف...</span>
                    </span>
                  )}
                  {att.type === "image" && !itemError && !att.faceChecking && att.faceMatch === "owner" && (
                    <span className="face-match-badge is-owner" role="status">
                      ✓ معروف: أحمد محمد
                    </span>
                  )}
                  {att.type === "image" && !itemError && !att.faceChecking && att.faceMatch === "unknown" && (
                    <span className="face-match-badge is-unknown" role="status">
                      شخص غير معروف
                    </span>
                  )}
                  {itemError && (
                    <span className="attachment-inline-err" role="alert">
                      {itemError}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="attachment-remove-btn"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={`${copy.removeAttachment} ${att.name}`}
                  title={copy.removeAttachment}
                >
                  ×
                </button>
              </div>
            );
          })}
          <span className={`attachment-total ${tooLarge ? "is-over" : ""}`} role="status">
            المرفقات: {formatMB(totalBytes)} / 4MB
          </span>
        </div>
      )}

      {listening && (
        <div className="voice-listening-pill" role="status">
          <span className="voice-dot" aria-hidden="true" />
          <span>{copy.voiceListening}</span>
        </div>
      )}

      <form className="composer-form" onSubmit={handleFormSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,.heic,.heif,audio/webm,audio/mpeg,audio/mp3,audio/mp4,audio/wav,.m4a,.pdf,.txt,.md,.json,.csv,.docx,video/mp4,video/webm,video/quicktime,.mov"
          onChange={handleFileChange}
          aria-hidden="true"
          tabIndex={-1}
        />

        <button
          type="button"
          className="attach-btn"
          onClick={() => fileInputRef.current?.click()}
          aria-label={copy.attachFile}
          title={copy.attachFile}
          disabled={loading || processingFiles}
        >
          <span aria-hidden="true">📎</span>
        </button>

        {onOpenImageGen && (
          <button
            type="button"
            className="attach-btn image-gen-btn"
            onClick={onOpenImageGen}
            aria-label="توليد صورة"
            title="صف الصورة"
            disabled={loading}
          >
            <span aria-hidden="true">🎨</span>
          </button>
        )}

        <textarea
          ref={textareaRef}
          className="composer-input"
          rows={1}
          value={displayedValue}
          onChange={(e) => {
            if (!listening) onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={listening ? copy.voiceListening : copy.composerPlaceholder}
          aria-label={copy.composerLabel}
          autoComplete="off"
          enterKeyHint="send"
        />

        {hasVoiceSupport && (
          <button
            type="button"
            className={`voice-btn ${listening ? "voice-btn-active voice-btn-pulse" : ""}`}
            onClick={() => void handleToggleVoice()}
            aria-label={listening ? copy.voiceStop : copy.voiceStart}
            aria-pressed={listening}
            title={listening ? copy.voiceStop : copy.voiceStart}
            disabled={loading}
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
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
          </button>
        )}

        {loading && onStop ? (
          <button
            type="button"
            className="stop-btn"
            onClick={onStop}
            aria-label={copy.stopGeneration}
            title={copy.stopGeneration}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          </button>
        ) : (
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
        )}
      </form>
      <p className="composer-hint">{copy.composerHint}</p>
    </footer>
  );
}
