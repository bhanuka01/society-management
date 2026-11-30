import { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from "../supabaseClient";
import {
  Search,
  Send,
  Radio,
  Clock,
  Check,
  CheckCheck,
  RefreshCw,
  X,
  ArrowLeft,
  MessageSquare,
  AlertCircle,
  Users,
  MessageSquareQuote,
  Crown,
  Briefcase,
  Layers,
  Globe,
} from "lucide-react";
import { OFFICIAL_FUNCTIONAL_TEAMS } from "../components/PlacementQuestionnaire";
import {
  normalizeMemberFunction,
  classifyMemberPositionTiers,
} from "../components/NotionMemberFilter";

/* ─────────────────────────────────────────────────────────────────────────────
   Status Configurations & Badges
───────────────────────────────────────────────────────────────────────────── */
const STATUS_CONFIG = {
  pending: {
    label: "Pending",
    icon: Clock,
    color: "#f59e0b",
    lightBg: "rgba(245, 158, 11, 0.12)",
    darkBg: "rgba(245, 158, 11, 0.15)",
    border: "rgba(245, 158, 11, 0.3)",
  },
  "in-progress": {
    label: "In Progress",
    icon: RefreshCw,
    color: "#6366f1",
    lightBg: "rgba(99, 102, 241, 0.12)",
    darkBg: "rgba(99, 102, 241, 0.15)",
    border: "rgba(99, 102, 241, 0.3)",
  },
  done: {
    label: "Resolved",
    icon: Check,
    color: "#16a34a",
    lightBg: "rgba(22, 163, 74, 0.12)",
    darkBg: "rgba(22, 163, 74, 0.15)",
    border: "rgba(22, 163, 74, 0.3)",
  },
};

function StatusBadge({ status, size = "sm" }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  const isMini = size === "xs";

  return (
    <span
      className={`inline-flex items-center gap-1 font-sans font-medium rounded-full border ${
        isMini ? "text-[10px] px-2 py-0.5" : "text-[11px] px-2.5 py-0.5"
      }`}
      style={{
        color: cfg.color,
        backgroundColor: cfg.lightBg,
        borderColor: cfg.border,
      }}
    >
      <Icon className={isMini ? "w-2.5 h-2.5" : "w-3 h-3"} />
      <span>{cfg.label}</span>
    </span>
  );
}

function StatusButtons({ status, onChangeStatus, compact = false }) {
  return (
    <div className={`flex items-center gap-1.5 ${compact ? "flex-wrap" : "mt-2 flex-wrap"}`}>
      {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
        const Icon = cfg.icon;
        const active = status === key;
        return (
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeStatus(key);
            }}
            className={`font-sans text-[11px] px-2.5 py-1 rounded-lg border transition-all duration-150 flex items-center gap-1.5 ${
              active
                ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950 border-transparent shadow-xs font-medium"
                : "bg-white dark:bg-[#161718] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-[#23252a] hover:border-slate-300 dark:hover:border-[#383b3f] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Icon className="w-3 h-3" style={{ color: active ? "currentColor" : cfg.color }} />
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

function PositionPill({ badge, size = "sm" }) {
  if (!badge) return null;

  const toneClasses = {
    president:
      "bg-amber-500/12 border-amber-500/30 text-amber-700 dark:text-amber-300",
    vp:
      "bg-indigo-500/12 border-indigo-500/30 text-indigo-700 dark:text-indigo-300",
    manager:
      "bg-sky-500/12 border-sky-500/30 text-sky-700 dark:text-sky-300",
    committee:
      "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
    board:
      "bg-violet-500/12 border-violet-500/30 text-violet-700 dark:text-violet-300",
  };

  return (
    <span
      className={`font-semibold rounded-full border tracking-wide shrink-0 ${
        size === "xs" ? "text-[9.5px] px-1.5 py-0.5" : "text-[10px] px-2 py-0.5"
      } ${toneClasses[badge.tone] || toneClasses.board}`}
    >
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

const AVATAR_COLOR_PALETTES = [
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/40",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/40",
  "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/40",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/40",
  "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/40",
  "bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/40",
];

function ChannelAvatar({ channel, size = "md" }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [channel?.avatar]);

  const sizeClasses =
    size === "sm"
      ? "w-7 h-7 text-[10px]"
      : size === "lg"
      ? "w-11 h-11 text-[13px]"
      : "w-9 h-9 text-[12px]";

  if (channel?.isBroadcast) {
    return (
      <div
        className={`${sizeClasses} rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center shrink-0 shadow-2xs`}
      >
        <Radio className={size === "lg" ? "w-5 h-5" : size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"} />
      </div>
    );
  }

  if (channel?.avatar && !imgFailed) {
    return (
      <div
        className={`${sizeClasses} rounded-full overflow-hidden shrink-0 border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs bg-slate-100 dark:bg-zinc-800`}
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
  const charCode = name.charCodeAt(0) + name.length;
  const colorScheme = AVATAR_COLOR_PALETTES[charCode % AVATAR_COLOR_PALETTES.length];

  return (
    <div
      className={`${sizeClasses} rounded-full font-semibold flex items-center justify-center shrink-0 border shadow-2xs ${colorScheme}`}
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
              className="block max-w-full rounded-xl overflow-hidden border border-black/10 dark:border-white/10 group bg-black/5 dark:bg-white/5"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={url}
                alt="Shared attachment"
                className="max-h-72 w-auto max-w-full object-contain rounded-xl transition-transform group-hover:scale-[1.01]"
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
      className="fixed inset-0 z-50 bg-slate-900/40 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#0f1011] border border-slate-200 dark:border-[#23252a] rounded-2xl p-5 w-full max-w-md shadow-2xl space-y-4 font-sans text-slate-800 dark:text-zinc-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start border-b border-slate-100 dark:border-[#23252a] pb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[15px] text-slate-900 dark:text-white">
                {isMine ? "You" : senderDisplayName}
              </span>
              {!isMine && <PositionPill badge={senderBadge} size="xs" />}
              {!isMine && senderLevel && (
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-[#161718] border border-slate-200 dark:border-[#23252a] px-2 py-0.5 rounded-full">
                  {senderLevel}
                </span>
              )}
            </div>
            <div className="text-[12px] text-slate-400 dark:text-zinc-500 mt-1">
              {new Date(msg.created_at).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
              {" · "}
              {new Date(msg.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#161718] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Content */}
        <div className="p-4 rounded-xl text-[14px] leading-relaxed bg-slate-50 dark:bg-[#161718] border border-slate-200/80 dark:border-[#23252a] text-slate-900 dark:text-white">
          {renderMessageContent(msg.content)}
        </div>

        {/* Status Control */}
        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#0c0d0e] border border-slate-200/80 dark:border-[#23252a] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
              Status Resolution
            </span>
            <StatusBadge status={msg.status || "pending"} />
          </div>
          {(isReceiver || isAdmin) && (
            <div className="pt-1">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-1.5">Change Status:</span>
              <StatusButtons
                status={msg.status || "pending"}
                onChangeStatus={(s) => {
                  onChangeStatus(msg.id, s);
                  onClose();
                }}
              />
            </div>
          )}
        </div>

        {/* Reply Composer */}
        <div className="flex gap-2 pt-1">
          <input
            autoFocus
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
            placeholder="Type a follow-up reply..."
            className="flex-1 bg-slate-50 dark:bg-[#161718] border border-slate-200 dark:border-[#23252a] rounded-xl px-3.5 py-2 text-[13.5px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-slate-400/20 dark:focus:ring-white/10 transition-all"
          />
          <button
            onClick={handleSend}
            disabled={!replyText.trim()}
            className="bg-slate-900 hover:bg-slate-800 text-white dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] font-medium rounded-xl px-4 py-2 text-[12.5px] transition-all disabled:opacity-40 flex items-center gap-1.5 shrink-0 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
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
  return (
    <div
      onClick={onSelect}
      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150 ${
        isSelected
          ? "bg-slate-100/95 dark:bg-[#161718] text-slate-900 dark:text-white shadow-2xs"
          : "hover:bg-slate-50 dark:hover:bg-[#161718]/60 text-slate-700 dark:text-zinc-300"
      }`}
    >
      {/* Active Accent Indicator */}
      {isSelected && (
        <div className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#2563eb] dark:bg-[#3b82f6]" />
      )}

      <ChannelAvatar channel={ch} size="md" />

      {/* Channel Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1.5 mb-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3
              className={`text-[13px] truncate ${
                isSelected
                  ? "text-slate-950 dark:text-white font-semibold"
                  : "text-slate-800 dark:text-zinc-200 font-medium"
              }`}
            >
              {ch.name}
            </h3>
            {ch.isBroadcast ? (
              <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 uppercase tracking-wider shrink-0">
                Public
              </span>
            ) : (
              <PositionPill badge={ch.positionBadge} size="xs" />
            )}
          </div>

          {ch.lastTime > 0 && (
            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 whitespace-nowrap shrink-0 font-normal">
              {formatSidebarTime(ch.lastTime)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {!ch.isBroadcast && ch.levelLabel && (
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 bg-slate-100/90 dark:bg-zinc-800/80 px-1.5 py-0.2 rounded-md shrink-0">
                {ch.levelLabel}
              </span>
            )}
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate leading-snug font-normal">
              {ch.lastSnippet ||
                (ch.isBroadcast ? "Society broadcast channel" : "")}
            </p>
          </div>

          {/* Pending Indicator Badge */}
          {pending > 0 && (
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-2xs">
              {pending}
            </span>
          )}
        </div>
      </div>
    </div>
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

    // Fetch recent messages + minimal safe member directory fields in parallel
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

    // Resolve current user's own function so we can group My Function vs Other Functions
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

    // Build member-to-member contact channels for all approved society members (excluding self)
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

    // Sort: recent conversations first, then President -> VP -> Manager -> Committee -> Members, then alphabetically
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

  // Available "other" functions for quick sub-filtering under Other Teams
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

  // Category counts for intuitive navigation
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

  // Apply search + active category tab (never searching st_id)
  const filteredChannels = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();

    return allChannels.filter((ch) => {
      // 1. Search filter (Name, Level, Short Position, Function)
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

      // 2. Category tab filter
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

  // Smart structured sections when viewing "All" without a search query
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
      sections.push({ id: "recent", title: "Recent Chats", items: recent });
    }
    if (myTeam.length > 0) {
      sections.push({
        id: "my_team",
        title: myFunction ? `My Function · ${getShortFunctionLabel(myFunction)}` : "My Function",
        items: myTeam,
      });
    }
    if (vpsAndBoard.length > 0) {
      sections.push({ id: "vps", title: "VPs & Leadership", items: vpsAndBoard });
    }
    if (managers.length > 0) {
      sections.push({ id: "managers", title: "Managers", items: managers });
    }
    if (committee.length > 0) {
      sections.push({ id: "committee", title: "Committee", items: committee });
    }
    if (otherMembers.length > 0) {
      sections.push({ id: "others", title: "Other Functions & Members", items: otherMembers });
    }

    return sections;
  }, [filteredChannels, activeTab, debouncedSearch, pendingCounts, myFunction]);

  // Filter messages in chat view if user searches or selects status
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
      <div className="min-h-screen bg-slate-50 dark:bg-[#08090a] text-slate-800 dark:text-zinc-200 font-sans flex items-center justify-center p-6">
        <div className="bg-white dark:bg-[#0f1011] border border-slate-200 dark:border-[#23252a] rounded-2xl p-8 max-w-md text-center shadow-xl space-y-4">
          <div className="w-13 h-13 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto text-amber-500">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Account Linking Required</h2>
          <p className="text-[13.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            Your account must be linked to an active society member profile to access messaging.
          </p>
        </div>
      </div>
    );
  }

  const sidebarTabs = [
    { id: "all", label: "All", icon: MessageSquare },
    ...(myFunction
      ? [{ id: "my_team", label: "My Function", icon: Users, count: categoryCounts.myTeam }]
      : []),
    { id: "vps", label: "VPs & Board", icon: Crown, count: categoryCounts.vps },
    { id: "managers", label: "Managers", icon: Briefcase, count: categoryCounts.managers },
    {
      id: "other_teams",
      label: myFunction ? "Other Functions" : "Functions",
      icon: Globe,
      count: categoryCounts.otherTeams,
    },
    { id: "broadcast", label: "Broadcast", icon: Radio },
    { id: "pending", label: "Pending", icon: Clock, badge: totalPendingQueries },
  ];

  return (
    <div className="messages-page-container bg-slate-50/80 dark:bg-[#08090a] text-slate-800 dark:text-zinc-200 font-sans pb-0 sm:pb-8">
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

      {/* ── Top Header / Telemetry Bar (Desktop & Tablet) ── */}
      <div className="hidden sm:block border-b border-slate-200/80 dark:border-[#23252a] bg-white/90 dark:bg-[#0c0c0e]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#161718] border border-slate-200/80 dark:border-[#23252a] flex items-center justify-center shrink-0 shadow-2xs">
              <MessageSquare className="w-4 h-4 text-slate-700 dark:text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[15px] sm:text-[16px] font-semibold tracking-tight text-slate-900 dark:text-white">
                  Society Messaging
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#161718] border border-slate-200 dark:border-[#23252a] text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {Math.max(0, allChannels.length - 1)} members
                </span>
                {myFunction && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                    <Layers className="w-3 h-3" />
                    {getShortFunctionLabel(myFunction)}
                  </span>
                )}
                {totalPendingQueries > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    <Clock className="w-3 h-3" />
                    {totalPendingQueries} pending
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Top Actions */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                fetchChannels();
                fetchPendingCounts();
              }}
              title="Refresh messages"
              className="p-1.5 sm:p-2 rounded-xl bg-white dark:bg-[#161718] border border-slate-200 dark:border-[#23252a] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700 transition-colors shadow-2xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Messaging Workspace Split Pane ── */}
      <div className="max-w-7xl mx-auto p-0 sm:px-4 sm:py-3 lg:px-6 lg:py-4">
        <div
          className={`messages-layout flex rounded-xl sm:rounded-2xl border-0 sm:border border-slate-200/90 dark:border-[#23252a] bg-white dark:bg-[#0f1011] overflow-hidden h-[calc(100dvh-135px)] sm:h-[calc(100vh-140px)] shadow-none sm:shadow-sm ${
            mobileView === "chat" ? "mobile-view-chat" : "mobile-view-list"
          }`}
        >
          {/* ═══════════════════════════════════════════════
              LEFT COLUMN: Structured Society Contacts & Threads
             ═══════════════════════════════════════════════ */}
          <aside
            className={`messages-sidebar w-full lg:w-84 xl:w-96 bg-white dark:bg-[#0f1011] border-r border-slate-200/80 dark:border-[#23252a] flex flex-col shrink-0 ${
              mobileView === "chat" ? "hidden lg:flex" : "flex"
            }`}
          >
            {/* Thread Header, Search & Structured Category Pills */}
            <div className="p-3 sm:p-3.5 border-b border-slate-100 dark:border-[#23252a] space-y-2.5 shrink-0 bg-white dark:bg-[#0f1011]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-900 dark:text-white">
                  Conversations
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800/80 px-2 py-0.5 rounded-full">
                  {filteredChannels.length} shown
                </span>
              </div>

              {/* Search Bar */}
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, level, VP, manager..."
                  className="w-full bg-slate-50 dark:bg-[#161718] border border-slate-200/80 dark:border-[#23252a] rounded-xl pl-3 pr-8 py-2 text-[12.5px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 dark:focus:border-blue-500/50 transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-white p-0.5 rounded-full"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Structured Society Category Pills (No Truncation, Intuitive Grouping) */}
              <div className="flex flex-wrap gap-1.5">
                {sidebarTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const TabIcon = tab.icon;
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
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap ${
                        active
                          ? "bg-[#2563eb] text-white border-[#2563eb] font-semibold shadow-2xs"
                          : "bg-slate-50 dark:bg-[#161718] text-slate-600 dark:text-zinc-400 border-slate-200/80 dark:border-[#23252a] hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700 font-medium"
                      }`}
                    >
                      {TabIcon && <TabIcon className="w-3 h-3 shrink-0" />}
                      <span>{tab.label}</span>
                      {tab.badge > 0 ? (
                        <span
                          className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded-full ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {tab.badge}
                        </span>
                      ) : tab.count > 0 ? (
                        <span
                          className={`text-[10px] ${
                            active ? "text-blue-100" : "text-slate-400 dark:text-zinc-500"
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
                <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100 dark:border-[#1c1e22]">
                  <button
                    type="button"
                    onClick={() => setSelectedOtherFunction("all")}
                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                      selectedOtherFunction === "all"
                        ? "bg-slate-900 text-white dark:bg-zinc-200 dark:text-zinc-950"
                        : "bg-slate-100 dark:bg-[#161718] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    All Teams
                  </button>
                  {otherFunctionList.map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => setSelectedOtherFunction(fn)}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                        selectedOtherFunction === fn
                          ? "bg-slate-900 text-white dark:bg-zinc-200 dark:text-zinc-950"
                          : "bg-slate-100 dark:bg-[#161718] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {getShortFunctionLabel(fn)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Thread List (Sectioned in All view, flat in focused tabs/search) */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingChannels ? (
                <div className="p-8 text-center">
                  <div className="w-5 h-5 border-2 border-slate-200 dark:border-zinc-700 border-t-[#2563eb] rounded-full animate-spin mx-auto" />
                  <span className="text-[12px] text-slate-400 dark:text-zinc-500 mt-2 block">
                    Loading conversations...
                  </span>
                </div>
              ) : filteredChannels.length === 0 ? (
                <div className="p-8 text-center text-slate-400 dark:text-zinc-500 text-[12.5px] space-y-2">
                  <MessageSquareQuote className="w-8 h-8 mx-auto text-slate-300 dark:text-zinc-600" />
                  <p>No matching contacts or conversations found.</p>
                </div>
              ) : groupedSections ? (
                groupedSections.map((section) => (
                  <div key={section.id} className="pb-2">
                    <div className="px-2.5 pt-2 pb-1 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                        {section.title}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-600">
                        {section.items.length}
                      </span>
                    </div>
                    <div className="space-y-0.5">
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
                ))
              ) : (
                filteredChannels.map((ch) => (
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
                ))
              )}
            </div>
          </aside>

          {/* ═══════════════════════════════════════════════
              RIGHT COLUMN: Main Chat & Message Stream Area
             ═══════════════════════════════════════════════ */}
          <section
            className={`messages-chat flex-1 flex flex-col bg-slate-50/50 dark:bg-[#08090a] min-w-0 min-h-0 ${
              mobileView === "list" ? "hidden lg:flex" : "flex"
            }`}
          >
            {/* ── Chat Header (Privacy-First: Avatar, Name, Short Position & Level ONLY) ── */}
            <div className="h-14 sm:h-16 px-3 sm:px-6 border-b border-slate-200/80 dark:border-[#23252a] flex items-center justify-between shrink-0 bg-white/95 dark:bg-[#0f1011]/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Mobile Back Button */}
                <button
                  onClick={() => setMobileView("list")}
                  className="messages-back-btn lg:hidden p-1.5 -ml-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#161718] transition-colors flex items-center gap-1"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-5 h-5" />
                  <span className="text-[12px] font-medium hidden sm:inline">Back</span>
                </button>

                <ChannelAvatar channel={activeChannelObj} size="md" />

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <h2 className="text-[13.5px] sm:text-[14.5px] font-semibold text-slate-900 dark:text-white truncate">
                      {activeChannelObj?.name || "Select a conversation"}
                    </h2>
                    {activeChannelObj?.isBroadcast ? (
                      <span className="text-[9px] sm:text-[9.5px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 uppercase tracking-wide shrink-0">
                        Public
                      </span>
                    ) : (
                      <PositionPill badge={activeChannelObj?.positionBadge} size="sm" />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] sm:text-[12px] text-slate-500 dark:text-zinc-400 truncate">
                    {activeChannelObj?.isBroadcast ? (
                      <span className="truncate">Public broadcast to all society members</span>
                    ) : activeChannelObj?.levelLabel ? (
                      <span className="truncate">{activeChannelObj.levelLabel}</span>
                    ) : (
                      <span className="truncate">Direct conversation</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Utility Actions */}
              <div className="flex items-center gap-1.5 sm:gap-2 text-slate-500 dark:text-zinc-400 shrink-0">
                <button
                  onClick={() => setIsChatSearchOpen((v) => !v)}
                  title="Search in this conversation"
                  className={`p-1.5 sm:p-2 rounded-xl border transition-all ${
                    isChatSearchOpen
                      ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-950 border-transparent shadow-xs"
                      : "bg-slate-50 dark:bg-[#161718] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-[#23252a] hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                {!activeChannelObj?.isBroadcast && (
                  <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#161718] border border-slate-200 dark:border-[#23252a]">
                    <button
                      onClick={() => setMsgStatusFilter("all")}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-medium transition-all ${
                        msgStatusFilter === "all"
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setMsgStatusFilter("pending")}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-medium transition-all ${
                        msgStatusFilter === "pending"
                          ? "bg-white dark:bg-zinc-800 text-amber-600 dark:text-amber-400 shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      Pending
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* In-Chat Search Bar Dropdown */}
            {isChatSearchOpen && (
              <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-white dark:bg-[#161718] border-b border-slate-200 dark:border-[#23252a] flex items-center gap-2 shrink-0">
                <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder="Filter messages in this conversation..."
                  className="flex-1 bg-transparent text-[13px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none"
                />
                {chatSearch && (
                  <button
                    onClick={() => setChatSearch("")}
                    className="text-slate-400 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* ── Message History Stream Container ── */}
            <div ref={msgListRef} className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 flex flex-col gap-3.5">
              {hasMoreMsgs && (
                <div className="text-center pb-2">
                  <button
                    onClick={handleLoadMoreMsgs}
                    disabled={loadingMoreMsgs}
                    className="text-[11.5px] font-medium px-4 py-1.5 rounded-xl border border-slate-200 dark:border-[#23252a] bg-white dark:bg-[#0f1011] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700 transition-all disabled:opacity-50 shadow-2xs"
                  >
                    {loadingMoreMsgs ? "Loading older messages..." : "↑ Load older messages"}
                  </button>
                </div>
              )}

              {visibleMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-400 dark:text-zinc-500 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#0f1011] border border-slate-200 dark:border-[#23252a] flex items-center justify-center text-slate-400 dark:text-zinc-500 shadow-2xs">
                    <MessageSquareQuote className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-[14px] font-semibold text-slate-700 dark:text-zinc-300">
                      {chatSearch ? "No messages matching search." : "No messages yet in this thread."}
                    </p>
                    <p className="text-[12.5px] text-slate-400 dark:text-zinc-500 mt-1 max-w-sm">
                      {selectedChannel === "broadcast"
                        ? "Society-wide announcements will appear here."
                        : `Send a message to start chatting with ${activeChannelObj?.name || "this member"}.`}
                    </p>
                  </div>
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

                  return (
                    <div key={msg.id} className="flex flex-col gap-2">
                      {showDateDivider && (
                        <div className="relative flex items-center justify-center my-3">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-200/80 dark:border-[#23252a]" />
                          </div>
                          <span className="relative text-[11px] font-medium text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800/90 px-3 py-0.5 rounded-full border border-slate-200 dark:border-[#23252a]">
                            {formatDateDivider(msg.created_at)}
                          </span>
                        </div>
                      )}

                      <div
                        className={`flex items-end gap-2 max-w-[92%] sm:max-w-[78%] ${
                          isMine ? "self-end flex-row-reverse" : "self-start"
                        }`}
                      >
                        {!isMine && (
                          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden shrink-0 mb-1 border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs bg-slate-100 dark:bg-zinc-800">
                            {msg.sender?.profile_image_url ? (
                              <img
                                src={msg.sender.profile_image_url}
                                alt={senderDisplayName}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  if (e.currentTarget.nextSibling) {
                                    e.currentTarget.nextSibling.style.display = "flex";
                                  }
                                }}
                              />
                            ) : null}
                            <div
                              className={`w-full h-full font-semibold flex items-center justify-center text-[10px] sm:text-[11px] ${
                                msg.sender?.profile_image_url ? "hidden" : "flex"
                              } ${
                                AVATAR_COLOR_PALETTES[
                                  (senderDisplayName.charCodeAt(0) + senderDisplayName.length) %
                                    AVATAR_COLOR_PALETTES.length
                                ]
                              }`}
                            >
                              {getInitials(senderDisplayName)}
                            </div>
                          </div>
                        )}

                        <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"}`}>
                          {!isMine && selectedChannel === "broadcast" && (
                            <div className="flex items-center gap-1.5 px-1">
                              <span className="text-[11px] sm:text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                                {senderDisplayName}
                              </span>
                              <PositionPill badge={senderBadge} size="xs" />
                            </div>
                          )}

                          <div
                            onClick={() => setPopupMsg(msg)}
                            className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-[13px] sm:text-[13.5px] leading-relaxed cursor-pointer transition-all duration-150 ${
                              isMine
                                ? "bg-slate-900 text-white dark:bg-[#2563eb] dark:text-white rounded-br-xs shadow-xs hover:bg-slate-800 dark:hover:bg-[#1d4ed8]"
                                : selectedChannel === "broadcast"
                                ? "bg-white dark:bg-[#0f1011] text-slate-900 dark:text-zinc-100 border border-amber-500/30 rounded-bl-xs shadow-xs hover:border-amber-500/50"
                                : "bg-white dark:bg-[#0f1011] text-slate-800 dark:text-zinc-100 border border-slate-200/90 dark:border-[#23252a] rounded-bl-xs shadow-xs hover:border-slate-300 dark:hover:border-zinc-700"
                            }`}
                          >
                            {renderMessageContent(msg.content)}
                          </div>

                          <div
                            className={`flex items-center gap-1.5 text-[10.5px] sm:text-[11px] text-slate-400 dark:text-zinc-500 px-1 ${
                              isMine ? "flex-row-reverse" : ""
                            }`}
                          >
                            <span>
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </span>

                            {isMine && <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />}

                            {selectedChannel !== "broadcast" && (
                              <StatusBadge status={msg.status || "pending"} size="xs" />
                            )}
                          </div>

                          {selectedChannel !== "broadcast" && (isReceiver || isAdmin) && (
                            <div className="pt-0.5">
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
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Bottom Input & Composer ── */}
            <div className="p-2.5 sm:p-4 bg-white dark:bg-[#0f1011] border-t border-slate-200/80 dark:border-[#23252a] shrink-0 sticky bottom-0 z-10">
              {!isStaff && selectedChannel === "broadcast" ? (
                <div className="text-center p-2.5 sm:p-3 text-[12px] sm:text-[12.5px] text-slate-600 dark:text-zinc-400 bg-slate-50 dark:bg-[#161718] rounded-xl border border-slate-200 dark:border-[#23252a]">
                  📢 Society announcements channel is read-only for members.
                </div>
              ) : (
                <form
                  onSubmit={handleSendMessage}
                  className="bg-slate-50 dark:bg-[#161718] border border-slate-200/90 dark:border-[#23252a] rounded-xl sm:rounded-2xl p-2 sm:p-2.5 focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-400 dark:focus-within:border-blue-500/50 transition-all space-y-1.5 shadow-2xs"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={
                        selectedChannel === "broadcast"
                          ? "Broadcast a public announcement..."
                          : `Message ${activeChannelObj?.name || "member"}...`
                      }
                      className="w-full bg-transparent text-[13px] sm:text-[13.5px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none px-2 py-1"
                    />

                    <button
                      type="submit"
                      disabled={!newMessage.trim()}
                      className="h-8 sm:h-9 px-3.5 sm:px-4 bg-slate-900 hover:bg-slate-800 text-white dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] font-medium text-[12.5px] sm:text-[13px] rounded-lg sm:rounded-xl transition-all disabled:opacity-40 flex items-center gap-1.5 shrink-0 shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 dark:text-zinc-500 px-2 border-t border-slate-200/60 dark:border-[#23252a]/60 pt-1 font-normal">
                    <span>Press ↵ Enter to send</span>
                    <span>
                      {selectedChannel === "broadcast"
                        ? "Public Broadcast"
                        : "Direct Message"}
                    </span>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
