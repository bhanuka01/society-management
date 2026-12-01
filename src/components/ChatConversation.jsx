import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Copy,
  Check,
  Download,
  Terminal,
  FileSpreadsheet,
  ArrowUpRight,
  Calendar,
  QrCode,
  FileText,
  Users,
  FolderArchive,
  Briefcase,
  RotateCcw,
  AlertCircle,
} from "lucide-react";
import AdssAiIcon from "./AdssAiIcon";

/* ─────────────────────────────────────────────────────────────────────────────
   Human-Readable Labels for Grounded DB Tools
───────────────────────────────────────────────────────────────────────────── */
const TOOL_LABELS = {
  get_member_info: "Members DB",
  get_attendance_summary: "Attendance DB",
  get_member_events: "My Attendance DB",
  get_oc_applications: "Committee DB",
  get_my_tasks: "OC Tasks DB",
  export_attendance_csv: "CSV Export",
  get_notices: "Notices DB",
  get_my_letter_requests: "Letters DB",
  get_system_status: "Portal Settings",
  list_upcoming_events: "Events DB",
  search_society_documents: "Documents DB",
};

export function formatToolLabel(name) {
  return TOOL_LABELS[name] || name.replace(/_/g, " ");
}

/* ─────────────────────────────────────────────────────────────────────────────
   Role-Grounded Interactive Suggestion Prompts
───────────────────────────────────────────────────────────────────────────── */
const STAFF_SUGGESTIONS = [
  {
    title: "Upcoming events",
    short: "Open events and OC windows",
    text: "List all upcoming ADSS events and OC application windows",
    icon: Calendar,
  },
  {
    title: "QR check-in",
    short: "Create a time-limited attendance QR",
    text: "How do I generate a time-limited QR code for event attendance?",
    icon: QrCode,
  },
  {
    title: "Bulk CSV import",
    short: "Import members and handle duplicates",
    text: "How do I import society members via CSV and handle duplicates?",
    icon: Users,
  },
  {
    title: "Document access",
    short: "Upload files for officers only",
    text: "How do I upload documents and restrict access to officers only?",
    icon: FolderArchive,
  },
];

const MEMBER_SUGGESTIONS = [
  {
    title: "Upcoming events",
    short: "See open ADSS events right now",
    text: "What upcoming ADSS events are open right now?",
    icon: Calendar,
  },
  {
    title: "My attendance",
    short: "View my events and total count",
    text: "Show my event attendance history and total events attended",
    icon: QrCode,
  },
  {
    title: "Apply for OC",
    short: "How to join an Organizing Committee",
    text: "How do I apply for an Organizing Committee (OC) position?",
    icon: Briefcase,
  },
  {
    title: "Official letters",
    short: "Request a certification letter",
    text: "How do I request an official ADSS certification letter?",
    icon: FileText,
  },
];

/* ─────────────────────────────────────────────────────────────────────────────
   CSV Attendance Download Card
───────────────────────────────────────────────────────────────────────────── */
export function CsvDownloadButton({ filename = "event_attendance.csv", csvData }) {
  const [downloaded, setDownloaded] = useState(false);
  const rowCount = Math.max(0, csvData.split("\n").filter((l) => l.trim()).length - 1);

  const handleDownload = () => {
    const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  return (
    <div className="chat-csv-wrapper">
      <button
        type="button"
        onClick={handleDownload}
        className="chat-csv-btn"
        title="Download CSV"
      >
        <div className="chat-csv-icon-box">
          {downloaded ? (
            <Check size={16} strokeWidth={1.5} className="chat-csv-icon--done" />
          ) : (
            <FileSpreadsheet size={16} strokeWidth={1.5} className="chat-csv-icon" />
          )}
        </div>
        <div className="chat-csv-meta">
          <div className="chat-csv-title">
            {downloaded ? "Attendance CSV downloaded" : "Download attendance CSV"}
          </div>
          <div className="chat-csv-sub">
            {rowCount} {rowCount === 1 ? "record" : "records"} · {filename}
          </div>
        </div>
        <Download size={16} strokeWidth={1.5} className="chat-csv-download-icon" />
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Code Block Component with 1-Click Copy
───────────────────────────────────────────────────────────────────────────── */
function CodeBlock({ code, lang = "code" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="chat-codeblock">
      <div className="chat-codeblock-header">
        <div className="chat-codeblock-label">
          <Terminal size={14} strokeWidth={1.5} />
          <span>{lang || "code"}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="chat-copy-code-btn"
          title="Copy code"
        >
          {copied ? <Check size={14} strokeWidth={1.5} className="chat-positive-icon" /> : <Copy size={14} strokeWidth={1.5} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="chat-codeblock-content">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Inline Markdown Parser (bold, emphasis, inline code, links)
───────────────────────────────────────────────────────────────────────────── */
function renderInline(line, keyPrefix) {
  const tokens = [];
  const rx = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|(https?:\/\/[^\s<]+)/g;
  let lastIndex = 0;
  let m;
  let tIdx = 0;

  while ((m = rx.exec(line)) !== null) {
    if (m.index > lastIndex) {
      tokens.push(<span key={`${keyPrefix}-t-${tIdx++}`}>{line.slice(lastIndex, m.index)}</span>);
    }
    if (m[1] !== undefined && m[2] !== undefined) {
      tokens.push(
        <a
          key={`${keyPrefix}-a-${tIdx++}`}
          href={m[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="chat-md-link"
        >
          {m[1]}
        </a>
      );
    } else if (m[3] !== undefined) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${tIdx++}`} className="chat-md-strong">
          {m[3]}
        </strong>
      );
    } else if (m[4] !== undefined) {
      tokens.push(
        <span key={`${keyPrefix}-i-${tIdx++}`} className="chat-md-em">
          {m[4]}
        </span>
      );
    } else if (m[5] !== undefined) {
      tokens.push(
        <code key={`${keyPrefix}-c-${tIdx++}`} className="chat-inline-code">
          {m[5]}
        </code>
      );
    } else if (m[6] !== undefined) {
      tokens.push(
        <a
          key={`${keyPrefix}-u-${tIdx++}`}
          href={m[6]}
          target="_blank"
          rel="noopener noreferrer"
          className="chat-md-link"
        >
          {m[6]}
        </a>
      );
    }
    lastIndex = m.index + m[0].length;
  }

  if (lastIndex < line.length) {
    tokens.push(<span key={`${keyPrefix}-end-${tIdx++}`}>{line.slice(lastIndex)}</span>);
  }
  return tokens;
}

/* ─────────────────────────────────────────────────────────────────────────────
   Rich Block Markdown Renderer (tables, lists, headings, blockquotes, code, CSV)
───────────────────────────────────────────────────────────────────────────── */
export function renderMdText(text) {
  if (!text) return null;

  const codeBlockRx = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)\n```/g;
  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRx.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    const lang = (match[1] || "").toLowerCase();
    const codeContent = match[2].trim();
    const isCsv =
      lang === "csv" ||
      (codeContent.includes(",") &&
        (codeContent.toLowerCase().includes("st id") ||
          codeContent.toLowerCase().includes("email") ||
          codeContent.toLowerCase().includes("attended")));

    segments.push(
      isCsv
        ? { type: "csv", content: codeContent }
        : { type: "code", lang: lang || "code", content: codeContent }
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", content: text.slice(lastIndex) });
  }

  return (
    <div className="chat-md-root">
      {segments.map((seg, sIdx) => {
        if (seg.type === "csv") {
          return <CsvDownloadButton key={`csv-${sIdx}`} csvData={seg.content} />;
        }
        if (seg.type === "code") {
          return <CodeBlock key={`code-${sIdx}`} code={seg.content} lang={seg.lang} />;
        }

        const lines = seg.content.split("\n");
        const nodes = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            i++;
            continue;
          }

          // Markdown Table detection
          if (
            trimmed.startsWith("|") &&
            i + 1 < lines.length &&
            /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())
          ) {
            const parseRow = (r) =>
              r
                .trim()
                .replace(/^\|/, "")
                .replace(/\|$/, "")
                .split("|")
                .map((c) => c.trim());

            const headers = parseRow(line);
            i += 2;
            const bodyRows = [];
            while (i < lines.length && lines[i].trim().startsWith("|")) {
              bodyRows.push(parseRow(lines[i]));
              i++;
            }

            nodes.push(
              <div key={`tbl-${sIdx}-${i}`} className="chat-md-table-wrap">
                <table className="chat-md-table">
                  <thead>
                    <tr>
                      {headers.map((h, hi) => (
                        <th key={hi}>{renderInline(h, `th-${sIdx}-${i}-${hi}`)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bodyRows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td key={ci}>{renderInline(cell, `td-${sIdx}-${i}-${ri}-${ci}`)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          // Heading (### or ##)
          const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
          if (headingMatch) {
            nodes.push(
              <div key={`h-${sIdx}-${i}`} className="chat-md-heading">
                {renderInline(headingMatch[1], `h-${sIdx}-${i}`)}
              </div>
            );
            i++;
            continue;
          }

          // Blockquote
          if (trimmed.startsWith("> ")) {
            const quoteLines = [];
            while (i < lines.length && lines[i].trim().startsWith("> ")) {
              quoteLines.push(lines[i].trim().slice(2));
              i++;
            }
            nodes.push(
              <blockquote key={`bq-${sIdx}-${i}`} className="chat-md-quote">
                {quoteLines.map((ql, qi) => (
                  <div key={qi}>{renderInline(ql, `bq-${sIdx}-${i}-${qi}`)}</div>
                ))}
              </blockquote>
            );
            continue;
          }

          // Unordered list (- or *)
          if (/^[-*•]\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
              items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
              i++;
            }
            nodes.push(
              <ul key={`ul-${sIdx}-${i}`} className="chat-md-ul">
                {items.map((item, li) => (
                  <li key={li}>{renderInline(item, `ul-${sIdx}-${i}-${li}`)}</li>
                ))}
              </ul>
            );
            continue;
          }

          // Ordered list (1. 2. ...)
          if (/^\d+\.\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
              items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
              i++;
            }
            nodes.push(
              <ol key={`ol-${sIdx}-${i}`} className="chat-md-ol">
                {items.map((item, li) => (
                  <li key={li}>{renderInline(item, `ol-${sIdx}-${i}-${li}`)}</li>
                ))}
              </ol>
            );
            continue;
          }

          // Paragraph
          nodes.push(
            <p key={`p-${sIdx}-${i}`} className="chat-md-p">
              {renderInline(trimmed, `p-${sIdx}-${i}`)}
            </p>
          );
          i++;
        }

        return <React.Fragment key={`seg-${sIdx}`}>{nodes}</React.Fragment>;
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   ChatConversation Component
───────────────────────────────────────────────────────────────────────────── */
export default function ChatConversation({
  messages = [],
  loading = false,
  input = "",
  onInputChange,
  onSendMessage,
  role = "guest",
  compact = false,
  inputRef,
  className = "",
  theme,
}) {
  const bottomRef = useRef(null);
  const localTextareaRef = useRef(null);
  const activeInputRef = inputRef || localTextareaRef;

  const [copiedId, setCopiedId] = useState(null);
  const [cooldown, setCooldown] = useState(false);

  const isStaff = role === "admin" || role === "editor";
  const suggestions = isStaff ? STAFF_SUGGESTIONS : MEMBER_SUGGESTIONS;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Auto-resize textarea height
  useEffect(() => {
    const el = activeInputRef.current;
    if (!el || el.tagName !== "TEXTAREA") return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 96 : 128)}px`;
  }, [input, compact, activeInputRef]);

  const handleSend = (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading || cooldown) return;

    onSendMessage(trimmed, role);
    setCooldown(true);
    setTimeout(() => setCooldown(false), 1200);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(input);
    }
  };

  const handleCopyMessage = async (msgId, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleRegenerate = (msgIndex) => {
    if (loading || cooldown) return;
    for (let j = msgIndex - 1; j >= 0; j--) {
      if (messages[j]?.role === "user") {
        handleSend(messages[j].text);
        break;
      }
    }
  };

  const isBtnDisabled = loading || cooldown || !input.trim();

  return (
    <div
      className={`chat-conversation ${compact ? "chat-conv--compact" : "chat-conv--full"} ${className}`}
      data-theme={theme}
    >
      {/* Scrollable Message Feed */}
      <div className="chat-conv-messages" role="log" aria-live="polite" aria-label="Conversation history">
        {messages.length === 0 && !loading && (
          <div className="chat-conv-empty">
            <div className="chat-empty-header">
              {!compact && (
                <div className="chat-conv-empty-icon-wrap" aria-hidden="true">
                  <AdssAiIcon size={20} variant="brand" />
                </div>
              )}
              <div className="chat-empty-copy">
                <h2 className="chat-conv-empty-title">
                  {compact ? "Ask ADSS Intelligence" : "Society records and portal help"}
                </h2>
                <p className="chat-conv-empty-sub">
                  {compact
                    ? "Events, attendance, committee, and portal help"
                    : isStaff
                    ? "Look up members, attendance, OC applications, or export CSVs"
                    : "Check events, your attendance, OC applications, or letters"}
                </p>
              </div>
            </div>

            {/* Prompt Suggestions */}
            <div className="chat-conv-chips">
              {suggestions.map((s, idx) => {
                const IconComp = s.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    className="chat-conv-chip"
                    onClick={() => handleSend(s.text)}
                    disabled={loading || cooldown}
                  >
                    <div className="chat-chip-icon" aria-hidden="true">
                      <IconComp size={16} strokeWidth={1.5} />
                    </div>
                    <div className="chat-chip-body">
                      <div className="chat-chip-title">{s.title}</div>
                      <div className="chat-conv-chip-text">{s.short}</div>
                    </div>
                    <ArrowUpRight size={16} strokeWidth={1.5} className="chat-conv-chip-arrow" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Message Log */}
        {messages.map((msg, i) => {
          const isUser = msg.role === "user";
          const msgKey = msg.id || `msg-${i}`;
          const toolsUsed = msg.meta?.toolsUsed || [];
          const totalTokens = msg.meta?.tokens?.total;

          return (
            <div
              key={msgKey}
              className={`chat-conv-msg-row ${isUser ? "chat-conv-msg-row--user" : "chat-conv-msg-row--assistant"}`}
            >
              {!isUser && (
                <div className="chat-conv-avatar-wrap" title="ADSS Portal Intelligence" aria-hidden="true">
                  <AdssAiIcon size={16} variant="brand" />
                </div>
              )}

              <div className="chat-conv-msg-body">
                <div
                  className={`chat-conv-bubble ${
                    isUser
                      ? "chat-conv-bubble--user"
                      : msg.isError
                      ? "chat-conv-bubble--error"
                      : "chat-conv-bubble--assistant"
                  }`}
                >
                  {isUser ? (
                    <span className="whitespace-pre-wrap">{msg.text}</span>
                  ) : msg.isError ? (
                    <div className="chat-error-inline">
                      <AlertCircle size={16} strokeWidth={1.5} className="chat-error-icon" />
                      <span>{msg.text}</span>
                    </div>
                  ) : (
                    renderMdText(msg.text)
                  )}
                </div>

                {/* Signature Grounded Source-Citation Ledger Bar */}
                {!isUser && (
                  <div className="chat-conv-msg-meta">
                    <div className="chat-meta-ledger">
                      <span className="chat-conv-msg-time">{msg.timestamp || "Just now"}</span>

                      {toolsUsed.length > 0 && (
                        <>
                          <span className="chat-meta-sep" aria-hidden="true">·</span>
                          <div className="chat-meta-sources">
                            {toolsUsed.map((tool) => (
                              <span key={tool} className="chat-source-tag">
                                {formatToolLabel(tool)}
                              </span>
                            ))}
                          </div>
                        </>
                      )}

                      {totalTokens > 0 && (
                        <>
                          <span className="chat-meta-sep" aria-hidden="true">·</span>
                          <span className="chat-meta-tokens" title="Total tokens used for this response">
                            {totalTokens.toLocaleString()} tok
                          </span>
                        </>
                      )}
                    </div>

                    <div className="chat-meta-actions">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msgKey, msg.text)}
                        className="chat-conv-copy-action"
                        title="Copy response"
                      >
                        {copiedId === msgKey ? (
                          <>
                            <Check size={14} strokeWidth={1.5} className="chat-positive-icon" />
                            <span className="chat-positive-text">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} strokeWidth={1.5} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRegenerate(i)}
                        className="chat-conv-copy-action"
                        disabled={loading || cooldown}
                        title="Ask again"
                      >
                        <RotateCcw size={14} strokeWidth={1.5} />
                        <span>Retry</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Quiet Loading State */}
        {loading && (
          <div className="chat-conv-msg-row chat-conv-msg-row--assistant">
            <div className="chat-conv-avatar-wrap" aria-hidden="true">
              <AdssAiIcon size={16} variant="brand" />
            </div>
            <div className="chat-conv-msg-body">
              <div className="chat-conv-bubble chat-conv-bubble--assistant chat-conv-thinking-card">
                <div className="chat-thinking-head">
                  <span className="chat-live-dot" aria-hidden="true" />
                  <span className="chat-thinking-text">Querying society records</span>
                </div>
                <div className="chat-shimmer-lines">
                  <div className="chat-shimmer-bar" style={{ width: "84%" }} />
                  <div className="chat-shimmer-bar" style={{ width: "56%" }} />
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer Input Bar */}
      <form className="chat-conv-input-bar" onSubmit={handleSubmit}>
        <div className="chat-conv-input-wrapper">
          <textarea
            ref={activeInputRef}
            rows={1}
            className="chat-conv-input"
            placeholder={
              cooldown
                ? "Ready in a moment"
                : loading
                ? "Querying society records"
                : "Ask about events, attendance, or records"
            }
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading || cooldown}
            aria-label="Message ADSS Portal Intelligence"
          />
          <div className="chat-composer-right">
            {!compact && <kbd className="chat-enter-hint">Enter</kbd>}
            <button
              type="submit"
              className="chat-conv-send-btn"
              disabled={isBtnDisabled}
              aria-label="Send message"
              title="Send message"
            >
              <Send size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </form>

      <style>{`
        .chat-conversation {
          --cc-bg: #141415;
          --cc-surface: #19191b;
          --cc-raised: #232325;
          --cc-deep: #0f0f10;
          --cc-border: rgba(237, 237, 237, 0.1);
          --cc-border-strong: rgba(237, 237, 237, 0.16);
          --cc-text: #f2f2f4;
          --cc-text-secondary: #b4b4ba;
          --cc-text-muted: #8e8e95;
          --cc-accent: #5b8def;
          --cc-accent-soft: rgba(91, 141, 239, 0.14);
          --cc-positive: #4cc38a;
          --cc-negative: #e5484d;
          --cc-negative-soft: rgba(229, 72, 77, 0.1);
          --cc-btn-bg: #ededed;
          --cc-btn-fg: #0f0f10;
          --cc-btn-hover: #ffffff;
          --cc-user-bg: #232325;
          --cc-user-fg: #f2f2f4;
          --cc-ease: cubic-bezier(0.22, 1, 0.36, 1);

          display: flex;
          flex-direction: column;
          height: 100%;
          width: 100%;
          min-height: 0;
          background: var(--cc-bg);
          color: var(--cc-text);
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
          position: relative;
          overflow: hidden;
        }

        .chat-conv-messages {
          flex: 1;
          overflow-y: auto;
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          scroll-behavior: smooth;
        }

        .chat-conv--full .chat-conv-messages {
          padding: 20px 24px;
          gap: 20px;
          max-width: 960px;
          width: 100%;
          margin: 0 auto;
        }

        /* ─── Empty State ─── */
        .chat-conv-empty {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin: auto 0;
          padding: 4px 0;
        }

        .chat-conv--full .chat-conv-empty {
          max-width: 720px;
          width: 100%;
          margin: auto;
          gap: 20px;
          padding: 12px 0;
        }

        .chat-empty-header {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .chat-empty-copy {
          min-width: 0;
        }

        .chat-conv-empty-icon-wrap {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          color: var(--cc-text);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .chat-conv-empty-title {
          font-size: 16px;
          font-weight: 500;
          color: var(--cc-text);
          letter-spacing: 0;
          margin: 0;
          line-height: 1.3;
        }

        .chat-conv--full .chat-conv-empty-title {
          font-size: 22px;
        }

        .chat-conv-empty-sub {
          font-size: 13px;
          font-weight: 400;
          color: var(--cc-text-secondary);
          margin: 2px 0 0;
          line-height: 1.45;
        }

        .chat-conv--full .chat-conv-empty-sub {
          font-size: 14px;
          margin-top: 4px;
        }

        /* Suggestion Grid */
        .chat-conv-chips {
          display: flex;
          flex-direction: column;
          gap: 8px;
          width: 100%;
        }

        .chat-conv--full .chat-conv-chips {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
        }

        .chat-conv-chip {
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          border-radius: 12px;
          padding: 12px 16px;
          color: var(--cc-text);
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          text-align: left;
          transition: background-color 150ms var(--cc-ease), border-color 150ms var(--cc-ease), transform 120ms var(--cc-ease);
        }

        .chat-conv--compact .chat-conv-chip {
          padding: 10px 12px;
          border-radius: 10px;
          gap: 10px;
        }

        .chat-conv-chip:hover:not(:disabled) {
          background: var(--cc-raised);
          border-color: var(--cc-border-strong);
        }

        .chat-conv-chip:active:not(:disabled) {
          transform: scale(0.99);
        }

        .chat-conv-chip:focus-visible {
          outline: 2px solid var(--cc-accent);
          outline-offset: 2px;
        }

        .chat-conv-chip:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .chat-chip-icon {
          width: 20px;
          height: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--cc-text-secondary);
          flex-shrink: 0;
        }

        .chat-chip-body {
          min-width: 0;
          flex: 1;
        }

        .chat-chip-title {
          font-size: 14px;
          font-weight: 500;
          color: var(--cc-text);
          line-height: 1.3;
        }

        .chat-conv--compact .chat-chip-title {
          font-size: 13px;
        }

        .chat-conv-chip-text {
          font-size: 13px;
          color: var(--cc-text-secondary);
          line-height: 1.4;
          margin-top: 2px;
        }

        .chat-conv--compact .chat-conv-chip-text {
          font-size: 12px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .chat-conv-chip-arrow {
          color: var(--cc-text-muted);
          flex-shrink: 0;
          transition: color 150ms var(--cc-ease);
        }

        .chat-conv-chip:hover:not(:disabled) .chat-conv-chip-arrow {
          color: var(--cc-text);
        }

        /* ─── Message Rows ─── */
        .chat-conv-msg-row {
          display: flex;
          gap: 12px;
          max-width: 92%;
          animation: chat-fadein 240ms var(--cc-ease);
        }

        .chat-conv--full .chat-conv-msg-row {
          max-width: 82%;
        }

        @keyframes chat-fadein {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .chat-conv-msg-row--user {
          align-self: flex-end;
          flex-direction: row-reverse;
        }

        .chat-conv-msg-row--assistant {
          align-self: flex-start;
        }

        .chat-conv-avatar-wrap {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          color: var(--cc-text);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 2px;
        }

        .chat-conv-msg-body {
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-width: 0;
        }

        .chat-conv-bubble {
          padding: 12px 16px;
          font-size: 14px;
          line-height: 1.6;
          word-break: break-word;
          border-radius: 12px;
        }

        .chat-conv--full .chat-conv-bubble {
          padding: 16px 20px;
        }

        .chat-conv-bubble--user {
          background: var(--cc-user-bg);
          border: 1px solid var(--cc-border);
          color: var(--cc-user-fg);
          border-bottom-right-radius: 4px;
        }

        .chat-conv-bubble--assistant {
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          border-left: 2px solid var(--cc-accent);
          color: var(--cc-text);
          border-top-left-radius: 4px;
        }

        .chat-conv-bubble--error {
          background: var(--cc-negative-soft);
          border: 1px solid var(--cc-negative);
          color: var(--cc-text);
        }

        .chat-error-inline {
          display: flex;
          align-items: flex-start;
          gap: 8px;
        }

        .chat-error-icon {
          color: var(--cc-negative);
          flex-shrink: 0;
          margin-top: 2px;
        }

        /* ─── Rich Markdown Typography ─── */
        .chat-md-root {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .chat-md-p {
          margin: 0;
          color: var(--cc-text);
        }

        .chat-md-heading {
          font-size: 15px;
          font-weight: 500;
          color: var(--cc-text);
          margin-top: 4px;
          letter-spacing: 0;
        }

        .chat-md-ul,
        .chat-md-ol {
          margin: 4px 0;
          padding-left: 20px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .chat-md-ul { list-style-type: disc; }
        .chat-md-ol { list-style-type: decimal; }
        .chat-md-ul li::marker,
        .chat-md-ol li::marker {
          color: var(--cc-text-muted);
        }

        .chat-md-quote {
          margin: 4px 0;
          padding: 8px 12px;
          border-left: 2px solid var(--cc-border-strong);
          background: var(--cc-raised);
          border-radius: 0 8px 8px 0;
          color: var(--cc-text-secondary);
          font-size: 13px;
        }

        .chat-md-link {
          color: var(--cc-accent);
          text-decoration: underline;
          text-underline-offset: 2px;
        }

        .chat-md-link:hover {
          opacity: 0.85;
        }

        .chat-md-table-wrap {
          overflow-x: auto;
          margin: 4px 0;
          border: 1px solid var(--cc-border);
          border-radius: 8px;
        }

        .chat-md-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
          font-variant-numeric: tabular-nums;
        }

        .chat-md-table th {
          text-align: left;
          padding: 8px 12px;
          background: var(--cc-raised);
          color: var(--cc-text);
          font-weight: 500;
          border-bottom: 1px solid var(--cc-border);
        }

        .chat-md-table td {
          padding: 8px 12px;
          border-bottom: 1px solid var(--cc-border);
          color: var(--cc-text-secondary);
        }

        .chat-md-table tr:last-child td {
          border-bottom: none;
        }

        .chat-md-strong {
          font-weight: 500;
          color: var(--cc-text);
        }

        .chat-md-em {
          font-weight: 500;
          color: var(--cc-text);
        }

        .chat-inline-code {
          background: var(--cc-raised);
          border: 1px solid var(--cc-border);
          color: var(--cc-text);
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          padding: 2px 6px;
          border-radius: 4px;
        }

        /* ─── Signature Source-Citation Ledger Bar ─── */
        .chat-conv-msg-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding: 0 2px;
        }

        .chat-meta-ledger {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-variant-numeric: tabular-nums;
          color: var(--cc-text-muted);
        }

        .chat-conv-msg-time {
          color: var(--cc-text-muted);
        }

        .chat-meta-sep {
          color: var(--cc-text-muted);
          opacity: 0.6;
        }

        .chat-meta-sources {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .chat-source-tag {
          color: var(--cc-accent);
          background: var(--cc-accent-soft);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 11px;
        }

        .chat-meta-tokens {
          color: var(--cc-text-muted);
          font-variant-numeric: tabular-nums;
        }

        .chat-meta-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        .chat-conv-copy-action {
          background: transparent;
          border: none;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          height: 28px;
          padding: 0 8px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 400;
          color: var(--cc-text-muted);
          transition: color 150ms var(--cc-ease), background-color 150ms var(--cc-ease);
        }

        .chat-conv-copy-action:hover:not(:disabled) {
          color: var(--cc-text);
          background: var(--cc-raised);
        }

        .chat-conv-copy-action:focus-visible {
          outline: 2px solid var(--cc-accent);
          outline-offset: 2px;
        }

        .chat-conv-copy-action:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .chat-positive-icon,
        .chat-positive-text {
          color: var(--cc-positive);
        }

        /* ─── Loading State ─── */
        .chat-conv-thinking-card {
          min-width: 240px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .chat-thinking-head {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .chat-live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--cc-accent);
          animation: chat-live-fade 1.2s ease-in-out infinite alternate;
        }

        @keyframes chat-live-fade {
          from { opacity: 0.4; }
          to { opacity: 1; }
        }

        .chat-thinking-text {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          color: var(--cc-text-secondary);
        }

        .chat-shimmer-lines {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .chat-shimmer-bar {
          height: 8px;
          border-radius: 4px;
          background: var(--cc-raised);
        }

        /* ─── Code & CSV Blocks ─── */
        .chat-codeblock {
          background: var(--cc-deep);
          border: 1px solid var(--cc-border);
          border-radius: 8px;
          margin: 4px 0;
          overflow: hidden;
        }

        .chat-codeblock-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: var(--cc-surface);
          border-bottom: 1px solid var(--cc-border);
          padding: 8px 12px;
        }

        .chat-codeblock-label {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          color: var(--cc-text-muted);
        }

        .chat-copy-code-btn {
          background: transparent;
          border: none;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 12px;
          color: var(--cc-text-muted);
          cursor: pointer;
          padding: 4px 8px;
          border-radius: 6px;
          transition: color 150ms var(--cc-ease), background-color 150ms var(--cc-ease);
        }

        .chat-copy-code-btn:hover {
          background: var(--cc-raised);
          color: var(--cc-text);
        }

        .chat-codeblock-content {
          padding: 12px;
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          line-height: 1.5;
          color: var(--cc-text);
          overflow-x: auto;
          margin: 0;
        }

        .chat-csv-btn {
          display: flex;
          align-items: center;
          gap: 12px;
          background: var(--cc-raised);
          border: 1px solid var(--cc-border);
          border-radius: 8px;
          padding: 12px;
          color: var(--cc-text);
          cursor: pointer;
          margin: 4px 0;
          width: 100%;
          text-align: left;
          transition: border-color 150ms var(--cc-ease), background-color 150ms var(--cc-ease), transform 120ms var(--cc-ease);
        }

        .chat-csv-btn:hover {
          border-color: var(--cc-border-strong);
        }

        .chat-csv-btn:active {
          transform: scale(0.99);
        }

        .chat-csv-icon-box {
          width: 32px;
          height: 32px;
          border-radius: 6px;
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .chat-csv-icon { color: var(--cc-accent); }
        .chat-csv-icon--done { color: var(--cc-positive); }
        .chat-csv-download-icon { color: var(--cc-text-muted); flex-shrink: 0; }

        .chat-csv-meta {
          min-width: 0;
          flex: 1;
        }

        .chat-csv-title {
          font-size: 13px;
          font-weight: 500;
          color: var(--cc-text);
        }

        .chat-csv-sub {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 12px;
          font-variant-numeric: tabular-nums;
          color: var(--cc-text-muted);
          margin-top: 2px;
        }

        /* ─── Composer Input Bar ─── */
        .chat-conv-input-bar {
          padding: 12px 16px;
          background: var(--cc-surface);
          border-top: 1px solid var(--cc-border);
          flex-shrink: 0;
        }

        .chat-conv--full .chat-conv-input-bar {
          padding: 12px 24px;
        }

        .chat-conv-input-wrapper {
          display: flex;
          align-items: center;
          gap: 8px;
          max-width: 960px;
          margin: 0 auto;
          background: var(--cc-bg);
          border: 1px solid var(--cc-border-strong);
          border-radius: 12px;
          padding: 6px 6px 6px 14px;
          transition: border-color 150ms var(--cc-ease);
        }

        .chat-conv-input-wrapper:focus-within {
          border-color: var(--cc-accent);
        }

        .chat-conversation .chat-conv-input-wrapper textarea.chat-conv-input {
          flex: 1;
          background-color: transparent !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          outline: none !important;
          resize: none !important;
          color: var(--cc-text) !important;
          font-size: 14px !important;
          line-height: 1.45 !important;
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif !important;
          min-width: 0;
          min-height: 24px !important;
          padding: 4px 0 !important;
          margin: 0 !important;
          max-height: 120px;
        }

        .chat-conversation .chat-conv-input-wrapper textarea.chat-conv-input:focus {
          border: none !important;
          box-shadow: none !important;
        }

        .chat-conversation .chat-conv-input-wrapper textarea.chat-conv-input:disabled {
          background-color: transparent !important;
          color: var(--cc-text-muted) !important;
        }

        .chat-conversation .chat-conv-input-wrapper textarea.chat-conv-input::placeholder {
          color: var(--cc-text-muted) !important;
          opacity: 1;
        }

        .chat-composer-right {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .chat-enter-hint {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 11px;
          color: var(--cc-text-muted);
          background: var(--cc-surface);
          border: 1px solid var(--cc-border);
          border-radius: 4px;
          padding: 2px 6px;
        }

        .chat-conv-send-btn {
          background: var(--cc-btn-bg);
          color: var(--cc-btn-fg);
          border: none;
          border-radius: 8px;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 150ms var(--cc-ease), opacity 150ms var(--cc-ease), transform 120ms var(--cc-ease);
        }

        .chat-conv-send-btn:hover:not(:disabled) {
          background: var(--cc-btn-hover);
        }

        .chat-conv-send-btn:active:not(:disabled) {
          transform: scale(0.97);
        }

        .chat-conv-send-btn:focus-visible {
          outline: 2px solid var(--cc-accent);
          outline-offset: 2px;
        }

        .chat-conv-send-btn:disabled {
          background: var(--cc-raised);
          color: var(--cc-text-muted);
          cursor: not-allowed;
        }

        /* ─── Light Mode ─── */
        [data-theme='light'] .chat-conversation,
        .chat-conversation[data-theme='light'] {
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
          --cc-accent-soft: rgba(37, 87, 199, 0.1);
          --cc-positive: #16a34a;
          --cc-negative: #dc2626;
          --cc-negative-soft: rgba(220, 38, 38, 0.06);
          --cc-btn-bg: #171717;
          --cc-btn-fg: #ffffff;
          --cc-btn-hover: #27272a;
          --cc-user-bg: #171717;
          --cc-user-fg: #ffffff;
        }

        @media (max-width: 768px) {
          .chat-conv--full .chat-conv-messages {
            padding: 16px;
          }

          .chat-conv--full .chat-conv-chips {
            grid-template-columns: 1fr;
          }

          .chat-conv--full .chat-conv-input-bar {
            padding: 12px 16px;
          }
        }
      `}</style>
    </div>
  );
}
