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
  Database,
  MessageSquareText,
  Sparkles,
  Zap,
  ShieldCheck,
  AlertTriangle,
  User,
  Clock,
} from "lucide-react";
import { fetchAiChatLogs, deleteAiChatLog } from "../lib/chatAssistant";
import { renderMdText, formatToolLabel } from "./ChatConversation";

const ROLE_FILTERS = [
  { id: "students", label: "Students" },
  { id: "all", label: "All Logs" },
  { id: "member", label: "Members" },
  { id: "guest", label: "Guests" },
  { id: "staff", label: "Staff" },
];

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
      // Auto-expand the 3 most recent entries for immediate readability
      setExpandedIds(new Set(res.logs.slice(0, 3).map((l) => l.id)));
    } else {
      setError(res.error || "Unable to load Q&A logs.");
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
      alert(res.error || "Failed to delete log.");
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
      {/* KPI Summary Bar */}
      <div className="qa-kpi-grid">
        <div className="qa-kpi-card">
          <div className="qa-kpi-icon qa-kpi-icon--lime">
            <MessageSquareText className="w-4 h-4" />
          </div>
          <div>
            <div className="qa-kpi-value">{stats.total}</div>
            <div className="qa-kpi-label">Logged Q&As</div>
          </div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-icon qa-kpi-icon--teal">
            <User className="w-4 h-4" />
          </div>
          <div>
            <div className="qa-kpi-value">{stats.studentCount}</div>
            <div className="qa-kpi-label">Student Queries</div>
          </div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-icon qa-kpi-icon--violet">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <div className="qa-kpi-value">{stats.avgTokens ? `${stats.avgTokens}` : "—"}</div>
            <div className="qa-kpi-label">Avg Tokens / Query</div>
          </div>
        </div>

        <div className="qa-kpi-card">
          <div className="qa-kpi-icon qa-kpi-icon--green">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <div className="qa-kpi-value">{stats.groundedPct}%</div>
            <div className="qa-kpi-label">Live DB Grounded</div>
          </div>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="qa-toolbar">
        <div className="qa-search-wrap">
          <Search className="w-3.5 h-3.5 qa-search-icon" />
          <input
            type="text"
            className="qa-search-input"
            placeholder="Search by student name, ID, question, or answer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="qa-filter-pills">
          {ROLE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`qa-filter-pill ${roleFilter === f.id ? "qa-filter-pill--active" : ""}`}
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
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className="qa-icon-btn"
            onClick={loadLogs}
            disabled={loading}
            title="Refresh logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Admin-Only Notice Banner */}
      <div className="qa-privacy-banner">
        <ShieldCheck className="w-3.5 h-3.5 text-[#e4f222] shrink-0" />
        <span>
          <strong>Admin-Only Vault:</strong> Protected by Supabase Row-Level Security (<code>is_admin()</code>). Students and editors cannot view these logs.
        </span>
      </div>

      {/* Feed Content */}
      <div className="qa-feed">
        {loading && (
          <div className="qa-state-box">
            <RefreshCw className="w-5 h-5 animate-spin text-[#e4f222]" />
            <span>Loading student Q&A logs…</span>
          </div>
        )}

        {!loading && error && (
          <div className="qa-error-box">
            <AlertTriangle className="w-5 h-5 text-[#eb5757] shrink-0" />
            <div>
              <div className="qa-error-title">
                {isMissingTable ? "Database Table Not Initialized Yet" : "Could not load Q&A logs"}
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
            <Sparkles className="w-6 h-6 text-[#8a8f98]" />
            <div className="qa-empty-title">No Q&A records found</div>
            <p className="qa-empty-sub">
              {search
                ? "Try clearing your search filter or switching the role tab."
                : "Student questions and AI answers will automatically appear here as soon as users ask ADSS Portal Intelligence."}
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          filteredLogs.map((log) => {
            const isExpanded = expandedIds.has(log.id);
            const displayName = log.user_name || (log.user_role === "guest" ? "Guest Visitor" : "Unknown User");
            const initial = displayName.charAt(0).toUpperCase();

            return (
              <div key={log.id} className="qa-card">
                <div className="qa-card-header" onClick={() => toggleExpand(log.id)}>
                  <div className="qa-card-user">
                    <div className={`qa-avatar qa-avatar--${log.user_role}`}>{initial}</div>
                    <div className="min-w-0">
                      <div className="qa-user-line">
                        <span className="qa-user-name">{displayName}</span>
                        {log.st_id && <span className="qa-stid-badge">{log.st_id}</span>}
                        <span className={`qa-role-badge qa-role-badge--${log.user_role}`}>
                          {log.user_role.toUpperCase()}
                        </span>
                      </div>
                      <div className="qa-meta-line">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeTime(log.created_at)}
                        </span>
                        <span>·</span>
                        <span>{new Date(log.created_at).toLocaleString()}</span>
                        {log.total_tokens ? (
                          <>
                            <span>·</span>
                            <span className="qa-token-chip">{log.total_tokens} tok</span>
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
                    >
                      {copiedId === log.id ? (
                        <Check className="w-3.5 h-3.5 text-[#27a644]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="qa-mini-btn qa-mini-btn--danger"
                      onClick={() => handleDelete(log.id)}
                      disabled={deletingId === log.id}
                      title="Delete log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      className="qa-mini-btn"
                      onClick={() => toggleExpand(log.id)}
                      aria-label={isExpanded ? "Collapse" : "Expand"}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Question */}
                <div className="qa-question-block" onClick={() => toggleExpand(log.id)}>
                  <span className="qa-q-tag">Q</span>
                  <span className="qa-q-text">{log.question}</span>
                </div>

                {/* Answer (Expanded) */}
                {isExpanded && (
                  <div className="qa-answer-block">
                    <div className="qa-answer-top">
                      <span className="qa-a-tag">AI ANSWER</span>
                      {Array.isArray(log.tools_used) && log.tools_used.length > 0 && (
                        <div className="qa-tools-row">
                          {log.tools_used.map((t) => (
                            <span key={t} className="qa-tool-pill">
                              {formatToolLabel(t)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="qa-answer-body">{renderMdText(log.answer)}</div>
                  </div>
                )}
              </div>
            );
          })}
      </div>

      <style>{`
        .qa-logs-root {
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          padding: 18px 20px;
          gap: 14px;
          background: #08090a;
          color: #d0d6e0;
          overflow: hidden;
        }

        .qa-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 10px;
          flex-shrink: 0;
        }

        .qa-kpi-card {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          border-radius: 10px;
          background: linear-gradient(145deg, #111316 0%, #0d0e11 100%);
          border: 1px solid #23252a;
        }

        .qa-kpi-icon {
          width: 34px;
          height: 34px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .qa-kpi-icon--lime { background: rgba(228, 242, 34, 0.12); color: #e4f222; }
        .qa-kpi-icon--teal { background: rgba(2, 184, 204, 0.12); color: #02b8cc; }
        .qa-kpi-icon--violet { background: rgba(99, 102, 241, 0.14); color: #818cf8; }
        .qa-kpi-icon--green { background: rgba(39, 166, 68, 0.14); color: #27a644; }

        .qa-kpi-value {
          font-size: 18px;
          font-weight: 600;
          color: #ffffff;
          line-height: 1.1;
          font-variant-numeric: tabular-nums;
        }

        .qa-kpi-label {
          font-size: 11px;
          color: #8a8f98;
          margin-top: 2px;
        }

        .qa-toolbar {
          display: flex;
          align-items: center;
          gap: 10px;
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
          left: 11px;
          top: 50%;
          transform: translateY(-50%);
          color: #62666d;
        }

        .qa-search-input {
          width: 100%;
          background: #121417;
          border: 1px solid #23252a;
          border-radius: 8px;
          padding: 8px 12px 8px 34px;
          color: #ffffff;
          font-size: 13px;
          outline: none;
          transition: border-color 0.15s;
        }

        .qa-search-input:focus {
          border-color: rgba(228, 242, 34, 0.5);
        }

        .qa-filter-pills {
          display: flex;
          align-items: center;
          gap: 4px;
          background: #121417;
          border: 1px solid #23252a;
          border-radius: 8px;
          padding: 3px;
        }

        .qa-filter-pill {
          background: transparent;
          border: none;
          color: #8a8f98;
          font-size: 12px;
          font-weight: 500;
          padding: 5px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .qa-filter-pill:hover {
          color: #ffffff;
        }

        .qa-filter-pill--active {
          background: #e4f222;
          color: #08090a !important;
          font-weight: 600;
        }

        .qa-toolbar-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .qa-icon-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: #121417;
          border: 1px solid #23252a;
          color: #d0d6e0;
          border-radius: 8px;
          padding: 7px 10px;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s;
        }

        .qa-icon-btn:hover:not(:disabled) {
          background: #1a1c20;
          border-color: #383b3f;
          color: #ffffff;
        }

        .qa-icon-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .qa-privacy-banner {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: #9ca3af;
          background: rgba(228, 242, 34, 0.05);
          border: 1px solid rgba(228, 242, 34, 0.16);
          border-radius: 8px;
          padding: 7px 12px;
          flex-shrink: 0;
        }

        .qa-privacy-banner strong { color: #ffffff; }
        .qa-privacy-banner code {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          background: rgba(255, 255, 255, 0.06);
          padding: 1px 4px;
          border-radius: 4px;
        }

        .qa-feed {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-right: 4px;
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
          color: #8a8f98;
        }

        .qa-empty-title {
          font-size: 15px;
          font-weight: 550;
          color: #ffffff;
        }

        .qa-empty-sub {
          font-size: 13px;
          max-width: 400px;
          margin: 0;
        }

        .qa-error-box {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 10px;
          background: rgba(235, 87, 87, 0.08);
          border: 1px solid rgba(235, 87, 87, 0.28);
        }

        .qa-error-title {
          font-size: 14px;
          font-weight: 600;
          color: #fca5a5;
        }

        .qa-error-desc {
          font-size: 12.5px;
          color: #d0d6e0;
          margin: 4px 0 0;
          line-height: 1.5;
        }

        .qa-card {
          background: #101215;
          border: 1px solid #23252a;
          border-radius: 10px;
          overflow: hidden;
          transition: border-color 0.15s;
        }

        .qa-card:hover {
          border-color: #343840;
        }

        .qa-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 11px 14px;
          cursor: pointer;
          border-bottom: 1px solid rgba(255, 255, 255, 0.04);
        }

        .qa-card-user {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .qa-avatar {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 600;
          font-size: 13px;
          flex-shrink: 0;
        }

        .qa-avatar--member { background: rgba(2, 184, 204, 0.15); color: #02b8cc; border: 1px solid rgba(2, 184, 204, 0.3); }
        .qa-avatar--guest { background: rgba(138, 143, 152, 0.15); color: #d0d6e0; border: 1px solid rgba(138, 143, 152, 0.3); }
        .qa-avatar--editor { background: rgba(139, 92, 246, 0.15); color: #a78bfa; border: 1px solid rgba(139, 92, 246, 0.3); }
        .qa-avatar--admin { background: rgba(228, 242, 34, 0.15); color: #e4f222; border: 1px solid rgba(228, 242, 34, 0.3); }

        .qa-user-line {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .qa-user-name {
          font-size: 13.5px;
          font-weight: 600;
          color: #ffffff;
        }

        .qa-stid-badge {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10.5px;
          color: #d0d6e0;
          background: #181a1f;
          border: 1px solid #2a2d35;
          border-radius: 4px;
          padding: 1px 6px;
        }

        .qa-role-badge {
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          font-weight: 600;
          padding: 1px 5px;
          border-radius: 4px;
          letter-spacing: 0.03em;
        }

        .qa-role-badge--member { background: rgba(2, 184, 204, 0.12); color: #22d3ee; }
        .qa-role-badge--guest { background: rgba(148, 163, 184, 0.14); color: #94a3b8; }
        .qa-role-badge--editor { background: rgba(139, 92, 246, 0.14); color: #c4b5fd; }
        .qa-role-badge--admin { background: rgba(228, 242, 34, 0.14); color: #e4f222; }

        .qa-meta-line {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          color: #6b7280;
          margin-top: 2px;
          flex-wrap: wrap;
        }

        .qa-token-chip {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #a5b4fc;
          background: rgba(99, 102, 241, 0.12);
          padding: 0 5px;
          border-radius: 4px;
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
          color: #8a8f98;
          padding: 5px;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s;
        }

        .qa-mini-btn:hover {
          background: #1b1d22;
          color: #ffffff;
        }

        .qa-mini-btn--danger:hover {
          background: rgba(235, 87, 87, 0.15);
          color: #eb5757;
        }

        .qa-question-block {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 11px 14px;
          cursor: pointer;
          background: rgba(255, 255, 255, 0.015);
        }

        .qa-q-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 700;
          color: #08090a;
          background: #e4f222;
          width: 20px;
          height: 20px;
          border-radius: 5px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 1px;
        }

        .qa-q-text {
          font-size: 13.5px;
          font-weight: 500;
          color: #ffffff;
          line-height: 1.45;
        }

        .qa-answer-block {
          padding: 12px 14px 14px;
          border-top: 1px solid #1e2026;
          background: #0b0c0e;
        }

        .qa-answer-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 8px;
        }

        .qa-a-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 600;
          color: #8a8f98;
          letter-spacing: 0.05em;
        }

        .qa-tools-row {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }

        .qa-tool-pill {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #02b8cc;
          background: rgba(2, 184, 204, 0.1);
          border: 1px solid rgba(2, 184, 204, 0.25);
          border-radius: 4px;
          padding: 1px 6px;
        }

        .qa-answer-body {
          font-size: 13.5px;
          line-height: 1.6;
          color: #d0d6e0;
        }

        /* Light Mode Support */
        [data-theme='light'] .qa-logs-root,
        .qa-logs-root[data-theme='light'] {
          background: #f8fafc;
          color: #18181b;
        }

        [data-theme='light'] .qa-kpi-card,
        .qa-logs-root[data-theme='light'] .qa-kpi-card {
          background: #ffffff;
          border-color: #e2e8f0;
        }

        [data-theme='light'] .qa-kpi-value,
        .qa-logs-root[data-theme='light'] .qa-kpi-value,
        [data-theme='light'] .qa-user-name,
        .qa-logs-root[data-theme='light'] .qa-user-name,
        [data-theme='light'] .qa-q-text,
        .qa-logs-root[data-theme='light'] .qa-q-text,
        [data-theme='light'] .qa-empty-title,
        .qa-logs-root[data-theme='light'] .qa-empty-title {
          color: #09090b;
        }

        [data-theme='light'] .qa-search-input,
        .qa-logs-root[data-theme='light'] .qa-search-input,
        [data-theme='light'] .qa-filter-pills,
        .qa-logs-root[data-theme='light'] .qa-filter-pills,
        [data-theme='light'] .qa-icon-btn,
        .qa-logs-root[data-theme='light'] .qa-icon-btn,
        [data-theme='light'] .qa-card,
        .qa-logs-root[data-theme='light'] .qa-card {
          background: #ffffff;
          border-color: #e2e8f0;
          color: #18181b;
        }

        [data-theme='light'] .qa-filter-pill--active,
        .qa-logs-root[data-theme='light'] .qa-filter-pill--active {
          background: #09090b;
          color: #ffffff !important;
        }

        [data-theme='light'] .qa-privacy-banner,
        .qa-logs-root[data-theme='light'] .qa-privacy-banner {
          background: #fefce8;
          border-color: #fde047;
          color: #713f12;
        }

        [data-theme='light'] .qa-privacy-banner strong,
        .qa-logs-root[data-theme='light'] .qa-privacy-banner strong {
          color: #422006;
        }

        [data-theme='light'] .qa-stid-badge,
        .qa-logs-root[data-theme='light'] .qa-stid-badge {
          background: #f1f5f9;
          border-color: #e2e8f0;
          color: #334155;
        }

        [data-theme='light'] .qa-question-block,
        .qa-logs-root[data-theme='light'] .qa-question-block {
          background: #fafafa;
        }

        [data-theme='light'] .qa-answer-block,
        .qa-logs-root[data-theme='light'] .qa-answer-block {
          background: #ffffff;
          border-top-color: #e2e8f0;
        }

        [data-theme='light'] .qa-answer-body,
        .qa-logs-root[data-theme='light'] .qa-answer-body {
          color: #1e293b;
        }

        [data-theme='light'] .qa-q-tag,
        .qa-logs-root[data-theme='light'] .qa-q-tag {
          background: #09090b;
          color: #ffffff;
        }

        @media (max-width: 768px) {
          .qa-kpi-grid {
            grid-template-columns: repeat(2, 1fr);
          }
          .qa-logs-root {
            padding: 12px;
          }
        }
      `}</style>
    </div>
  );
}
