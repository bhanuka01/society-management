import React, { useState } from "react";
import { ArrowLeft, Trash2, Database, MessageSquare } from "lucide-react";
import { useAiChat } from "../components/AiChatContext";
import AdssAiIcon from "../components/AdssAiIcon";
import ChatConversation from "../components/ChatConversation";
import AdminQaLogsPanel from "../components/AdminQaLogsPanel";

/* ─────────────────────────────────────────────────────────────────────────────
   AssistantPage — ADSS Portal Intelligence Workspace
   Graphite + Cobalt neutral system, single integrated frame, 4px grid.
───────────────────────────────────────────────────────────────────────────── */
export default function AssistantPage({ onBackToLanding, role = "guest", session = {}, theme }) {
  const userRole = role || session?.role || "guest";
  const isAdmin = userRole === "admin" && session?.role === "admin";
  const isStaff = userRole === "admin" || userRole === "editor";

  const [activeTab, setActiveTab] = useState("chat"); // 'chat' | 'logs'

  const {
    messages,
    input,
    setInput,
    loading,
    sendMessage,
    clearChat,
  } = useAiChat();

  const handleClearChat = () => {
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

  const showLogs = isAdmin && activeTab === "logs";

  return (
    <div className="assistant-page-container" data-theme={theme}>
      <div className="assistant-workspace-shell">
        {/* Quiet 60px Top Bar */}
        <header className="assistant-page-header">
          <div className="assistant-page-title-group">
            {onBackToLanding && (
              <button
                type="button"
                className="assistant-back-btn"
                onClick={onBackToLanding}
                aria-label="Back to landing page"
              >
                <ArrowLeft size={16} strokeWidth={1.5} />
                <span>Back</span>
              </button>
            )}

            <div className="assistant-header-mark" aria-hidden="true">
              <AdssAiIcon size={18} variant="brand" />
            </div>

            <div className="assistant-title-stack">
              <div className="assistant-title-row">
                <h1 className="assistant-main-title">ADSS Portal Intelligence</h1>
                <span className="assistant-role-meta">{roleLabel}</span>
              </div>
              <p className="assistant-main-sub">
                {showLogs
                  ? "Saved student and member questions with source attributions"
                  : isStaff
                  ? "Query society members, attendance, committee applications, and documents"
                  : "Check upcoming events, attendance history, committee applications, and letters"}
              </p>
            </div>
          </div>

          <div className="assistant-header-actions">
            {isAdmin && (
              <button
                type="button"
                className={`assistant-action-btn ${showLogs ? "assistant-action-btn--active" : ""}`}
                onClick={() => setActiveTab((prev) => (prev === "logs" ? "chat" : "logs"))}
                title={showLogs ? "Return to chat" : "View student Q&A logs"}
              >
                {showLogs ? (
                  <>
                    <MessageSquare size={16} strokeWidth={1.5} />
                    <span>Chat</span>
                  </>
                ) : (
                  <>
                    <Database size={16} strokeWidth={1.5} />
                    <span>Q&amp;A logs</span>
                  </>
                )}
              </button>
            )}

            {!showLogs && messages.length > 0 && (
              <button
                type="button"
                className="assistant-action-btn assistant-action-btn--danger"
                onClick={handleClearChat}
                disabled={loading}
                title="Start a new chat"
              >
                <Trash2 size={16} strokeWidth={1.5} />
                <span>New chat</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Surface */}
        <div className="assistant-workspace-body">
          {showLogs ? (
            <AdminQaLogsPanel theme={theme} />
          ) : (
            <ChatConversation
              messages={messages}
              loading={loading}
              input={input}
              onInputChange={setInput}
              onSendMessage={sendMessage}
              compact={false}
              role={userRole}
              userName={session?.name || ""}
              theme={theme}
            />
          )}
        </div>
      </div>

      <style>{`
        .assistant-page-container {
          --as-bg: #141415;
          --as-surface: #19191b;
          --as-raised: #232325;
          --as-border: rgba(237, 237, 237, 0.08);
          --as-border-strong: rgba(237, 237, 237, 0.14);
          --as-text: #ededed;
          --as-text-secondary: #a1a1a6;
          --as-text-muted: #85858b;
          --as-accent: #5b8def;
          --as-accent-soft: rgba(91, 141, 239, 0.14);
          --as-negative: #e5484d;
          --as-negative-soft: rgba(229, 72, 77, 0.12);
          --as-ease: cubic-bezier(0.22, 1, 0.36, 1);

          display: flex;
          flex-direction: column;
          height: calc(100vh - 48px);
          max-width: 1440px;
          width: 100%;
          margin: 0 auto;
          color: var(--as-text);
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
        }

        .assistant-workspace-shell {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-height: 0;
          background: var(--as-bg);
          border: 1px solid var(--as-border);
          border-radius: 16px;
          overflow: hidden;
        }

        .assistant-page-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          min-height: 64px;
          padding: 12px 24px;
          background: var(--as-surface);
          border-bottom: 1px solid var(--as-border);
          gap: 16px;
          flex-shrink: 0;
        }

        .assistant-page-title-group {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .assistant-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 36px;
          padding: 0 12px;
          background: var(--as-raised);
          border: 1px solid var(--as-border);
          border-radius: 8px;
          color: var(--as-text-secondary);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: color 150ms var(--as-ease), background-color 150ms var(--as-ease), border-color 150ms var(--as-ease), transform 120ms var(--as-ease);
        }

        .assistant-back-btn:hover {
          color: var(--as-text);
          border-color: var(--as-border-strong);
        }

        .assistant-back-btn:active {
          transform: scale(0.98);
        }

        .assistant-back-btn:focus-visible,
        .assistant-action-btn:focus-visible {
          outline: 2px solid var(--as-accent);
          outline-offset: 2px;
        }

        .assistant-header-mark {
          width: 36px;
          height: 36px;
          border-radius: 8px;
          background: var(--as-raised);
          border: 1px solid var(--as-border);
          color: var(--as-text);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .assistant-title-stack {
          min-width: 0;
        }

        .assistant-title-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
        }

        .assistant-main-title {
          font-size: 16px;
          font-weight: 500;
          color: var(--as-text);
          margin: 0;
          line-height: 1.25;
          letter-spacing: 0;
        }

        .assistant-role-meta {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-weight: 400;
          color: var(--as-text-muted);
          letter-spacing: 0;
        }

        .assistant-main-sub {
          font-size: 13px;
          font-weight: 400;
          color: var(--as-text-secondary);
          margin: 2px 0 0;
          line-height: 1.4;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .assistant-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .assistant-action-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 36px;
          padding: 0 12px;
          border-radius: 8px;
          background: var(--as-raised);
          border: 1px solid var(--as-border);
          color: var(--as-text-secondary);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: color 150ms var(--as-ease), background-color 150ms var(--as-ease), border-color 150ms var(--as-ease), transform 120ms var(--as-ease);
        }

        .assistant-action-btn:hover:not(:disabled) {
          color: var(--as-text);
          border-color: var(--as-border-strong);
        }

        .assistant-action-btn:active:not(:disabled) {
          transform: scale(0.98);
        }

        .assistant-action-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .assistant-action-btn--active {
          background: var(--as-accent-soft);
          border-color: var(--as-accent);
          color: var(--as-text);
        }

        .assistant-action-btn--danger:hover:not(:disabled) {
          background: var(--as-negative-soft);
          border-color: var(--as-negative);
          color: var(--as-negative);
        }

        .assistant-workspace-body {
          flex: 1;
          min-height: 0;
          display: flex;
          flex-direction: column;
        }

        /* ─── Light Mode ─── */
        [data-theme='light'] .assistant-page-container,
        .assistant-page-container[data-theme='light'] {
          --as-bg: #fafafa;
          --as-surface: #ffffff;
          --as-raised: #f4f4f5;
          --as-border: rgba(23, 23, 23, 0.08);
          --as-border-strong: rgba(23, 23, 23, 0.16);
          --as-text: #171717;
          --as-text-secondary: #525252;
          --as-text-muted: #737373;
          --as-accent: #2557c7;
          --as-accent-soft: rgba(37, 87, 199, 0.1);
          --as-negative: #dc2626;
          --as-negative-soft: rgba(220, 38, 38, 0.08);
        }

        [data-theme='light'] .assistant-workspace-shell,
        .assistant-page-container[data-theme='light'] .assistant-workspace-shell {
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
        }

        @media (max-width: 768px) {
          .assistant-page-container {
            height: calc(100vh - 32px);
          }

          .assistant-page-header {
            flex-direction: column;
            align-items: flex-start;
            padding: 12px 16px;
            gap: 12px;
          }

          .assistant-main-sub {
            white-space: normal;
          }

          .assistant-header-actions {
            width: 100%;
            justify-content: flex-end;
          }
        }
      `}</style>
    </div>
  );
}
