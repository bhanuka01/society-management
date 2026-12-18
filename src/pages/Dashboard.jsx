import { useState, useEffect, useMemo } from "react";
import { supabase } from "../supabaseClient";
import { fetchWithCache, invalidateCache, CACHE_KEYS } from "../lib/queryCache";
import {
  Users,
  Calendar,
  Mail,
  Plus,
  ChevronRight,
  RefreshCw,
  ArrowRight,
  ArrowUpRight,
  QrCode,
  AlertCircle,
  CheckCircle2,
  MessageSquare,
} from "lucide-react";
import { StudentNameLink } from "../components/StudentProfileContext";
import CycleSelector from "../components/CycleSelector";

const getInitials = (name) => {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getRelativeTime = (timeString) => {
  if (!timeString) return "Recently";
  const now = new Date();
  const date = new Date(timeString);
  const diffMs = now - date;
  if (isNaN(diffMs)) return "Recently";
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const parseDateBox = (dateStr) => {
  if (!dateStr) return { month: "Oct", day: "28" };
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return { month: "Oct", day: "28" };
  const month = d.toLocaleDateString("en-US", { month: "short" });
  const day = d.getDate();
  return { month, day };
};

const formatShortDate = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function Dashboard({ onNavigate, isAdmin = false, theme }) {
  const isDark = theme
    ? theme === "dark"
    : typeof document !== "undefined"
    ? document.documentElement.classList.contains("dark")
    : true;

  const [stats, setStats] = useState({
    members: 0,
    events: 0,
    upcomingCount: 0,
    attendanceTotal: 0,
    avgTurnout: 0,
    pendingLetters: 0,
    pendingMembers: 0,
    lastEventName: null,
  });

  const [cohortLevels, setCohortLevels] = useState({
    y1: 0,
    y2: 0,
    y3: 0,
    y4: 0,
    total: 0,
  });
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [activityFilter, setActivityFilter] = useState("all");

  const formattedToday = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  async function loadData() {
    setLoading(true);
    const todayStr = new Date().toISOString().split("T")[0];

    try {
      const dashboardPayload = await fetchWithCache(
        CACHE_KEYS.DASHBOARD_STATS,
        async () => {
          const promises = [
            supabase.from("members").select("level, member_function"),
            supabase
              .from("events")
              .select("event_id", { count: "exact", head: true }),
            supabase
              .from("events")
              .select("event_id, name, date, time, flyer_url, is_public")
              .gte("date", todayStr)
              .order("date", { ascending: true })
              .limit(3),
            supabase
              .from("events")
              .select("event_id, name, date")
              .order("date", { ascending: false })
              .limit(6),
            supabase
              .from("profiles")
              .select(
                "st_id, full_name, status, created_at, members(level, profile_image_url)"
              )
              .eq("status", "approved")
              .order("created_at", { ascending: false })
              .limit(6),
            supabase
              .from("profiles")
              .select("id, full_name, st_id, status, created_at")
              .eq("status", "pending"),
            supabase
              .from("letter_requests")
              .select("id, status")
              .in("status", ["not start", "inprogress"]),
            supabase
              .from("letter_requests")
              .select("id, status, created_at, st_id, members(name)")
              .order("created_at", { ascending: false })
              .limit(8),
          ];

          const results = await Promise.allSettled(promises);
          const [
            membersRes,
            eventsCountRes,
            upcomingRes,
            lastEventsRes,
            profilesRes,
            pendingProfilesRes,
            pendingLettersRes,
            lettersRes,
          ] = results;

          const memberRows =
            membersRes.status === "fulfilled" && membersRes.value.data
              ? membersRes.value.data
              : [];
          const levels = {
            y1: 0,
            y2: 0,
            y3: 0,
            y4: 0,
            total: memberRows.length,
          };
          memberRows.forEach((m) => {
            const lvl = String(m.level);
            if (lvl === "1") levels.y1++;
            else if (lvl === "2") levels.y2++;
            else if (lvl === "3") levels.y3++;
            else if (lvl === "4") levels.y4++;
          });

          const totalEvents =
            eventsCountRes.status === "fulfilled"
              ? eventsCountRes.value.count || 0
              : 0;
          const upcomingData =
            upcomingRes.status === "fulfilled" && upcomingRes.value.data
              ? upcomingRes.value.data
              : [];
          const pendingProfiles =
            pendingProfilesRes.status === "fulfilled" &&
            pendingProfilesRes.value.data
              ? pendingProfilesRes.value.data
              : [];
          const pendingLetters =
            pendingLettersRes.status === "fulfilled" &&
            pendingLettersRes.value.data
              ? pendingLettersRes.value.data
              : [];
          const letterRows =
            lettersRes.status === "fulfilled" && lettersRes.value.data
              ? lettersRes.value.data
              : [];
          const recentEvents =
            lastEventsRes.status === "fulfilled" && lastEventsRes.value.data
              ? [...lastEventsRes.value.data].reverse()
              : [];

          let totalAtt = 0;
          let chartPoints = [];
          if (recentEvents.length > 0) {
            const eventIds = recentEvents.map((ev) => ev.event_id);
            const { data: attRows } = await supabase
              .from("attendance")
              .select("event_id")
              .eq("attend", "YES")
              .in("event_id", eventIds);

            const countMap = {};
            (attRows || []).forEach((r) => {
              countMap[r.event_id] = (countMap[r.event_id] || 0) + 1;
            });

            chartPoints = recentEvents.map((ev) => {
              const count = countMap[ev.event_id] || 0;
              totalAtt += count;
              return {
                name: ev.name,
                date: ev.date,
                count,
              };
            });
          }

          const avgTurnout =
            chartPoints.length > 0
              ? Math.round(totalAtt / chartPoints.length)
              : 0;

          const calculatedStats = {
            members: memberRows.length,
            events: totalEvents,
            upcomingCount: upcomingData.length,
            attendanceTotal: totalAtt,
            avgTurnout,
            pendingLetters: pendingLetters.length,
            pendingMembers: pendingProfiles.length,
            lastEventName:
              recentEvents.length > 0
                ? recentEvents[recentEvents.length - 1].name
                : null,
          };

          const activities = [];
          const approvedProfiles =
            profilesRes.status === "fulfilled" && profilesRes.value.data
              ? profilesRes.value.data
              : [];
          approvedProfiles.forEach((p) => {
            activities.push({
              id: `mem-${p.st_id}-${p.created_at}`,
              stId: p.st_id,
              entity: p.full_name || "New member",
              type: "member",
              activity: "Profile approved",
              status: "Approved",
              statusType: "success",
              timestamp: p.created_at,
            });
          });

          upcomingData.forEach((ev) => {
            activities.push({
              id: `evt-${ev.event_id}`,
              entity: ev.name,
              type: "event",
              activity: `Scheduled for ${formatShortDate(ev.date)}`,
              status: "Scheduled",
              statusType: "info",
              timestamp: ev.date || new Date().toISOString(),
            });
          });

          letterRows.forEach((l) => {
            const isIssued = l.status === "done" || l.status === "completed";
            const isInProgress = l.status === "inprogress";
            const isRejected = l.status === "rejected";

            activities.push({
              id: `let-${l.id}`,
              stId: l.st_id,
              entity: "Letter request",
              memberName: l.members?.name,
              type: "letter",
              activity: `Requested by ${l.members?.name || "Student"}`,
              status: isIssued
                ? "Issued"
                : isInProgress
                ? "Reviewing"
                : isRejected
                ? "Declined"
                : "Pending",
              statusType: isIssued
                ? "success"
                : isInProgress
                ? "warning"
                : isRejected
                ? "error"
                : "info",
              timestamp: l.created_at || new Date().toISOString(),
            });
          });

          activities.sort(
            (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
          );

          return {
            levels,
            upcomingData,
            chartPoints,
            calculatedStats,
            activities,
          };
        },
        30000
      );

      if (dashboardPayload) {
        setCohortLevels(dashboardPayload.levels);
        setUpcomingEvents(dashboardPayload.upcomingData);
        setChartData(dashboardPayload.chartPoints);
        setStats(dashboardPayload.calculatedStats);
        setRecentActivities(dashboardPayload.activities);
      }
    } catch (err) {
      console.error("Error loading dashboard data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [isAdmin]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === "all") return recentActivities.slice(0, 6);
    return recentActivities
      .filter((a) => a.type === activityFilter)
      .slice(0, 6);
  }, [recentActivities, activityFilter]);

  const totalPendingActions = stats.pendingMembers + stats.pendingLetters;

  const cohortRows = useMemo(() => {
    const rows = [
      { label: "Year 1", count: cohortLevels.y1 },
      { label: "Year 2", count: cohortLevels.y2 },
      { label: "Year 3", count: cohortLevels.y3 },
      { label: "Year 4", count: cohortLevels.y4 },
    ];
    const maxCount = Math.max(...rows.map((r) => r.count), 0);
    return rows.map((r) => ({
      ...r,
      pct:
        cohortLevels.total > 0
          ? Math.round((r.count / cohortLevels.total) * 100)
          : 0,
      isLargest: maxCount > 0 && r.count === maxCount,
    }));
  }, [cohortLevels]);

  // Neutral Graphite ramp tokens for long dashboard sessions
  const cardSurface = isDark
    ? "bg-[#19191b] border-[rgba(237,237,237,0.08)]"
    : "bg-white border-[rgba(23,23,23,0.08)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";
  const raisedSurface = isDark
    ? "bg-[#232325] border-[rgba(237,237,237,0.08)]"
    : "bg-[#f4f4f5] border-[rgba(23,23,23,0.08)]";
  const insetSurface = isDark
    ? "bg-[#141415] border-[rgba(237,237,237,0.08)]"
    : "bg-[#fafafa] border-[rgba(23,23,23,0.08)]";
  const hairline = isDark
    ? "border-[rgba(237,237,237,0.08)]"
    : "border-[rgba(23,23,23,0.08)]";
  const primaryText = isDark ? "text-[#ededed]" : "text-[#171717]";
  const secondaryText = isDark ? "text-[#a1a1a6]" : "text-[#525252]";
  const mutedText = isDark ? "text-[#85858b]" : "text-[#737373]";
  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#141415]"
      : "focus-visible:ring-offset-[#fafafa]");

  const primaryBtn = isDark
    ? `bg-[#ededed] text-[#141415] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] transition-[background-color,transform] duration-150 ${focusRing}`
    : `bg-[#171717] text-white hover:bg-[#262626] shadow-[0_1px_2px_rgba(0,0,0,0.06)] active:scale-[0.98] transition-[background-color,transform] duration-150 ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#232325] text-[#ededed] border border-[rgba(237,237,237,0.1)] hover:border-[rgba(237,237,237,0.2)] hover:bg-[#2a2a2d] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ${focusRing}`
    : `bg-white text-[#171717] border border-[rgba(23,23,23,0.12)] hover:border-[rgba(23,23,23,0.24)] hover:bg-[#f4f4f5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ${focusRing}`;

  const quickActions = [
    {
      id: "attendance",
      label: "QR check-in",
      meta: "Scan",
      icon: QrCode,
    },
    {
      id: "members",
      label: "Members",
      meta: String(stats.members),
      icon: Users,
    },
    {
      id: "letters",
      label: "Letter requests",
      meta: stats.pendingLetters > 0 ? `${stats.pendingLetters} pending` : "0",
      icon: Mail,
    },
    {
      id: "assistant",
      label: "AI assistant",
      meta: "Ask",
      icon: MessageSquare,
    },
  ];

  const filterTabs = [
    { id: "all", label: "All" },
    { id: "member", label: "Members" },
    { id: "event", label: "Events" },
    { id: "letter", label: "Letters" },
  ];

  return (
    <div
      className={`adss-landing w-full max-w-[1440px] mx-auto px-6 py-6 space-y-4 ${primaryText}`}
    >
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className={`dash-header pb-5 border-b ${hairline}`}>
        <div>
          <h1
            className={`text-[26px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
          >
            Dashboard
          </h1>
          <p className={`text-[12px] adss-mono mt-[4px] ${mutedText}`}>
            {formattedToday}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CycleSelector variant="toolbar" theme={theme} />

          <button
            type="button"
            onClick={() => {
              invalidateCache(CACHE_KEYS.DASHBOARD_STATS);
              loadData();
            }}
            disabled={loading}
            className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 ${secondaryBtn}`}
            title="Refresh dashboard data"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? "animate-spin" : ""} ${mutedText}`}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate("events")}
              className={`h-9 px-4 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Create event</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Compact Quick Actions Strip ─────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {quickActions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`h-11 px-3.5 rounded-[10px] border flex items-center justify-between gap-2 text-left cursor-pointer transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] ${cardSurface} ${
                isDark
                  ? "hover:border-[rgba(237,237,237,0.16)] hover:bg-[#1f1f22]"
                  : "hover:border-[rgba(23,23,23,0.16)] hover:bg-[#fafafa]"
              } ${focusRing}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${mutedText}`}
                  strokeWidth={1.5}
                />
                <span
                  className={`text-[13px] font-medium truncate ${primaryText}`}
                >
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`text-[12px] adss-mono ${mutedText}`}>
                  {item.meta}
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 ${mutedText}`}
                  strokeWidth={1.5}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Compact Pending Approvals Strip ─────────────────────────────────── */}
      <div
        className={`dash-banner px-4 py-3 rounded-[10px] border ${cardSurface}`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            {totalPendingActions > 0 ? (
              <AlertCircle
                className={`w-4 h-4 shrink-0 ${
                  isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                }`}
                strokeWidth={1.5}
              />
            ) : (
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                }`}
                strokeWidth={1.5}
              />
            )}
            <span className={`text-[13px] font-medium ${primaryText}`}>
              {totalPendingActions > 0
                ? "Pending approvals"
                : "All queues clear"}
            </span>
            <span
              className={`text-[12px] adss-mono ${
                totalPendingActions > 0
                  ? isDark
                    ? "text-[#e5484d]"
                    : "text-[#dc2626]"
                  : isDark
                  ? "text-[#4cc38a]"
                  : "text-[#16a34a]"
              }`}
            >
              {totalPendingActions > 0
                ? `${totalPendingActions} pending`
                : "Clear"}
            </span>
          </div>
          <span className={`text-[12px] adss-mono ${mutedText}`}>
            {totalPendingActions > 0
              ? `${stats.pendingMembers} member registration${
                  stats.pendingMembers === 1 ? "" : "s"
                } · ${stats.pendingLetters} letter request${
                  stats.pendingLetters === 1 ? "" : "s"
                }`
              : "No pending account reviews or letter requests"}
          </span>
        </div>

        {totalPendingActions > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {stats.pendingMembers > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("members", { memberView: "pending" })}
                className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${secondaryBtn}`}
              >
                <span>Review accounts ({stats.pendingMembers})</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
            {stats.pendingLetters > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("letters")}
                className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${secondaryBtn}`}
              >
                <span>Process letters ({stats.pendingLetters})</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── 4-Card Stat Row (Compact, Baseline-Aligned, Single-Line Meta) ───── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`p-4 rounded-[12px] border flex flex-col ${cardSurface}`}>
          <span className={`text-[13px] ${secondaryText}`}>Members</span>
          <div
            className={`text-[28px] font-medium leading-none adss-tabular mt-[10px] ${primaryText}`}
          >
            {stats.members}
          </div>
          <div className={`text-[12px] adss-mono truncate mt-[8px] ${mutedText}`}>
            Y1: {cohortLevels.y1} · Y2: {cohortLevels.y2} · Y3:{" "}
            {cohortLevels.y3} · Y4: {cohortLevels.y4}
          </div>
        </div>

        <div className={`p-4 rounded-[12px] border flex flex-col ${cardSurface}`}>
          <span className={`text-[13px] ${secondaryText}`}>Events</span>
          <div
            className={`text-[28px] font-medium leading-none adss-tabular mt-[10px] ${primaryText}`}
          >
            {stats.events}
          </div>
          <div className={`text-[12px] adss-mono truncate mt-[8px] ${mutedText}`}>
            {stats.upcomingCount} upcoming
          </div>
        </div>

        <div className={`p-4 rounded-[12px] border flex flex-col ${cardSurface}`}>
          <span className={`text-[13px] ${secondaryText}`}>
            Average turnout
          </span>
          <div
            className={`text-[28px] font-medium leading-none adss-tabular mt-[10px] ${primaryText}`}
          >
            {stats.avgTurnout > 0 ? stats.avgTurnout : "—"}
          </div>
          <div className={`text-[12px] adss-mono truncate mt-[8px] ${mutedText}`}>
            {chartData.length > 0
              ? `Last ${chartData.length} sessions`
              : "No sessions yet"}
          </div>
        </div>

        <div className={`p-4 rounded-[12px] border flex flex-col ${cardSurface}`}>
          <span className={`text-[13px] ${secondaryText}`}>Pending items</span>
          <div
            className={`text-[28px] font-medium leading-none adss-tabular mt-[10px] ${
              totalPendingActions > 0
                ? isDark
                  ? "text-[#e5484d]"
                  : "text-[#dc2626]"
                : primaryText
            }`}
          >
            {totalPendingActions}
          </div>
          <div className={`text-[12px] adss-mono truncate mt-[8px] ${mutedText}`}>
            Accounts and letters
          </div>
        </div>
      </div>

      {/* ── Main Content Grid (Left: 7 cols, Right: 5 cols) ─────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Primary Attendance Chart + Cohort Distribution */}
        <div className="lg:col-span-7 space-y-6">
          {/* Primary Chart: Attendance Trend */}
          <div className={`rounded-[12px] border p-6 space-y-5 ${cardSurface}`}>
            <div
              className={`flex items-center justify-between gap-4 pb-4 border-b ${hairline}`}
            >
              <div>
                <h2 className={`text-[15px] font-medium ${primaryText}`}>
                  Attendance trend
                </h2>
                <p className={`text-[12px] mt-0.5 ${mutedText}`}>
                  Checked-in attendees across recent sessions
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("events")}
                className={`text-[13px] inline-flex items-center gap-1 cursor-pointer rounded-[6px] transition-colors duration-150 ${secondaryText} ${
                  isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                } ${focusRing}`}
              >
                <span>All events</span>
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {chartData.length === 0 ? (
              <div
                className={`py-16 text-center text-[13px] flex flex-col items-center gap-3 ${mutedText}`}
              >
                <Calendar className="w-5 h-5" strokeWidth={1.5} />
                <span>No attendance records yet</span>
              </div>
            ) : (
              <div className="relative pt-2">
                {(() => {
                  const W = 560;
                  const H = 240;
                  const PX = 40;
                  const PY = 24;
                  const PB = 44;
                  const plotW = W - PX * 2;
                  const plotH = H - PY - PB;
                  const maxVal = Math.max(...chartData.map((d) => d.count), 1);
                  const ceil = Math.ceil(maxVal / 5) * 5 || 10;
                  const points = chartData.map((d, i) => ({
                    x:
                      PX +
                      (chartData.length === 1
                        ? plotW / 2
                        : (i / (chartData.length - 1)) * plotW),
                    y: PY + plotH - (d.count / ceil) * plotH,
                    ...d,
                  }));

                  const smoothPath = (pts) => {
                    if (pts.length < 2) return `M${pts[0].x},${pts[0].y}`;
                    if (pts.length === 2)
                      return `M${pts[0].x},${pts[0].y}L${pts[1].x},${pts[1].y}`;
                    let d = `M${pts[0].x},${pts[0].y}`;
                    for (let i = 0; i < pts.length - 1; i++) {
                      const p0 = pts[i - 1] || pts[i];
                      const p1 = pts[i];
                      const p2 = pts[i + 1];
                      const p3 = pts[i + 2] || p2;
                      const t = 0.35;
                      const cp1x = p1.x + (p2.x - p0.x) * t;
                      const cp1y = p1.y + (p2.y - p0.y) * t;
                      const cp2x = p2.x - (p3.x - p1.x) * t;
                      const cp2y = p2.y - (p3.y - p1.y) * t;
                      d += `C${cp1x},${cp1y},${cp2x},${cp2y},${p2.x},${p2.y}`;
                    }
                    return d;
                  };

                  const linePath = smoothPath(points);
                  const areaPath =
                    linePath +
                    `L${points[points.length - 1].x},${PY + plotH}L${
                      points[0].x
                    },${PY + plotH}Z`;
                  const gridLines = [0, 0.5, 1];

                  const accentStroke = isDark ? "#3b82f6" : "#2563eb";
                  const gridColor = isDark
                    ? "rgba(237,237,237,0.08)"
                    : "rgba(23,23,23,0.08)";
                  const axisColor = isDark ? "#85858b" : "#737373";
                  const labelColor = isDark ? "#a1a1a6" : "#525252";
                  const dotFill = isDark ? "#19191b" : "#ffffff";

                  return (
                    <svg
                      viewBox={`0 0 ${W} ${H}`}
                      className="w-full h-auto overflow-visible"
                      role="img"
                      aria-label="Attendance trend across recent society events"
                    >
                      <defs>
                        <linearGradient
                          id="adssAttendanceArea"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={accentStroke}
                            stopOpacity={isDark ? "0.14" : "0.12"}
                          />
                          <stop
                            offset="100%"
                            stopColor={accentStroke}
                            stopOpacity="0"
                          />
                        </linearGradient>
                      </defs>

                      {gridLines.map((frac, i) => {
                        const y = PY + plotH - frac * plotH;
                        const val = Math.round(frac * ceil);
                        return (
                          <g key={i}>
                            <line
                              x1={PX}
                              y1={y}
                              x2={PX + plotW}
                              y2={y}
                              stroke={gridColor}
                              strokeWidth="1"
                            />
                            <text
                              x={PX - 10}
                              y={y + 4}
                              fill={axisColor}
                              fontSize="11"
                              textAnchor="end"
                              fontFamily="'IBM Plex Mono', monospace"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      <path d={areaPath} fill="url(#adssAttendanceArea)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke={accentStroke}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {points.map((p, i) => {
                        const label =
                          p.name.length > 14
                            ? p.name.slice(0, 13) + "…"
                            : p.name;
                        const isHovered = hoveredPoint === i;
                        const tooltipX = Math.min(
                          Math.max(p.x - 48, PX),
                          W - PX - 96
                        );
                        return (
                          <g
                            key={i}
                            onMouseEnter={() => setHoveredPoint(i)}
                            onMouseLeave={() => setHoveredPoint(null)}
                            className="cursor-pointer"
                          >
                            {isHovered && (
                              <line
                                x1={p.x}
                                y1={PY}
                                x2={p.x}
                                y2={PY + plotH}
                                stroke={gridColor}
                                strokeWidth="1"
                                strokeDasharray="3,3"
                              />
                            )}

                            {/* Invisible hit area for easier hover */}
                            <circle cx={p.x} cy={p.y} r="14" fill="transparent" />

                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isHovered ? 5 : 3.5}
                              fill={isHovered ? accentStroke : dotFill}
                              stroke={accentStroke}
                              strokeWidth="2"
                            />

                            {isHovered && (
                              <g>
                                <rect
                                  x={tooltipX}
                                  y={Math.max(p.y - 34, 0)}
                                  width="96"
                                  height="24"
                                  rx="6"
                                  fill={isDark ? "#232325" : "#ffffff"}
                                  stroke={
                                    isDark
                                      ? "rgba(237,237,237,0.14)"
                                      : "rgba(23,23,23,0.14)"
                                  }
                                  strokeWidth="1"
                                />
                                <text
                                  x={tooltipX + 48}
                                  y={Math.max(p.y - 34, 0) + 16}
                                  fill={isDark ? "#ededed" : "#171717"}
                                  fontSize="11"
                                  textAnchor="middle"
                                  fontFamily="'IBM Plex Mono', monospace"
                                  fontWeight="500"
                                >
                                  {p.count} attendees
                                </text>
                              </g>
                            )}

                            <text
                              x={p.x}
                              y={PY + plotH + 20}
                              fill={labelColor}
                              fontSize="11"
                              textAnchor="middle"
                              fontFamily="'IBM Plex Sans', sans-serif"
                            >
                              {label}
                            </text>
                            <text
                              x={p.x}
                              y={PY + plotH + 36}
                              fill={axisColor}
                              fontSize="11"
                              textAnchor="middle"
                              fontFamily="'IBM Plex Mono', monospace"
                            >
                              {formatShortDate(p.date)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Cohort Distribution (Ranked Bars, Neutral Steps + Cobalt Lead) */}
          <div className={`rounded-[12px] border p-6 space-y-4 ${cardSurface}`}>
            <div
              className={`flex items-center justify-between gap-4 pb-4 border-b ${hairline}`}
            >
              <h2 className={`text-[15px] font-medium ${primaryText}`}>
                Cohort distribution
              </h2>
              <span className={`text-[12px] adss-mono ${mutedText}`}>
                {cohortLevels.total} members
              </span>
            </div>

            <div className="space-y-4">
              {cohortRows.map((item) => (
                <div key={item.label} className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className={secondaryText}>{item.label}</span>
                    <span className={`adss-mono ${primaryText}`}>
                      {item.count}{" "}
                      <span className={mutedText}>({item.pct}%)</span>
                    </span>
                  </div>
                  <div
                    className={`h-2 w-full rounded-[4px] overflow-hidden ${
                      isDark ? "bg-[#232325]" : "bg-[#f4f4f5]"
                    }`}
                  >
                    <div
                      className="h-full rounded-[4px]"
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: item.isLargest
                          ? isDark
                            ? "#3b82f6"
                            : "#2563eb"
                          : isDark
                          ? "#52525b"
                          : "#a1a1aa",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Upcoming Events + Recent Activity */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Events */}
          <div className={`rounded-[12px] border p-6 space-y-4 ${cardSurface}`}>
            <div
              className={`flex items-center justify-between gap-4 pb-4 border-b ${hairline}`}
            >
              <h2 className={`text-[15px] font-medium ${primaryText}`}>
                Upcoming events
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("events")}
                className={`text-[13px] inline-flex items-center gap-1 cursor-pointer rounded-[6px] transition-colors duration-150 ${secondaryText} ${
                  isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                } ${focusRing}`}
              >
                <span>View all</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {upcomingEvents.length === 0 ? (
              <div
                className={`py-8 text-center text-[13px] flex flex-col items-center gap-3 ${mutedText}`}
              >
                <Calendar className="w-5 h-5" strokeWidth={1.5} />
                <span>No upcoming public events</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate("events")}
                    className={`h-8 px-3 mt-1 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${secondaryBtn}`}
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                    <span>Schedule event</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingEvents.map((ev) => {
                  const dateBox = parseDateBox(ev.date);
                  return (
                    <button
                      key={ev.event_id}
                      type="button"
                      onClick={() => onNavigate("events")}
                      className={`w-full p-3 rounded-[8px] border flex items-center gap-4 text-left cursor-pointer transition-colors duration-150 ${insetSurface} ${
                        isDark
                          ? "hover:border-[rgba(237,237,237,0.16)] hover:bg-[#232325]"
                          : "hover:border-[rgba(23,23,23,0.16)] hover:bg-[#f4f4f5]"
                      } ${focusRing}`}
                    >
                      <div
                        className={`w-12 h-12 rounded-[6px] border flex flex-col items-center justify-center shrink-0 adss-mono ${raisedSurface}`}
                      >
                        <span
                          className={`text-[11px] leading-none ${
                            isDark ? "text-[#3b82f6]" : "text-[#2563eb]"
                          }`}
                        >
                          {dateBox.month}
                        </span>
                        <span
                          className={`text-[15px] font-medium leading-none mt-1 ${primaryText}`}
                        >
                          {dateBox.day}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-[14px] font-medium truncate ${primaryText}`}
                        >
                          {ev.name}
                        </div>
                        <div
                          className={`text-[12px] adss-mono truncate mt-0.5 ${mutedText}`}
                        >
                          {ev.time ? ev.time : "Time to be confirmed"}
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${mutedText}`}
                        strokeWidth={1.5}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className={`rounded-[12px] border p-6 space-y-4 ${cardSurface}`}>
            <div
              className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${hairline}`}
            >
              <h2 className={`text-[15px] font-medium ${primaryText}`}>
                Recent activity
              </h2>

              <div
                className={`flex items-center gap-1 p-1 rounded-[8px] border ${insetSurface}`}
                role="tablist"
                aria-label="Filter recent activity"
              >
                {filterTabs.map((tab) => {
                  const active = activityFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActivityFilter(tab.id)}
                      className={`px-2.5 py-1 text-[12px] rounded-[6px] transition-colors duration-150 cursor-pointer ${
                        active
                          ? isDark
                            ? "bg-[#232325] text-[#ededed] font-medium"
                            : "bg-white text-[#171717] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                          : `${mutedText} ${
                              isDark
                                ? "hover:text-[#ededed]"
                                : "hover:text-[#171717]"
                            }`
                      } ${focusRing}`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredActivities.length === 0 ? (
              <div className={`py-8 text-center text-[13px] ${mutedText}`}>
                No recent activity matches this filter
              </div>
            ) : (
              <div
                className={`divide-y ${
                  isDark
                    ? "divide-[rgba(237,237,237,0.08)]"
                    : "divide-[rgba(23,23,23,0.08)]"
                }`}
              >
                {filteredActivities.map((act) => (
                  <div
                    key={act.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full border flex items-center justify-center text-[12px] adss-mono shrink-0 ${raisedSurface} ${secondaryText}`}
                      >
                        {act.image ? (
                          <img
                            src={act.image}
                            alt=""
                            className="w-full h-full object-cover rounded-full"
                          />
                        ) : (
                          getInitials(act.entity)
                        )}
                      </div>
                      <div className="min-w-0">
                        {act.type === "member" && act.stId ? (
                          <div className="truncate max-w-[180px]">
                            <StudentNameLink
                              stId={act.stId}
                              name={act.entity}
                              size="sm"
                            />
                          </div>
                        ) : (
                          <div
                            className={`text-[13px] font-medium truncate max-w-[180px] ${primaryText}`}
                            title={act.entity}
                          >
                            {act.entity}
                          </div>
                        )}
                        <div
                          className={`text-[12px] truncate max-w-[210px] flex items-center gap-1 ${mutedText}`}
                        >
                          {act.type === "letter" && act.stId ? (
                            <>
                              <span>Requested by</span>
                              <StudentNameLink
                                stId={act.stId}
                                name={act.memberName || "Student"}
                                size="sm"
                                showIcon={false}
                                className={`!text-[12px] ${secondaryText}`}
                              />
                            </>
                          ) : (
                            <span>{act.activity}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-right adss-mono">
                      <span
                        className={`text-[12px] ${
                          act.statusType === "success"
                            ? isDark
                              ? "text-[#4cc38a]"
                              : "text-[#16a34a]"
                            : act.statusType === "warning"
                            ? isDark
                              ? "text-[#d99b26]"
                              : "text-[#b45309]"
                            : act.statusType === "error"
                            ? isDark
                              ? "text-[#e5484d]"
                              : "text-[#dc2626]"
                            : secondaryText
                        }`}
                      >
                        {act.status}
                      </span>
                      <span className={`text-[12px] hidden sm:inline ${mutedText}`}>
                        {getRelativeTime(act.timestamp)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
