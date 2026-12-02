import React, { useEffect, useRef } from "react";
import { X, Maximize2, Trash2 } from "lucide-react";
import { useAiChat } from "./AiChatContext";
import AdssAiIcon from "./AdssAiIcon";
import ChatConversation from "./ChatConversation";

export function ChatWidgetTrigger({ className, children }) {
  const { isWidgetOpen, toggleWidget } = useAiChat();

  return (
    <button
      type="button"
      className={className}
      onClick={toggleWidget}
      aria-label={isWidgetOpen ? "Close ADSS Portal Intelligence" : "Open ADSS Portal Intelligence"}
      aria-expanded={isWidgetOpen}
      aria-controls="adss-ai-widget-panel"
      title="ADSS Portal Intelligence (Ctrl+/)"
    >
      {children}
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   ChatWidget — Floating ADSS Portal Intelligence Trigger & Panel
   Graphite + Cobalt neutral system, 4px grid, quiet chrome.
───────────────────────────────────────────────────────────────────────────── */
export default function ChatWidget({
  role = "guest",
  session = {},
  onNavigate,
  theme,
  floatingTrigger = true,
}) {
  const userRole = session?.role || role || "guest";
  const {
    messages,
    input,
    setInput,
    loading,
    sendMessage,
    clearChat,
    isWidgetOpen,
    toggleWidget,
    closeWidget,
  } = useAiChat();

  const panelRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isWidgetOpen) return;

    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 100);

    return () => {
      clearTimeout(focusTimer);
      if (panel?.contains(document.activeElement)) previousFocus?.focus();
    };
  }, [isWidgetOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        toggleWidget();
        return;
      }

      if (e.key === "Escape" && isWidgetOpen) {
        closeWidget();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isWidgetOpen, toggleWidget, closeWidget]);

  const handleExpandToFullPage = () => {
    closeWidget();
    if (onNavigate) {
      onNavigate("assistant");
    } else {
      window.history.pushState({}, "", "/assistant");
      window.dispatchEvent(new Event("popstate"));
    }
  };

  const handleClearHistory = () => {
    if (messages.length === 0) return;
    if (window.confirm("Clear the current conversation?")) {
      clearChat();
    }
  };

  const roleLabel =
    userRole === "admin"
      ? "Admin"
      : userRole === "editor"
      ? "Editor"
      : userRole === "member"
      ? "Member"
      : "Guest";

  return (
    <div className="adss-ai-widget-root" data-theme={theme}>
      {floatingTrigger && (
        <div className="adss-ai-trigger-container">
          <ChatWidgetTrigger className="adss-ai-trigger-btn">
            {isWidgetOpen ? (
              <X size={18} strokeWidth={1.5} />
            ) : (
              <AdssAiIcon size={20} variant="brand" />
            )}

            {!isWidgetOpen && (
              <span className="adss-ai-trigger-tooltip" aria-hidden="true">
                <span className="adss-ai-tooltip-text">ADSS Intelligence</span>
                <kbd className="adss-ai-shortcut-keycap">Ctrl /</kbd>
              </span>
            )}
          </ChatWidgetTrigger>
        </div>
      )}

      {/* Floating Panel */}
      <div
        id="adss-ai-widget-panel"
        ref={panelRef}
        className={`adss-ai-panel ${isWidgetOpen ? "adss-ai-panel--open" : ""}`}
        data-theme={theme}
        role="dialog"
        aria-modal="true"
        aria-label="ADSS Portal Intelligence"
      >
        <div className="adss-ai-mobile-handle" />

        <div className="adss-ai-header">
          <div className="adss-ai-header-left">
            <div className="adss-ai-header-emblem" aria-hidden="true">
              <AdssAiIcon size={16} variant="brand" />
            </div>
            <div className="adss-ai-title-row">
              <h3 className="adss-ai-title">ADSS Intelligence</h3>
              <span className="adss-ai-role-meta">{roleLabel}</span>
            </div>
          </div>

          <div className="adss-ai-header-actions">
            {messages.length > 0 && (
              <button
                type="button"
                className="adss-ai-action-btn"
                onClick={handleClearHistory}
                title="New chat"
                aria-label="Clear conversation history"
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </button>
            )}

            <button
              type="button"
              className="adss-ai-action-btn"
              onClick={handleExpandToFullPage}
              title="Open full workspace"
              aria-label="Open full workspace"
            >
              <Maximize2 size={16} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              className="adss-ai-action-btn"
              onClick={closeWidget}
              title="Close (Esc)"
              aria-label="Close assistant"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="adss-ai-content">
          <ChatConversation
            messages={messages}
            loading={loading}
            input={input}
            onInputChange={setInput}
            onSendMessage={sendMessage}
            compact={true}
            inputRef={inputRef}
            role={userRole}
            userName={session?.name || ""}
            theme={theme}
          />
        </div>
      </div>

      {isWidgetOpen && (
        <div
          className="adss-ai-backdrop"
          onClick={closeWidget}
          aria-hidden="true"
        />
      )}

      <style>{`
        .adss-ai-widget-root {
          --aw-bg: #141415;
          --aw-surface: #19191b;
          --aw-raised: #232325;
          --aw-border: rgba(237, 237, 237, 0.08);
          --aw-border-strong: rgba(237, 237, 237, 0.14);
          --aw-text: #ededed;
          --aw-text-secondary: #a1a1a6;
          --aw-text-muted: #85858b;
          --aw-accent: #5b8def;
          --aw-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
          --aw-ease: cubic-bezier(0.22, 1, 0.36, 1);
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
        }

        .adss-ai-trigger-container {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 1000;
        }

        .adss-ai-trigger-btn {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          background: var(--aw-surface);
          color: var(--aw-text);
          border: 1px solid var(--aw-border-strong);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: var(--aw-shadow);
          transition: background-color 150ms var(--aw-ease), border-color 150ms var(--aw-ease), transform 120ms var(--aw-ease);
          position: relative;
        }

        .adss-ai-trigger-btn:hover {
          background: var(--aw-raised);
          border-color: var(--aw-border-strong);
        }

        .adss-ai-trigger-btn:focus-visible,
        .adss-ai-action-btn:focus-visible {
          outline: 2px solid var(--aw-accent);
          outline-offset: 2px;
        }

        .adss-ai-trigger-btn:active {
          transform: scale(0.97);
        }

        .adss-ai-trigger-btn[aria-expanded='true'] {
          background: var(--aw-raised);
        }

        .adss-ai-trigger-tooltip {
          position: absolute;
          right: 56px;
          top: 50%;
          transform: translateY(-50%) translateX(4px);
          background: var(--aw-surface);
          border: 1px solid var(--aw-border-strong);
          box-shadow: var(--aw-shadow);
          border-radius: 8px;
          padding: 8px 12px;
          display: flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
          opacity: 0;
          pointer-events: none;
          transition: opacity 160ms var(--aw-ease), transform 160ms var(--aw-ease);
        }

        .adss-ai-trigger-btn:hover .adss-ai-trigger-tooltip {
          opacity: 1;
          transform: translateY(-50%) translateX(0);
        }

        .adss-ai-tooltip-text {
          font-size: 13px;
          font-weight: 500;
          color: var(--aw-text);
        }

        .adss-ai-shortcut-keycap {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 11px;
          color: var(--aw-text-muted);
          background: var(--aw-raised);
          border: 1px solid var(--aw-border);
          border-radius: 4px;
          padding: 2px 6px;
        }

        /* ─── Floating Panel ─── */
        .adss-ai-panel {
          position: fixed;
          bottom: 84px;
          right: 24px;
          z-index: 999;
          width: 400px;
          height: 560px;
          max-height: calc(100vh - 112px);
          background: var(--aw-bg);
          border: 1px solid var(--aw-border-strong);
          border-radius: 16px;
          box-shadow: var(--aw-shadow);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          opacity: 0;
          transform: translateY(8px);
          pointer-events: none;
          transition: opacity 200ms var(--aw-ease), transform 200ms var(--aw-ease);
        }

        .adss-ai-panel--open {
          opacity: 1;
          transform: translateY(0);
          pointer-events: all;
        }

        .adss-ai-mobile-handle {
          display: none;
        }

        .adss-ai-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 56px;
          padding: 0 16px;
          background: var(--aw-surface);
          border-bottom: 1px solid var(--aw-border);
          flex-shrink: 0;
        }

        .adss-ai-header-left {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .adss-ai-header-emblem {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: var(--aw-raised);
          border: 1px solid var(--aw-border);
          color: var(--aw-text);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .adss-ai-title-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
          min-width: 0;
        }

        .adss-ai-title {
          font-size: 14px;
          font-weight: 500;
          color: var(--aw-text);
          margin: 0;
          line-height: 1.2;
          letter-spacing: 0;
        }

        .adss-ai-role-meta {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 11px;
          color: var(--aw-text-muted);
        }

        .adss-ai-header-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .adss-ai-action-btn {
          background: transparent;
          border: none;
          color: var(--aw-text-muted);
          width: 32px;
          height: 32px;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 150ms var(--aw-ease), background-color 150ms var(--aw-ease);
        }

        .adss-ai-action-btn:hover {
          color: var(--aw-text);
          background: var(--aw-raised);
        }

        .adss-ai-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        .adss-ai-backdrop {
          display: none;
        }

        /* ─── Light Mode ─── */
        [data-theme='light'] .adss-ai-widget-root,
        .adss-ai-widget-root[data-theme='light'] {
          --aw-bg: #fafafa;
          --aw-surface: #ffffff;
          --aw-raised: #f4f4f5;
          --aw-border: rgba(23, 23, 23, 0.08);
          --aw-border-strong: rgba(23, 23, 23, 0.14);
          --aw-text: #171717;
          --aw-text-secondary: #525252;
          --aw-text-muted: #737373;
          --aw-accent: #2557c7;
          --aw-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
        }

        /* ─── Mobile ─── */
        @media (max-width: 768px) {
          .adss-ai-trigger-container {
            bottom: calc(76px + env(safe-area-inset-bottom, 0px));
            right: 16px;
            z-index: 45;
          }

          .adss-ai-trigger-btn {
            width: 44px;
            height: 44px;
          }

          .adss-ai-trigger-tooltip {
            display: none;
          }

          .adss-ai-panel {
            bottom: 0;
            right: 0;
            left: 0;
            width: 100%;
            height: 76vh;
            max-height: 80vh;
            border-radius: 16px 16px 0 0;
            border-bottom: none;
            border-left: none;
            border-right: none;
            transform: translateY(100%);
            z-index: 999;
          }

          .adss-ai-panel--open {
            transform: translateY(0);
          }

          .adss-ai-mobile-handle {
            display: block;
            width: 36px;
            height: 4px;
            border-radius: 9999px;
            background: var(--aw-border-strong);
            margin: 8px auto 4px;
          }

          .adss-ai-backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.45);
            z-index: 998;
          }
        }
      `}</style>
    </div>
  );
}
