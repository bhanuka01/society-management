import { useState, useEffect } from "react";
import {
  Sun,
  Moon,
  Menu,
  X,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CalendarX2,
  QrCode,
  Users,
  FileText,
  Bell,
  Mail,
  LogIn,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import MinimalFooter from "../components/MinimalFooter";

// Deterministic 11x11 QR matrix for the hero gate pass preview
const QR_MATRIX = [
  "11111010111",
  "10001001101",
  "10101010101",
  "10001011001",
  "11111000111",
  "00000011000",
  "10110101101",
  "01001010010",
  "11111010110",
  "10001001011",
  "11111011101",
];

function HeroPortalOverview({
  isDark,
  nextEvent,
  loadingEvents,
  aiEnabled,
  onViewEvent,
  onScrollToEvents,
  onOpenAssistant,
}) {
  const surface = isDark
    ? "bg-[#11141c] border-[rgba(238,240,245,0.08)]"
    : "bg-white border-[rgba(17,24,39,0.08)] shadow-[0_8px_24px_rgba(17,24,39,0.06)]";
  const innerCard = isDark
    ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)]"
    : "bg-[#f5f7fa] border-[rgba(17,24,39,0.08)]";
  const raised = isDark
    ? "bg-[#1a1e28] border-[rgba(238,240,245,0.08)]"
    : "bg-[#eceff4] border-[rgba(17,24,39,0.08)]";
  const primaryText = isDark ? "text-[#eef0f5]" : "text-[#111827]";
  const secondaryText = isDark ? "text-[#a3a9b8]" : "text-[#4b5565]";
  const mutedText = isDark ? "text-[#7a8296]" : "text-[#6b7487]";
  const divider = isDark
    ? "border-[rgba(238,240,245,0.08)]"
    : "border-[rgba(17,24,39,0.08)]";
  const greenText = isDark ? "text-[#4cc38a]" : "text-[#15803d]";
  const greenDot = isDark ? "bg-[#4cc38a]" : "bg-[#15803d]";
  const accentText = isDark
    ? "text-[#3b82f6] hover:text-[#60a5fa]"
    : "text-[#2563eb] hover:text-[#1d4ed8]";
  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#0b0d14]"
      : "focus-visible:ring-offset-[#f5f7fa]");

  const formattedEventDate = nextEvent
    ? new Date(nextEvent.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const workflowSteps = [
    {
      num: "01",
      title: "Register with SC number",
      detail: "Create your verified student profile",
    },
    {
      num: "02",
      title: "Join workshops with QR",
      detail: "Receive a pass for venue check-in",
    },
    {
      num: "03",
      title: "Request official letters",
      detail: "Certificates and society notices",
    },
  ];

  return (
    <div
      className={`rounded-[16px] border overflow-hidden ${surface}`}
      aria-label="ADSS Ruhuna member portal overview"
    >
      {/* Window Header */}
      <div
        className={`h-12 px-4 border-b flex items-center justify-between gap-4 ${divider}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`text-[13px] font-medium truncate ${primaryText}`}>
            ADSS Member Portal
          </span>
          <span className={`text-[12px] adss-mono truncate ${mutedText}`}>
            Faculty of Science
          </span>
        </div>
        <span
          className={`text-[12px] adss-mono px-2 py-1 rounded-[4px] border shrink-0 ${raised} ${secondaryText}`}
        >
          Student portal
        </span>
      </div>

      {/* Overview Body */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-4">
        {/* Left: Live Next Public Event or Honest QR Gate Pass Info */}
        <div
          className={`sm:col-span-6 rounded-[12px] border p-4 flex flex-col justify-between gap-4 ${innerCard}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[12px] adss-mono ${mutedText}`}>
              {nextEvent ? "Next public event" : "Event check-in"}
            </span>
            {nextEvent ? (
              <span
                className={`inline-flex items-center gap-1.5 text-[12px] adss-mono ${greenText}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${greenDot}`} />
                Open
              </span>
            ) : (
              <span className={`text-[12px] adss-mono ${mutedText}`}>
                QR pass
              </span>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`w-20 h-20 rounded-[8px] p-2 border shrink-0 flex items-center justify-center ${
                isDark
                  ? "bg-[#eef0f5] border-[rgba(238,240,245,0.12)]"
                  : "bg-white border-[rgba(17,24,39,0.1)]"
              }`}
            >
              <svg
                viewBox="0 0 11 11"
                className="w-full h-full"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                {QR_MATRIX.map((row, y) =>
                  row.split("").map((cell, x) =>
                    cell === "1" ? (
                      <rect
                        key={`${x}-${y}`}
                        x={x}
                        y={y}
                        width={1}
                        height={1}
                        fill="#111827"
                      />
                    ) : null
                  )
                )}
              </svg>
            </div>

            <div className="min-w-0">
              {loadingEvents ? (
                <p className={`text-[13px] adss-mono ${mutedText}`}>
                  Checking schedule
                </p>
              ) : nextEvent ? (
                <>
                  <p
                    className={`text-[14px] font-medium leading-snug line-clamp-2 ${primaryText}`}
                  >
                    {nextEvent.name}
                  </p>
                  <p className={`text-[12px] adss-mono mt-1 ${secondaryText}`}>
                    {formattedEventDate}
                    {nextEvent.time ? ` · ${nextEvent.time}` : ""}
                  </p>
                  <p className={`text-[12px] mt-1 ${mutedText}`}>
                    QR gate pass issued on registration
                  </p>
                </>
              ) : (
                <>
                  <p className={`text-[14px] font-medium leading-snug ${primaryText}`}>
                    Personal QR gate pass
                  </p>
                  <p className={`text-[12px] leading-[1.5] mt-1 ${secondaryText}`}>
                    Issued automatically when you register for an upcoming workshop
                  </p>
                </>
              )}
            </div>
          </div>

          <div
            className={`pt-3 border-t flex items-center justify-between gap-2 text-[12px] adss-mono ${divider}`}
          >
            <span className={mutedText}>
              {nextEvent ? "Registration" : "Schedule"}
            </span>
            {nextEvent ? (
              <button
                type="button"
                onClick={() => onViewEvent(nextEvent.event_id)}
                className={`inline-flex items-center gap-1 font-medium cursor-pointer rounded-[4px] transition-colors duration-150 ${accentText} ${focusRing}`}
              >
                <span>View details</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onScrollToEvents}
                className={`inline-flex items-center gap-1 font-medium cursor-pointer rounded-[4px] transition-colors duration-150 ${accentText} ${focusRing}`}
              >
                <span>Browse events</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {/* Right: Member Workflow & Portal Services */}
        <div className="sm:col-span-6 flex flex-col gap-4">
          {/* 3-Step Member Workflow */}
          <div className={`rounded-[12px] border p-4 ${innerCard}`}>
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <span className={`text-[12px] ${mutedText}`}>
                Member workflow
              </span>
              <span className={`text-[12px] adss-mono ${mutedText}`}>
                3 steps
              </span>
            </div>

            <ol className="flex flex-col gap-3">
              {workflowSteps.map((step) => (
                <li key={step.num} className="flex items-start gap-3">
                  <span
                    className={`text-[12px] adss-mono w-5 shrink-0 pt-0.5 ${mutedText}`}
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-[13px] font-medium leading-snug ${primaryText}`}
                    >
                      {step.title}
                    </p>
                    <p className={`text-[12px] leading-snug mt-0.5 ${mutedText}`}>
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Compact Portal Services Strip */}
          <div
            className={`rounded-[12px] border divide-y ${innerCard} ${
              isDark
                ? "divide-[rgba(238,240,245,0.08)]"
                : "divide-[rgba(17,24,39,0.08)]"
            }`}
          >
            <div className="px-4 py-3 flex items-center justify-between gap-2 text-[13px]">
              <span className={secondaryText}>Letters and certificates</span>
              <span className={`text-[12px] adss-mono ${greenText}`}>
                Online request
              </span>
            </div>
            {aiEnabled ? (
              <div className="px-4 py-3 flex items-center justify-between gap-2 text-[13px]">
                <span className={secondaryText}>Society AI assistant</span>
                <button
                  type="button"
                  onClick={onOpenAssistant}
                  className={`inline-flex items-center gap-1 text-[12px] adss-mono cursor-pointer rounded-[4px] transition-colors duration-150 ${accentText} ${focusRing}`}
                >
                  <span>Ask now</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            ) : (
              <div className="px-4 py-3 flex items-center justify-between gap-2 text-[13px]">
                <span className={secondaryText}>Society notices</span>
                <span className={`text-[12px] adss-mono ${mutedText}`}>
                  Member feed
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing({
  theme = "dark",
  onThemeToggle,
  onLoginClick,
  onRegisterClick,
  regEnabled = true,
  aiEnabled = true,
}) {
  const isDark = theme === "dark";
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const todayStr = new Date().toISOString().split("T")[0];

        let { data, error } = await supabase
          .from("events")
          .select(
            "event_id, name, date, time, flyer_url, description, is_public"
          )
          .or("is_public.is.null,is_public.eq.true")
          .gte("date", todayStr)
          .order("date", { ascending: true })
          .limit(3);

        if (!error && (!data || data.length === 0)) {
          const recentRes = await supabase
            .from("events")
            .select(
              "event_id, name, date, time, flyer_url, description, is_public"
            )
            .or("is_public.is.null,is_public.eq.true")
            .order("date", { ascending: false })
            .limit(3);

          if (!recentRes.error && recentRes.data) {
            data = recentRes.data;
          }
        }

        if (!error && data) {
          setUpcomingEvents(data);
        }
      } catch (err) {
        console.error("Error fetching landing events:", err);
      } finally {
        setLoadingEvents(false);
      }
    };
    fetchEvents();
  }, []);

  const navigateTo = (path) => {
    setMobileMenuOpen(false);
    window.history.pushState({ path }, "", path);
    window.dispatchEvent(new Event("popstate"));
  };

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleLogin = () => {
    setMobileMenuOpen(false);
    if (onLoginClick) {
      onLoginClick();
    } else {
      navigateTo("/login");
    }
  };

  const handleRegister = () => {
    setMobileMenuOpen(false);
    if (onRegisterClick) {
      onRegisterClick();
    } else {
      navigateTo("/register");
    }
  };

  // Ink neutral ramp tokens
  const pageBg = isDark ? "bg-[#0b0d14] text-[#eef0f5]" : "bg-[#f5f7fa] text-[#111827]";
  const cardBg = isDark
    ? "bg-[#11141c] border-[rgba(238,240,245,0.08)]"
    : "bg-white border-[rgba(17,24,39,0.08)] shadow-[0_1px_2px_rgba(17,24,39,0.05)]";
  const raisedBg = isDark
    ? "bg-[#1a1e28] border-[rgba(238,240,245,0.08)]"
    : "bg-[#eceff4] border-[rgba(17,24,39,0.08)]";
  const hairline = isDark
    ? "border-[rgba(238,240,245,0.08)]"
    : "border-[rgba(17,24,39,0.08)]";
  const primaryText = isDark ? "text-[#eef0f5]" : "text-[#111827]";
  const secondaryText = isDark ? "text-[#a3a9b8]" : "text-[#4b5565]";
  const mutedText = isDark ? "text-[#7a8296]" : "text-[#6b7487]";
  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#0b0d14]"
      : "focus-visible:ring-offset-[#f5f7fa]");

  const primaryBtn = isDark
    ? `bg-[#eef0f5] text-[#0b0d14] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] transition-[background-color,transform] duration-150 ${focusRing}`
    : `bg-[#111827] text-white hover:bg-[#1f2937] shadow-[0_1px_2px_rgba(17,24,39,0.08)] active:scale-[0.98] transition-[background-color,transform] duration-150 ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#1a1e28] text-[#eef0f5] border border-[rgba(238,240,245,0.1)] hover:border-[rgba(238,240,245,0.2)] hover:bg-[#222736] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ${focusRing}`
    : `bg-white text-[#111827] border border-[rgba(17,24,39,0.12)] hover:border-[rgba(17,24,39,0.24)] hover:bg-[#f9fafb] shadow-[0_1px_2px_rgba(17,24,39,0.04)] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ${focusRing}`;

  const todayStr = new Date().toISOString().split("T")[0];
  const nextUpcomingEvent =
    upcomingEvents.find((ev) => ev.date >= todayStr) || null;

  return (
    <div
      className={`adss-landing min-h-screen relative overflow-x-hidden transition-colors duration-150 selection:bg-[#2563eb] selection:text-white ${pageBg}`}
    >
      {/* ── Fixed Top Navigation Bar ────────────────────────────────────────── */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b transition-colors duration-150 ${
          isDark
            ? "bg-[#0b0d14]/90 border-[rgba(238,240,245,0.08)]"
            : "bg-[#f5f7fa]/90 border-[rgba(17,24,39,0.08)]"
        }`}
      >
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className={`flex items-center gap-3 cursor-pointer shrink-0 rounded-[8px] ${focusRing}`}
          >
            <div
              className={`w-9 h-9 rounded-[8px] border flex items-center justify-center p-1 shrink-0 ${raisedBg}`}
            >
              <img
                alt="ADSS Ruhuna logo"
                className="w-full h-full object-contain"
                src={`${import.meta.env.BASE_URL}${
                  isDark ? "logo_trans_light.png" : "logo_trans_dark.png"
                }`}
              />
            </div>
            <span
              className={`text-[16px] font-semibold leading-none whitespace-nowrap ${primaryText}`}
            >
              ADSS Ruhuna
            </span>
          </button>

          {/* Center Navigation Links */}
          <nav
            aria-label="Primary"
            className={`hidden md:flex items-center gap-6 text-[14px] ${secondaryText}`}
          >
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className={`py-1 cursor-pointer transition-colors duration-150 rounded-[4px] ${focusRing} ${
                isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
              }`}
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("events")}
              className={`py-1 cursor-pointer transition-colors duration-150 rounded-[4px] ${focusRing} ${
                isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
              }`}
            >
              Events
            </button>
            {aiEnabled && (
              <button
                type="button"
                onClick={() => navigateTo("/assistant")}
                className={`py-1 cursor-pointer transition-colors duration-150 rounded-[4px] ${focusRing} ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                }`}
              >
                AI Assistant
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection("footer")}
              className={`py-1 cursor-pointer transition-colors duration-150 rounded-[4px] ${focusRing} ${
                isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
              }`}
            >
              Contact
            </button>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-3 shrink-0">
            {onThemeToggle && (
              <button
                type="button"
                onClick={onThemeToggle}
                className={`w-9 h-9 rounded-[8px] border flex items-center justify-center cursor-pointer transition-[background-color,border-color,color] duration-150 ${raisedBg} ${secondaryText} ${
                  isDark
                    ? "hover:text-[#eef0f5] hover:border-[rgba(238,240,245,0.18)]"
                    : "hover:text-[#111827] hover:border-[rgba(17,24,39,0.2)]"
                } ${focusRing}`}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              >
                {isDark ? (
                  <Sun className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleLogin}
              className={`hidden sm:inline-flex items-center h-9 px-3 text-[14px] font-medium cursor-pointer rounded-[8px] transition-colors duration-150 ${secondaryText} ${
                isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
              } ${focusRing}`}
            >
              Log in
            </button>

            <button
              type="button"
              onClick={regEnabled ? handleRegister : handleLogin}
              className={`h-9 px-4 rounded-[8px] text-[14px] font-medium cursor-pointer inline-flex items-center justify-center whitespace-nowrap ${primaryBtn}`}
            >
              {regEnabled ? "Join society" : "Member portal"}
            </button>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className={`md:hidden w-9 h-9 rounded-[8px] border flex items-center justify-center cursor-pointer transition-colors duration-150 ${raisedBg} ${secondaryText} ${focusRing}`}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Menu className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Panel */}
        {mobileMenuOpen && (
          <div
            className={`md:hidden border-t px-6 py-4 flex flex-col gap-2 ${
              isDark
                ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)]"
                : "bg-[#f5f7fa] border-[rgba(17,24,39,0.08)]"
            }`}
          >
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className={`h-10 px-3 rounded-[8px] text-left text-[14px] ${secondaryText} ${
                isDark ? "hover:bg-[#1a1e28] hover:text-[#eef0f5]" : "hover:bg-[#eceff4] hover:text-[#111827]"
              }`}
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("events")}
              className={`h-10 px-3 rounded-[8px] text-left text-[14px] ${secondaryText} ${
                isDark ? "hover:bg-[#1a1e28] hover:text-[#eef0f5]" : "hover:bg-[#eceff4] hover:text-[#111827]"
              }`}
            >
              Events
            </button>
            {aiEnabled && (
              <button
                type="button"
                onClick={() => navigateTo("/assistant")}
                className={`h-10 px-3 rounded-[8px] text-left text-[14px] ${secondaryText} ${
                  isDark ? "hover:bg-[#1a1e28] hover:text-[#eef0f5]" : "hover:bg-[#eceff4] hover:text-[#111827]"
                }`}
              >
                AI Assistant
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection("footer")}
              className={`h-10 px-3 rounded-[8px] text-left text-[14px] ${secondaryText} ${
                isDark ? "hover:bg-[#1a1e28] hover:text-[#eef0f5]" : "hover:bg-[#eceff4] hover:text-[#111827]"
              }`}
            >
              Contact
            </button>
            <button
              type="button"
              onClick={handleLogin}
              className={`h-10 px-3 rounded-[8px] text-left text-[14px] font-medium border-t mt-2 pt-2 ${hairline} ${primaryText}`}
            >
              Log in
            </button>
          </div>
        )}
      </header>

      <main>
        {/* ── Hero Section (Asymmetric Split + Portal Preview) ────────────────── */}
        <section className="pt-28 pb-16 md:pt-36 md:pb-24">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left: Quiet Context, Headline, Subhead, Two Actions */}
            <div className="lg:col-span-5 adss-enter">
              <p className={`text-[12px] adss-mono mb-4 ${mutedText}`}>
                University of Ruhuna · Faculty of Science
              </p>

              <h1
                className={`text-[36px] sm:text-[48px] lg:text-[56px] font-medium leading-[1.06] tracking-[-0.025em] ${primaryText}`}
              >
                Member portal for the Actuarial &amp; Data Science Society
              </h1>

              <p
                className={`text-[16px] sm:text-[18px] leading-[1.55] mt-6 max-w-[34rem] ${secondaryText}`}
              >
                Register for workshops with QR check-in, manage your student
                membership, request official letters and certificates, and
                follow society notices
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={regEnabled ? handleRegister : handleLogin}
                  className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${primaryBtn}`}
                >
                  <span>{regEnabled ? "Join society" : "Member login"}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>

                {regEnabled ? (
                  <button
                    type="button"
                    onClick={handleLogin}
                    className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${secondaryBtn}`}
                  >
                    <LogIn className="w-4 h-4" strokeWidth={1.5} />
                    <span>Log in</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => scrollToSection("events")}
                    className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${secondaryBtn}`}
                  >
                    <Calendar className="w-4 h-4" strokeWidth={1.5} />
                    <span>View events</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right: Member Portal Overview & Live Upcoming Event */}
            <div className="lg:col-span-7 adss-enter-delay">
              <HeroPortalOverview
                isDark={isDark}
                nextEvent={nextUpcomingEvent}
                loadingEvents={loadingEvents}
                aiEnabled={aiEnabled}
                onViewEvent={(eventId) => navigateTo(`/event?id=${eventId}`)}
                onScrollToEvents={() => scrollToSection("events")}
                onOpenAssistant={() => navigateTo("/assistant")}
              />
            </div>
          </div>
        </section>

        {/* ── Capabilities Section (Asymmetric Indexed Grid) ──────────────────── */}
        <section
          id="features"
          className={`py-20 md:py-24 border-t ${hairline}`}
        >
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div>
                <p className={`text-[12px] adss-mono mb-2 ${mutedText}`}>
                  Society portal
                </p>
                <h2
                  className={`text-[28px] sm:text-[32px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
                >
                  What the portal handles
                </h2>
              </div>
              <p className={`text-[14px] leading-[1.6] max-w-[380px] ${secondaryText}`}>
                Core tools built for student workshops, verified membership
                records, and official society correspondence
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* 01: Event Registration & QR Pass (Wide) */}
              <div
                className={`md:col-span-7 rounded-[12px] border p-6 flex flex-col justify-between gap-6 ${cardBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className={`text-[12px] adss-mono ${mutedText}`}>
                      01
                    </span>
                    <QrCode
                      className={`w-[18px] h-[18px] ${mutedText}`}
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className={`text-[18px] font-medium mb-2 ${primaryText}`}>
                    Event registration and QR pass
                  </h3>
                  <p className={`text-[14px] leading-[1.6] max-w-[460px] ${secondaryText}`}>
                    Browse upcoming workshops and seminars, register online, and
                    receive a personal QR gate pass for contactless check-in at
                    the venue.
                  </p>
                </div>

                {/* Inline Check-in Register */}
                <div
                  className={`rounded-[8px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px] adss-mono ${
                    isDark
                      ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)]"
                      : "bg-[#f5f7fa] border-[rgba(17,24,39,0.08)]"
                  }`}
                >
                  <span className={primaryText}>SC/YYYY/XXXXX</span>
                  <span className={mutedText}>Workshop QR pass</span>
                  <span
                    className={
                      isDark ? "text-[#4cc38a]" : "text-[#15803d]"
                    }
                  >
                    Verified at venue
                  </span>
                </div>
              </div>

              {/* 02: Member Profiles & Directory */}
              <div
                className={`md:col-span-5 rounded-[12px] border p-6 flex flex-col justify-between gap-6 ${cardBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className={`text-[12px] adss-mono ${mutedText}`}>
                      02
                    </span>
                    <Users
                      className={`w-[18px] h-[18px] ${mutedText}`}
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className={`text-[18px] font-medium mb-2 ${primaryText}`}>
                    Member profiles and directory
                  </h3>
                  <p className={`text-[14px] leading-[1.6] ${secondaryText}`}>
                    Create your verified student profile, keep your academic
                    details current, and connect with members across all batches.
                  </p>
                </div>
              </div>

              {/* 03: Official Letters & Certificates */}
              <div
                className={`md:col-span-5 rounded-[12px] border p-6 flex flex-col justify-between gap-6 ${cardBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className={`text-[12px] adss-mono ${mutedText}`}>
                      03
                    </span>
                    <FileText
                      className={`w-[18px] h-[18px] ${mutedText}`}
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className={`text-[18px] font-medium mb-2 ${primaryText}`}>
                    Letters and certificates
                  </h3>
                  <p className={`text-[14px] leading-[1.6] ${secondaryText}`}>
                    Request official society membership letters and workshop
                    participation certificates directly from your portal.
                  </p>
                </div>
              </div>

              {/* 04: Notices & AI Assistant (Wide) */}
              <div
                className={`md:col-span-7 rounded-[12px] border p-6 flex flex-col justify-between gap-6 ${cardBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className={`text-[12px] adss-mono ${mutedText}`}>
                      04
                    </span>
                    <Bell
                      className={`w-[18px] h-[18px] ${mutedText}`}
                      strokeWidth={1.5}
                    />
                  </div>
                  <h3 className={`text-[18px] font-medium mb-2 ${primaryText}`}>
                    Notices and AI assistant
                  </h3>
                  <p className={`text-[14px] leading-[1.6] max-w-[460px] ${secondaryText}`}>
                    Follow official society announcements in one feed and ask
                    the built-in assistant about events, committees, and
                    membership procedures.
                  </p>
                </div>

                {aiEnabled && (
                  <div>
                    <button
                      type="button"
                      onClick={() => navigateTo("/assistant")}
                      className={`inline-flex items-center gap-1.5 text-[14px] font-medium cursor-pointer rounded-[4px] transition-colors duration-150 ${
                        isDark
                          ? "text-[#3b82f6] hover:text-[#60a5fa]"
                          : "text-[#2563eb] hover:text-[#1d4ed8]"
                      } ${focusRing}`}
                    >
                      <span>Open AI Assistant</span>
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ── Society Events Section (Full-Color Flyers) ──────────────────────── */}
        <section
          id="events"
          className={`py-20 md:py-24 border-t ${hairline}`}
        >
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div>
                <p className={`text-[12px] adss-mono mb-2 ${mutedText}`}>
                  Public workshops and sessions
                </p>
                <h2
                  className={`text-[28px] sm:text-[32px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
                >
                  Society events
                </h2>
              </div>
              <p className={`text-[14px] leading-[1.6] max-w-[380px] ${secondaryText}`}>
                Public workshops, seminars, and networking sessions organized by
                the Actuarial &amp; Data Science Society
              </p>
            </div>

            {loadingEvents ? (
              <div
                className={`p-12 text-center adss-mono text-[13px] rounded-[12px] border ${cardBg} ${mutedText}`}
              >
                Loading society events
              </div>
            ) : upcomingEvents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {upcomingEvents.map((ev) => {
                  const formattedDate = new Date(ev.date).toLocaleDateString(
                    "en-US",
                    {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }
                  );
                  const todayStr = new Date().toISOString().split("T")[0];
                  const isFuture = ev.date >= todayStr;

                  return (
                    <article
                      key={ev.event_id}
                      className={`rounded-[12px] border overflow-hidden flex flex-col justify-between transition-colors duration-150 ${cardBg} ${
                        isDark
                          ? "hover:border-[rgba(238,240,245,0.18)]"
                          : "hover:border-[rgba(17,24,39,0.2)]"
                      }`}
                    >
                      <div>
                        {/* Full-Color Event Flyer */}
                        {ev.flyer_url ? (
                          <div
                            className={`h-52 overflow-hidden border-b ${hairline} ${
                              isDark ? "bg-[#07080d]" : "bg-[#eceff4]"
                            }`}
                          >
                            <img
                              src={ev.flyer_url}
                              alt={ev.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className={`h-52 border-b flex flex-col items-center justify-center p-6 text-center ${hairline} ${
                              isDark ? "bg-[#0b0d14]" : "bg-[#eceff4]"
                            }`}
                          >
                            <div
                              className={`w-10 h-10 rounded-[8px] border flex items-center justify-center mb-3 ${raisedBg} ${mutedText}`}
                            >
                              <Calendar className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <span className={`adss-mono text-[12px] ${mutedText}`}>
                              {formattedDate}
                            </span>
                          </div>
                        )}

                        <div className="p-6">
                          <div className="flex items-center justify-between gap-2 text-[12px] adss-mono mb-3">
                            <span className={mutedText}>{formattedDate}</span>
                            <span
                              className={
                                isFuture
                                  ? isDark
                                    ? "text-[#4cc38a]"
                                    : "text-[#16a34a]"
                                  : mutedText
                              }
                            >
                              {isFuture ? "Open registration" : "Past event"}
                            </span>
                          </div>

                          <h3
                            className={`text-[18px] font-medium leading-snug mb-2 ${primaryText}`}
                          >
                            {ev.name}
                          </h3>

                          <p
                            className={`text-[14px] line-clamp-2 leading-[1.6] ${secondaryText}`}
                          >
                            {ev.description ||
                              "Public session organized by the Actuarial & Data Science Society."}
                          </p>
                        </div>
                      </div>

                      <div className="px-6 pb-6 pt-0">
                        <button
                          type="button"
                          onClick={() => navigateTo(`/event?id=${ev.event_id}`)}
                          className={`w-full h-10 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${secondaryBtn}`}
                        >
                          <span>
                            {isFuture
                              ? "Register and view details"
                              : "View event details"}
                          </span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div
                className={`rounded-[12px] border p-12 text-center ${cardBg}`}
              >
                <div
                  className={`w-10 h-10 rounded-[8px] border flex items-center justify-center mx-auto mb-4 ${raisedBg} ${mutedText}`}
                >
                  <CalendarX2 className="w-[18px] h-[18px]" strokeWidth={1.5} />
                </div>
                <h3 className={`text-[16px] font-medium mb-2 ${primaryText}`}>
                  No public events scheduled
                </h3>
                <p
                  className={`text-[14px] max-w-[360px] mx-auto leading-[1.6] ${secondaryText}`}
                >
                  Check back for upcoming workshops or log in to view internal
                  member sessions.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ── Closing Call to Action ──────────────────────────────────────────── */}
        <section className={`py-20 border-t ${hairline}`}>
          <div className="max-w-[1200px] mx-auto px-6">
            <div
              className={`rounded-[16px] border p-8 md:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 ${cardBg}`}
            >
              <div className="max-w-[540px]">
                <h2
                  className={`text-[28px] sm:text-[32px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
                >
                  Join ADSS Ruhuna
                </h2>
                <p className={`text-[15px] leading-[1.6] mt-3 ${secondaryText}`}>
                  Connect with fellow students, take part in workshops and
                  competitions, and build practical foundations in actuarial and
                  data science
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={regEnabled ? handleRegister : handleLogin}
                  className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${primaryBtn}`}
                >
                  <span>
                    {regEnabled ? "Register for membership" : "Log in to portal"}
                  </span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>

                {regEnabled && (
                  <button
                    type="button"
                    onClick={handleLogin}
                    className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center cursor-pointer ${secondaryBtn}`}
                  >
                    Member login
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer id="footer" className={`border-t py-12 ${hairline}`}>
        <div className="max-w-[1200px] mx-auto px-6">
          <div
            className={`flex flex-col md:flex-row items-center justify-between gap-6 pb-8 border-b ${hairline}`}
          >
            {/* Brand */}
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-[8px] border flex items-center justify-center p-1 ${raisedBg}`}
              >
                <img
                  alt="ADSS Ruhuna logo"
                  className="w-full h-full object-contain"
                  src={`${import.meta.env.BASE_URL}${
                    isDark ? "logo_trans_light.png" : "logo_trans_dark.png"
                  }`}
                />
              </div>
              <span className={`text-[14px] font-medium ${primaryText}`}>
                Actuarial &amp; Data Science Society
              </span>
            </div>

            {/* Links */}
            <div
              className={`flex flex-wrap items-center justify-center gap-6 text-[14px] ${secondaryText}`}
            >
              <button
                type="button"
                onClick={() => scrollToSection("events")}
                className={`cursor-pointer transition-colors duration-150 ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                }`}
              >
                Events
              </button>
              <button
                type="button"
                onClick={handleLogin}
                className={`cursor-pointer transition-colors duration-150 ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                }`}
              >
                Member portal
              </button>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/privacy");
                }}
                className={`transition-colors duration-150 underline-offset-4 hover:underline ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                }`}
              >
                Privacy policy
              </a>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo("/terms");
                }}
                className={`transition-colors duration-150 underline-offset-4 hover:underline ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                }`}
              >
                Terms of service
              </a>
            </div>

            {/* Social Links */}
            <div className="flex items-center gap-2">
              <a
                href="https://www.facebook.com/adssruhuna"
                target="_blank"
                rel="noreferrer"
                className={`w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors duration-150 ${raisedBg} ${secondaryText} ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                } ${focusRing}`}
                title="Facebook"
                aria-label="ADSS Ruhuna on Facebook"
              >
                <svg
                  className="w-4 h-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
              </a>
              <a
                href="https://www.linkedin.com/company/actuarial-data-science-society-university-of-ruhuna/"
                target="_blank"
                rel="noreferrer"
                className={`w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors duration-150 ${raisedBg} ${secondaryText} ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                } ${focusRing}`}
                title="LinkedIn"
                aria-label="ADSS Ruhuna on LinkedIn"
              >
                <svg
                  className="w-4 h-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45c-.89 0-1.61.72-1.61 1.61s.72 1.61 1.61 1.61a1.61 1.61 0 0 0 0-3.22z" />
                </svg>
              </a>
              <a
                href="mailto:adss@sci.ruh.ac.lk"
                className={`w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors duration-150 ${raisedBg} ${secondaryText} ${
                  isDark ? "hover:text-[#eef0f5]" : "hover:text-[#111827]"
                } ${focusRing}`}
                title="Email"
                aria-label="Email ADSS Ruhuna"
              >
                <Mail className="w-4 h-4" strokeWidth={1.5} />
              </a>
            </div>
          </div>

          <div className={`pt-6 text-center text-[12px] adss-mono ${mutedText}`}>
            © {new Date().getFullYear()} ADSS Ruhuna
          </div>

          <MinimalFooter session={null} isDark={isDark} className="pt-4" />
        </div>
      </footer>
    </div>
  );
}
