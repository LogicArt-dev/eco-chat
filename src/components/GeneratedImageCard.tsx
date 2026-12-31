import { useState } from "react";
import type { GeneratedImageItem } from "../utils/mediaGen";

interface GeneratedImageCardProps {
  image: GeneratedImageItem;
  onToast?: (message: string) => void;
}

export function GeneratedImageCard({ image, onToast }: GeneratedImageCardProps) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [downloading, setDownloading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const effectiveSrc = attempt === 0 ? image.url : `${image.url}&r=${attempt}`;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const response = await fetch(effectiveSrc);
      if (!response.ok) throw new Error("download failed");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `rafeeq-image-${image.seed}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      onToast?.("تم تحميل الصورة بنجاح.");
    } catch {
      const a = document.createElement("a");
      a.href = effectiveSrc;
      a.download = `rafeeq-image-${image.seed}.png`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onToast?.("تم فتح رابط الصورة للحفظ.");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "صورة من رفيق Rafeeq",
          text: image.prompt,
          url: image.url,
        });
        return;
      } catch {
        // User cancelled or share unavailable; fall back to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(image.url);
      onToast?.("تم نسخ رابط الصورة للمشاركة.");
    } catch {
      onToast?.("تعذّر نسخ الرابط.");
    }
  };

  return (
    <figure className="gen-image-card">
      <div className="gen-image-frame">
        {status === "loading" && (
          <div className="gen-image-overlay" role="status" aria-live="polite">
            <span className="gen-image-spinner" aria-hidden="true" />
            <span>جاري توليد الصورة...</span>
          </div>
        )}

        {status === "error" && (
          <div className="gen-image-overlay is-error" role="alert">
            <span>تعذّر تحميل الصورة الآن.</span>
            <button
              type="button"
              className="gen-image-btn"
              onClick={() => {
                setStatus("loading");
                setAttempt((n) => n + 1);
              }}
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        <img
          src={effectiveSrc}
          alt={image.prompt}
          className={`gen-image-el ${status === "loaded" ? "is-loaded" : ""}`}
          loading="lazy"
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
        />
      </div>

      <figcaption className="gen-image-actions">
        <button
          type="button"
          className="gen-image-btn"
          onClick={() => void handleDownload()}
          disabled={downloading}
        >
          {downloading ? "جاري التحميل..." : "تحميل"}
        </button>
        <button
          type="button"
          className="gen-image-btn"
          onClick={() => void handleShare()}
        >
          مشاركة
        </button>
      </figcaption>
    </figure>
  );
}
