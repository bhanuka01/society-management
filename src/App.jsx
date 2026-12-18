import { useState, useEffect, lazy, Suspense } from "react";
import { supabase } from "./supabaseClient";
import { attendanceLinkPrefix, contributionLinkPrefix, eventLinkReturnPath } from "./lib/attendanceLink";

// Code-split pages for high performance and fast initial load
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Members = lazy(() => import("./pages/Members"));
const Events = lazy(() => import("./pages/Events"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Committee = lazy(() => import("./pages/Committee"));
const Setup = lazy(() => import("./pages/Setup"));
const Access = lazy(() => import("./pages/Access"));
const MyInfo = lazy(() => import("./pages/MyInfo"));
const Messages = lazy(() => import("./pages/Messages"));
const Tasks = lazy(() => import("./pages/Tasks"));
const Landing = lazy(() => import("./pages/Landing"));
const PublicEvent = lazy(() => import("./pages/PublicEvent"));
const Notices = lazy(() => import("./pages/Notices"));
const PublicNotice = lazy(() => import("./pages/PublicNotice"));
const ScanAttendance = lazy(() => import("./pages/ScanAttendance"));
const AttendanceLink = lazy(() => import("./pages/AttendanceLink"));
const Letters = lazy(() => import("./pages/Letters"));
const AssistantPage = lazy(() => import("./pages/AssistantPage"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const Documents = lazy(() => import("./pages/Documents"));

import ChatWidget, { ChatWidgetTrigger } from "./components/ChatWidget";
import AdssAiIcon from "./components/AdssAiIcon";
import ErrorBoundary from "./components/ErrorBoundary";
import MobileNav from "./components/MobileNav";
import MinimalFooter from "./components/MinimalFooter";

function PageFallback() {
  return (
    <div style={{ display: "flex", minHeight: "50vh", alignItems: "center", justifyContent: "center", width: "100%" }}>
      <div style={{ width: "32px", height: "32px", border: "2px solid rgba(129, 140, 248, 0.2)", borderTop: "2px solid #818cf8", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
    </div>
  );
}
import {
  LayoutDashboard,
  Megaphone,
  UserCheck,
  CalendarCheck,
  Users,
  Briefcase,
  Calendar,
  Mail,
  FileText,
  ShieldCheck,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  FolderArchive
} from "lucide-react";
import "./App.css";

const NAV_SECTIONS = [
  {
    title: "Workspace",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "notices", label: "Notices", icon: Megaphone },
      { id: "my_info", label: "My credentials", icon: UserCheck },
      { id: "messages", label: "Messages", icon: Mail },
    ]
  },
  {
    title: "Operations",
    items: [
      { id: "events", label: "Events", icon: Calendar },
      { id: "attendance", label: "Attendance", icon: CalendarCheck },
      { id: "committee", label: "Committee", icon: Briefcase },
      { id: "letters", label: "Letter requests", icon: FileText },
      { id: "documents", label: "Documents", icon: FolderArchive },
    ]
  },
  {
    title: "Directory",
    items: [
      { id: "members", label: "Members", icon: Users },
      { id: "assistant", label: "Assistant", icon: MessageSquare },
      { id: "access", label: "Access control", icon: ShieldCheck },
    ]
  }
];

const NAV_ITEMS = NAV_SECTIONS.flatMap(s => s.items);

const ROLE_LABELS = {
  guest: "Guest",
  member: "Member",
  editor: "Editor",
  admin: "Admin",
};

const canEdit = (role) => role === "admin" || role === "editor";

// Helper to get allowed document categories for a member (supports legacy array and granular category map)
export const getMemberDocCategories = (stId, email, docAccessData) => {
  if (!docAccessData) return [];
  const myStId = (stId || "").trim().toUpperCase();
  const myEmail = (email || "").trim().toLowerCase();

  // 1. Array format (legacy): all categories allowed
  if (Array.isArray(docAccessData)) {
    const isPresent = docAccessData.some(id => {
      const val = (id || "").trim();
      return (myStId && val.toUpperCase() === myStId) ||
             (myEmail && val.toLowerCase() === myEmail);
    });
    return isPresent ? ["Events", "Budgets", "Permissions", "Guidance"] : [];
  }

  // 2. Object format (granular): { [key]: ["Guidance", "Permissions"] }
  if (typeof docAccessData === "object") {
    for (const [key, categories] of Object.entries(docAccessData)) {
      const normKey = (key || "").trim();
      if (
        (myStId && normKey.toUpperCase() === myStId) ||
        (myEmail && normKey.toLowerCase() === myEmail)
      ) {
        return Array.isArray(categories) ? categories : [];
      }
    }
  }

  return [];
};

// --- Profile cache for instant startup (like Facebook) ---
const PROFILE_CACHE_KEY = 'adss-profile-cache';
const getCachedProfile = () => { try { const c = localStorage.getItem(PROFILE_CACHE_KEY); return c ? JSON.parse(c) : null; } catch { return null; } };
const setCachedProfile = (p) => { try { localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(p)); } catch {} };
const clearCachedProfile = () => { try { localStorage.removeItem(PROFILE_CACHE_KEY); } catch {} };

// Check if Supabase has a stored auth token (synchronous localStorage read)
const hasStoredAuth = () => { try { const s = localStorage.getItem('adss-auth'); return s && JSON.parse(s)?.user; } catch { return false; } };

const getSystemTheme = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

const getInitialTheme = () => {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return getSystemTheme();
};

export default function App() {
  // Read cached profile synchronously on startup — instant dashboard, no loading screen
  const _cached = getCachedProfile();
  const _hasAuth = hasStoredAuth();
  const _isReturningUser = !!(_cached && _hasAuth && _cached.userId && _cached.userId === _hasAuth.id && (_cached.role !== "member" || !!_cached.stId));

  const [theme, setTheme] = useState(getInitialTheme);
  const [page, setPage] = useState(() => {
    if (_isReturningUser) {
      // Instantly set the correct page from cache
      return _cached.role === "member" ? "my_info" : "dashboard";
    }
    return "dashboard";
  });
  const [connected, setConnected] = useState(null);
  const [initialMemberView, setInitialMemberView] = useState("active");
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 768);
  const [session, setSession] = useState(() => {
    if (_isReturningUser) return _cached;  // Instant session from cache!
    return { role: "guest", stId: "", name: "", email: "", userId: "", status: "approved" };
  });
  // If we have a cached profile, skip loading entirely — dashboard renders instantly
  const [authLoading, setAuthLoading] = useState(!_isReturningUser);
  const [regEnabled, setRegEnabled] = useState(true);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [docAccessMembers, setDocAccessMembers] = useState([]);
  const [viewAsMember, setViewAsMember] = useState(false);
  const [pendingMsgCount, setPendingMsgCount] = useState(0);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const [currentHash, setCurrentHash] = useState(window.location.hash);

  useEffect(() => {
    const handleUrlChange = () => {
      setCurrentPath(window.location.pathname);
      setCurrentHash(window.location.hash);
    };
    window.addEventListener("popstate", handleUrlChange);
    window.addEventListener("hashchange", handleUrlChange);
    return () => {
      window.removeEventListener("popstate", handleUrlChange);
      window.removeEventListener("hashchange", handleUrlChange);
    };
  }, []);

  const isEventRoute = currentPath.startsWith("/event") || currentHash.startsWith("#/event") || currentHash.startsWith("#event");
  const isNoticeRoute = currentPath.startsWith("/notice") || currentHash.startsWith("#/notice") || currentHash.startsWith("#notice");
  const isScanAttendanceRoute = currentPath.startsWith("/scan-attendance") || currentHash.startsWith("#/scan-attendance") || currentHash.startsWith("#scan-attendance");
  const isAssistantRoute = currentPath.startsWith("/assistant") || currentHash.startsWith("#/assistant") || currentHash.startsWith("#assistant");
  const isPrivacyRoute = currentPath.startsWith("/privacy") || currentHash.startsWith("#/privacy") || currentHash.startsWith("#privacy");
  const isTermsRoute = currentPath.startsWith("/terms") || currentHash.startsWith("#/terms") || currentHash.startsWith("#terms");
  const isLoginRoute = currentPath === "/login" || currentHash === "#/login" || currentHash === "#login";
  const contribution = currentHash.startsWith(contributionLinkPrefix);
  const isEventLink = contribution || currentHash.startsWith(attendanceLinkPrefix);
  const isRegisterRoute = currentPath === "/register" || currentHash === "#/register" || currentHash === "#register";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.background = theme === "dark" ? "#08090a" : "#ffffff";
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", theme === "dark" ? "#08090a" : "#ffffff");
    }
  }, [theme]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = (e) => {
      try {
        const saved = localStorage.getItem("theme");
        if (saved === "light" || saved === "dark") return;
      } catch {}
      setTheme(e.matches ? "dark" : "light");
    };
    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => mediaQuery.removeEventListener("change", handleSystemThemeChange);
  }, []);

  useEffect(() => {
    supabase.from("members").select("count", { count: "exact", head: true })
      .then(({ error }) => setConnected(!error));

    const loadSettings = () => {
      supabase.from("system_settings").select("key, value").in("key", ["registration_enabled", "ai_feature_enabled", "document_access_members"])
        .then(({ data }) => {
          if (data) {
            const regSetting = data.find(s => s.key === "registration_enabled");
            const aiSetting = data.find(s => s.key === "ai_feature_enabled");
            const docSetting = data.find(s => s.key === "document_access_members");
            if (regSetting) setRegEnabled(regSetting.value === "true");
            if (aiSetting) setAiEnabled(aiSetting.value === "true");
            if (docSetting) {
              try {
                const parsed = JSON.parse(docSetting.value);
                setDocAccessMembers(parsed || {});
              } catch (_) {
                setDocAccessMembers({});
              }
            }
          }
        });
    };
    loadSettings();

    // Subscribe to system settings changes so permissions update in real-time
    const settingsSub = supabase
      .channel("app-system-settings-channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "system_settings" }, (payload) => {
        const record = payload.new;
        if (!record || !record.key) {
          loadSettings();
          return;
        }
        if (record.key === "registration_enabled") setRegEnabled(record.value === "true");
        if (record.key === "ai_feature_enabled") setAiEnabled(record.value === "true");
        if (record.key === "document_access_members") {
          try {
            const parsed = JSON.parse(record.value);
            setDocAccessMembers(parsed || {});
          } catch (_) {
            setDocAccessMembers({});
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(settingsSub);
    };
  }, []);

  /* ─ Pending message badge count ─ */
  useEffect(() => {
    if (!session.stId) { setPendingMsgCount(0); return; }

    const fetchCount = async () => {
      const { data } = await supabase
        .from("messages")
        .select("id", { count: "exact" })
        .eq("receiver_st_id", session.stId)
        .eq("status", "pending");
      setPendingMsgCount(data?.length ?? 0);
    };
    fetchCount();

    const sub = supabase
      .channel(`nav-pending-${session.stId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => fetchCount())
      .subscribe();

    return () => supabase.removeChannel(sub);
  }, [session.stId]);

  useEffect(() => {
    let alive = true;

    const checkOAuthUrlError = () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
        const hashParams = new URLSearchParams(hashStr);
        const errDesc = searchParams.get("error_description") || hashParams.get("error_description");
        const errCode = searchParams.get("error") || hashParams.get("error");
        if (errDesc || errCode) {
          const decoded = errDesc ? decodeURIComponent(errDesc.replace(/\+/g, " ")) : errCode;
          const isDbOrUnreg = /database error|not registered|student id|registration/i.test(decoded);
          const payload = {
            message: isDbOrUnreg
              ? "You are not registered, or your email does not match a registered Student ID. Please use the correct registered email or register first."
              : decoded,
            showRegister: isDbOrUnreg,
          };
          sessionStorage.setItem("adss-login-error", JSON.stringify(payload));
          const returnPath = eventLinkReturnPath(sessionStorage.getItem("adss-google-signin-attempt"));
          sessionStorage.removeItem("adss-google-signin-attempt");
          window.history.replaceState({}, "", returnPath || "/login");
          window.dispatchEvent(new Event("popstate"));
          window.dispatchEvent(new CustomEvent("adss-login-error", { detail: payload }));
        }
      } catch (_) {}
    };
    checkOAuthUrlError();

    const loadProfile = async (authSession) => {
      const user = authSession?.user;
      if (!user) {
        if (alive) {
          setSession({ role: "guest", stId: "", name: "", email: "", userId: "" });
          setViewAsMember(false);
          setPage("dashboard");
          setAuthLoading(false);
        }
        return;
      }

      let isGoogleAttempt = false;
      try {
        const attempt = sessionStorage.getItem("adss-google-signin-attempt");
        isGoogleAttempt = !!attempt;
        if (isGoogleAttempt) sessionStorage.removeItem("adss-google-signin-attempt");
        const returnPath = eventLinkReturnPath(attempt);
        if (returnPath && window.location.pathname === "/" && !window.location.hash) {
          window.history.replaceState({}, "", returnPath);
          window.dispatchEvent(new Event("popstate"));
        }
      } catch (_) {}
      const isGoogleUser =
        isGoogleAttempt ||
        user.app_metadata?.provider === "google" ||
        (Array.isArray(user.app_metadata?.providers) &&
          user.app_metadata.providers.includes("google") &&
          user.app_metadata?.provider !== "email");

      // ── Google OAuth sign-up: finish registration with the saved step-1 data ──
      let pendingReg = null;
      try {
        const raw = sessionStorage.getItem("adss-google-pending-reg");
        if (raw) {
          pendingReg = JSON.parse(raw);
          sessionStorage.removeItem("adss-google-pending-reg");
        }
      } catch (_) {}

      // Auth events can fire more than once; share one in-flight RPC so every call waits for it.
      if (pendingReg && pendingReg.full_name) {
        const isExec = pendingReg.member_type === "executive";
        window.__adssGoogleReg = supabase.rpc("complete_google_registration", {
          p_full_name: pendingReg.full_name,
          p_preferred_name: pendingReg.preferred_name || "",
          p_st_id: pendingReg.st_id || "",
          p_level: parseInt(pendingReg.level, 10) || 1,
          p_mobile: pendingReg.phone || "",
          p_membership_status: isExec ? "executive" : "member",
          p_member_function: isExec ? (pendingReg.executive_function || "") : (pendingReg.member_function || ""),
          p_st_position: isExec ? (pendingReg.executive_manager || "") : "Member",
          p_is_appeal: pendingReg.wants_appeal === "yes",
        }).then((res) => {
          if (res.error) {
            console.error("Google registration failed:", res.error);
            try { localStorage.setItem("adss-google-reg-error", res.error.message); } catch (_) {}
            alert("Registration could not be saved: " + res.error.message);
          }
          return res;
        });
      }
      if (window.__adssGoogleReg) {
        await window.__adssGoogleReg;
        pendingReg = pendingReg || { full_name: "done" };
      }

      const { data } = await supabase
        .from("profiles")
        .select("id, email, full_name, preferred_name, role, st_id, status")
        .eq("id", user.id)
        .maybeSingle();

      if (alive) {
        // Re-fetch profile if we just upserted registration data, to get the freshest row
        let freshData = data;
        if (pendingReg && pendingReg.full_name) {
          const { data: refetched } = await supabase
            .from("profiles")
            .select("id, email, full_name, preferred_name, role, st_id, status")
            .eq("id", user.id)
            .maybeSingle();
          if (refetched) freshData = refetched;
        }

        const profileStId = (freshData?.st_id || "").trim();
        let resolvedStId = profileStId;
        const userEmail = (freshData?.email || user.email || "").trim();
        const userRole = freshData?.role || "member";

        // Verify email and Student ID against members directory
        let memRecord = null;
        let memCheckError = null;
        if (userEmail) {
          try {
            const { data: memData, error: memErr } = await supabase
              .from("members")
              .select("st_id, email")
              .ilike("email", userEmail)
              .maybeSingle();
            memRecord = memData || null;
            memCheckError = memErr || null;
          } catch (err) {
            memCheckError = err;
          }
        }

        if (!resolvedStId && memRecord?.st_id) {
          resolvedStId = memRecord.st_id.trim();
          // Sync to profiles table via server-side RPC (profiles.st_id is locked against direct client edits)
          supabase
            .rpc("sync_own_profile_st_id")
            .then(() => {}, () => {});
        }

        const hasEmailAndStIdMismatch =
          userRole === "member" &&
          !memCheckError &&
          (
            !memRecord?.st_id ||
            !resolvedStId ||
            (profileStId && profileStId.toLowerCase() !== memRecord.st_id.trim().toLowerCase())
          );

        const isUnregisteredMemberSession =
          userRole === "member" &&
          (
            (isGoogleUser && (hasEmailAndStIdMismatch || !resolvedStId)) ||
            (!resolvedStId && (freshData?.status === "pending" || !freshData))
          );

        if (isUnregisteredMemberSession) {
          const loginErrPayload = {
            message: "You are not registered, or your email does not match a registered Student ID. Please use the correct registered email or register first.",
            showRegister: true,
          };
          try {
            sessionStorage.setItem("adss-login-error", JSON.stringify(loginErrPayload));
          } catch (_) {}
          try {
            await supabase.rpc("cleanup_unregistered_google_user");
          } catch (_) {}
          clearCachedProfile();
          try {
            await supabase.auth.signOut();
          } catch (_) {}
          if (alive) {
            setSession({ role: "guest", stId: "", name: "", email: "", userId: "" });
            setViewAsMember(false);
            setAuthLoading(false);
            window.history.replaceState({}, "", eventLinkReturnPath(window.location.hash) || "/login");
            window.dispatchEvent(new Event("popstate"));
            window.dispatchEvent(new CustomEvent("adss-login-error", { detail: loginErrPayload }));
          }
          return;
        }

        const userStatus = freshData?.status || (pendingReg ? "pending" : "approved");
        const profileData = {
          role: userRole,
          stId: resolvedStId,
          name: freshData?.preferred_name || freshData?.full_name || user.email || "",
          fullName: freshData?.full_name || "",
          preferredName: freshData?.preferred_name || "",
          email: userEmail,
          userId: user.id,
          status: userStatus,
        };
        setSession(profileData);
        setCachedProfile(profileData);  // Cache for instant startup next time
        setViewAsMember(false);
        setPage(prev => {
          const isStaff = userRole === "admin" || userRole === "editor";
          if (userStatus === "pending" || userStatus === "pending_editor_review") {
            return userRole === "member" ? "my_info" : "dashboard";
          }
          if (userRole === "member") {
            // Normal members are NEVER allowed to access dashboard or staff-only pages
            if (prev === "dashboard" || prev === "members" || prev === "access" || prev === "letters" || prev === "about") {
              return "my_info";
            }
          }
          if (prev === "about") {
            return "dashboard";
          }
          return prev;
        });
        setAuthLoading(false);

        // If user is already logged in and visits /login or /register, redirect to home
        const path = window.location.pathname;
        const hash = window.location.hash;
        if (path === "/login" || hash === "#/login" || hash === "#login" || path === "/register" || hash === "#/register" || hash === "#register") {
          window.history.replaceState({}, "", "/");
          window.dispatchEvent(new Event("popstate"));
        }
      }
    };

    supabase.auth.getSession().then(({ data }) => loadProfile(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, authSession) => {
      setAuthLoading(true);
      loadProfile(authSession);
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Auto-transition when an admin approves this user in real-time
  useEffect(() => {
    if (!session.userId || (session.status !== "pending" && session.status !== "pending_editor_review")) {
      return;
    }
    const profileSub = supabase
      .channel(`profile-status-${session.userId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${session.userId}` }, (payload) => {
        const updated = payload.new;
        if (updated && (updated.status === "approved" || updated.status === "active")) {
          const userRole = updated.role || session.role || "member";
          const updatedProfile = {
            ...session,
            status: updated.status,
            role: userRole,
            stId: updated.st_id || session.stId,
            name: updated.preferred_name || updated.full_name || session.name,
            fullName: updated.full_name || session.fullName,
            preferredName: updated.preferred_name || session.preferredName,
          };
          setCachedProfile(updatedProfile);
          setSession(updatedProfile);
          const isStaff = userRole === "admin" || userRole === "editor";
          setPage(isStaff ? "dashboard" : "my_info");
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(profileSub);
    };
  }, [session.userId, session.status]);

  const isRealStaff = canEdit(session.role);
  const effectiveRole = (viewAsMember && isRealStaff) ? "member" : session.role;
  const isEditor = canEdit(effectiveRole);
  const canAccessAi = isEditor || aiEnabled;

  // Active route guard: Non-editors (members) can NEVER view dashboard or staff-only pages
  useEffect(() => {
    if (session.role === "guest" || session.status === "pending" || session.status === "pending_editor_review" || session.status === "rejected") {
      return;
    }
    if (!isEditor && (page === "dashboard" || page === "members" || page === "access" || page === "letters")) {
      setPage("my_info");
    }
  }, [page, isEditor, session.role, session.status]);

  useEffect(() => {
    if (page !== "members") setInitialMemberView("active");
  }, [page]);

  const navigateSafe = (dest, { memberView = "active" } = {}) => {
    if (!isEditor && (dest === "dashboard" || dest === "members" || dest === "access" || dest === "letters")) {
      setPage("my_info");
    } else {
      if (dest === "members" && page !== "members") setInitialMemberView(memberView);
      setPage(dest);
    }
  };

  const pages = { dashboard: Dashboard, notices: Notices, members: Members, committee: Committee, events: Events, attendance: Attendance, access: Access, setup: Setup, my_info: MyInfo, profile: MyInfo, messages: Messages, tasks: Tasks, letters: Letters, assistant: AssistantPage, privacy: PrivacyPolicy, terms: TermsOfService, documents: Documents };

  // Fallback: If non-editor attempts to render dashboard or staff pages, render MyInfo
  const PageComponent = (!isEditor && (page === "dashboard" || page === "members" || page === "access" || page === "letters"))
    ? MyInfo
    : (pages[page] || (isEditor ? Dashboard : MyInfo));

  const handleRefreshStatus = async () => {
    setRefreshingStatus(true);
    try {
      const { data } = await supabase.auth.getSession();
      const user = data?.session?.user;
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, status, role, st_id, full_name, preferred_name, email")
          .eq("id", user.id)
          .maybeSingle();

        if (profile) {
          let resolvedStId = (profile.st_id || session.stId || "").trim();
          const userEmail = (profile.email || user.email || session.email || "").trim();

          if (!resolvedStId && userEmail) {
            try {
              const { data: memRecord } = await supabase
                .from("members")
                .select("st_id")
                .ilike("email", userEmail)
                .maybeSingle();
              if (memRecord?.st_id) {
                resolvedStId = memRecord.st_id.trim();
              }
            } catch (_) {}
          }

          const userRole = profile.role || "member";
          const userStatus = profile.status || "approved";
          const updatedProfile = {
            ...session,
            status: userStatus,
            role: userRole,
            stId: resolvedStId,
            name: profile.preferred_name || profile.full_name || session.name,
            fullName: profile.full_name || session.fullName || "",
            preferredName: profile.preferred_name || session.preferredName || "",
            email: userEmail,
            userId: user.id,
          };

          setCachedProfile(updatedProfile);
          setSession(updatedProfile);
          setViewAsMember(false);

          if (userStatus !== "pending" && userStatus !== "pending_editor_review") {
            const isStaff = userRole === "admin" || userRole === "editor";
            setPage(isStaff ? "dashboard" : "my_info");
          }
        }
      }
    } catch (err) {
      console.error("Error refreshing status:", err);
    } finally {
      setRefreshingStatus(false);
    }
  };

  const filterNavItem = (item) => {
    if (effectiveRole === "guest") {
      return item.id === "privacy" || item.id === "terms" || (item.id === "assistant" && canAccessAi);
    }
    if (item.id === "access") return effectiveRole === "admin";
    if (item.id === "letters") return isEditor;
    if (item.id === "my_info") return !!session.stId;
    if (item.id === "members") return isEditor;
    if (item.id === "assistant") return canAccessAi;
    if (item.id === "documents") {
      if (isEditor) return true;
      const allowedCats = getMemberDocCategories(session.stId, session.email, docAccessMembers);
      return allowedCats.length > 0;
    }
    return isEditor || item.id !== "dashboard";
  };

  const visibleNavItems = NAV_ITEMS.filter(filterNavItem);

  const visibleSections = NAV_SECTIONS.map(sec => ({
    ...sec,
    items: sec.items.filter(filterNavItem)
  })).filter(sec => sec.items.length > 0);


  const handleLogout = async () => {
    clearCachedProfile();  // Clear cached profile so next visit shows login
    await supabase.auth.signOut();
    setSession({ role: "guest", stId: "", name: "", email: "", userId: "", status: "approved" });
    setViewAsMember(false);
    setPage("dashboard");
  };

  const toggleTheme = () => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("theme", next);
      } catch {}
      return next;
    });
  };

  const handleToggleViewAsMember = () => {
    setViewAsMember(prev => {
      const nextVal = !prev;
      if (nextVal) {
        if (page === "dashboard" || page === "members" || page === "access") {
          setPage("my_info");
        }
      } else {
        if (page === "my_info") {
          setPage("dashboard");
        }
      }
      return nextVal;
    });
  };

  if (isEventRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <PublicEvent
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isNoticeRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <PublicNotice
          theme={theme}
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isScanAttendanceRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <ScanAttendance
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isPrivacyRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <PrivacyPolicy
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isTermsRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <TermsOfService
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isAssistantRoute) {
    if (!canAccessAi) {
      return (
        <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: "2rem", color: "var(--text)" }}>
          <div className="card" style={{ maxWidth: "440px", width: "100%", textAlign: "center", padding: "2.5rem 2rem", boxShadow: "var(--shadow-xl)" }}>
            <span className="material-symbols-outlined" style={{ fontSize: "48px", color: "var(--amber)", marginBottom: "1rem" }}>lock</span>
            <h2 style={{ margin: "0 0 8px 0", fontSize: "20px" }}>AI Assistant Disabled</h2>
            <p style={{ color: "var(--text3)", fontSize: "14px", margin: 0, lineHeight: 1.5 }}>
              The AI Assistant feature is currently disabled for members by an administrator.
            </p>
            <button
              className="btn btn-primary"
              style={{ marginTop: "1.5rem", width: "100%" }}
              onClick={() => {
                window.history.pushState({}, "", "/");
                window.dispatchEvent(new Event("popstate"));
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      );
    }
    return (
      <Suspense fallback={<PageFallback />}>
        <AssistantPage
          onBackToLanding={() => {
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
          role={effectiveRole}
          session={session}
          theme={theme}
        />
      </Suspense>
    );
  }

  // Keep the link in the address bar during password sign-in.
  if (isLoginRoute || (isEventLink && !authLoading && !session.userId)) {
    if (session.userId && session.role !== "guest") {
      window.history.replaceState({}, "", "/");
      window.dispatchEvent(new Event("popstate"));
      return null;
    }
    return (
      <Suspense fallback={<PageFallback />}>
        <Login
          theme={theme}
          eventLinkHash={isEventLink ? currentHash : null}
          onNavigate={(dest) => {
            window.history.pushState({}, "", dest === "register" ? "/register" : "/");
            window.dispatchEvent(new Event("popstate"));
          }}
          onLoginSuccess={(profileData) => {
            setSession(profileData);
            setCachedProfile(profileData);
            setViewAsMember(false);
            const isStaff = profileData.role === "admin" || profileData.role === "editor";
            setPage(isStaff ? "dashboard" : "my_info");
            if (isEventLink) return;
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (isRegisterRoute) {
    if (session.userId && session.role !== "guest") {
      window.history.replaceState({}, "", "/");
      window.dispatchEvent(new Event("popstate"));
      return null;
    }
    return (
      <Suspense fallback={<PageFallback />}>
        <Register
          theme={theme}
          regEnabled={regEnabled}
          onNavigate={(dest) => {
            window.history.pushState({}, "", dest === "login" ? "/login" : "/");
            window.dispatchEvent(new Event("popstate"));
          }}
          onRegisterSuccess={(profileData, isPending) => {
            setSession(profileData);
            setCachedProfile(profileData);
            setViewAsMember(false);
            const isStaff = profileData.role === "admin" || profileData.role === "editor";
            setPage(isStaff ? "dashboard" : "my_info");
            window.history.pushState({}, "", "/");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
      </Suspense>
    );
  }

  if (session.userId && (session.status === "pending" || session.status === "pending_editor_review")) {
    const isEditorialReview = session.status === "pending_editor_review";
    return (
      <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: "1.25rem 1rem", boxSizing: "border-box" }}>
        <div className="card" style={{ maxWidth: "480px", width: "100%", textAlign: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.3)", border: "1px solid var(--border)", padding: "1.75rem 1.25rem", boxSizing: "border-box", borderRadius: "16px" }}>
          <div className="page-header" style={{ marginBottom: "1.5rem" }}>
            <div className="icon" style={{ fontSize: "2.75rem", color: "var(--amber)", marginBottom: "0.75rem" }}>
              <span className="material-symbols-outlined" style={{ fontSize: "44px" }}>
                {isEditorialReview ? "rate_review" : "hourglass_top"}
              </span>
            </div>
            <h1 className="page-title" style={{ fontSize: "clamp(1.2rem, 4.5vw, 1.45rem)", fontWeight: 700, margin: "0 0 6px 0", lineHeight: 1.3, letterSpacing: "-0.015em" }}>
              {isEditorialReview ? "Registration Under Editorial Review" : "Registration Pending"}
            </h1>
            <p className="page-subtitle" style={{ fontSize: "13.5px", color: "var(--text3)", margin: 0, lineHeight: 1.5 }}>
              {isEditorialReview
                ? "Your application and placement skills assessment have been submitted."
                : "Your account is currently under review by an administrator or editor."}
            </p>
          </div>

          <div
            style={{
              textAlign: "left",
              marginBottom: "1.75rem",
              padding: "1rem 1.25rem",
              borderRadius: "12px",
              background: "rgba(0, 122, 255, 0.06)",
              border: "1px solid rgba(0, 122, 255, 0.18)",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              boxSizing: "border-box",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "2px", borderBottom: "1px solid rgba(0, 122, 255, 0.1)", paddingBottom: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text3)" }}>
                Name
              </span>
              <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--text)", wordBreak: "break-word" }}>
                {session.name || "—"}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "2px", borderBottom: "1px solid rgba(0, 122, 255, 0.1)", paddingBottom: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text3)" }}>
                Student ID
              </span>
              <span style={{ fontSize: "13.5px", fontWeight: 600, fontFamily: "var(--mono, monospace)", color: "var(--text)", wordBreak: "break-all" }}>
                {session.stId || "—"}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "2px", borderBottom: "1px solid rgba(0, 122, 255, 0.1)", paddingBottom: "8px" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text3)" }}>
                Email
              </span>
              <span style={{ fontSize: "13.5px", color: "var(--text)", wordBreak: "break-all" }}>
                {session.email || "—"}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px", paddingTop: "2px" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text3)" }}>
                Review Status
              </span>
              <div>
                <span className="badge badge-purple" style={{ display: "inline-block", fontSize: "11px", fontWeight: 600, letterSpacing: "0.04em", padding: "4px 10px", borderRadius: "6px" }}>
                  {isEditorialReview ? "PENDING EDITORIAL REVIEW" : (session.role || "MEMBER").toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          <p style={{ color: "var(--text3)", fontSize: "13.5px", margin: "0 0 1.75rem 0", lineHeight: "1.6" }}>
            {isEditorialReview
              ? "Registration submitted for editorial review. Your functional team will be assigned by the executive committee based on your skills assessment."
              : "Once approved, you will be granted access to the society portal. Thank you for your patience!"}
          </p>

          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap", width: "100%" }}>
            <button
              className="btn btn-primary"
              type="button"
              disabled={refreshingStatus}
              style={{ minWidth: "140px", flex: "1 1 140px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
              onClick={handleRefreshStatus}
            >
              <span className="material-symbols-outlined" style={{ fontSize: "18px", animation: refreshingStatus ? "spin 0.8s linear infinite" : "none" }}>
                refresh
              </span>
              {refreshingStatus ? "Checking..." : "Refresh Status"}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              style={{ minWidth: "100px", flex: "0 1 100px" }}
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (session.userId && session.status === "rejected") {
    return (
      <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: "1.25rem 1rem", boxSizing: "border-box" }}>
        <div className="card" style={{ maxWidth: "480px", width: "100%", textAlign: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.3)", border: "1px solid var(--border)", padding: "1.75rem 1.25rem", boxSizing: "border-box", borderRadius: "16px" }}>
          <div className="page-header" style={{ marginBottom: "1.5rem" }}>
            <div className="icon" style={{ fontSize: "2.75rem", color: "var(--red)", marginBottom: "0.75rem" }}>
              <span className="material-symbols-outlined" style={{ fontSize: "44px" }}>cancel</span>
            </div>
            <h1 className="page-title" style={{ fontSize: "clamp(1.2rem, 4.5vw, 1.45rem)", fontWeight: 700, margin: "0 0 6px 0", lineHeight: 1.3, letterSpacing: "-0.015em" }}>
              Registration Rejected
            </h1>
            <p className="page-subtitle" style={{ fontSize: "13.5px", color: "var(--text3)", margin: 0, lineHeight: 1.5 }}>
              Your registration request has been rejected by the administrator or editor
            </p>
          </div>

          <div style={{ textAlign: "center", marginBottom: "1.75rem", padding: "1rem", borderRadius: "12px", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.2)" }}>
            <p style={{ margin: 0, fontSize: "14px", fontWeight: "600", color: "var(--red)" }}>
              Your registration has been rejected.
            </p>
          </div>

          <p style={{ color: "var(--text3)", fontSize: "13.5px", marginBottom: "1.75rem", lineHeight: "1.6" }}>
            Please contact the society administrators if you believe this was in error or if you need to submit correct information.
          </p>

          <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
            <button className="btn btn-ghost" type="button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Only show minimal loading for first-time visitors (no cached profile)
  // Returning users NEVER see this — their dashboard renders instantly from cache
  if (authLoading && !session.userId) {
    return (
      <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "var(--bg)", flexDirection: "column", position: "relative" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: "32px", height: "32px", border: "3px solid var(--border)", borderTop: "3px solid var(--accent)", borderRadius: "50%", animation: "spin 0.6s linear infinite", margin: "0 auto 12px" }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
        <div style={{ position: "fixed", bottom: "24px", left: 0, right: 0 }}>
          <MinimalFooter session={session} />
        </div>
      </div>
    );
  }

  if (isEventLink) {
    return (
      <Suspense fallback={<PageFallback />}>
        <AttendanceLink
          key={`${session.userId}:${currentHash}`}
          contribution={contribution}
          token={currentHash.slice((contribution ? contributionLinkPrefix : attendanceLinkPrefix).length)}
          theme={theme}
        />
      </Suspense>
    );
  }

  if (session.role === "guest") {
    return (
      <Suspense fallback={<PageFallback />}>
        <Landing
          theme={theme}
          onThemeToggle={toggleTheme}
          regEnabled={regEnabled}
          aiEnabled={canAccessAi}
          onLoginClick={() => {
            window.history.pushState({}, "", "/login");
            window.dispatchEvent(new Event("popstate"));
          }}
          onRegisterClick={() => {
            window.history.pushState({}, "", "/register");
            window.dispatchEvent(new Event("popstate"));
          }}
        />
        {canAccessAi && (
          <ChatWidget
            role="guest"
            session={session}
            theme={theme}
            onNavigate={(dest) => {
              if (dest === "assistant") {
                window.history.pushState({}, "", "/assistant");
                window.dispatchEvent(new Event("popstate"));
              } else {
                setPage(dest);
              }
            }}
            currentPage="landing"
          />
        )}
      </Suspense>
    );
  }

  const showChatWidget = canAccessAi && page !== "assistant";

  return (
    <div className="app-shell">
      {/* Mobile-only Navigation: Top bar, Bottom bar, and Curved side drawer */}
      <MobileNav
        page={page}
        setPage={navigateSafe}
        visibleSections={visibleSections}
        session={session}
        pendingMsgCount={pendingMsgCount}
        theme={theme}
        toggleTheme={toggleTheme}
        isRealStaff={isRealStaff}
        viewAsMember={viewAsMember}
        handleToggleViewAsMember={handleToggleViewAsMember}
        handleLogout={handleLogout}
        connected={connected}
        canAccessAi={canAccessAi}
        assistantTrigger={showChatWidget && (
          <ChatWidgetTrigger className="sidebar-action-row mobile-assistant-trigger">
            <AdssAiIcon size={18} variant="brand" />
          </ChatWidgetTrigger>
        )}
      />

      <aside className={`sidebar ${sidebarOpen ? "open" : "collapsed"}`} aria-label="Main navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <img
              src={`${import.meta.env.BASE_URL}${theme === "dark" ? "logo_trans_light.png" : "logo_trans_dark.png"}`}
              className="logo-img"
              alt="ADSS Ruhuna"
            />
            {sidebarOpen && (
              <div className="logo-text">
                <span className="logo-title">ADSS Ruhuna</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {sidebarOpen ? (
              <PanelLeftClose size={16} strokeWidth={1.5} />
            ) : (
              <PanelLeftOpen size={16} strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Live Connection Status */}
        <div
          className="connection-badge"
          title={connected === null ? "Syncing" : connected ? "Synced" : "Offline"}
        >
          <span className={`dot ${connected === null ? "pending" : connected ? "ok" : "err"}`} />
          {sidebarOpen && (
            <span className="connection-label">
              {connected === null ? "Syncing" : connected ? "Synced" : "Offline"}
            </span>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav className="sidebar-nav">
          {visibleSections.map((section) => (
            <div key={section.title} className="sidebar-group">
              {sidebarOpen && (
                <div className="sidebar-group-title">
                  {section.title}
                </div>
              )}
              <div className="sidebar-group-items">
                {section.items.map(item => {
                  const IconComponent = item.icon;
                  const isActive = page === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`nav-item ${isActive ? "active" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => {
                        setPage(item.id);
                        if (window.innerWidth <= 768) setSidebarOpen(false);
                      }}
                      title={!sidebarOpen ? item.label : undefined}
                    >
                      <span className="nav-icon">
                        <IconComponent size={16} strokeWidth={1.5} />
                      </span>
                      {sidebarOpen && <span className="nav-label">{item.label}</span>}

                      {/* Pending message count */}
                      {item.id === "messages" && pendingMsgCount > 0 && sidebarOpen && (
                        <span className="nav-badge-count">
                          {pendingMsgCount > 99 ? "99+" : pendingMsgCount}
                        </span>
                      )}
                      {item.id === "messages" && pendingMsgCount > 0 && !sidebarOpen && (
                        <span className="nav-badge-dot" aria-label={`${pendingMsgCount} pending messages`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer Controls */}
        <div className="sidebar-footer">
          {showChatWidget && (
            <ChatWidgetTrigger className="sidebar-action-row">
              <span className="nav-icon">
                <AdssAiIcon size={16} variant="brand" />
              </span>
              {sidebarOpen && <span className="nav-label">AI Assistant</span>}
            </ChatWidgetTrigger>
          )}

          <button
            type="button"
            className="sidebar-action-row"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            <span className="nav-icon">
              {theme === "dark" ? <Moon size={16} strokeWidth={1.5} /> : <Sun size={16} strokeWidth={1.5} />}
            </span>
            {sidebarOpen && (
              <>
                <span className="nav-label">Appearance</span>
                <span className="sidebar-action-meta">
                  {theme === "dark" ? "Dark" : "Light"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            className="sidebar-action-row is-danger"
            onClick={session.role !== "guest" ? handleLogout : () => {
              window.history.pushState({}, "", "/login");
              window.dispatchEvent(new Event("popstate"));
              if (window.innerWidth <= 768) {
                setSidebarOpen(false);
              }
            }}
            title={session.role !== "guest" ? "Sign out" : "Sign in"}
          >
            <span className="nav-icon">
              <LogOut size={16} strokeWidth={1.5} />
            </span>
            {sidebarOpen && (
              <span className="nav-label">
                {session.role !== "guest" ? "Sign out" : "Sign in"}
              </span>
            )}
          </button>
        </div>
      </aside>

      <main className="main-content">
        <div className="page-wrapper">
          <ErrorBoundary key={page} onNavigate={navigateSafe}>
            <Suspense fallback={<PageFallback />}>
              <PageComponent
                onNavigate={navigateSafe}
                initialMemberView={initialMemberView}
                isAdmin={isEditor}
                role={effectiveRole}
                session={session}
                theme={theme}
                docAccessMembers={docAccessMembers}
                setDocAccessMembers={setDocAccessMembers}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {showChatWidget && (
        <ChatWidget
          role={effectiveRole}
          session={session}
          onNavigate={navigateSafe}
          theme={theme}
          floatingTrigger={false}
        />
      )}
    </div>
  );
}

