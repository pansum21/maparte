import { useState } from "react";
import { InfoIcon } from "@/shared/ui/Icons";
import SocialLinkGroup from "@/shared/ui/SocialLinkGroup";
import UiThemeSwitcher from "@/shared/ui/UiThemeSwitcher";

interface GeneralHeaderProps {
  onAboutOpen: () => void;
  onCinemaToggle?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export default function GeneralHeader({
  onAboutOpen,
  onCinemaToggle,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}: GeneralHeaderProps) {
  const [copied, setCopied] = useState(false);
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      const input = document.createElement("input");
      input.value = window.location.href;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      } finally {
        document.body.removeChild(input);
      }
    }
  };
  return (
    <header className="general-header">
      <div
        className="desktop-brand"
        title="MAPARTE"
      >
        <img
          className="desktop-brand-logo brand-logo"
          src="/assets/logo.svg"
          alt="MAPARTE logo"
        />
        <div className="desktop-brand-copy brand-copy">
          <h1 className="desktop-brand-title">MAPARTE</h1>
          <p className="desktop-brand-kicker app-kicker">
            Mapping your visuals
          </p>
        </div>
      </div>

      <div className="header-steps-guide" role="note" aria-label="Quick 3-step guide">
        <span className="step-item"><span className="step-num">1</span> Pick City</span>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <span className="step-item"><span className="step-num">2</span> Style Poster</span>
        <span className="step-arrow" aria-hidden="true">➔</span>
        <span className="step-item"><span className="step-num">3</span> Download Ultra-HD</span>
      </div>

      <div className="general-header-actions">
        <UiThemeSwitcher compact />
        <button
          type="button"
          className="general-header-text-btn"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo (Ctrl+Z)"
          title="Undo (Ctrl+Z)"
          style={{ opacity: canUndo ? 1 : 0.4 }}
        >
          <span className="general-header-btn-label">↩ Undo</span>
        </button>
        <button
          type="button"
          className="general-header-text-btn"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo (Ctrl+Shift+Z)"
          title="Redo (Ctrl+Shift+Z)"
          style={{ opacity: canRedo ? 1 : 0.4 }}
        >
          <span className="general-header-btn-label">↪ Redo</span>
        </button>
        <button
          type="button"
          className="general-header-text-btn"
          onClick={handleCopyLink}
          aria-label="Copy link to this design"
          title="Copy link to this design"
        >
          <span className="general-header-btn-label">{copied ? "✓ Copied" : "🔗 Copy link"}</span>
        </button>
        <SocialLinkGroup variant="header" />

        <button
          type="button"
          className="general-header-text-btn general-header-about-text-btn"
          onClick={onAboutOpen}
          aria-label="About MapArte"
          title="About MapArte"
        >
          <span className="general-header-btn-label">ℹ About</span>
          <span className="general-header-btn-icon" aria-hidden="true">
            <span style={{ fontSize: "14px", lineHeight: 1 }}>ℹ</span>
          </span>
        </button>
      </div>
    </header>
  );
}
