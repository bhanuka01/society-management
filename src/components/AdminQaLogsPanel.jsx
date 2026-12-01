import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Search,
  RefreshCw,
  Trash2,
  Download,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  MessageSquareText,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { fetchAiChatLogs, deleteAiChatLog } from "../lib/chatAssistant";
import { renderMdText, formatToolLabel } from "./ChatConversation";

const ROLE_FILTERS = [
  { id: "students", label: "Students" },
  { id: "all", label: "All logs" },
  { id: "member", label: "Members" },
  { id: "guest", label: "Guests" },
  { id: "staff", label: "Staff" },
];

const ROLE_LABELS = {
  admin: "Admin",
  editor: "Editor",
  member: "Member",
  guest: "Guest",
};

function formatRelativeTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function AdminQaLogsPanel({ theme }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [roleFilter, setRoleFilter] = useState("students");
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [copiedId, setCopiedId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchAiChatLogs({ roleFilter, limit: 150 });
    if (res.success) {
      setLogs(res.logs);
      setExpandedIds(new Set(res.logs.slice(0, 3).map((l) => l.id)));
    } else {
      setError(res.error || "Unable to load Q&A logs");
      setLogs([]);
    }
    setLoading(false);
  }, [roleFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => {
      return (
        (l.question || "").toLowerCase().includes(q) ||
        (l.answer || "").toLowerCase().includes(q) ||
        (l.user_name || "").toLowerCase().includes(q) ||
        (l.st_id || "").toLowerCase().includes(q) ||
        (l.user_email || "").toLowerCase().includes(q)
      );
    });
  }, [logs, search]);

  const stats = useMemo(() => {
    const total = logs.length;
    const studentCount = logs.filter((l) => l.user_role === "member" || l.user_role === "guest").length;
    const tokenEntries = logs.filter((l) => typeof l.total_tokens === "number" && l.total_tokens > 0);
    const avgTokens = tokenEntries.length
      ? Math.round(tokenEntries.reduce((acc, l) => acc + l.total_tokens, 0) / tokenEntries.length)
      : 0;
    const groundedCount = logs.filter((l) => Array.isArray(l.tools_used) && l.tools_used.length > 0).length;
    const groundedPct = total ? Math.round((groundedCount / total) * 100) : 0;
    return { total, studentCount, avgTokens, groundedPct };
  }, [logs]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (log) => {
    try {
      const text = `Student: ${log.user_name || "Guest"} (${log.st_id || log.user_role})\nDate: ${new Date(log.created_at).toLocaleString()}\n\nQ: ${log.question}\n\nA: ${log.answer}`;
      await navigator.clipboard.writeText(text);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this Q&A log permanently?")) return;
    setDeletingId(id);
    const res = await deleteAiChatLog(id);
    if (res.success) {
      setLogs((prev) => prev.filter((l) => l.id !== id));
    } else {
      alert(res.error || "Failed to delete log");
    }
    setDeletingId(null);
  };

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = "Date,Role,Student ID,Name,Email,Question,Answer,Tools Used,Total Tokens,Model";
    const rows = filteredLogs.map((l) =>
      [
        new Date(l.created_at).toISOString(),
        l.user_role,
        l.st_id || "",
        l.user_name || "",
        l.user_email || "",
        l.question,
        l.answer,
        (l.tools_used || []).join("; "),
        l.total_tokens ?? "",
        l.model_used || "",
      ]
        .map(esc)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `adss_student_qa_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isMissingTable =
    error && (error.toLowerCase().includes("ai_chat_logs") || error.toLowerCase().includes("relation"));

  return (
    <div className="qa-logs-root" data-theme={theme}>
      {/* Number-First Metric Strip */}
      <div className="qa-kpi-grid">
        <div className="qa-kpi-card">
          <div className="qa-kpi-label">Logged Q&amp;As</div>
          <div className="qa-kpi-value">{stats.total.toLocaleString()}</div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-label">Student queries</div>
          <div className="qa-kpi-value">{stats.studentCount.toLocaleString()}</div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-label">Avg tokens per query</div>
          <div className="qa-kpi-value">
            {stats.avgTokens ? stats.avgTokens.toLocaleString() : "—"}
          </div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-label">Database grounded</div>
          <div className="qa-kpi-value qa-kpi-value--accent">{stats.groundedPct}%</div>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="qa-toolbar">
        <div className="qa-search-wrap">
          <Search size={16} strokeWidth={1.5} className="qa-search-icon" />
          <input
            type="text"
            className="qa-search-input"
            placeholder="Search logs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search Q&A logs"
          />
        </div>

        <div className="qa-filter-group" role="tablist" aria-label="Filter logs by role">
          {ROLE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={roleFilter === f.id}
              onClick={() => setRoleFilter(f.id)}
              className={`qa-filter-tab ${roleFilter === f.id ? "qa-filter-tab--active" : ""}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="qa-toolbar-actions">
          <button
            type="button"
            className="qa-icon-btn"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            title="Export filtered Q&As to CSV"
          >
            <Download size={16} strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className="qa-icon-btn qa-icon-btn--square"
            onClick={loadLogs}
            disabled={loading}
            title="Refresh logs"
            aria-label="Refresh logs"
          >
            <RefreshCw size={16} strokeWidth={1.5} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Quiet RLS Access Note */}
      <div className="qa-privacy-banner">
        <ShieldCheck size={16} strokeWidth={1.5} className="qa-privacy-icon" />
        <span>
          Admin-only log protected by Supabase RLS (<code>is_admin()</code>)
        </span>
      </div>

      {/* Ledger Feed */}
      <div className="qa-feed">
        {loading && (
          <div className="qa-state-box">
            <RefreshCw size={18} strokeWidth={1.5} className="animate-spin qa-state-icon" />
            <span>Loading Q&amp;A logs</span>
          </div>
        )}

        {!loading && error && (
          <div className="qa-error-box">
            <AlertTriangle size={16} strokeWidth={1.5} className="qa-error-icon" />
            <div>
              <div className="qa-error-title">
                {isMissingTable ? "Database table not initialized" : "Could not load Q&A logs"}
              </div>
              <p className="qa-error-desc">
                {isMissingTable
                  ? "Run supabase/sql/ai-chat-logs-setup.sql in your Supabase SQL Editor and redeploy the chat-assistant Edge Function to start recording student Q&As."
                  : error}
              </p>
            </div>
          </div>
        )}

        {!loading && !error && filteredLogs.length === 0 && (
          <div className="qa-state-box">
            <MessageSquareText size={20} strokeWidth={1.5} className="qa-state-icon" />
            <div className="qa-empty-title">No Q&amp;A records found</div>
            <p className="qa-empty-sub">
              {search
                ? "Try clearing your search filter or switching the role tab"
                : "Questions and grounded answers will appear here once members use the assistant"}
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          filteredLogs.map((log) => {
            const isExpanded = expandedIds.has(log.id);
            const displayName = log.user_name || (log.user_role === "guest" ? "Guest visitor" : "Unknown user");
            const initial = displayName.charAt(0).toUpperCase();
            const roleText = ROLE_LABELS[log.user_role] || log.user_role;

            return (
              <article key={log.id} className="qa-card">
                <div className="qa-card-header" onClick={() => toggleExpand(log.id)}>
                  <div className="qa-card-user">
                    <div className="qa-avatar" aria-hidden="true">{initial}</div>
                    <div className="qa-user-meta-stack">
                      <div className="qa-user-line">
                        <span className="qa-user-name">{displayName}</span>
                        {log.st_id && <span className="qa-stid-meta">{log.st_id}</span>}
                        <span className="qa-role-meta">{roleText}</span>
                      </div>
                      <div className="qa-meta-line">
                        <span>{formatRelativeTime(log.created_at)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(log.created_at).toLocaleString()}</span>
                        {log.total_tokens ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="qa-token-meta">{log.total_tokens.toLocaleString()} tok</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="qa-card-controls" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="qa-mini-btn"
                      onClick={() => handleCopy(log)}
                      title="Copy Q&A"
                      aria-label="Copy Q&A"
                    >
                      {copiedId === log.id ? (
                        <Check size={16} strokeWidth={1.5} className="qa-positive-icon" />
                      ) : (
                        <Copy size={16} strokeWidth={1.5} />
                      )}
                    </button>
                    <button
                      type="button"
                      className="qa-mini-btn qa-mini-btn--danger"
                      onClick={() => handleDelete(log.id)}
                      disabled={deletingId === log.id}
                      title="Delete log"
                      aria-label="Delete log"
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="qa-mini-btn"
                      onClick={() => toggleExpand(log.id)}
                      aria-label={isExpanded ? "Collapse" : "Expand"}
                    >
                      {isExpanded ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                </div>

                {/* Question Row */}
                <div className="qa-question-block" onClick={() => toggleExpand(log.id)}>
                  <span className="qa-q-label">Q</span>
                  <span className="qa-q-text">{log.question}</span>
                </div>

                {/* Expanded Grounded Answer */}
                {isExpanded && (
                  <div className="qa-answer-block">
                    <div className="qa-answer-top">
                      <span className="qa-a-label">Answer</span>
                      {Array.isArray(log.tools_used) && log.tools_used.length > 0 && (
                        <div className="qa-tools-row">
                          {log.tools_used.map((t) => (
                            <span key={t} className="qa-tool-tag">
                              {formatToolLabel(t)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="qa-answer-body">{renderMdText(log.answer)}</div>
                  </div>
                )}
              </article>
            );
          })}
      </div>

      <style>{`
        .qa-logs-root {
          --ql-bg: #141415;
          --ql-surface: #19191b;
          --ql-raised: #232325;
          --ql-border: rgba(237, 237, 237, 0.1);
          --ql-border-strong: rgba(237, 237, 237, 0.16);
          --ql-text: #f2f2f4;
          --ql-text-secondary: #b8b8be;
          --ql-text-muted: #94949c;
          --ql-accent: #5b8def;
          --ql-accent-soft: rgba(91, 141, 239, 0.14);
          --ql-positive: #4cc38a;
          --ql-negative: #e5484d;
          --ql-negative-soft: rgba(229, 72, 77, 0.1);
          --ql-ease: cubic-bezier(0.22, 1, 0.36, 1);

          /* Ensure shared renderMdText() classes inherit readable tokens */
          --cc-bg: #141415;
          --cc-surface: #19191b;
          --cc-raised: #232325;
          --cc-deep: #0f0f10;
          --cc-border: rgba(237, 237, 237, 0.1);
          --cc-border-strong: rgba(237, 237, 237, 0.16);
          --cc-text: #f2f2f4;
          --cc-text-secondary: #c4c4ca;
          --cc-text-muted: #94949c;
          --cc-accent: #5b8def;
          --cc-positive: #4cc38a;

          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          padding: 20px 24px;
          gap: 16px;
          background: var(--ql-bg);
          color: var(--ql-text);
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
          overflow: hidden;
        }

        /* ─── Number-First Metric Strip ─── */
        .qa-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
          flex-shrink: 0;
        }

        .qa-kpi-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 8px;
          padding: 16px 20px;
          border-radius: 12px;
          background: var(--ql-surface);
          border: 1px solid var(--ql-border);
        }

        .qa-kpi-label {
          font-size: 12px;
          font-weight: 400;
          color: var(--ql-text-secondary);
          line-height: 1.3;
        }

        .qa-kpi-value {
          font-size: 28px;
          font-weight: 500;
          color: var(--ql-text);
          line-height: 1;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0;
        }

        .qa-kpi-value--accent {
          color: var(--ql-accent);
        }

        /* ─── Toolbar ─── */
        .qa-toolbar {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          flex-shrink: 0;
        }

        .qa-search-wrap {
          position: relative;
          flex: 1;
          min-width: 220px;
        }

        .qa-search-icon {
          position: absolute;
          left: 12px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--ql-text-muted);
          pointer-events: none;
        }

        .app-shell .qa-logs-root input.qa-search-input,
        .qa-logs-root input.qa-search-input {
          width: 100%;
          height: 36px !important;
          min-height: 36px !important;
          background-color: var(--ql-surface) !important;
          border: 1px solid var(--ql-border) !important;
          border-radius: 8px !important;
          padding: 0 12px 0 36px !important;
          color: var(--ql-text) !important;
          font-size: 13px !important;
          outline: none;
          box-shadow: none !important;
          transition: border-color 150ms var(--ql-ease);
        }

        .app-shell .qa-logs-root input.qa-search-input::placeholder,
        .qa-logs-root input.qa-search-input::placeholder {
          color: var(--ql-text-muted) !important;
        }

        .app-shell .qa-logs-root input.qa-search-input:focus,
        .qa-logs-root input.qa-search-input:focus {
          border-color: var(--ql-accent) !important;
          box-shadow: none !important;
        }

        .qa-filter-group {
          display: flex;
          align-items: center;
          gap: 4px;
          height: 36px;
          background: var(--ql-surface);
          border: 1px solid var(--ql-border);
          border-radius: 8px;
          padding: 4px;
        }

        .qa-filter-tab {
          background: transparent;
          border: none;
          color: var(--ql-text-secondary);
          font-size: 13px;
          font-weight: 400;
          height: 28px;
          padding: 0 10px;
          border-radius: 4px;
          cursor: pointer;
          transition: color 150ms var(--ql-ease), background-color 150ms var(--ql-ease);
        }

        .qa-filter-tab:hover {
          color: var(--ql-text);
        }

        .qa-filter-tab--active {
          background: var(--ql-raised);
          color: var(--ql-text);
          font-weight: 500;
        }

        .qa-filter-tab:focus-visible,
        .qa-icon-btn:focus-visible,
        .qa-mini-btn:focus-visible {
          outline: 2px solid var(--ql-accent);
          outline-offset: 2px;
        }

        .qa-toolbar-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .qa-icon-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          height: 36px;
          padding: 0 12px;
          background: var(--ql-surface);
          border: 1px solid var(--ql-border);
          color: var(--ql-text-secondary);
          border-radius: 8px;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: color 150ms var(--ql-ease), background-color 150ms var(--ql-ease), border-color 150ms var(--ql-ease), transform 120ms var(--ql-ease);
        }

        .qa-icon-btn--square {
          width: 36px;
          padding: 0;
        }

        .qa-icon-btn:hover:not(:disabled) {
          background: var(--ql-raised);
          border-color: var(--ql-border-strong);
          color: var(--ql-text);
        }

        .qa-icon-btn:active:not(:disabled) {
          transform: scale(0.98);
        }

        .qa-icon-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        /* ─── Quiet Access Note ─── */
        .qa-privacy-banner {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: var(--ql-text-muted);
          padding: 0 2px;
          flex-shrink: 0;
        }

        .qa-privacy-icon {
          color: var(--ql-text-muted);
          flex-shrink: 0;
        }

        .qa-privacy-banner code {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 11px;
          color: var(--ql-text-secondary);
          background: var(--ql-surface);
          border: 1px solid var(--ql-border);
          padding: 1px 4px;
          border-radius: 4px;
        }

        /* ─── Feed & States ─── */
        .qa-feed {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 0 4px 16px 0;
          min-height: 0;
        }

        .qa-state-box {
          margin: auto;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 40px 16px;
          color: var(--ql-text-secondary);
          font-size: 13px;
        }

        .qa-state-icon {
          color: var(--ql-text-muted);
        }

        .qa-empty-title {
          font-size: 15px;
          font-weight: 500;
          color: var(--ql-text);
        }

        .qa-empty-sub {
          font-size: 13px;
          color: var(--ql-text-secondary);
          max-width: 400px;
          margin: 0;
          line-height: 1.5;
        }

        .qa-error-box {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 16px;
          border-radius: 12px;
          background: var(--ql-negative-soft);
          border: 1px solid var(--ql-negative);
        }

        .qa-error-icon {
          color: var(--ql-negative);
          flex-shrink: 0;
          margin-top: 2px;
        }

        .qa-error-title {
          font-size: 14px;
          font-weight: 500;
          color: var(--ql-text);
        }

        .qa-error-desc {
          font-size: 13px;
          color: var(--ql-text-secondary);
          margin: 4px 0 0;
          line-height: 1.5;
        }

        /* ─── Ledger Cards ─── */
        .qa-card {
          flex-shrink: 0;
          background: var(--ql-surface);
          border: 1px solid var(--ql-border);
          border-radius: 12px;
          overflow: hidden;
          transition: border-color 150ms var(--ql-ease);
        }

        .qa-card:hover {
          border-color: var(--ql-border-strong);
        }

        .qa-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 16px;
          cursor: pointer;
          border-bottom: 1px solid var(--ql-border);
        }

        .qa-card-user {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .qa-avatar {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: var(--ql-raised);
          border: 1px solid var(--ql-border);
          color: var(--ql-text-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 500;
          font-size: 13px;
          flex-shrink: 0;
        }

        .qa-user-meta-stack {
          min-width: 0;
        }

        .qa-user-line {
          display: flex;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
        }

        .qa-user-name {
          font-size: 14px;
          font-weight: 500;
          color: var(--ql-text);
        }

        .qa-stid-meta {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          color: var(--ql-text-secondary);
          font-variant-numeric: tabular-nums;
        }

        .qa-role-meta {
          font-size: 12px;
          color: var(--ql-text-muted);
        }

        .qa-meta-line {
          display: flex;
          align-items: center;
          gap: 8px;
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-variant-numeric: tabular-nums;
          color: var(--ql-text-muted);
          margin-top: 2px;
          flex-wrap: wrap;
        }

        .qa-token-meta {
          color: var(--ql-text-secondary);
        }

        .qa-card-controls {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }

        .qa-mini-btn {
          background: transparent;
          border: none;
          color: var(--ql-text-muted);
          width: 32px;
          height: 32px;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 150ms var(--ql-ease), background-color 150ms var(--ql-ease);
        }

        .qa-mini-btn:hover {
          background: var(--ql-raised);
          color: var(--ql-text);
        }

        .qa-mini-btn--danger:hover {
          background: var(--ql-negative-soft);
          color: var(--ql-negative);
        }

        .qa-positive-icon {
          color: var(--ql-positive);
        }

        .qa-question-block {
          display: flex;
          align-items: baseline;
          gap: 12px;
          padding: 12px 16px;
          cursor: pointer;
        }

        .qa-q-label {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-weight: 500;
          color: var(--ql-text-muted);
          width: 16px;
          flex-shrink: 0;
        }

        .qa-q-text {
          font-size: 14px;
          font-weight: 500;
          color: var(--ql-text);
          line-height: 1.5;
        }

        .qa-answer-block {
          padding: 16px;
          border-top: 1px solid var(--ql-border);
          border-left: 2px solid var(--ql-accent);
          background: var(--ql-bg);
        }

        .qa-answer-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 12px;
        }

        .qa-a-label {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-weight: 400;
          color: var(--ql-text-muted);
        }

        .qa-tools-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .qa-tool-tag {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 11px;
          color: var(--ql-accent);
          background: var(--ql-accent-soft);
          border-radius: 4px;
          padding: 2px 6px;
        }

        .qa-answer-body {
          font-size: 14px;
          line-height: 1.65;
          color: var(--ql-text);
          word-break: break-word;
        }

        .qa-answer-body .chat-md-root {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .qa-answer-body .chat-md-p {
          margin: 0;
          color: var(--ql-text);
        }

        .qa-answer-body .chat-md-heading {
          font-size: 15px;
          font-weight: 500;
          color: var(--ql-text);
          margin-top: 4px;
        }

        .qa-answer-body .chat-md-ul,
        .qa-answer-body .chat-md-ol {
          margin: 4px 0;
          padding-left: 20px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          color: var(--ql-text);
        }

        .qa-answer-body .chat-md-ul { list-style-type: disc; }
        .qa-answer-body .chat-md-ol { list-style-type: decimal; }

        .qa-answer-body .chat-md-strong,
        .qa-answer-body .chat-md-em {
          font-weight: 500;
          color: var(--ql-text);
        }

        .qa-answer-body .chat-md-link {
          color: var(--ql-accent);
          text-decoration: underline;
          text-underline-offset: 2px;
        }

        .qa-answer-body .chat-inline-code {
          background: var(--ql-raised);
          border: 1px solid var(--ql-border);
          color: var(--ql-text);
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          padding: 2px 6px;
          border-radius: 4px;
        }

        .qa-answer-body .chat-md-table-wrap {
          overflow-x: auto;
          margin: 4px 0;
          border: 1px solid var(--ql-border);
          border-radius: 8px;
        }

        .qa-answer-body .chat-md-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
          font-variant-numeric: tabular-nums;
        }

        .qa-answer-body .chat-md-table th {
          text-align: left;
          padding: 8px 12px;
          background: var(--ql-raised);
          color: var(--ql-text);
          font-weight: 500;
          border-bottom: 1px solid var(--ql-border);
        }

        .qa-answer-body .chat-md-table td {
          padding: 8px 12px;
          border-bottom: 1px solid var(--ql-border);
          color: var(--ql-text-secondary);
        }

        /* ─── Light Mode ─── */
        [data-theme='light'] .qa-logs-root,
        .qa-logs-root[data-theme='light'] {
          --ql-bg: #fafafa;
          --ql-surface: #ffffff;
          --ql-raised: #f4f4f5;
          --ql-border: rgba(23, 23, 23, 0.08);
          --ql-border-strong: rgba(23, 23, 23, 0.16);
          --ql-text: #171717;
          --ql-text-secondary: #525252;
          --ql-text-muted: #737373;
          --ql-accent: #2557c7;
          --ql-accent-soft: rgba(37, 87, 199, 0.1);
          --ql-positive: #16a34a;
          --ql-negative: #dc2626;
          --ql-negative-soft: rgba(220, 38, 38, 0.06);
          --cc-bg: #fafafa;
          --cc-surface: #ffffff;
          --cc-raised: #f4f4f5;
          --cc-deep: #f4f4f5;
          --cc-border: rgba(23, 23, 23, 0.08);
          --cc-border-strong: rgba(23, 23, 23, 0.16);
          --cc-text: #171717;
          --cc-text-secondary: #525252;
          --cc-text-muted: #737373;
          --cc-accent: #2557c7;
          --cc-positive: #16a34a;
        }

        @media (max-width: 768px) {
          .qa-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
          }

          .qa-logs-root {
            padding: 16px;
          }
        }
      `}</style>
    </div>
  );
}
