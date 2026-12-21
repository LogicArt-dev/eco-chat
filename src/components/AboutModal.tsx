import { useEffect } from "react";
import { APP_VERSION } from "../config";
import type { UiCopy } from "../i18n";
import { BrandLogo } from "./BrandLogo";

interface AboutModalProps {
  open: boolean;
  copy: UiCopy;
  onClose: () => void;
}

export function AboutModal({ open, copy, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      onClick={onClose}
    >
      <div className="about-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="icon-btn about-close-btn"
          onClick={onClose}
          aria-label={copy.dismiss}
          title={copy.dismiss}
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

        <div className="about-logo-wrap">
          <BrandLogo size={76} className="about-logo" />
        </div>

        <h2 id="about-modal-title" className="about-title">
          LogicArt
        </h2>
        <p className="about-tagline">{copy.aboutTagline}</p>
        <p className="about-version" dir="ltr">
          {copy.aboutVersionLabel} {APP_VERSION}
        </p>

        <button type="button" className="btn-primary about-done-btn" onClick={onClose}>
          {copy.dismiss}
        </button>
      </div>
    </div>
  );
}
