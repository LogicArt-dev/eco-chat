import { useEffect, useState } from "react";
import type { UiCopy } from "../i18n";
import type { ChatErrorState, GatewayErrorDetail } from "../utils/chat";

interface ErrorBannerProps {
  error: ChatErrorState;
  copy: UiCopy;
  onRetry: () => void;
  onRetryWithoutAttachments?: () => void;
  hasAttachments?: boolean;
  onDiagnose: () => void;
  onDismiss: () => void;
  retrying: boolean;
}

function formatErrorDetailLine(item: GatewayErrorDetail): string {
  if (item.stage && item.mime && item.reason) {
    return `${item.stage} • ${item.mime} • ${item.reason}`;
  }
  if (item.field && item.reason) {
    return `${item.field} • ${item.reason}`;
  }
  if (item.stage && item.reason) {
    return `${item.stage} • ${item.reason}`;
  }
  const source = item.stage || item.provider || "unknown";
  const parts = [source, item.httpStatus ? String(item.httpStatus) : "—"];
  const text = item.message || item.reason || "";
  if (text) parts.push(text);
  return parts.join(" • ");
}

export function ErrorBanner({
  error,
  copy,
  onRetry,
  onRetryWithoutAttachments,
  hasAttachments = false,
  onDiagnose,
  onDismiss,
  retrying,
}: ErrorBannerProps) {
  const [copiedErr, setCopiedErr] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(Boolean(error.expandDetails));

  useEffect(() => {
    setDetailsOpen(Boolean(error.expandDetails));
    setCopiedErr(false);
  }, [error]);

  const handleCopyErrorJson = async () => {
    const payload = {
      message: error.message,
      ...(error.httpStatus ? { httpStatus: error.httpStatus } : {}),
      ...(error.details ? { details: error.details } : {}),
      ...(error.rawText ? { rawText: error.rawText } : {}),
      ...(error.rawBody !== undefined ? { rawBody: error.rawBody } : {}),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedErr(true);
      window.setTimeout(() => setCopiedErr(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const hasDetails = Boolean((error.details && error.details.length > 0) || error.rawText);

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-inner">
        <div className="error-banner-main">
          <div className="error-banner-text">
            <svg
              className="error-icon"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span className="error-message" dir="auto">
              {error.message}
              {error.httpStatus ? ` (HTTP ${error.httpStatus})` : ""}
            </span>
          </div>

          <div className="error-banner-actions">
            {hasAttachments && onRetryWithoutAttachments && (
              <button
                type="button"
                className="error-retry-plain-btn"
                onClick={onRetryWithoutAttachments}
                disabled={retrying}
              >
                إعادة المحاولة بدون المرفقات
              </button>
            )}
            <button
              type="button"
              className="error-copy-btn"
              onClick={() => void handleCopyErrorJson()}
            >
              {copiedErr ? "تم نسخ التفاصيل" : "نسخ تفاصيل الخطأ"}
            </button>
            <button
              type="button"
              className="error-diagnose-btn"
              onClick={onDiagnose}
              disabled={retrying}
            >
              <span aria-hidden="true">🩺</span> {copy.diagnoseProblem}
            </button>
            <button
              type="button"
              className="error-retry-btn"
              onClick={onRetry}
              disabled={retrying}
            >
              {copy.retry}
            </button>
            <button
              type="button"
              className="error-dismiss-btn"
              onClick={onDismiss}
              aria-label={copy.dismiss}
              title={copy.dismiss}
            >
              <svg
                width="16"
                height="16"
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
        </div>

        {hasDetails && (
          <details
            className="error-details"
            open={detailsOpen}
            onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
          >
            <summary className="error-details-summary">{copy.technicalDetails}</summary>
            <ul className="error-details-list" dir="ltr">
              {error.details?.map((item, index) => (
                <li key={`${item.provider}-${item.field ?? item.stage ?? index}-${index}`} className="error-detail-row">
                  <span className="error-detail-meta">
                    {formatErrorDetailLine(item)}
                  </span>
                </li>
              ))}
              {error.rawText && (
                <li className="error-detail-row">
                  <span className="error-detail-meta">{error.rawText}</span>
                </li>
              )}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
