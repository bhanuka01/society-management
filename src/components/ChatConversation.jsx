import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Copy,
  Check,
  Download,
  Terminal,
  FileSpreadsheet,
  ArrowUpRight,
  Sparkles,
  Calendar,
  QrCode,
  FileText,
  Users,
  Shield,
  FolderArchive,
  Briefcase,
  RotateCcw,
  Database,
  Zap,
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
   Role-Grounded Interactive Suggestion Cards
───────────────────────────────────────────────────────────────────────────── */
const STAFF_SUGGESTIONS = [
  {
    tag: "EVENTS",
    title: "Upcoming Events",
    text: "List all upcoming ADSS events and OC application windows",
    icon: Calendar,
    accent: "lime",
  },
  {
    tag: "ATTENDANCE",
    title: "QR Check-In Setup",
    text: "How do I generate a time-limited QR code for event attendance?",
    icon: QrCode,
    accent: "teal",
  },
  {
    tag: "IMPORT",
    title: "Bulk CSV Import",
    text: "How do I import society members via CSV and handle duplicates?",
    icon: Users,
    accent: "violet",
  },
  {
    tag: "DOCS",
    title: "Document Visibility",
    text: "How do I upload documents and restrict access to officers only?",
    icon: FolderArchive,
    accent: "green",
  },
];

const MEMBER_SUGGESTIONS = [
  {
    tag: "EVENTS",
    title: "Upcoming Events",
    text: "What upcoming ADSS events are open right now?",
    icon: Calendar,
    accent: "lime",
  },
  {
    tag: "ATTENDANCE",
    title: "My Attendance",
    text: "Show my event attendance history and total events attended",
    icon: QrCode,
    accent: "teal",
  },
  {
    tag: "COMMITTEE",
    title: "Apply for OC",
    text: "How do I apply for an Organizing Committee (OC) position?",
    icon: Briefcase,
    accent: "violet",
  },
  {
    tag: "LETTERS",
    title: "Official Letters",
    text: "How do I request an official ADSS certification letter?",
    icon: FileText,
    accent: "green",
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
        title="Export CSV data"
      >
        <div className="chat-csv-icon-box">
          {downloaded ? (
            <Check className="w-4 h-4 text-[#27a644]" />
          ) : (
            <FileSpreadsheet className="w-4 h-4 chat-csv-icon" />
          )}
        </div>
        <div className="text-left min-w-0 flex-1">
          <div className="font-berkeley-mono text-[12px] font-semibold tracking-tight">
            {downloaded ? "CSV EXPORTED" : "DOWNLOAD ATTENDANCE CSV"}
          </div>
          <div className="text-[11px] opacity-65">
            {rowCount} {rowCount === 1 ? "record" : "records"} ready · {filename}
          </div>
        </div>
        <Download className="w-4 h-4 chat-csv-download-icon shrink-0" />
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Code Block Component with 1-Click Copy
───────────────────────────────────────────────────────────────────────────── */
function CodeBlock({ code, lang = "SNIPPET" }) {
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
        <div className="flex items-center gap-1.5 text-[10.5px] font-berkeley-mono chat-codeblock-label uppercase">
          <Terminal className="w-3 h-3 chat-codeblock-term-icon" />
          <span>{lang || "SNIPPET"}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="chat-copy-code-btn"
          title="Copy code"
        >
          {copied ? <Check className="w-3 h-3 text-[#27a644]" /> : <Copy className="w-3 h-3" />}
          <span className="text-[10px] font-berkeley-mono">{copied ? "COPIED" : "COPY"}</span>
        </button>
      </div>
      <pre className="chat-codeblock-content">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Inline Markdown Parser (bold, italic, inline code, links)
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
        <strong key={`${keyPrefix}-b-${tIdx++}`} className="font-semibold chat-md-strong">
          {m[3]}
        </strong>
      );
    } else if (m[4] !== undefined) {
      tokens.push(
        <em key={`${keyPrefix}-i-${tIdx++}`} className="italic chat-md-em">
          {m[4]}
        </em>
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
        : { type: "code", lang: lang || "snippet", content: codeContent }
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
            i += 2; // skip header + separator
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
  userName = "",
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
  const firstName = userName ? userName.split(" ")[0] : "";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Auto-resize textarea height
  useEffect(() => {
    const el = activeInputRef.current;
    if (!el || el.tagName !== "TEXTAREA") return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 96 : 132)}px`;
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
    // Find the preceding user message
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
      {/* Subtle Ambient Mesh Background */}
      <div className="chat-ambient-bg" aria-hidden="true" />

      {/* Scrollable Message Feed */}
      <div className="chat-conv-messages" role="log" aria-live="polite" aria-label="Conversation History">
        {messages.length === 0 && !loading && (
          <div className="chat-conv-empty">
            {/* Orbiting Emblem */}
            <div className="chat-hero-emblem-shell">
              <div className="chat-hero-orbit" />
              <div className="chat-conv-empty-icon-wrap">
                <AdssAiIcon size={compact ? 32 : 44} animate variant="glow" />
              </div>
            </div>

            <div className="text-center">
              <div className="chat-hero-pills">
                <span className="chat-hero-pill chat-hero-pill--lime">
                  <Database className="w-3 h-3" />
                  Live DB Grounded
                </span>
                <span className="chat-hero-pill chat-hero-pill--teal">
                  <Zap className="w-3 h-3" />
                  Token Optimized
                </span>
                <span className="chat-hero-pill chat-hero-pill--violet">
                  <Shield className="w-3 h-3" />
                  {role.toUpperCase()}
                </span>
              </div>

              <h2 className="chat-conv-empty-title">
                {firstName ? `How can I help, ${firstName}?` : "ADSS Portal Intelligence"}
              </h2>
              <p className="chat-conv-empty-sub">
                {isStaff
                  ? "Query live society records, verify attendance, check OC applications, or get instant step-by-step admin guidance."
                  : "Ask about upcoming events, your attendance history, OC applications, official letters, or how to use the portal."}
              </p>
            </div>

            {/* Interactive Capability Cards */}
            <div className="chat-conv-chips">
              {suggestions.map((s, idx) => {
                const IconComp = s.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`chat-conv-chip chat-conv-chip--${s.accent}`}
                    onClick={() => handleSend(s.text)}
                    disabled={loading || cooldown}
                  >
                    <div className={`chat-chip-icon chat-chip-icon--${s.accent}`}>
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="chat-chip-head">
                        <span className="chat-chip-title">{s.title}</span>
                        <span className="chat-conv-chip-tag">{s.tag}</span>
                      </div>
                      <div className="chat-conv-chip-text">{s.text}</div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 chat-conv-chip-arrow shrink-0" />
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
                <div className="chat-conv-avatar-wrap" title="ADSS Portal Intelligence">
                  <AdssAiIcon size={17} variant="glow" />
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
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-[#eb5757] shrink-0 mt-0.5" />
                      <span>{msg.text}</span>
                    </div>
                  ) : (
                    renderMdText(msg.text)
                  )}
                </div>

                {/* Assistant Action & Grounding Bar */}
                {!isUser && (
                  <div className="chat-conv-msg-meta">
                    <span className="chat-conv-msg-time">{msg.timestamp || "ADSS INTEL"}</span>

                    {toolsUsed.length > 0 && (
                      <div className="chat-meta-sources">
                        {toolsUsed.map((tool) => (
                          <span key={tool} className="chat-source-pill">
                            <Database className="w-2.5 h-2.5" />
                            {formatToolLabel(tool)}
                          </span>
                        ))}
                      </div>
                    )}

                    {totalTokens > 0 && (
                      <span className="chat-meta-tokens" title="Total tokens used for this response">
                        {totalTokens} tok
                      </span>
                    )}

                    <div className="chat-meta-actions">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msgKey, msg.text)}
                        className="chat-conv-copy-action"
                        title="Copy response"
                      >
                        {copiedId === msgKey ? (
                          <>
                            <Check className="w-3 h-3 text-[#27a644]" />
                            <span className="text-[#27a644]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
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
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Upgraded Animated Thinking Indicator */}
        {loading && (
          <div className="chat-conv-msg-row chat-conv-msg-row--assistant">
            <div className="chat-conv-avatar-wrap">
              <AdssAiIcon size={17} animate variant="glow" />
            </div>
            <div className="chat-conv-msg-body">
              <div className="chat-conv-bubble chat-conv-bubble--assistant chat-conv-thinking-card">
                <div className="chat-thinking-head">
                  <div className="chat-pulse-node" />
                  <span className="font-berkeley-mono text-[11px] chat-thinking-text tracking-wider uppercase">
                    Querying ADSS Intelligence…
                  </span>
                </div>
                <div className="chat-shimmer-lines">
                  <div className="chat-shimmer-bar" style={{ width: "86%" }} />
                  <div className="chat-shimmer-bar" style={{ width: "62%" }} />
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Elevated Multi-Line Command Composer */}
      <form className="chat-conv-input-bar" onSubmit={handleSubmit}>
        <div className="chat-conv-input-wrapper">
          <textarea
            ref={activeInputRef}
            rows={1}
            className="chat-conv-input"
            placeholder={
              cooldown
                ? "Ready in a moment…"
                : loading
                ? "ADSS Intelligence is thinking…"
                : "Ask about events, your attendance, OC, letters, or portal help…"
            }
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading || cooldown}
            aria-label="Message to ADSS AI Assistant"
          />
          <div className="chat-composer-right">
            {!compact && <span className="chat-enter-hint">Enter ↵</span>}
            <button
              type="submit"
              className="chat-conv-send-btn"
              disabled={isBtnDisabled}
              aria-label="Send query"
              title="Send message (Enter)"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </form>

      <style>{`
        .chat-conversation {
          display: flex;
          flex-direction: column;
          height: 100%;
          width: 100%;
          min-height: 0;
          background: #090a0c;
          color: #d0d6e0;
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
          position: relative;
          overflow: hidden;
        }

        .chat-ambient-bg {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background:
            radial-gradient(600px circle at 15% 10%, rgba(228, 242, 34, 0.045), transparent 55%),
            radial-gradient(520px circle at 85% 18%, rgba(99, 102, 241, 0.06), transparent 55%),
            radial-gradient(500px circle at 50% 95%, rgba(2, 184, 204, 0.045), transparent 60%);
          z-index: 0;
        }

        .chat-conv-messages {
          position: relative;
          z-index: 1;
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          scroll-behavior: smooth;
        }

        .chat-conv--full .chat-conv-messages {
          padding: 28px 36px;
          gap: 22px;
        }

        /* ─── Hero Empty State ─── */
        .chat-conv-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
          margin: auto 0;
          padding: 16px 6px;
        }

        .chat-conv--full .chat-conv-empty {
          max-width: 760px;
          margin: auto;
          padding: 28px 12px;
        }

        .chat-hero-emblem-shell {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 8px;
        }

        .chat-hero-orbit {
          position: absolute;
          inset: 0;
          border-radius: 22px;
          border: 1px dashed rgba(228, 242, 34, 0.25);
          animation: chat-orbit-pulse 4s ease-in-out infinite;
        }

        @keyframes chat-orbit-pulse {
          0%, 100% { transform: scale(1); opacity: 0.45; }
          50% { transform: scale(1.07); opacity: 0.9; }
        }

        .chat-conv-empty-icon-wrap {
          width: 60px;
          height: 60px;
          border-radius: 16px;
          background: radial-gradient(circle at 30% 25%, #1d2028 0%, #0d0e11 100%);
          border: 1px solid rgba(228, 242, 34, 0.3);
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5), 0 0 28px rgba(228, 242, 34, 0.08);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .chat-conv--full .chat-conv-empty-icon-wrap {
          width: 74px;
          height: 74px;
        }

        .chat-hero-pills {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          flex-wrap: wrap;
          margin-bottom: 10px;
        }

        .chat-hero-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: 999px;
          letter-spacing: 0.03em;
        }

        .chat-hero-pill--lime {
          color: #e4f222;
          background: rgba(228, 242, 34, 0.1);
          border: 1px solid rgba(228, 242, 34, 0.22);
        }

        .chat-hero-pill--teal {
          color: #22d3ee;
          background: rgba(2, 184, 204, 0.1);
          border: 1px solid rgba(2, 184, 204, 0.22);
        }

        .chat-hero-pill--violet {
          color: #a5b4fc;
          background: rgba(99, 102, 241, 0.12);
          border: 1px solid rgba(99, 102, 241, 0.25);
        }

        .chat-conv-empty-title {
          font-size: 19px;
          font-weight: 600;
          color: #ffffff;
          letter-spacing: -0.02em;
          margin: 0;
        }

        .chat-conv--full .chat-conv-empty-title {
          font-size: 26px;
        }

        .chat-conv-empty-sub {
          font-size: 13px;
          color: #8a8f98;
          max-width: 460px;
          margin: 6px auto 0;
          line-height: 1.55;
        }

        .chat-conv--full .chat-conv-empty-sub {
          font-size: 14px;
          max-width: 560px;
        }

        /* Suggestion Cards */
        .chat-conv-chips {
          display: flex;
          flex-direction: column;
          gap: 8px;
          width: 100%;
          margin-top: 8px;
        }

        .chat-conv--full .chat-conv-chips {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
          margin-top: 16px;
        }

        .chat-conv-chip {
          background: linear-gradient(145deg, rgba(20, 22, 26, 0.9) 0%, rgba(14, 15, 18, 0.95) 100%);
          border: 1px solid #23252a;
          border-radius: 12px;
          padding: 12px 14px;
          color: #d0d6e0;
          cursor: pointer;
          display: flex;
          align-items: flex-start;
          gap: 11px;
          text-align: left;
          transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .chat-conv-chip:hover:not(:disabled) {
          background: linear-gradient(145deg, #191c22 0%, #121418 100%);
          border-color: #3a3f4a;
          transform: translateY(-2px);
          box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.5);
        }

        .chat-conv-chip--lime:hover:not(:disabled) { border-color: rgba(228, 242, 34, 0.45); }
        .chat-conv-chip--teal:hover:not(:disabled) { border-color: rgba(2, 184, 204, 0.45); }
        .chat-conv-chip--violet:hover:not(:disabled) { border-color: rgba(99, 102, 241, 0.45); }
        .chat-conv-chip--green:hover:not(:disabled) { border-color: rgba(39, 166, 68, 0.45); }

        .chat-conv-chip:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .chat-chip-icon {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 1px;
        }

        .chat-chip-icon--lime { background: rgba(228, 242, 34, 0.12); color: #e4f222; }
        .chat-chip-icon--teal { background: rgba(2, 184, 204, 0.12); color: #22d3ee; }
        .chat-chip-icon--violet { background: rgba(99, 102, 241, 0.14); color: #a5b4fc; }
        .chat-chip-icon--green { background: rgba(39, 166, 68, 0.14); color: #4ade80; }

        .chat-chip-head {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 3px;
        }

        .chat-chip-title {
          font-size: 13px;
          font-weight: 600;
          color: #ffffff;
        }

        .chat-conv-chip-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          color: #8a8f98;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid #262930;
          padding: 0 5px;
          border-radius: 4px;
        }

        .chat-conv-chip-text {
          font-size: 12px;
          color: #9ca3af;
          line-height: 1.4;
        }

        .chat-conv-chip-arrow {
          color: #62666d;
          margin-top: 2px;
          transition: transform 0.15s, color 0.15s;
        }

        .chat-conv-chip:hover .chat-conv-chip-arrow {
          color: #e4f222;
          transform: translate(2px, -2px);
        }

        /* ─── Message Rows ─── */
        .chat-conv-msg-row {
          display: flex;
          gap: 10px;
          max-width: 92%;
          animation: chat-fadein 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .chat-conv--full .chat-conv-msg-row {
          max-width: 84%;
          gap: 14px;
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
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: linear-gradient(145deg, #1a1c22 0%, #0f1013 100%);
          border: 1px solid rgba(228, 242, 34, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 2px;
        }

        .chat-conv--full .chat-conv-avatar-wrap {
          width: 34px;
          height: 34px;
        }

        .chat-conv-msg-body {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .chat-conv-bubble {
          padding: 11px 15px;
          font-size: 13.5px;
          line-height: 1.6;
          word-break: break-word;
          border-radius: 12px;
        }

        .chat-conv--full .chat-conv-bubble {
          padding: 15px 19px;
          font-size: 14px;
          border-radius: 14px;
        }

        .chat-conv-bubble--user {
          background: linear-gradient(135deg, #22252d 0%, #181a20 100%);
          border: 1px solid #323640;
          color: #ffffff;
          border-bottom-right-radius: 4px;
        }

        .chat-conv-bubble--assistant {
          background: linear-gradient(180deg, #111317 0%, #0e1013 100%);
          border: 1px solid #23262d;
          border-left: 2px solid rgba(228, 242, 34, 0.55);
          color: #d8dee9;
          border-top-left-radius: 4px;
          box-shadow: 0 4px 18px -6px rgba(0, 0, 0, 0.45);
        }

        .chat-conv-bubble--error {
          background: rgba(235, 87, 87, 0.08);
          border: 1px solid rgba(235, 87, 87, 0.3);
          color: #fca5a5;
        }

        /* ─── Rich Markdown Typography ─── */
        .chat-md-root {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .chat-md-p {
          margin: 0;
        }

        .chat-md-heading {
          font-size: 14.5px;
          font-weight: 600;
          color: #ffffff;
          margin-top: 4px;
          letter-spacing: -0.01em;
        }

        .chat-md-ul,
        .chat-md-ol {
          margin: 2px 0;
          padding-left: 20px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .chat-md-ul { list-style-type: disc; }
        .chat-md-ol { list-style-type: decimal; }
        .chat-md-ul li::marker,
        .chat-md-ol li::marker {
          color: #e4f222;
        }

        .chat-md-quote {
          margin: 4px 0;
          padding: 8px 12px;
          border-left: 3px solid #02b8cc;
          background: rgba(2, 184, 204, 0.06);
          border-radius: 0 6px 6px 0;
          color: #cbd5e1;
          font-size: 13px;
        }

        .chat-md-link {
          color: #22d3ee;
          text-decoration: underline;
          text-underline-offset: 2px;
        }

        .chat-md-link:hover {
          color: #e4f222;
        }

        .chat-md-table-wrap {
          overflow-x: auto;
          margin: 4px 0;
          border: 1px solid #23262d;
          border-radius: 8px;
        }

        .chat-md-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
        }

        .chat-md-table th {
          text-align: left;
          padding: 7px 10px;
          background: #17191e;
          color: #ffffff;
          font-weight: 600;
          border-bottom: 1px solid #262930;
        }

        .chat-md-table td {
          padding: 6px 10px;
          border-bottom: 1px solid #1c1e24;
          color: #d0d6e0;
        }

        .chat-md-table tr:last-child td {
          border-bottom: none;
        }

        .chat-md-strong { color: #ffffff; }
        .chat-md-em { color: #cbd5e1; }

        .chat-inline-code {
          background: #181a20;
          border: 1px solid #2a2d36;
          color: #e4f222;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          padding: 1px 5px;
          border-radius: 4px;
        }

        /* ─── Meta & Action Bar ─── */
        .chat-conv-msg-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          padding-left: 2px;
        }

        .chat-conv-msg-time {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #62666d;
        }

        .chat-meta-sources {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }

        .chat-source-pill {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          color: #22d3ee;
          background: rgba(2, 184, 204, 0.08);
          border: 1px solid rgba(2, 184, 204, 0.22);
          padding: 1px 6px;
          border-radius: 4px;
        }

        .chat-meta-tokens {
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          color: #818cf8;
          background: rgba(99, 102, 241, 0.1);
          padding: 1px 5px;
          border-radius: 4px;
        }

        .chat-meta-actions {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          margin-left: auto;
        }

        .chat-conv-copy-action {
          background: none;
          border: none;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          color: #8a8f98;
          padding: 2px 6px;
          border-radius: 5px;
          transition: color 0.15s, background 0.15s;
        }

        .chat-conv-copy-action:hover:not(:disabled) {
          color: #ffffff;
          background: #1a1c22;
        }

        .chat-conv-copy-action:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        /* ─── Thinking Shimmer Card ─── */
        .chat-conv-thinking-card {
          min-width: 220px;
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .chat-thinking-head {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .chat-pulse-node {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #e4f222;
          box-shadow: 0 0 10px rgba(228, 242, 34, 0.7);
          animation: chat-pulse 0.9s infinite alternate ease-in-out;
        }

        @keyframes chat-pulse {
          from { transform: scale(0.8); opacity: 0.55; }
          to { transform: scale(1.2); opacity: 1; }
        }

        .chat-thinking-text { color: #9ca3af; }

        .chat-shimmer-lines {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .chat-shimmer-bar {
          height: 7px;
          border-radius: 99px;
          background: linear-gradient(90deg, #1b1e24 25%, #2a2f3a 50%, #1b1e24 75%);
          background-size: 200% 100%;
          animation: chat-shimmer 1.4s infinite linear;
        }

        @keyframes chat-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        /* ─── Code & CSV Blocks ─── */
        .chat-codeblock {
          background: #08090a;
          border: 1px solid #23252a;
          border-radius: 8px;
          margin: 4px 0;
          overflow: hidden;
        }

        .chat-codeblock-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: #121418;
          border-bottom: 1px solid #23252a;
          padding: 5px 10px;
        }

        .chat-codeblock-label { color: #8a8f98; }
        .chat-codeblock-term-icon { color: #e4f222; }

        .chat-copy-code-btn {
          background: none;
          border: none;
          display: flex;
          align-items: center;
          gap: 4px;
          color: #8a8f98;
          cursor: pointer;
          padding: 2px 6px;
          border-radius: 4px;
        }

        .chat-copy-code-btn:hover {
          background: #1c1e24;
          color: #ffffff;
        }

        .chat-codeblock-content {
          padding: 10px 12px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          line-height: 1.5;
          color: #e5e5e6;
          overflow-x: auto;
          margin: 0;
        }

        .chat-csv-btn {
          display: flex;
          align-items: center;
          gap: 10px;
          background: linear-gradient(135deg, #14171c 0%, #0f1115 100%);
          border: 1px solid rgba(228, 242, 34, 0.25);
          border-radius: 10px;
          padding: 10px 12px;
          color: #ffffff;
          cursor: pointer;
          margin: 4px 0;
          width: 100%;
          transition: all 0.15s;
        }

        .chat-csv-btn:hover {
          background: #181c22;
          border-color: rgba(228, 242, 34, 0.55);
        }

        .chat-csv-icon-box {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: rgba(228, 242, 34, 0.12);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .chat-csv-icon { color: #e4f222; }
        .chat-csv-download-icon { color: #8a8f98; }

        /* ─── Command Composer Input Bar ─── */
        .chat-conv-input-bar {
          position: relative;
          z-index: 2;
          padding: 12px 14px;
          background: rgba(13, 14, 17, 0.92);
          backdrop-filter: blur(12px);
          border-top: 1px solid #23252a;
          flex-shrink: 0;
        }

        .chat-conv--full .chat-conv-input-bar {
          padding: 16px 28px 18px;
        }

        .chat-conv-input-wrapper {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          background: #14161b;
          border: 1px solid #282c34;
          border-radius: 12px;
          padding: 8px 8px 8px 14px;
          transition: border-color 0.18s, box-shadow 0.18s;
        }

        .chat-conv-input-wrapper:focus-within {
          border-color: rgba(228, 242, 34, 0.55);
          box-shadow: 0 0 0 3px rgba(228, 242, 34, 0.08);
        }

        .chat-conv-input {
          flex: 1;
          background: transparent;
          border: none;
          outline: none;
          resize: none;
          color: #ffffff;
          font-size: 13.5px;
          line-height: 1.5;
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
          min-width: 0;
          padding: 3px 0;
          max-height: 132px;
        }

        .chat-conv-input::placeholder { color: #717680; }

        .chat-composer-right {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .chat-enter-hint {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #62666d;
          background: #1c1f26;
          border: 1px solid #2a2e38;
          border-radius: 5px;
          padding: 2px 6px;
        }

        .chat-conv-send-btn {
          background: #e4f222;
          color: #08090a;
          border: none;
          border-radius: 8px;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s;
          box-shadow: 0 2px 10px rgba(228, 242, 34, 0.2);
        }

        .chat-conv-send-btn:hover:not(:disabled) {
          background: #eef941;
          transform: scale(1.05);
        }

        .chat-conv-send-btn:disabled {
          background: #23252a;
          color: #62666d;
          box-shadow: none;
          cursor: not-allowed;
          transform: none;
        }

        /* ─── Light Mode Theme Support ─── */
        [data-theme='light'] .chat-conversation,
        .chat-conversation[data-theme='light'] {
          background: #fcfcfd;
          color: #18181b;
        }

        [data-theme='light'] .chat-ambient-bg,
        .chat-conversation[data-theme='light'] .chat-ambient-bg {
          background:
            radial-gradient(600px circle at 15% 10%, rgba(99, 102, 241, 0.07), transparent 55%),
            radial-gradient(520px circle at 85% 18%, rgba(2, 132, 199, 0.06), transparent 55%),
            radial-gradient(500px circle at 50% 95%, rgba(234, 179, 8, 0.05), transparent 60%);
        }

        [data-theme='light'] .chat-conv-empty-icon-wrap,
        .chat-conversation[data-theme='light'] .chat-conv-empty-icon-wrap {
          background: #0f172a;
          border-color: #1e293b;
        }

        [data-theme='light'] .chat-hero-orbit,
        .chat-conversation[data-theme='light'] .chat-hero-orbit {
          border-color: rgba(99, 102, 241, 0.35);
        }

        [data-theme='light'] .chat-hero-pill--lime,
        .chat-conversation[data-theme='light'] .chat-hero-pill--lime {
          color: #854d0e;
          background: #fef9c3;
          border-color: #fde047;
        }

        [data-theme='light'] .chat-hero-pill--teal,
        .chat-conversation[data-theme='light'] .chat-hero-pill--teal {
          color: #0369a1;
          background: #e0f2fe;
          border-color: #bae6fd;
        }

        [data-theme='light'] .chat-hero-pill--violet,
        .chat-conversation[data-theme='light'] .chat-hero-pill--violet {
          color: #4f46e5;
          background: #eef2ff;
          border-color: #c7d2fe;
        }

        [data-theme='light'] .chat-conv-empty-title,
        .chat-conversation[data-theme='light'] .chat-conv-empty-title,
        [data-theme='light'] .chat-chip-title,
        .chat-conversation[data-theme='light'] .chat-chip-title,
        [data-theme='light'] .chat-md-heading,
        .chat-conversation[data-theme='light'] .chat-md-heading,
        [data-theme='light'] .chat-md-strong,
        .chat-conversation[data-theme='light'] .chat-md-strong {
          color: #09090b;
        }

        [data-theme='light'] .chat-conv-empty-sub,
        .chat-conversation[data-theme='light'] .chat-conv-empty-sub,
        [data-theme='light'] .chat-conv-chip-text,
        .chat-conversation[data-theme='light'] .chat-conv-chip-text {
          color: #52525b;
        }

        [data-theme='light'] .chat-conv-chip,
        .chat-conversation[data-theme='light'] .chat-conv-chip {
          background: #ffffff;
          border-color: #e2e8f0;
          color: #18181b;
          box-shadow: 0 2px 8px -2px rgba(15, 23, 42, 0.05);
        }

        [data-theme='light'] .chat-conv-chip:hover:not(:disabled),
        .chat-conversation[data-theme='light'] .chat-conv-chip:hover:not(:disabled) {
          background: #f8fafc;
          border-color: #cbd5e1;
        }

        [data-theme='light'] .chat-conv-chip-tag,
        .chat-conversation[data-theme='light'] .chat-conv-chip-tag {
          background: #f1f5f9;
          border-color: #e2e8f0;
          color: #475569;
        }

        [data-theme='light'] .chat-conv-avatar-wrap,
        .chat-conversation[data-theme='light'] .chat-conv-avatar-wrap {
          background: #0f172a;
          border-color: #1e293b;
        }

        [data-theme='light'] .chat-conv-bubble--user,
        .chat-conversation[data-theme='light'] .chat-conv-bubble--user {
          background: linear-gradient(135deg, #18181b 0%, #09090b 100%);
          border-color: #09090b;
          color: #ffffff;
        }

        [data-theme='light'] .chat-conv-bubble--assistant,
        .chat-conversation[data-theme='light'] .chat-conv-bubble--assistant {
          background: #ffffff;
          border-color: #e2e8f0;
          border-left: 3px solid #4f46e5;
          color: #1e293b;
          box-shadow: 0 2px 10px -3px rgba(15, 23, 42, 0.06);
        }

        [data-theme='light'] .chat-md-ul li::marker,
        [data-theme='light'] .chat-md-ol li::marker,
        .chat-conversation[data-theme='light'] .chat-md-ul li::marker,
        .chat-conversation[data-theme='light'] .chat-md-ol li::marker {
          color: #4f46e5;
        }

        [data-theme='light'] .chat-md-link,
        .chat-conversation[data-theme='light'] .chat-md-link {
          color: #0284c7;
        }

        [data-theme='light'] .chat-inline-code,
        .chat-conversation[data-theme='light'] .chat-inline-code {
          background: #f1f5f9;
          border-color: #e2e8f0;
          color: #4f46e5;
        }

        [data-theme='light'] .chat-md-table-wrap,
        .chat-conversation[data-theme='light'] .chat-md-table-wrap {
          border-color: #e2e8f0;
        }

        [data-theme='light'] .chat-md-table th,
        .chat-conversation[data-theme='light'] .chat-md-table th {
          background: #f8fafc;
          color: #0f172a;
          border-bottom-color: #e2e8f0;
        }

        [data-theme='light'] .chat-md-table td,
        .chat-conversation[data-theme='light'] .chat-md-table td {
          color: #334155;
          border-bottom-color: #f1f5f9;
        }

        [data-theme='light'] .chat-md-quote,
        .chat-conversation[data-theme='light'] .chat-md-quote {
          background: #f0f9ff;
          border-left-color: #0284c7;
          color: #334155;
        }

        [data-theme='light'] .chat-source-pill,
        .chat-conversation[data-theme='light'] .chat-source-pill {
          color: #0369a1;
          background: #e0f2fe;
          border-color: #bae6fd;
        }

        [data-theme='light'] .chat-meta-tokens,
        .chat-conversation[data-theme='light'] .chat-meta-tokens {
          color: #4f46e5;
          background: #eef2ff;
        }

        [data-theme='light'] .chat-conv-input-bar,
        .chat-conversation[data-theme='light'] .chat-conv-input-bar {
          background: rgba(255, 255, 255, 0.95);
          border-top-color: #e2e8f0;
        }

        [data-theme='light'] .chat-conv-input-wrapper,
        .chat-conversation[data-theme='light'] .chat-conv-input-wrapper {
          background: #f8fafc;
          border-color: #cbd5e1;
        }

        [data-theme='light'] .chat-conv-input-wrapper:focus-within,
        .chat-conversation[data-theme='light'] .chat-conv-input-wrapper:focus-within {
          border-color: #4f46e5;
          box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
          background: #ffffff;
        }

        [data-theme='light'] .chat-conv-input,
        .chat-conversation[data-theme='light'] .chat-conv-input {
          color: #09090b;
        }

        [data-theme='light'] .chat-enter-hint,
        .chat-conversation[data-theme='light'] .chat-enter-hint {
          background: #f1f5f9;
          border-color: #e2e8f0;
          color: #64748b;
        }

        [data-theme='light'] .chat-conv-send-btn,
        .chat-conversation[data-theme='light'] .chat-conv-send-btn {
          background: #09090b;
          color: #ffffff;
          box-shadow: none;
        }

        [data-theme='light'] .chat-conv-send-btn:disabled,
        .chat-conversation[data-theme='light'] .chat-conv-send-btn:disabled {
          background: #e2e8f0;
          color: #94a3b8;
        }

        [data-theme='light'] .chat-shimmer-bar,
        .chat-conversation[data-theme='light'] .chat-shimmer-bar {
          background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
          background-size: 200% 100%;
        }

        @media (max-width: 768px) {
          .chat-conv--full .chat-conv-messages {
            padding: 16px;
          }
          .chat-conv--full .chat-conv-chips {
            grid-template-columns: 1fr;
          }
          .chat-conv--full .chat-conv-input-bar {
            padding: 12px 14px;
          }
        }
      `}</style>
    </div>
  );
}
