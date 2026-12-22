import type { UiCopy } from "../i18n";
import type { ChatErrorState } from "../utils/chat";

interface ErrorBannerProps {
  error: ChatErrorState;
  copy: UiCopy;
  onRetry: () => void;
  onDiagnose: () => void;
  onDismiss: () => void;
  retrying: boolean;
}

export function ErrorBanner({
  error,
  copy,
  onRetry,
  onDiagnose,
  onDismiss,
  retrying,
}: ErrorBannerProps) {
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
            </span>
          </div>

          <div className="error-banner-actions">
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

        {error.details && error.details.length > 0 && (
          <details className="error-details">
            <summary className="error-details-summary">{copy.technicalDetails}</summary>
            <ul className="error-details-list" dir="ltr">
              {error.details.map((item, index) => (
                <li key={`${item.provider}-${index}`} className="error-detail-row">
                  <span className="error-detail-meta">
                    {item.provider} · HTTP {item.httpStatus || "—"}
                  </span>
                  {item.message ? (
                    <span className="error-detail-msg">{item.message}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
