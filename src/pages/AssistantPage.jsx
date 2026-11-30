import React, { useState } from "react";
import {
  ArrowLeft,
  Trash2,
  Database,
  MessageSquare,
  Sparkles,
  Zap,
} from "lucide-react";
import { useAiChat } from "../components/AiChatContext";
import AdssAiIcon from "../components/AdssAiIcon";
import ChatConversation from "../components/ChatConversation";
import AdminQaLogsPanel from "../components/AdminQaLogsPanel";

/* ─────────────────────────────────────────────────────────────────────────────
   AssistantPage — Redesigned Full-Canvas ADSS Portal Intelligence Workspace
   Includes Admin-Only top button to inspect saved Student Q&A Logs.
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
    if (window.confirm("Clear active ADSS Intelligence conversation history?")) {
      clearChat();
    }
  };

  const roleBadge =
    userRole === "admin"
      ? "ADMIN COMMAND"
      : userRole === "editor"
      ? "EDITOR ACCESS"
      : userRole === "member"
      ? "MEMBER PORTAL"
      : "GUEST ACCESS";

  const showLogs = isAdmin && activeTab === "logs";

  return (
    <div className="assistant-page-container" data-theme={theme}>
      {/* Elevated Glass Header Bar */}
      <div className="assistant-page-header">
        <div className="assistant-page-title-group">
          {onBackToLanding && (
            <button
              className="assistant-back-btn"
              onClick={onBackToLanding}
              aria-label="Back to landing page"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}

          <div className="assistant-header-emblem">
            <AdssAiIcon size={24} variant="glow" animate={loading} />
            <span className="assistant-live-dot" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="assistant-main-title">ADSS Portal Intelligence</h1>
              <span className="assistant-telemetry-tag">{roleBadge}</span>
              <span className="assistant-grounded-tag">
                <Zap className="w-2.5 h-2.5" />
                TOKEN-OPT V3
              </span>
            </div>
            <p className="assistant-main-sub">
              {showLogs
                ? "Admin-only audit vault of student questions, grounded AI responses, and token efficiency."
                : isStaff
                ? "Live-grounded intelligence engine for member lookup, event attendance, OC recruitment, documents, and CSV exports."
                : "Instant, accurate answers for your attendance, upcoming events, OC applications, official letters, and society info."}
            </p>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="assistant-header-actions">
          {/* Admin-Only Top Button: View Student Q&A Logs */}
          {isAdmin && (
            <button
              type="button"
              className={`assistant-admin-logs-btn ${showLogs ? "assistant-admin-logs-btn--active" : ""}`}
              onClick={() => setActiveTab((prev) => (prev === "logs" ? "chat" : "logs"))}
              title={showLogs ? "Return to Intelligence Chat" : "View Student Q&A Logs (Admin Only)"}
            >
              {showLogs ? (
                <>
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Back to Chat</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5" />
                  <span>Student Q&A Logs</span>
                </>
              )}
            </button>
          )}

          {!showLogs && messages.length > 0 && (
            <button
              type="button"
              className="assistant-clear-btn"
              onClick={handleClearChat}
              disabled={loading}
              title="Clear conversation history"
            >
              <Trash2 className="w-3.5 h-3.5 assistant-clear-icon" />
              <span className="font-berkeley-mono text-[11px] assistant-clear-text">NEW CHAT</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Frame */}
      <div className="assistant-chat-card">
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

      <style>{`
        .assistant-page-container {
          display: flex;
          flex-direction: column;
          height: calc(100vh - 48px);
          max-width: 1220px;
          margin: 0 auto;
          gap: 14px;
          color: #d0d6e0;
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
        }

        .assistant-page-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 18px;
          border-radius: 14px;
          background: linear-gradient(135deg, rgba(22, 24, 29, 0.92) 0%, rgba(13, 14, 17, 0.96) 100%);
          border: 1px solid #23252a;
          box-shadow: 0 8px 30px -10px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.04);
          flex-shrink: 0;
          gap: 16px;
          position: relative;
          overflow: hidden;
        }

        .assistant-page-header::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent 0%, #e4f222 35%, #02b8cc 70%, transparent 100%);
          opacity: 0.65;
        }

        .assistant-page-title-group {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }

        .assistant-back-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #14161a;
          border: 1px solid #262930;
          border-radius: 8px;
          padding: 7px 12px;
          color: #d0d6e0;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .assistant-back-btn:hover {
          background: #1d2026;
          border-color: #383b3f;
          color: #ffffff;
        }

        .assistant-header-emblem {
          position: relative;
          width: 46px;
          height: 46px;
          border-radius: 12px;
          background: radial-gradient(circle at 30% 30%, #1c1f26 0%, #0d0e11 100%);
          border: 1px solid rgba(228, 242, 34, 0.25);
          box-shadow: 0 0 20px rgba(228, 242, 34, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.06);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .assistant-live-dot {
          position: absolute;
          bottom: -2px;
          right: -2px;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #27a644;
          border: 2px solid #0f1011;
          box-shadow: 0 0 8px rgba(39, 166, 68, 0.7);
        }

        .assistant-main-title {
          font-size: 19px;
          font-weight: 600;
          color: #ffffff;
          letter-spacing: -0.02em;
          margin: 0;
          line-height: 1.2;
        }

        .assistant-telemetry-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 600;
          color: #a5b4fc;
          background: rgba(99, 102, 241, 0.12);
          border: 1px solid rgba(99, 102, 241, 0.25);
          border-radius: 5px;
          padding: 2px 7px;
          letter-spacing: 0.03em;
        }

        .assistant-grounded-tag {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 600;
          color: #e4f222;
          background: rgba(228, 242, 34, 0.1);
          border: 1px solid rgba(228, 242, 34, 0.24);
          border-radius: 5px;
          padding: 2px 7px;
          letter-spacing: 0.03em;
        }

        .assistant-main-sub {
          font-size: 12.5px;
          color: #8a8f98;
          margin: 4px 0 0;
          line-height: 1.4;
          max-width: 660px;
        }

        .assistant-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        /* Admin-Only Student Q&A Logs Button */
        .assistant-admin-logs-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 14px;
          border-radius: 8px;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          color: #e4f222;
          background: linear-gradient(135deg, rgba(228, 242, 34, 0.14) 0%, rgba(2, 184, 204, 0.1) 100%);
          border: 1px solid rgba(228, 242, 34, 0.35);
          box-shadow: 0 2px 12px rgba(228, 242, 34, 0.08);
          transition: all 0.18s ease;
        }

        .assistant-admin-logs-btn:hover {
          background: linear-gradient(135deg, rgba(228, 242, 34, 0.22) 0%, rgba(2, 184, 204, 0.16) 100%);
          border-color: rgba(228, 242, 34, 0.65);
          transform: translateY(-1px);
        }

        .assistant-admin-logs-btn--active {
          background: #e4f222;
          color: #08090a;
          border-color: #e4f222;
          box-shadow: 0 4px 16px rgba(228, 242, 34, 0.25);
        }

        .assistant-admin-logs-btn--active:hover {
          background: #d8e61e;
          color: #08090a;
        }

        .assistant-clear-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #14161a;
          border: 1px solid #262930;
          border-radius: 8px;
          padding: 8px 12px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .assistant-clear-icon,
        .assistant-clear-text {
          color: #8a8f98;
          transition: color 0.15s;
        }

        .assistant-clear-btn:hover {
          background: rgba(235, 87, 87, 0.1);
          border-color: rgba(235, 87, 87, 0.35);
        }

        .assistant-clear-btn:hover .assistant-clear-text,
        .assistant-clear-btn:hover .assistant-clear-icon {
          color: #fca5a5;
        }

        .assistant-chat-card {
          flex: 1;
          background: #0b0c0e;
          border: 1px solid #23252a;
          border-radius: 14px;
          box-shadow: 0 12px 40px -12px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.03);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        /* ─── Light Mode Theme Support ─── */
        [data-theme='light'] .assistant-page-container,
        .assistant-page-container[data-theme='light'] {
          color: #18181b;
        }

        [data-theme='light'] .assistant-page-header,
        .assistant-page-container[data-theme='light'] .assistant-page-header {
          background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
          border-color: #e2e8f0;
          box-shadow: 0 4px 20px -6px rgba(15, 23, 42, 0.08);
        }

        [data-theme='light'] .assistant-page-header::before,
        .assistant-page-container[data-theme='light'] .assistant-page-header::before {
          background: linear-gradient(90deg, transparent 0%, #6366f1 35%, #0284c7 70%, transparent 100%);
          opacity: 0.7;
        }

        [data-theme='light'] .assistant-back-btn,
        .assistant-page-container[data-theme='light'] .assistant-back-btn {
          background: #ffffff;
          border-color: #e2e8f0;
          color: #18181b;
        }

        [data-theme='light'] .assistant-header-emblem,
        .assistant-page-container[data-theme='light'] .assistant-header-emblem {
          background: #0f172a;
          border-color: #1e293b;
        }

        [data-theme='light'] .assistant-live-dot,
        .assistant-page-container[data-theme='light'] .assistant-live-dot {
          border-color: #ffffff;
        }

        [data-theme='light'] .assistant-main-title,
        .assistant-page-container[data-theme='light'] .assistant-main-title {
          color: #09090b;
        }

        [data-theme='light'] .assistant-telemetry-tag,
        .assistant-page-container[data-theme='light'] .assistant-telemetry-tag {
          color: #4f46e5;
          background: #eef2ff;
          border-color: #c7d2fe;
        }

        [data-theme='light'] .assistant-grounded-tag,
        .assistant-page-container[data-theme='light'] .assistant-grounded-tag {
          color: #854d0e;
          background: #fef9c3;
          border-color: #fde047;
        }

        [data-theme='light'] .assistant-main-sub,
        .assistant-page-container[data-theme='light'] .assistant-main-sub {
          color: #52525b;
        }

        [data-theme='light'] .assistant-admin-logs-btn,
        .assistant-page-container[data-theme='light'] .assistant-admin-logs-btn {
          background: #09090b;
          color: #e4f222;
          border-color: #09090b;
        }

        [data-theme='light'] .assistant-admin-logs-btn:hover,
        .assistant-page-container[data-theme='light'] .assistant-admin-logs-btn:hover {
          background: #18181b;
        }

        [data-theme='light'] .assistant-admin-logs-btn--active,
        .assistant-page-container[data-theme='light'] .assistant-admin-logs-btn--active {
          background: #4f46e5;
          color: #ffffff;
          border-color: #4f46e5;
        }

        [data-theme='light'] .assistant-clear-btn,
        .assistant-page-container[data-theme='light'] .assistant-clear-btn {
          background: #ffffff;
          border-color: #e2e8f0;
        }

        [data-theme='light'] .assistant-clear-btn:hover,
        .assistant-page-container[data-theme='light'] .assistant-clear-btn:hover {
          background: #fef2f2;
          border-color: #fecaca;
        }

        [data-theme='light'] .assistant-clear-btn:hover .assistant-clear-icon,
        [data-theme='light'] .assistant-clear-btn:hover .assistant-clear-text,
        .assistant-page-container[data-theme='light'] .assistant-clear-btn:hover .assistant-clear-icon,
        .assistant-page-container[data-theme='light'] .assistant-clear-btn:hover .assistant-clear-text {
          color: #dc2626;
        }

        [data-theme='light'] .assistant-chat-card,
        .assistant-page-container[data-theme='light'] .assistant-chat-card {
          background: #ffffff;
          border-color: #e2e8f0;
          box-shadow: 0 8px 30px -8px rgba(15, 23, 42, 0.08);
        }

        @media (max-width: 768px) {
          .assistant-page-container {
            height: calc(100vh - 32px);
            gap: 10px;
          }
          .assistant-page-header {
            flex-direction: column;
            align-items: flex-start;
            padding: 12px 14px;
            gap: 10px;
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
