import { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from "../supabaseClient";
import {
  Search,
  Send,
  Radio,
  CheckCheck,
  RefreshCw,
  X,
  ArrowLeft,
  ArrowUp,
  MessageSquare,
  AlertCircle,
} from "lucide-react";
import { OFFICIAL_FUNCTIONAL_TEAMS } from "../components/PlacementQuestionnaire";
import {
  normalizeMemberFunction,
  classifyMemberPositionTiers,
} from "../components/NotionMemberFilter";

/* ─────────────────────────────────────────────────────────────────────────────
   Status Configurations & Inline Indicators
───────────────────────────────────────────────────────────────────────────── */
const STATUS_CONFIG = {
  pending: {
    label: "Pending",
    dot: "var(--sb-warning)",
  },
  "in-progress": {
    label: "In progress",
    dot: "var(--sb-accent)",
  },
  done: {
    label: "Resolved",
    dot: "var(--sb-positive)",
  },
};

function StatusIndicator({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[12px] leading-4 text-[var(--msg-text-muted)]">
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: cfg.dot }}
        aria-hidden="true"
      />
      <span>{cfg.label}</span>
    </span>
  );
}

function StatusButtons({ status, onChangeStatus, compact = false }) {
  return (
    <div className="inline-flex items-center gap-1 flex-wrap">
      {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
        const active = status === key;
        return (
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeStatus(key);
            }}
            className={`msg-focus msg-transition inline-flex items-center gap-1.5 border font-sans active:scale-[0.98] ${
              compact
                ? "h-6 px-2 rounded-[4px] text-[12px] leading-4"
                : "h-8 px-3 rounded-[6px] text-[13px] leading-5"
            } ${
              active
                ? "bg-[var(--sb-active)] text-[var(--msg-text)] border-[var(--msg-border-strong)] font-medium"
                : "bg-transparent text-[var(--msg-text-muted)] border-[var(--msg-border)] hover:bg-[var(--msg-raised)] hover:text-[var(--msg-text)]"
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: cfg.dot }}
              aria-hidden="true"
            />
            <span>{cfg.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Position & Function Classification Helpers (Privacy-First: No ST ID / Role)
───────────────────────────────────────────────────────────────────────────── */
const SHORT_FUNCTION_LABELS = {
  "Research and Analysis": "Research",
  "Public Relations": "PR",
  "Personal Development": "Personal Dev",
  "Operations and Academic Management": "Ops & Acad",
  Marketing: "Marketing",
  Finance: "Finance",
};

function getShortFunctionLabel(fn) {
  return SHORT_FUNCTION_LABELS[fn] || fn;
}

function formatLevelLabel(level) {
  const num = Number(level);
  if (!num || Number.isNaN(num)) return "";
  if (num > 4) return "Alumni";
  return `Level ${num}`;
}

function getShortPositionBadge(rawPosition) {
  const pos = (rawPosition || "").trim();
  if (!pos) return null;
  const lower = pos.toLowerCase();

  if (
    lower === "member" ||
    lower === "general member" ||
    lower === "pending review"
  ) {
    return null;
  }

  if (lower.includes("vice president") || /(?:^|[\s—–-])vp(?=$|[\s—–-])/.test(lower)) {
    return { label: "VP", tone: "vp" };
  }

  if (lower.includes("president")) {
    return { label: "President", tone: "president" };
  }

  if (lower.includes("assistant secretary") || lower.includes("asst. secretary")) {
    return { label: "Asst. Sec", tone: "board" };
  }

  if (lower.includes("secretary")) {
    return { label: "Secretary", tone: "board" };
  }

  if (
    lower.includes("assistant treasurer") ||
    lower.includes("junior treasurer") ||
    lower.includes("asst. treasurer")
  ) {
    return { label: "Asst. Treas", tone: "board" };
  }

  if (lower.includes("treasurer")) {
    return { label: "Treasurer", tone: "board" };
  }

  if (
    lower.includes("manager") ||
    lower.includes("specialist") ||
    lower.includes("analyst") ||
    lower === "economics & finance studies"
  ) {
    return { label: "Manager", tone: "manager" };
  }

  if (lower.includes("committee") || lower === "executive") {
    return { label: "Committee", tone: "committee" };
  }

  if (lower === "editor" || lower === "chief editor") {
    return { label: "Editor", tone: "board" };
  }

  if (lower === "admin") {
    return { label: "Committee", tone: "committee" };
  }

  if (pos.length <= 12) {
    return { label: pos, tone: "committee" };
  }

  return { label: "Committee", tone: "committee" };
}

function PositionTag({ badge }) {
  if (!badge) return null;

  return (
    <span className="inline-flex items-center h-5 px-1.5 rounded-[4px] bg-[var(--msg-raised)] border border-[var(--msg-border)] text-[12px] leading-4 font-normal text-[var(--msg-text-secondary)] shrink-0">
      {badge.label}
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Avatar & Identity Helpers
───────────────────────────────────────────────────────────────────────────── */
const getInitials = (name) => {
  if (!name) return "??";
  const cleanName = name
    .replace(/^🛡️\s*/, "")
    .replace(/\s*\([^)]*\)$/, "")
    .trim();
  const parts = cleanName.split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

function ChannelAvatar({ channel, size = "md" }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [channel?.avatar]);

  const sizeClasses = size === "sm" ? "w-8 h-8 text-[12px]" : "w-9 h-9 text-[12px]";

  if (channel?.isBroadcast) {
    return (
      <div
        className={`${sizeClasses} rounded-full bg-[var(--msg-raised)] text-[var(--sb-warning)] border border-[var(--msg-border)] flex items-center justify-center shrink-0`}
      >
        <Radio size={16} strokeWidth={1.5} />
      </div>
    );
  }

  if (channel?.avatar && !imgFailed) {
    return (
      <div
        className={`${sizeClasses} rounded-full overflow-hidden shrink-0 border border-[var(--msg-border)] bg-[var(--msg-raised)]`}
      >
        <img
          src={channel.avatar}
          alt={channel.name || ""}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const name = channel?.name || "Member";

  return (
    <div
      className={`${sizeClasses} rounded-full font-medium flex items-center justify-center shrink-0 border border-[var(--msg-border)] bg-[var(--msg-raised)] text-[var(--msg-text-secondary)]`}
    >
      {getInitials(name)}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Message Content & Image Renderer
───────────────────────────────────────────────────────────────────────────── */
function renderMessageContent(content) {
  if (!content) return null;

  const urlRegex = /(https?:\/\/[^\s]+?(?:\.(?:png|jpe?g|webp|gif|svg)|supabase\.co\/storage\/[^\s]+)(\?[^\s]*)?)/gi;
  const matches = content.match(urlRegex);

  if (matches && matches.length > 0) {
    const textWithoutUrls = content.replace(urlRegex, "").trim();
    return (
      <div className="space-y-2">
        {textWithoutUrls && <p className="whitespace-pre-wrap break-words">{textWithoutUrls}</p>}
        <div className="flex flex-col gap-2 pt-1">
          {matches.map((url, idx) => (
            <a
              key={idx}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="block max-w-full rounded-[8px] overflow-hidden border border-[var(--msg-border)] bg-[var(--msg-pane)]"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={url}
                alt="Shared attachment"
                className="max-h-72 w-auto max-w-full object-contain"
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </a>
          ))}
        </div>
      </div>
    );
  }

  return <p className="whitespace-pre-wrap break-words">{content}</p>;
}

/* ─────────────────────────────────────────────────────────────────────────────
   Date & Time Formatting Helpers
───────────────────────────────────────────────────────────────────────────── */
const formatSidebarTime = (timestamp) => {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (isYesterday) {
    return "Yesterday";
  }
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  return date.toLocaleDateString([], { month: "numeric", day: "numeric", year: "2-digit" });
};

const formatDateDivider = (timestamp) => {
  if (!timestamp) return "Today";
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "Today";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  if (isToday) return "Today";
  if (isYesterday) return "Yesterday";

  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

/* ─────────────────────────────────────────────────────────────────────────────
   Message Detail & Status Modal (Privacy-First: Never Exposes ST ID)
───────────────────────────────────────────────────────────────────────────── */
function MessagePopup({ msg, session, isAdmin, onClose, onReply, onChangeStatus }) {
  const [replyText, setReplyText] = useState("");
  const isReceiver = msg.receiver_st_id === session.stId;
  const isMine = msg.sender_st_id === session.stId;
  const senderDisplayName =
    msg.sender?.preferred_name || msg.sender?.name || "Society Member";
  const senderLevel = formatLevelLabel(msg.sender?.level);
  const senderBadge = getShortPositionBadge(msg.sender?.st_position);

  const handleSend = () => {
    if (!replyText.trim()) return;
    onReply(replyText.trim());
    setReplyText("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--msg-surface)] border border-[var(--msg-border-strong)] rounded-[12px] p-5 w-full max-w-md space-y-4 font-sans text-[var(--msg-text)]"
        style={{ boxShadow: "var(--msg-shadow-modal)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start gap-3 pb-3 border-b border-[var(--msg-border)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-[15px] leading-5 text-[var(--msg-text)]">
                {isMine ? "You" : senderDisplayName}
              </span>
              {!isMine && <PositionTag badge={senderBadge} />}
              {!isMine && senderLevel && (
                <span className="text-[12px] leading-4 text-[var(--msg-text-muted)]">
                  {senderLevel}
                </span>
              )}
            </div>
            <div className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)] mt-1">
              {new Date(msg.created_at).toLocaleDateString([], {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
              {" · "}
              {new Date(msg.created_at).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message details"
            className="msg-focus msg-transition w-8 h-8 rounded-[6px] flex items-center justify-center text-[var(--msg-text-muted)] hover:text-[var(--msg-text)] hover:bg-[var(--msg-raised)] shrink-0"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Message Content */}
        <div className="p-4 rounded-[8px] text-[14px] leading-[22px] bg-[var(--msg-pane)] border border-[var(--msg-border)] text-[var(--msg-text)]">
          {renderMessageContent(msg.content)}
        </div>

        {/* Status Control */}
        <div className="p-4 rounded-[8px] bg-[var(--msg-pane)] border border-[var(--msg-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[var(--msg-text-secondary)]">
              Status
            </span>
            <StatusIndicator status={msg.status || "pending"} />
          </div>
          {(isReceiver || isAdmin) && (
            <StatusButtons
              status={msg.status || "pending"}
              onChangeStatus={(s) => {
                onChangeStatus(msg.id, s);
                onClose();
              }}
            />
          )}
        </div>

        {/* Reply Composer */}
        <div className="flex gap-2">
          <input
            autoFocus
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
            placeholder="Write a reply"
            className="msg-focus msg-transition flex-1 h-9 bg-[var(--msg-pane)] border border-[var(--msg-border)] focus:border-[var(--msg-border-strong)] rounded-[8px] px-3 text-[14px] text-[var(--msg-text)] placeholder:text-[var(--msg-text-muted)]"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!replyText.trim()}
            className="msg-focus msg-transition h-9 px-4 rounded-[8px] bg-[var(--msg-primary-btn-bg)] hover:bg-[var(--msg-primary-btn-hover)] text-[var(--msg-primary-btn-text)] text-[13px] font-medium disabled:opacity-40 inline-flex items-center gap-2 shrink-0 active:scale-[0.98]"
          >
            <Send size={16} strokeWidth={1.5} />
            <span>Reply</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Sidebar Conversation Row (Shows ONLY Avatar, Name, Level & Short Position)
───────────────────────────────────────────────────────────────────────────── */
function ConversationRow({ ch, isSelected, pending, onSelect }) {
  const metaParts = [];
  if (!ch.isBroadcast && ch.levelLabel) metaParts.push(ch.levelLabel);
  if (ch.lastSnippet) metaParts.push(ch.lastSnippet);
  else if (ch.isBroadcast) metaParts.push("Society announcements");

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`msg-focus msg-transition relative w-full text-left flex items-center gap-3 px-3 py-2 rounded-[8px] border cursor-pointer ${
        isSelected
          ? "bg-[var(--sb-active)] text-[var(--msg-text)] border-[var(--msg-border)]"
          : "bg-transparent border-transparent text-[var(--msg-text-secondary)] hover:bg-[var(--msg-surface)] hover:text-[var(--msg-text)]"
      }`}
    >
      {isSelected && (
        <span
          className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-[var(--sb-accent)]"
          aria-hidden="true"
        />
      )}

      <ChannelAvatar channel={ch} size="md" />

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-[14px] leading-5 truncate ${
                isSelected
                  ? "text-[var(--msg-text)] font-medium"
                  : "text-[var(--msg-text)] font-normal"
              }`}
            >
              {ch.name}
            </span>
            {ch.isBroadcast ? (
              <span className="inline-flex items-center h-5 px-1.5 rounded-[4px] bg-[var(--msg-raised)] border border-[var(--msg-border)] text-[12px] leading-4 text-[var(--msg-text-muted)] shrink-0">
                Public
              </span>
            ) : (
              <PositionTag badge={ch.positionBadge} />
            )}
          </div>

          {ch.lastTime > 0 && (
            <span className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)] whitespace-nowrap shrink-0">
              {formatSidebarTime(ch.lastTime)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 mt-0.5">
          <p className="text-[13px] leading-5 text-[var(--msg-text-muted)] truncate">
            {metaParts.join(" · ")}
          </p>

          {pending > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[12px] leading-4 tabular-nums text-[var(--sb-warning)] shrink-0">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "var(--sb-warning)" }}
                aria-hidden="true"
              />
              {pending}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Main Messages Component
───────────────────────────────────────────────────────────────────────────── */
export default function Messages({ isAdmin, session, theme, role }) {
  const isStaff = Boolean(
    isAdmin ||
      session?.role === "admin" ||
      session?.role === "editor" ||
      role === "admin" ||
      role === "editor"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // Smart society-aligned categories: 'all' | 'my_team' | 'vps' | 'managers' | 'other_teams' | 'broadcast' | 'pending'
  const [activeTab, setActiveTab] = useState("all");
  const [selectedOtherFunction, setSelectedOtherFunction] = useState("all");
  const [myFunction, setMyFunction] = useState("");
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [mobileView, setMobileView] = useState("list"); // 'list' | 'chat'
  const [allChannels, setAllChannels] = useState([]);
  const [popupMsg, setPopupMsg] = useState(null);
  const [pendingCounts, setPendingCounts] = useState({});
  const [hasMoreMsgs, setHasMoreMsgs] = useState(false);
  const [loadingMoreMsgs, setLoadingMoreMsgs] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [msgStatusFilter, setMsgStatusFilter] = useState("all"); // 'all' | 'pending' | 'done'

  const oldestMsgRef = useRef(null);
  const messagesEndRef = useRef(null);
  const msgListRef = useRef(null);
  const fetchChannelsRef = useRef(null);

  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchQuery), 200);
    return () => clearTimeout(h);
  }, [searchQuery]);

  const fetchPendingCounts = async () => {
    if (!session.stId) return;
    const { data } = await supabase
      .from("messages")
      .select("sender_st_id, receiver_st_id, status")
      .eq("receiver_st_id", session.stId)
      .eq("status", "pending");

    if (!data) return;
    const counts = {};
    for (const msg of data) {
      const key = msg.sender_st_id;
      counts[key] = (counts[key] || 0) + 1;
    }
    setPendingCounts(counts);
  };

  const fetchChannels = async () => {
    if (!session.stId) return;
    setLoadingChannels(true);

    // Privacy: NEVER query mobile_number, email, or linkedin_url here
    const [recentRes, membersRes] = await Promise.all([
      supabase
        .from("messages")
        .select("sender_st_id, receiver_st_id, created_at, content")
        .or(`sender_st_id.eq.${session.stId},receiver_st_id.eq.${session.stId}`)
        .order("created_at", { ascending: false }),
      supabase
        .from("members")
        .select("st_id, name, preferred_name, level, st_position, member_function, profile_image_url")
        .order("name", { ascending: true }),
    ]);

    const recentMessages = recentRes.data || [];
    const membersData = membersRes.data || [];

    const meRecord = membersData.find(
      (m) => (m.st_id || "").toLowerCase() === (session.stId || "").toLowerCase()
    );
    const resolvedMyFunction = normalizeMemberFunction(meRecord?.member_function || "");
    setMyFunction(resolvedMyFunction);

    const lastMessageTimeMap = {};
    const lastMessageContentMap = {};
    let broadcastTime = 0;
    let broadcastSnippet = "";

    for (const msg of recentMessages) {
      if (msg.receiver_st_id === null) {
        if (!broadcastTime) {
          broadcastTime = new Date(msg.created_at).getTime();
          broadcastSnippet = msg.content;
        }
      } else {
        const partnerId =
          msg.sender_st_id === session.stId ? msg.receiver_st_id : msg.sender_st_id;
        if (partnerId && !lastMessageTimeMap[partnerId]) {
          lastMessageTimeMap[partnerId] = new Date(msg.created_at).getTime();
          lastMessageContentMap[partnerId] = msg.content;
        }
      }
    }

    const broadcastChannel = {
      id: "broadcast",
      name: "Society Announcements",
      type: "broadcast",
      isBroadcast: true,
      lastTime: broadcastTime,
      lastSnippet: broadcastSnippet,
    };

    const memberChannels = [];
    const seenIds = new Set();

    for (const m of membersData) {
      if (!m.st_id) continue;
      if (m.st_id.toLowerCase() === session.stId.toLowerCase()) continue;
      if (seenIds.has(m.st_id)) continue;
      if ((m.st_position || "").toLowerCase() === "pending review") continue;

      seenIds.add(m.st_id);

      const displayName = (m.preferred_name || m.name || "Member").trim();
      const normFn = normalizeMemberFunction(m.member_function);
      const tiers = classifyMemberPositionTiers(m);
      const positionBadge = getShortPositionBadge(m.st_position);
      const levelLabel = formatLevelLabel(m.level);

      const isMyFunction = Boolean(
        resolvedMyFunction && normFn && normFn === resolvedMyFunction
      );
      const isOtherFunction = Boolean(
        normFn && (!resolvedMyFunction || normFn !== resolvedMyFunction)
      );
      const isCommittee = positionBadge?.tone === "committee";
      const isVPOrBoard = tiers.includes("vp") || tiers.includes("top_board");
      const isManager = tiers.includes("manager");

      memberChannels.push({
        id: m.st_id,
        name: displayName,
        fullName: (m.name || "").trim(),
        level: m.level,
        levelLabel,
        positionBadge,
        normalizedFunction: normFn,
        tiers,
        isMyFunction,
        isOtherFunction,
        isVPOrBoard,
        isManager,
        isCommittee,
        type: "member",
        avatar: m.profile_image_url,
        isBroadcast: false,
        lastTime: lastMessageTimeMap[m.st_id] || 0,
        lastSnippet: lastMessageContentMap[m.st_id] || "",
      });
    }

    const getPriorityRank = (ch) => {
      if (ch.positionBadge?.tone === "president") return 1;
      if (ch.positionBadge?.tone === "vp") return 2;
      if (ch.positionBadge?.tone === "manager") return 3;
      if (ch.positionBadge?.tone === "committee" || ch.positionBadge?.tone === "board") return 4;
      return 5;
    };

    memberChannels.sort((a, b) => {
      if (a.lastTime !== b.lastTime) return b.lastTime - a.lastTime;
      const rankDiff = getPriorityRank(a) - getPriorityRank(b);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    });

    const loadedChannels = [broadcastChannel, ...memberChannels];
    setAllChannels(loadedChannels);

    setSelectedChannel((prev) => {
      if (prev && loadedChannels.some((c) => c.id === prev)) return prev;
      return loadedChannels.length > 0 ? loadedChannels[0].id : null;
    });
    setLoadingChannels(false);
  };

  fetchChannelsRef.current = fetchChannels;

  useEffect(() => {
    if (session.stId) {
      fetchChannels();
      fetchPendingCounts();
    }
  }, [session.stId]);

  const MSG_PAGE = 25;

  const buildMsgQuery = () => {
    let q = supabase
      .from("messages")
      .select(
        `id, content, created_at, sender_st_id, receiver_st_id, status, sender:sender_st_id (name, preferred_name, level, st_position, profile_image_url)`
      );

    if (selectedChannel === "broadcast") {
      q = q.is("receiver_st_id", null);
    } else {
      q = q.or(
        `and(sender_st_id.eq.${session.stId},receiver_st_id.eq.${selectedChannel}),` +
          `and(sender_st_id.eq.${selectedChannel},receiver_st_id.eq.${session.stId})`
      );
    }
    return q;
  };

  const handleLoadMoreMsgs = async () => {
    if (!oldestMsgRef.current || loadingMoreMsgs) return;
    setLoadingMoreMsgs(true);

    const { data, error } = await buildMsgQuery()
      .lt("created_at", oldestMsgRef.current)
      .order("created_at", { ascending: false })
      .limit(MSG_PAGE);

    if (!error && data && data.length > 0) {
      const older = [...data].reverse();
      oldestMsgRef.current = older[0].created_at;
      setHasMoreMsgs(data.length === MSG_PAGE);

      const listEl = msgListRef.current;
      const prevScrollHeight = listEl ? listEl.scrollHeight : 0;

      setMessages((prev) => [...older, ...prev]);

      requestAnimationFrame(() => {
        if (listEl) {
          listEl.scrollTop = listEl.scrollHeight - prevScrollHeight;
        }
      });
    } else {
      setHasMoreMsgs(false);
    }
    setLoadingMoreMsgs(false);
  };

  useEffect(() => {
    if (!selectedChannel || !session.stId) return;
    let isMounted = true;

    const loadMessages = async () => {
      const { data, error } = await buildMsgQuery()
        .order("created_at", { ascending: false })
        .limit(MSG_PAGE);

      if (!error && isMounted) {
        const msgs = data ? [...data].reverse() : [];
        setMessages(msgs);
        oldestMsgRef.current = msgs.length > 0 ? msgs[0].created_at : null;
        setHasMoreMsgs(data?.length === MSG_PAGE);
        scrollToBottom();
      }
    };

    loadMessages();

    const channelName = `messages-${selectedChannel}-${session.stId}`;
    const subscription = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const newMsg = payload.new;
        let belongs = false;
        if (selectedChannel === "broadcast" && newMsg.receiver_st_id === null) belongs = true;
        else if (
          selectedChannel !== "broadcast" &&
          ((newMsg.sender_st_id === session.stId && newMsg.receiver_st_id === selectedChannel) ||
            (newMsg.sender_st_id === selectedChannel && newMsg.receiver_st_id === session.stId))
        )
          belongs = true;

        if (belongs) {
          supabase
            .from("members")
            .select("name, preferred_name, level, st_position, profile_image_url")
            .eq("st_id", newMsg.sender_st_id)
            .maybeSingle()
            .then(({ data }) => {
              if (isMounted) {
                setMessages((prev) => [
                  ...prev,
                  { ...newMsg, sender: data || { name: "Society Member" } },
                ]);
                scrollToBottom();
              }
            });
        }

        if (
          newMsg.sender_st_id === session.stId ||
          newMsg.receiver_st_id === session.stId ||
          newMsg.receiver_st_id === null
        ) {
          fetchChannelsRef.current?.();
          fetchPendingCounts();
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (payload) => {
        const updated = payload.new;
        if (isMounted) {
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, status: updated.status } : m))
          );
          fetchPendingCounts();
        }
      })
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(subscription);
    };
  }, [selectedChannel, session.stId]);

  const scrollToBottom = () => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const handleSendMessage = async (e, overrideText) => {
    if (e) e.preventDefault();
    const text = overrideText ?? newMessage;
    if (!text.trim() || !session.stId) return;
    if (!isStaff && selectedChannel === "broadcast") {
      alert("Only society staff can broadcast announcements.");
      return;
    }

    const payload = {
      sender_st_id: session.stId,
      receiver_st_id: selectedChannel === "broadcast" ? null : selectedChannel,
      content: text.trim(),
      status: "pending",
    };

    if (!overrideText) setNewMessage("");

    const { error } = await supabase.from("messages").insert([payload]);
    if (error) {
      alert("Failed to send message: " + error.message);
    } else {
      fetchChannels();
      fetchPendingCounts();
    }
  };

  const handleChangeStatus = async (msgId, newStatus) => {
    const { error } = await supabase.from("messages").update({ status: newStatus }).eq("id", msgId);

    if (error) {
      alert("Status update failed: " + error.message);
    } else {
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, status: newStatus } : m)));
      fetchPendingCounts();
    }
  };

  const activeChannelObj = allChannels.find((c) => c.id === selectedChannel);

  const totalPendingQueries = useMemo(() => {
    return Object.values(pendingCounts).reduce((acc, curr) => acc + curr, 0);
  }, [pendingCounts]);

  const otherFunctionList = useMemo(() => {
    const fnSet = new Set(
      OFFICIAL_FUNCTIONAL_TEAMS.filter((fn) => fn !== myFunction)
    );
    allChannels.forEach((ch) => {
      if (!ch.isBroadcast && ch.isOtherFunction && ch.normalizedFunction) {
        fnSet.add(ch.normalizedFunction);
      }
    });
    return Array.from(fnSet);
  }, [allChannels, myFunction]);

  const categoryCounts = useMemo(() => {
    let myTeam = 0;
    let vps = 0;
    let managers = 0;
    let otherTeams = 0;

    for (const ch of allChannels) {
      if (ch.isBroadcast) continue;
      if (ch.isMyFunction) myTeam++;
      if (ch.isVPOrBoard) vps++;
      if (ch.isManager) managers++;
      if (ch.isOtherFunction) otherTeams++;
    }

    return { myTeam, vps, managers, otherTeams };
  }, [allChannels]);

  const filteredChannels = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();

    return allChannels.filter((ch) => {
      if (q) {
        if (ch.isBroadcast) {
          const matchesBroadcast =
            "society announcements broadcast public".includes(q);
          if (!matchesBroadcast) return false;
        } else {
          const haystack = [
            ch.name,
            ch.fullName,
            ch.levelLabel,
            ch.level ? `l${ch.level}` : "",
            ch.positionBadge?.label || "",
            ch.normalizedFunction || "",
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
      }

      if (activeTab === "broadcast") return ch.isBroadcast;
      if (activeTab === "my_team") return !ch.isBroadcast && ch.isMyFunction;
      if (activeTab === "vps") return !ch.isBroadcast && ch.isVPOrBoard;
      if (activeTab === "managers") return !ch.isBroadcast && ch.isManager;
      if (activeTab === "other_teams") {
        if (ch.isBroadcast || !ch.isOtherFunction) return false;
        if (selectedOtherFunction !== "all") {
          return ch.normalizedFunction === selectedOtherFunction;
        }
        return true;
      }
      if (activeTab === "pending") return !ch.isBroadcast && (pendingCounts[ch.id] || 0) > 0;
      return true;
    });
  }, [allChannels, debouncedSearch, activeTab, selectedOtherFunction, pendingCounts]);

  const groupedSections = useMemo(() => {
    if (activeTab !== "all" || debouncedSearch.trim()) return null;

    const broadcast = [];
    const recent = [];
    const myTeam = [];
    const vpsAndBoard = [];
    const managers = [];
    const committee = [];
    const otherMembers = [];

    for (const ch of filteredChannels) {
      if (ch.isBroadcast) {
        broadcast.push(ch);
        continue;
      }
      if (ch.lastTime > 0 || (pendingCounts[ch.id] || 0) > 0) {
        recent.push(ch);
        continue;
      }
      if (ch.isMyFunction) {
        myTeam.push(ch);
      } else if (ch.isVPOrBoard && !ch.isCommittee) {
        vpsAndBoard.push(ch);
      } else if (ch.isManager) {
        managers.push(ch);
      } else if (ch.isCommittee) {
        committee.push(ch);
      } else {
        otherMembers.push(ch);
      }
    }

    const sections = [];
    if (broadcast.length > 0) {
      sections.push({ id: "broadcast", title: "Announcements", items: broadcast });
    }
    if (recent.length > 0) {
      sections.push({ id: "recent", title: "Recent", items: recent });
    }
    if (myTeam.length > 0) {
      sections.push({
        id: "my_team",
        title: myFunction ? `My function · ${getShortFunctionLabel(myFunction)}` : "My function",
        items: myTeam,
      });
    }
    if (vpsAndBoard.length > 0) {
      sections.push({ id: "vps", title: "Leadership", items: vpsAndBoard });
    }
    if (managers.length > 0) {
      sections.push({ id: "managers", title: "Managers", items: managers });
    }
    if (committee.length > 0) {
      sections.push({ id: "committee", title: "Committee", items: committee });
    }
    if (otherMembers.length > 0) {
      sections.push({ id: "others", title: "Other members", items: otherMembers });
    }

    return sections;
  }, [filteredChannels, activeTab, debouncedSearch, pendingCounts, myFunction]);

  const visibleMessages = useMemo(() => {
    return messages.filter((m) => {
      if (msgStatusFilter !== "all" && m.status !== msgStatusFilter) return false;
      if (chatSearch.trim() && !m.content.toLowerCase().includes(chatSearch.toLowerCase().trim())) {
        return false;
      }
      return true;
    });
  }, [messages, msgStatusFilter, chatSearch]);

  if (!session.stId) {
    return (
      <div className="messages-page-container h-full w-full bg-[var(--msg-canvas)] text-[var(--msg-text)] font-sans flex items-center justify-center p-6">
        <div className="bg-[var(--msg-surface)] border border-[var(--msg-border)] rounded-[12px] p-6 max-w-md text-center space-y-3">
          <div className="w-10 h-10 rounded-[8px] bg-[var(--msg-raised)] border border-[var(--msg-border)] flex items-center justify-center mx-auto text-[var(--sb-warning)]">
            <AlertCircle size={16} strokeWidth={1.5} />
          </div>
          <h2 className="text-[16px] font-medium leading-6 text-[var(--msg-text)]">
            Link your member profile
          </h2>
          <p className="text-[14px] leading-5 text-[var(--msg-text-secondary)]">
            Your account needs an active society profile before you can send or receive messages.
          </p>
        </div>
      </div>
    );
  }

  const sidebarTabs = [
    { id: "all", label: "All" },
    ...(myFunction
      ? [{ id: "my_team", label: getShortFunctionLabel(myFunction), count: categoryCounts.myTeam }]
      : []),
    { id: "vps", label: "Leadership", count: categoryCounts.vps },
    { id: "managers", label: "Managers", count: categoryCounts.managers },
    {
      id: "other_teams",
      label: myFunction ? "Other functions" : "Functions",
      count: categoryCounts.otherTeams,
    },
    { id: "broadcast", label: "Broadcast" },
    { id: "pending", label: "Pending", badge: totalPendingQueries },
  ];

  const memberCount = Math.max(0, allChannels.length - 1);

  return (
    <div className="messages-page-container h-full w-full bg-[var(--msg-canvas)] text-[var(--msg-text)] font-sans overflow-hidden">
      {/* ── Detail Modal ── */}
      {popupMsg && (
        <MessagePopup
          msg={popupMsg}
          session={session}
          isAdmin={isAdmin}
          onClose={() => setPopupMsg(null)}
          onReply={(text) => handleSendMessage(null, text)}
          onChangeStatus={(id, s) => {
            handleChangeStatus(id, s);
            setPopupMsg(null);
          }}
        />
      )}

      <div
        className={`messages-layout h-full w-full flex overflow-hidden ${
          mobileView === "chat" ? "mobile-view-chat" : "mobile-view-list"
        }`}
      >
        {/* ═══════════════════════════════════════════════
            LEFT COLUMN: Structured Society Contacts & Threads
           ═══════════════════════════════════════════════ */}
        <aside
          className={`messages-sidebar w-full lg:w-[320px] xl:w-[360px] bg-[var(--msg-pane)] border-r border-[var(--msg-border)] flex flex-col shrink-0 min-h-0 ${
            mobileView === "chat" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* 56px Header aligned with App Sidebar */}
          <div className="h-14 px-4 border-b border-[var(--msg-border)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-[16px] font-medium leading-6 text-[var(--msg-text)] truncate">
                Messages
              </h1>
              <span className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)] shrink-0">
                {memberCount}
              </span>
              {totalPendingQueries > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-[12px] leading-4 tabular-nums text-[var(--sb-warning)] shrink-0">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: "var(--sb-warning)" }}
                    aria-hidden="true"
                  />
                  {totalPendingQueries} pending
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                fetchChannels();
                fetchPendingCounts();
              }}
              title="Refresh messages"
              aria-label="Refresh messages"
              className="msg-focus msg-transition w-8 h-8 rounded-[6px] border border-transparent hover:border-[var(--msg-border)] hover:bg-[var(--msg-surface)] text-[var(--msg-text-muted)] hover:text-[var(--msg-text)] flex items-center justify-center shrink-0 active:scale-[0.98]"
            >
              <RefreshCw size={16} strokeWidth={1.5} />
            </button>
          </div>

          {/* Search & Category Filters */}
          <div className="p-3 border-b border-[var(--msg-border)] space-y-3 shrink-0">
            <div className="relative flex items-center">
              <Search
                size={16}
                strokeWidth={1.5}
                className="absolute left-3 text-[var(--msg-text-muted)] pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search members"
                className="msg-focus msg-transition w-full h-9 bg-[var(--msg-surface)] border border-[var(--msg-border)] focus:border-[var(--msg-border-strong)] rounded-[8px] pl-9 pr-8 text-[14px] text-[var(--msg-text)] placeholder:text-[var(--msg-text-muted)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="msg-focus msg-transition absolute right-2 w-6 h-6 rounded-[4px] flex items-center justify-center text-[var(--msg-text-muted)] hover:text-[var(--msg-text)]"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              )}
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap gap-1">
              {sidebarTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id !== "other_teams") {
                        setSelectedOtherFunction("all");
                      }
                    }}
                    className={`msg-focus msg-transition h-7 px-2 rounded-[6px] text-[12px] leading-4 border inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] ${
                      active
                        ? "bg-[var(--sb-accent-soft)] text-[var(--sb-accent)] border-transparent font-medium"
                        : "bg-transparent text-[var(--msg-text-secondary)] border-[var(--msg-border)] hover:bg-[var(--msg-surface)] hover:text-[var(--msg-text)] font-normal"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge > 0 ? (
                      <span
                        className="font-mono text-[12px] tabular-nums"
                        style={{ color: active ? "var(--sb-accent)" : "var(--sb-warning)" }}
                      >
                        {tab.badge}
                      </span>
                    ) : tab.count > 0 ? (
                      <span
                        className={`font-mono text-[12px] tabular-nums ${
                          active ? "text-[var(--sb-accent)]" : "text-[var(--msg-text-muted)]"
                        }`}
                      >
                        {tab.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Sub-filter Strip when browsing Other Functions */}
            {activeTab === "other_teams" && otherFunctionList.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-2 border-t border-[var(--msg-border)]">
                <button
                  type="button"
                  onClick={() => setSelectedOtherFunction("all")}
                  className={`msg-focus msg-transition h-6 px-2 rounded-[4px] text-[12px] leading-4 ${
                    selectedOtherFunction === "all"
                      ? "bg-[var(--sb-active)] text-[var(--msg-text)] font-medium"
                      : "text-[var(--msg-text-muted)] hover:bg-[var(--msg-surface)] hover:text-[var(--msg-text)]"
                  }`}
                >
                  All functions
                </button>
                {otherFunctionList.map((fn) => (
                  <button
                    key={fn}
                    type="button"
                    onClick={() => setSelectedOtherFunction(fn)}
                    className={`msg-focus msg-transition h-6 px-2 rounded-[4px] text-[12px] leading-4 ${
                      selectedOtherFunction === fn
                        ? "bg-[var(--sb-active)] text-[var(--msg-text)] font-medium"
                        : "text-[var(--msg-text-muted)] hover:bg-[var(--msg-surface)] hover:text-[var(--msg-text)]"
                    }`}
                  >
                    {getShortFunctionLabel(fn)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Thread List */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            {loadingChannels ? (
              <div className="py-12 text-center space-y-2">
                <div className="w-5 h-5 border-2 border-[var(--msg-border-strong)] border-t-[var(--sb-accent)] rounded-full animate-spin mx-auto" />
                <span className="text-[13px] text-[var(--msg-text-muted)] block">
                  Loading threads
                </span>
              </div>
            ) : filteredChannels.length === 0 ? (
              <div className="py-12 text-center space-y-2 text-[var(--msg-text-muted)]">
                <MessageSquare size={16} strokeWidth={1.5} className="mx-auto" />
                <p className="text-[13px]">No matching threads</p>
              </div>
            ) : groupedSections ? (
              <div>
                {groupedSections.map((section) => (
                  <div key={section.id} className="mt-5 first:mt-0">
                    <div className="px-3 mb-2 flex items-center justify-between">
                      <span className="text-[12px] leading-4 font-normal text-[var(--msg-text-muted)]">
                        {section.title}
                      </span>
                      <span className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)]">
                        {section.items.length}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {section.items.map((ch) => (
                        <ConversationRow
                          key={ch.id}
                          ch={ch}
                          isSelected={selectedChannel === ch.id}
                          pending={ch.isBroadcast ? 0 : pendingCounts[ch.id] || 0}
                          onSelect={() => {
                            setSelectedChannel(ch.id);
                            setMobileView("chat");
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1">
                {filteredChannels.map((ch) => (
                  <ConversationRow
                    key={ch.id}
                    ch={ch}
                    isSelected={selectedChannel === ch.id}
                    pending={ch.isBroadcast ? 0 : pendingCounts[ch.id] || 0}
                    onSelect={() => {
                      setSelectedChannel(ch.id);
                      setMobileView("chat");
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* ═══════════════════════════════════════════════
            RIGHT COLUMN: Main Chat & Message Stream Area
           ═══════════════════════════════════════════════ */}
        <section
          className={`messages-chat flex-1 flex flex-col bg-[var(--msg-canvas)] min-w-0 min-h-0 ${
            mobileView === "list" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* 56px Chat Header aligned with Sidebar Header */}
          <div className="h-14 px-4 sm:px-6 border-b border-[var(--msg-border)] bg-[var(--msg-pane)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileView("list")}
                aria-label="Back to threads"
                className="messages-back-btn msg-focus msg-transition lg:hidden w-8 h-8 -ml-1 rounded-[6px] text-[var(--msg-text-secondary)] hover:text-[var(--msg-text)] hover:bg-[var(--msg-surface)] items-center justify-center shrink-0"
              >
                <ArrowLeft size={16} strokeWidth={1.5} />
              </button>

              <ChannelAvatar channel={activeChannelObj} size="sm" />

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14px] font-medium leading-5 text-[var(--msg-text)] truncate">
                    {activeChannelObj?.name || "Select a thread"}
                  </h2>
                  {activeChannelObj?.isBroadcast ? (
                    <span className="inline-flex items-center h-5 px-1.5 rounded-[4px] bg-[var(--msg-raised)] border border-[var(--msg-border)] text-[12px] leading-4 text-[var(--msg-text-muted)] shrink-0">
                      Public
                    </span>
                  ) : (
                    <PositionTag badge={activeChannelObj?.positionBadge} />
                  )}
                </div>

                <div className="text-[12px] leading-4 text-[var(--msg-text-muted)] truncate">
                  {activeChannelObj?.isBroadcast
                    ? "Broadcast to all society members"
                    : activeChannelObj?.levelLabel || "Direct message"}
                </div>
              </div>
            </div>

            {/* Thread Utility Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsChatSearchOpen((v) => !v)}
                title="Search conversation"
                aria-label="Search conversation"
                className={`msg-focus msg-transition w-8 h-8 rounded-[6px] border flex items-center justify-center active:scale-[0.98] ${
                  isChatSearchOpen
                    ? "bg-[var(--sb-active)] text-[var(--msg-text)] border-[var(--msg-border-strong)]"
                    : "bg-transparent text-[var(--msg-text-muted)] border-transparent hover:border-[var(--msg-border)] hover:bg-[var(--msg-surface)] hover:text-[var(--msg-text)]"
                }`}
              >
                <Search size={16} strokeWidth={1.5} />
              </button>

              {!activeChannelObj?.isBroadcast && (
                <div className="inline-flex items-center p-1 rounded-[8px] bg-[var(--msg-surface)] border border-[var(--msg-border)]">
                    <button
                      type="button"
                      onClick={() => setMsgStatusFilter("all")}
                      className={`msg-focus msg-transition h-6 px-2 rounded-[4px] text-[12px] leading-4 ${
                        msgStatusFilter === "all"
                          ? "bg-[var(--sb-active)] text-[var(--msg-text)] font-medium"
                          : "text-[var(--msg-text-muted)] hover:text-[var(--msg-text)]"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setMsgStatusFilter("pending")}
                      className={`msg-focus msg-transition h-6 px-2 rounded-[4px] text-[12px] leading-4 ${
                        msgStatusFilter === "pending"
                          ? "bg-[var(--sb-active)] text-[var(--sb-warning)] font-medium"
                          : "text-[var(--msg-text-muted)] hover:text-[var(--msg-text)]"
                      }`}
                    >
                      Pending
                    </button>
                </div>
              )}
            </div>
          </div>

          {/* In-Chat Search Bar */}
          {isChatSearchOpen && (
            <div className="h-11 px-4 sm:px-6 bg-[var(--msg-surface)] border-b border-[var(--msg-border)] flex items-center gap-2 shrink-0">
              <Search size={16} strokeWidth={1.5} className="text-[var(--msg-text-muted)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search conversation"
                className="flex-1 bg-transparent text-[14px] text-[var(--msg-text)] placeholder:text-[var(--msg-text-muted)] focus:outline-none"
              />
              {chatSearch && (
                <button
                  type="button"
                  onClick={() => setChatSearch("")}
                  aria-label="Clear conversation search"
                  className="msg-focus msg-transition w-6 h-6 rounded-[4px] flex items-center justify-center text-[var(--msg-text-muted)] hover:text-[var(--msg-text)]"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              )}
            </div>
          )}

          {/* ── Message History Stream ── */}
          <div ref={msgListRef} className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
            <div className="max-w-[780px] mx-auto min-h-full flex flex-col gap-4">
              {hasMoreMsgs && (
                <div className="text-center pb-2">
                  <button
                    type="button"
                    onClick={handleLoadMoreMsgs}
                    disabled={loadingMoreMsgs}
                    className="msg-focus msg-transition h-8 px-3 rounded-[8px] border border-[var(--msg-border)] bg-[var(--msg-surface)] text-[13px] text-[var(--msg-text-secondary)] hover:text-[var(--msg-text)] hover:border-[var(--msg-border-strong)] disabled:opacity-50 inline-flex items-center gap-2 active:scale-[0.98]"
                  >
                    <ArrowUp size={16} strokeWidth={1.5} />
                    <span>{loadingMoreMsgs ? "Loading older messages" : "Load older messages"}</span>
                  </button>
                </div>
              )}

              {visibleMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-2">
                  <div className="w-10 h-10 rounded-[8px] bg-[var(--msg-surface)] border border-[var(--msg-border)] flex items-center justify-center text-[var(--msg-text-muted)]">
                    <MessageSquare size={16} strokeWidth={1.5} />
                  </div>
                  <p className="text-[14px] font-medium text-[var(--msg-text)]">
                    {chatSearch ? "No matching messages" : "No messages yet"}
                  </p>
                  <p className="text-[13px] text-[var(--msg-text-muted)] max-w-sm">
                    {selectedChannel === "broadcast"
                      ? "Society announcements appear here"
                      : `Start a conversation with ${activeChannelObj?.name || "this member"}`}
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg, index) => {
                  const isMine = msg.sender_st_id === session.stId;
                  const isReceiver = msg.receiver_st_id === session.stId;
                  const senderDisplayName =
                    msg.sender?.preferred_name || msg.sender?.name || "Society Member";
                  const senderBadge = getShortPositionBadge(msg.sender?.st_position);

                  const currentDateStr = new Date(msg.created_at).toDateString();
                  const prevDateStr =
                    index > 0 ? new Date(visibleMessages[index - 1].created_at).toDateString() : null;
                  const showDateDivider = currentDateStr !== prevDateStr;

                  const formattedTime = new Date(msg.created_at).toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  });

                  const isBroadcastMsg = selectedChannel === "broadcast";

                  return (
                    <div key={msg.id} className="flex flex-col gap-3">
                      {showDateDivider && (
                        <div className="relative flex items-center justify-center my-2">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[var(--msg-border)]" />
                          </div>
                          <span className="relative font-mono text-[12px] leading-4 text-[var(--msg-text-muted)] bg-[var(--msg-canvas)] px-3">
                            {formatDateDivider(msg.created_at)}
                          </span>
                        </div>
                      )}

                      {isBroadcastMsg ? (
                        /* Moment: Structured Official Broadcast Notice Card */
                        <article
                          onClick={() => setPopupMsg(msg)}
                          className="msg-transition max-w-[640px] w-full bg-[var(--msg-surface)] border border-[var(--msg-border)] border-l-2 border-l-[var(--sb-warning)] hover:border-[var(--msg-border-strong)] rounded-[12px] p-4 space-y-3 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <ChannelAvatar
                                channel={{
                                  name: senderDisplayName,
                                  avatar: msg.sender?.profile_image_url,
                                  isBroadcast: false,
                                }}
                                size="sm"
                              />
                              <span className="text-[14px] font-medium text-[var(--msg-text)] truncate">
                                {isMine ? "You" : senderDisplayName}
                              </span>
                              <PositionTag badge={senderBadge} />
                            </div>
                            <span className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)] shrink-0">
                              {formattedTime}
                            </span>
                          </div>
                          <div className="text-[14px] leading-[22px] text-[var(--msg-text)]">
                            {renderMessageContent(msg.content)}
                          </div>
                        </article>
                      ) : (
                        /* Direct Message Row with Signature Inline Inquiry Status */
                        <div
                          className={`group flex items-end gap-2 max-w-[90%] sm:max-w-[76%] ${
                            isMine ? "self-end flex-row-reverse" : "self-start"
                          }`}
                        >
                          {!isMine && (
                            <div className="mb-5 shrink-0">
                              <ChannelAvatar
                                channel={{
                                  name: senderDisplayName,
                                  avatar: msg.sender?.profile_image_url,
                                  isBroadcast: false,
                                }}
                                size="sm"
                              />
                            </div>
                          )}

                          <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"}`}>
                            <div
                              onClick={() => setPopupMsg(msg)}
                              className={`msg-transition px-4 py-2 rounded-[10px] text-[14px] leading-[22px] cursor-pointer ${
                                isMine
                                  ? "bg-[var(--msg-bubble-mine)] text-[var(--msg-bubble-mine-text)] hover:bg-[var(--msg-bubble-mine-hover)]"
                                  : "bg-[var(--msg-surface)] text-[var(--msg-text)] border border-[var(--msg-border)] hover:border-[var(--msg-border-strong)]"
                              }`}
                            >
                              {renderMessageContent(msg.content)}
                            </div>

                            <div
                              className={`flex items-center gap-2 flex-wrap px-1 ${
                                isMine ? "flex-row-reverse" : ""
                              }`}
                            >
                              <span className="font-mono text-[12px] leading-4 tabular-nums text-[var(--msg-text-muted)]">
                                {formattedTime}
                              </span>

                              {isMine && (
                                <CheckCheck
                                  size={16}
                                  strokeWidth={1.5}
                                  className="text-[var(--msg-text-muted)]"
                                />
                              )}

                              <StatusIndicator status={msg.status || "pending"} />

                              {(isReceiver || isAdmin) && (
                                <div className="msg-transition opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                                  <StatusButtons
                                    status={msg.status || "pending"}
                                    onChangeStatus={(s) => handleChangeStatus(msg.id, s)}
                                    compact={true}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* ── Bottom Composer ── */}
          <div className="px-4 sm:px-6 py-4 bg-[var(--msg-pane)] border-t border-[var(--msg-border)] shrink-0">
            {!isStaff && selectedChannel === "broadcast" ? (
              <div className="max-w-[780px] mx-auto h-10 px-4 rounded-[8px] bg-[var(--msg-surface)] border border-[var(--msg-border)] flex items-center justify-center gap-2 text-[13px] text-[var(--msg-text-muted)]">
                <Radio size={16} strokeWidth={1.5} />
                <span>Announcements are read-only for members</span>
              </div>
            ) : (
              <form
                onSubmit={handleSendMessage}
                className="msg-transition max-w-[780px] mx-auto bg-[var(--msg-surface)] border border-[var(--msg-border)] focus-within:border-[var(--msg-border-strong)] rounded-[12px] p-2 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder={
                      selectedChannel === "broadcast"
                        ? "Write an announcement"
                        : `Message ${activeChannelObj?.name || "member"}`
                    }
                    className="w-full h-9 bg-transparent text-[14px] text-[var(--msg-text)] placeholder:text-[var(--msg-text-muted)] focus:outline-none px-2"
                  />

                  <button
                    type="submit"
                    disabled={!newMessage.trim()}
                    className="msg-focus msg-transition h-9 px-4 rounded-[8px] bg-[var(--msg-primary-btn-bg)] hover:bg-[var(--msg-primary-btn-hover)] text-[var(--msg-primary-btn-text)] font-medium text-[13px] disabled:opacity-40 inline-flex items-center gap-2 shrink-0 active:scale-[0.98]"
                  >
                    <Send size={16} strokeWidth={1.5} />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[12px] leading-4 text-[var(--msg-text-muted)] px-2 pt-2 border-t border-[var(--msg-border)]">
                  <span className="inline-flex items-center gap-1.5">
                    <kbd className="msg-kbd">Enter</kbd>
                    <span>to send</span>
                  </span>
                  <span className="font-mono text-[12px] leading-4">
                    {selectedChannel === "broadcast" ? "Broadcast" : "Direct"}
                  </span>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
