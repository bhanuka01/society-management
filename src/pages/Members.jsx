import { useState, useEffect, useMemo } from "react";
import { supabase } from "../supabaseClient";
import Pagination, { PAGE_SIZE } from "../components/Pagination";
import StudentProfileModal from "../components/StudentProfileModal";
import { StudentNameLink } from "../components/StudentProfileContext";
import {
  Users,
  Plus,
  Upload,
  Download,
  TrendingUp,
  SlidersHorizontal,
  Copy,
  Check,
  Edit3,
  Trash2,
  Eye,
  CheckCircle2,
  XCircle,
  X,
  ExternalLink,
  Clock,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  FileSpreadsheet,
  Phone,
  Shield,
  Tag,
  Award,
} from "lucide-react";
import {
  OFFICIAL_FUNCTIONAL_TEAMS,
  EXECUTIVE_FUNCTION_MANAGERS,
  EXECUTIVE_FUNCTION_VICE_PRESIDENTS,
  EXECUTIVE_COMMITTEE_ROLE,
  DEFAULT_FUNCTION_AVAILABILITY,
  normalizeFunctionName,
  SkillsAssessmentReview,
} from "../components/PlacementQuestionnaire";
import {
  NotionFilterControl,
  NotionActiveFilterBar,
  EMPTY_MEMBER_FILTERS,
  hasActiveMemberFilters,
  applyMemberFilters,
} from "../components/NotionMemberFilter";

const EMPTY_FORM = {
  st_id: "",
  name: "",
  preferred_name: "",
  level: "",
  st_position: "",
  member_function: "",
  email: "",
  mobile_number: "",
  profile_image_url: "",
  linkedin_url: "",
  role: "member",
};

const getInitials = (name) => {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const parseLevelQuery = (rawQuery) => {
  const normalized = (rawQuery || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;

  if (normalized === "alumni") {
    return { type: "alumni" };
  }

  const numericMatch = normalized.match(/^(?:(?:level|lvl|year|l|y)\s*)?(\d+)$/);
  if (numericMatch) {
    const level = parseInt(numericMatch[1], 10);
    if (level >= 1 && level <= 10) {
      return { type: "exact", level };
    }
    return null;
  }

  const romanMap = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
  const romanMatch = normalized.match(/^(?:level|lvl|year)\s+(i|ii|iii|iv|v|vi)$/);
  if (romanMatch) {
    return { type: "exact", level: romanMap[romanMatch[1]] };
  }

  return null;
};

const buildMemberSearchFilter = (searchText) => {
  const q = searchText.trim();
  const filters = [
    `st_id.ilike.%${q}%`,
    `name.ilike.%${q}%`,
    `preferred_name.ilike.%${q}%`,
    `st_position.ilike.%${q}%`,
    `member_function.ilike.%${q}%`,
  ];

  const levelQuery = parseLevelQuery(q);
  if (levelQuery?.type === "exact") {
    filters.push(`level.eq.${levelQuery.level}`);
  } else if (levelQuery?.type === "alumni") {
    filters.push("level.gt.4");
  }

  return filters.join(",");
};

function parseCSV(text) {
  const lines = [];
  let row = [""];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push("");
    } else if ((char === "\r" || char === "\n") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        i++;
      }
      lines.push(row);
      row = [""];
    } else {
      row[row.length - 1] += char;
    }
  }
  if (row.length > 1 || row[0] !== "") {
    lines.push(row);
  }
  return lines.filter((r) => r.length > 0 && r.some((cell) => cell.trim() !== ""));
}

function mapHeaders(headers) {
  const mapping = {
    st_id: -1,
    name: -1,
    preferred_name: -1,
    level: -1,
    st_position: -1,
    member_function: -1,
    email: -1,
    mobile_number: -1,
    profile_image_url: -1,
    linkedin_url: -1,
  };
  headers.forEach((h, index) => {
    const clean = h.trim().toLowerCase().replace(/[\s_-]/g, "");
    if (["stid", "studentid", "id", "stno", "studentno", "regno", "registrationno"].includes(clean)) {
      if (mapping.st_id === -1) mapping.st_id = index;
    } else if (["preferredname", "callingname", "nickname", "preferred", "callname", "shortname"].includes(clean)) {
      if (mapping.preferred_name === -1) mapping.preferred_name = index;
    } else if (["name", "fullname", "studentname", "membername"].includes(clean)) {
      if (mapping.name === -1) mapping.name = index;
    } else if (["level", "year", "academicyear", "studyingyear"].includes(clean)) {
      if (mapping.level === -1) mapping.level = index;
    } else if (["position", "stposition", "studentposition", "role"].includes(clean)) {
      if (mapping.st_position === -1) mapping.st_position = index;
    } else if (["memberfunction", "function", "department", "subteam", "team", "memberdepartment"].includes(clean)) {
      if (mapping.member_function === -1) mapping.member_function = index;
    } else if (["email", "mail", "emailaddress"].includes(clean)) {
      if (mapping.email === -1) mapping.email = index;
    } else if (["mobile", "mobilenumber", "phone", "phonenumber", "tel", "contact", "contactnumber"].includes(clean)) {
      if (mapping.mobile_number === -1) mapping.mobile_number = index;
    } else if (["profileimage", "profileimageurl", "image", "imageurl", "photo", "photourl", "avatar"].includes(clean)) {
      if (mapping.profile_image_url === -1) mapping.profile_image_url = index;
    } else if (["linkedin", "linkedinurl", "linkedinprofile", "linkedinprofileurl"].includes(clean)) {
      if (mapping.linkedin_url === -1) mapping.linkedin_url = index;
    }
  });
  return mapping;
}

export default function Members({ isAdmin = false, role = "guest", theme, initialMemberView = "active" }) {
  const isFullAdmin = role === "admin";
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return (
        document.documentElement.getAttribute("data-theme") ||
        (document.documentElement.classList.contains("dark") ? "dark" : "light")
      );
    }
    return "dark";
  });

  useEffect(() => {
    if (theme) {
      setCurrentTheme(theme);
    }
  }, [theme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const updateTheme = () => {
      const active =
        document.documentElement.getAttribute("data-theme") ||
        (document.documentElement.classList.contains("dark") ? "dark" : "light");
      setCurrentTheme(active);
    };
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    return () => observer.disconnect();
  }, []);

  const isDark = currentTheme !== "light";

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [memberFilters, setMemberFilters] = useState(EMPTY_MEMBER_FILTERS);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [focusedFilterRuleId, setFocusedFilterRuleId] = useState(null);
  const [filterMetaOptions, setFilterMetaOptions] = useState({ functions: [], positions: [] });
  const [modal, setModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [viewFilter, setViewFilter] = useState(initialMemberView); // 'active' | 'alumni' | 'all' | 'pending'
  const [pendingCount, setPendingCount] = useState(0);
  const [copiedStId, setCopiedStId] = useState(null);

  // Skills Assessment & Team Assignment Review State
  const [reviewApplicant, setReviewApplicant] = useState(null);
  const [assignedFunction, setAssignedFunction] = useState("Finance");

  // CSV Import State
  const [csvModal, setCsvModal] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [parsedData, setParsedData] = useState(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState("upsert");
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState(null);

  // Member Profile State
  const [profileTarget, setProfileTarget] = useState(null);
  const [editProfileTarget, setEditProfileTarget] = useState(null);

  // Bulk Promotion Safeguard & Undo Snapshot State (Admin only)
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [promoteConfirmText, setPromoteConfirmText] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promoteMsg, setPromoteMsg] = useState(null);
  const [lastPromotionSnapshot, setLastPromotionSnapshot] = useState(null);

  // Member Self-Edit Settings State
  const [editSettingsModal, setEditSettingsModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState(null);

  // Function Availability Settings State (Registration Capacities)
  const [functionAvailabilityModal, setFunctionAvailabilityModal] = useState(false);
  const [funcAvailability, setFuncAvailability] = useState(() => ({
    ...DEFAULT_FUNCTION_AVAILABILITY,
  }));
  const [liveFuncCounts, setLiveFuncCounts] = useState({});
  const [savingFuncAvailability, setSavingFuncAvailability] = useState(false);
  const [funcAvailabilityMsg, setFuncAvailabilityMsg] = useState(null);
  const [regTrackGates, setRegTrackGates] = useState({
    memberOpen: true,
    execOpen: true,
    memberAuto: false,
    execAuto: false,
  });
  const [editPermissions, setEditPermissions] = useState({
    name: false,
    preferred_name: true,
    photo: true,
    whatsapp: false,
    linkedin: true,
    position: false,
    function: false,
  });

  const loadPendingCount = async () => {
    try {
      const { count } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "pending_editor_review", "rejected"]);
      setPendingCount(count || 0);
    } catch (e) {
      console.error(e);
    }
  };

  const loadFunctionAvailability = async () => {
    setFuncAvailabilityMsg(null);
    const [settingRes, countsRes] = await Promise.all([
      supabase
        .from("system_settings")
        .select("key, value")
        .in("key", [
          "function_availability",
          "registration_enabled",
          "registration_enabled_member",
          "registration_enabled_executive",
          "registration_auto_approve",
          "registration_auto_approve_member",
          "registration_auto_approve_executive",
        ]),
      supabase
        .from("members")
        .select("member_function, level")
        .not("member_function", "is", null),
    ]);

    const settingsMap = {};
    (settingRes.data || []).forEach((item) => {
      settingsMap[item.key] = item.value;
    });

    const fallbackReg = settingsMap.registration_enabled !== undefined ? settingsMap.registration_enabled === "true" : true;
    const fallbackAuto = settingsMap.registration_auto_approve === "true";
    setRegTrackGates({
      memberOpen:
        settingsMap.registration_enabled_member !== undefined
          ? settingsMap.registration_enabled_member === "true"
          : fallbackReg,
      execOpen:
        settingsMap.registration_enabled_executive !== undefined
          ? settingsMap.registration_enabled_executive === "true"
          : fallbackReg,
      memberAuto:
        settingsMap.registration_auto_approve_member !== undefined
          ? settingsMap.registration_auto_approve_member === "true"
          : fallbackAuto,
      execAuto:
        settingsMap.registration_auto_approve_executive !== undefined
          ? settingsMap.registration_auto_approve_executive === "true"
          : fallbackAuto,
    });

    const counts = {};
    OFFICIAL_FUNCTIONAL_TEAMS.forEach((fn) => {
      counts[fn] = 0;
    });
    if (countsRes.data) {
      countsRes.data.forEach((row) => {
        if (row.level && Number(row.level) > 4) return;
        const norm = normalizeFunctionName(row.member_function);
        if (norm && counts[norm] !== undefined) {
          counts[norm] += 1;
        }
      });
    }
    setLiveFuncCounts(counts);

    let parsed = {};
    if (settingsMap.function_availability) {
      try {
        parsed = JSON.parse(settingsMap.function_availability);
      } catch {
        parsed = {};
      }
    }

    const merged = {};
    OFFICIAL_FUNCTIONAL_TEAMS.forEach((fn) => {
      const defaults = DEFAULT_FUNCTION_AVAILABILITY[fn] || { filled: 0, capacity: 30, isFull: false };
      const saved = parsed[fn] || {};
      const capacity = Number.isFinite(Number(saved.capacity)) && Number(saved.capacity) >= 0
        ? Number(saved.capacity)
        : defaults.capacity;
      const filled = saved.filled !== undefined && saved.filled !== null && saved.filled !== ""
        ? Math.max(0, Number(saved.filled) || 0)
        : (counts[fn] || 0);
      merged[fn] = {
        capacity,
        filled,
        isFull: Boolean(saved.isFull),
      };
    });
    setFuncAvailability(merged);
  };

  const syncAllCountsFromDb = () => {
    setFuncAvailability((prev) => {
      const next = { ...prev };
      OFFICIAL_FUNCTIONAL_TEAMS.forEach((fn) => {
        const current = next[fn] || { capacity: 30, filled: 0, isFull: false };
        next[fn] = {
          ...current,
          filled: liveFuncCounts[fn] ?? 0,
        };
      });
      return next;
    });
    setFuncAvailabilityMsg({
      type: "success",
      text: "Filled counts synced from active member records. Click Save Availability to apply.",
    });
  };

  const saveFunctionAvailability = async () => {
    setSavingFuncAvailability(true);
    setFuncAvailabilityMsg(null);
    const payload = {};
    OFFICIAL_FUNCTIONAL_TEAMS.forEach((fn) => {
      const cfg = funcAvailability[fn] || { capacity: 30, filled: 0, isFull: false };
      payload[fn] = {
        capacity: Math.max(0, Number(cfg.capacity) || 0),
        filled: Math.max(0, Number(cfg.filled) || 0),
        isFull: Boolean(cfg.isFull),
      };
    });

    const { error } = await supabase
      .from("system_settings")
      .upsert(
        [
          { key: "function_availability", value: JSON.stringify(payload) },
          { key: "registration_enabled_member", value: regTrackGates.memberOpen ? "true" : "false" },
          { key: "registration_enabled_executive", value: regTrackGates.execOpen ? "true" : "false" },
          {
            key: "registration_enabled",
            value: regTrackGates.memberOpen || regTrackGates.execOpen ? "true" : "false",
          },
          { key: "registration_auto_approve_member", value: regTrackGates.memberAuto ? "true" : "false" },
          { key: "registration_auto_approve_executive", value: regTrackGates.execAuto ? "true" : "false" },
        ],
        { onConflict: "key" }
      );

    setSavingFuncAvailability(false);
    if (error) {
      setFuncAvailabilityMsg({ type: "error", text: "Failed to save availability: " + error.message });
    } else {
      setFuncAvailabilityMsg({ type: "success", text: "Registration gates, auto-approve settings, and function availability updated." });
    }
  };

  const loadEditPermissions = async () => {
    const { data } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", [
        "member_edit_name",
        "member_edit_preferred_name",
        "member_edit_photo",
        "member_edit_whatsapp",
        "member_edit_linkedin",
        "member_edit_position",
        "member_edit_function",
      ]);

    if (data) {
      const perms = {
        name: false,
        preferred_name: true,
        photo: true,
        whatsapp: false,
        linkedin: true,
        position: false,
        function: false,
      };
      data.forEach((item) => {
        if (item.key === "member_edit_name") perms.name = item.value === "true";
        if (item.key === "member_edit_preferred_name") perms.preferred_name = item.value === "true";
        if (item.key === "member_edit_photo") perms.photo = item.value === "true";
        if (item.key === "member_edit_whatsapp") perms.whatsapp = item.value === "true";
        if (item.key === "member_edit_linkedin") perms.linkedin = item.value === "true";
        if (item.key === "member_edit_position") perms.position = item.value === "true";
        if (item.key === "member_edit_function") perms.function = item.value === "true";
      });
      setEditPermissions(perms);
    }
  };

  const togglePermission = async (key, checked) => {
    setSavingSettings(true);
    setSettingsMsg(null);
    const dbKey = `member_edit_${key}`;
    const val = checked ? "true" : "false";

    const { error } = await supabase
      .from("system_settings")
      .upsert({ key: dbKey, value: val }, { onConflict: "key" });

    setSavingSettings(false);
    if (error) {
      setSettingsMsg({ type: "error", text: "Failed to update permission: " + error.message });
    } else {
      setEditPermissions((prev) => ({ ...prev, [key]: checked }));
      setSettingsMsg({ type: "success", text: "Permission updated." });
    }
  };

  const toggleAllPermissions = async (enable) => {
    setSavingSettings(true);
    setSettingsMsg(null);
    const keys = ["name", "preferred_name", "photo", "whatsapp", "linkedin", "position", "function"];
    const rows = keys.map((k) => ({
      key: `member_edit_${k}`,
      value: enable ? "true" : "false",
    }));

    const { error } = await supabase
      .from("system_settings")
      .upsert(rows, { onConflict: "key" });

    setSavingSettings(false);
    if (error) {
      setSettingsMsg({ type: "error", text: "Failed to update permissions: " + error.message });
    } else {
      const nextPerms = {};
      keys.forEach((k) => {
        nextPerms[k] = enable;
      });
      setEditPermissions(nextPerms);
      setSettingsMsg({
        type: "success",
        text: enable ? "All permissions enabled." : "All permissions disabled.",
      });
    }
  };

  const loadFilterMetaOptions = async () => {
    try {
      const { data } = await supabase.from("members").select("st_position, member_function");
      if (data) {
        const functions = Array.from(new Set(data.map((d) => d.member_function).filter(Boolean)));
        const positions = Array.from(new Set(data.map((d) => d.st_position).filter(Boolean)));
        setFilterMetaOptions({ functions, positions });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleMemberFiltersChange = (nextFilters) => {
    setPage(0);
    setMemberFilters(nextFilters);
  };

  const load = async (pageToLoad = page, searchText = search, activeFilters = memberFilters) => {
    setLoading(true);
    const from = pageToLoad * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    loadPendingCount();

    if (viewFilter === "pending") {
      let data = null;
      let error = null;

      // Try selecting extended skills assessment columns
      const extRes = await supabase
        .from("profiles")
        .select(
          "id, email, full_name, preferred_name, role, st_id, status, created_at, membership_status, skills_assessment, portfolio_url, contribution_note, members(mobile_number, level, st_position, member_function, profile_image_url, preferred_name, membership_status, skills_assessment)"
        )
        .in("status", ["pending", "pending_editor_review", "rejected"])
        .order("created_at", { ascending: false });

      if (extRes.error && extRes.error.message?.includes("does not exist")) {
        const baseRes = await supabase
          .from("profiles")
          .select(
            "id, email, full_name, preferred_name, role, st_id, status, created_at, members(mobile_number, level, st_position, member_function, profile_image_url, preferred_name)"
          )
          .in("status", ["pending", "pending_editor_review", "rejected"])
          .order("created_at", { ascending: false });
        data = baseRes.data;
        error = baseRes.error;
      } else {
        data = extRes.data;
        error = extRes.error;
      }

      if (error) {
        alert("Error fetching pending registrations: " + error.message);
        setMembers([]);
        setTotal(0);
      } else {
        const mappedData = (data || []).map((p) => ({
          st_id: p.st_id,
          name: p.preferred_name || p.members?.preferred_name || p.full_name,
          full_name: p.full_name,
          preferred_name: p.preferred_name || p.members?.preferred_name || "",
          email: p.email,
          role: p.role,
          level: p.members?.level || 1,
          st_position: p.members?.st_position || "",
          mobile_number: p.members?.mobile_number || "",
          member_function: p.members?.member_function || "",
          profile_image_url: p.members?.profile_image_url || "",
          profile_id: p.id,
          status: p.status,
          membership_status: p.membership_status || p.members?.membership_status || (p.status === "pending_editor_review" ? "new" : "existing"),
          skills_assessment: p.skills_assessment || p.members?.skills_assessment || null,
          portfolio_url: p.portfolio_url || "",
          contribution_note: p.contribution_note || "",
        }));

        const q = searchText.trim().toLowerCase();
        let filtered = mappedData;
        if (q) {
          const levelQuery = parseLevelQuery(q);
          filtered = mappedData.filter(
            (m) =>
              (m.st_id || "").toLowerCase().includes(q) ||
              (m.name || "").toLowerCase().includes(q) ||
              (m.full_name || "").toLowerCase().includes(q) ||
              (m.preferred_name || "").toLowerCase().includes(q) ||
              (m.email || "").toLowerCase().includes(q) ||
              (m.member_function || "").toLowerCase().includes(q) ||
              (m.membership_status || "").toLowerCase().includes(q) ||
              (levelQuery?.type === "exact" && Number(m.level) === levelQuery.level) ||
              (levelQuery?.type === "alumni" && Number(m.level) > 4)
          );
        }

        if (hasActiveMemberFilters(activeFilters)) {
          filtered = applyMemberFilters(filtered, activeFilters);
        }

        setMembers(filtered);
        setTotal(filtered.length);
      }
      setLoading(false);
      return;
    }

    const filtersActive = hasActiveMemberFilters(activeFilters);
    let query = supabase.from("members").select("*", { count: "exact" }).order("st_id");
    if (!filtersActive) {
      query = query.range(from, to);
    }

    if (viewFilter === "active") query = query.lte("level", 4);
    else if (viewFilter === "alumni") query = query.gt("level", 4);

    const q = searchText.trim();
    if (q) {
      query = query.or(buildMemberSearchFilter(q));
    }

    const { data, count } = await query;
    if (filtersActive) {
      const filtered = applyMemberFilters(data || [], activeFilters);
      setMembers(filtered.slice(from, to + 1));
      setTotal(filtered.length);
    } else {
      setMembers(data || []);
      setTotal(count || 0);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFilterMetaOptions();
  }, []);

  useEffect(() => {
    load(page, search, memberFilters);
    loadEditPermissions();
  }, [page, search, viewFilter, memberFilters]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditTarget(null);
    setModal(true);
    setMsg(null);
  };

  const openEdit = (m) => {
    setForm({
      st_id: m.st_id,
      name: m.name || "",
      preferred_name: m.preferred_name || "",
      level: m.level || "",
      st_position: m.st_position || "",
      member_function: m.member_function || "",
      email: m.email || "",
      mobile_number: m.mobile_number || "",
      profile_image_url: m.profile_image_url || "",
      linkedin_url: m.linkedin_url || "",
    });
    setEditTarget(m.st_id);
    setModal(true);
    setMsg(null);
  };

  const openEditPending = (m) => {
    setForm({
      st_id: m.st_id,
      name: m.full_name || m.name || "",
      preferred_name: m.preferred_name || "",
      level: m.level || "",
      st_position: "",
      member_function: "",
      email: m.email || "",
      mobile_number: m.mobile_number || "",
      profile_image_url: "",
      linkedin_url: "",
      role: m.role || "member",
    });
    setEditTarget(m.st_id);
    setEditProfileTarget({ profile_id: m.profile_id, role: m.role });
    setModal(true);
    setMsg(null);
  };

  const closeModal = () => {
    setModal(false);
    setMsg(null);
    setEditProfileTarget(null);
  };

  const loadLastPromotionSnapshot = async () => {
    const { data, error } = await supabase
      .from("system_settings")
      .select("value")
      .eq("key", "last_bulk_promotion_snapshot")
      .maybeSingle();

    if (error || !data?.value) {
      setLastPromotionSnapshot(null);
      return null;
    }

    try {
      const parsed = JSON.parse(data.value);
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        setLastPromotionSnapshot(parsed);
        return parsed;
      }
    } catch {
      // Ignore malformed snapshot
    }
    setLastPromotionSnapshot(null);
    return null;
  };

  const openPromoteModal = async () => {
    if (!isFullAdmin) return;
    setPromoteConfirmText("");
    setPromoteMsg(null);
    setPromoteModalOpen(true);
    await loadLastPromotionSnapshot();
  };

  const closePromoteModal = () => {
    if (promoteBusy) return;
    setPromoteModalOpen(false);
    setPromoteConfirmText("");
    setPromoteMsg(null);
  };

  const updateLevelsInBatches = async (items, getTargetLevel) => {
    const grouped = new Map();
    for (const item of items) {
      const targetLevel = getTargetLevel(item);
      if (!grouped.has(targetLevel)) grouped.set(targetLevel, []);
      grouped.get(targetLevel).push(item.st_id);
    }

    // Apply in descending level order when promoting, ascending when restoring
    const levels = Array.from(grouped.keys()).sort((a, b) => b - a);
    const CHUNK_SIZE = 200;

    for (const lvl of levels) {
      const ids = grouped.get(lvl);
      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        const { error } = await supabase
          .from("members")
          .update({ level: lvl })
          .in("st_id", chunk);
        if (error) throw error;
      }
    }
  };

  const executePromoteAll = async () => {
    if (!isFullAdmin || promoteConfirmText.trim().toUpperCase() !== "PROMOTE") return;
    setPromoteBusy(true);
    setPromoteMsg(null);

    try {
      // Fetch all active members (level <= 4) across pages so we don't hit the 1000-row cap
      const activeMembers = [];
      const PAGE_CHUNK = 1000;
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("members")
          .select("st_id, level")
          .lte("level", 4)
          .order("st_id", { ascending: true })
          .range(offset, offset + PAGE_CHUNK - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        activeMembers.push(...data);
        if (data.length < PAGE_CHUNK) break;
        offset += PAGE_CHUNK;
      }

      if (activeMembers.length === 0) {
        setPromoteMsg({ type: "error", text: "No active members (Level 1–4) found to promote." });
        setPromoteBusy(false);
        return;
      }

      // Save undo snapshot before modifying any member level
      const snapshot = {
        promotedAt: new Date().toISOString(),
        count: activeMembers.length,
        items: activeMembers.map((m) => ({
          st_id: m.st_id,
          previousLevel: parseInt(m.level, 10) || 0,
        })),
      };

      const { error: snapErr } = await supabase
        .from("system_settings")
        .upsert(
          { key: "last_bulk_promotion_snapshot", value: JSON.stringify(snapshot) },
          { onConflict: "key" }
        );
      if (snapErr) throw snapErr;

      // Update ONLY the level column
      await updateLevelsInBatches(snapshot.items, (item) => item.previousLevel + 1);

      setLastPromotionSnapshot(snapshot);
      setPromoteConfirmText("");
      setPromoteMsg({
        type: "success",
        text: `Promoted ${snapshot.count} members to the next level. A snapshot was saved if you need to undo this.`,
      });
      load(page, search);
    } catch (err) {
      setPromoteMsg({ type: "error", text: err?.message || "Failed to promote members." });
    } finally {
      setPromoteBusy(false);
    }
  };

  const executeUndoPromotion = async () => {
    if (!isFullAdmin || !lastPromotionSnapshot?.items?.length) return;
    setPromoteBusy(true);
    setPromoteMsg(null);

    try {
      // Restore ONLY the level column for the exact members in the snapshot
      await updateLevelsInBatches(lastPromotionSnapshot.items, (item) => item.previousLevel);

      await supabase
        .from("system_settings")
        .upsert(
          { key: "last_bulk_promotion_snapshot", value: "" },
          { onConflict: "key" }
        );

      const restoredCount = lastPromotionSnapshot.items.length;
      setLastPromotionSnapshot(null);
      setPromoteMsg({
        type: "success",
        text: `Restored previous levels for ${restoredCount} members without changing any other information.`,
      });
      load(page, search);
    } catch (err) {
      setPromoteMsg({ type: "error", text: err?.message || "Failed to undo last promotion." });
    } finally {
      setPromoteBusy(false);
    }
  };

  // CSV Import Handlers
  const openImportCSV = () => {
    setCsvModal(true);
    setParsedData(null);
    setDuplicateStrategy("upsert");
    setImporting(false);
    setImportProgress(0);
    setImportResult(null);
  };

  const closeCsvModal = () => {
    setCsvModal(false);
    setParsedData(null);
    setDuplicateStrategy("upsert");
    setImporting(false);
    setImportProgress(0);
    setImportResult(null);
  };

  const exportMembersCSV = async () => {
    try {
      let exportData = [];
      let headers = [];
      let fileName = "";

      if (viewFilter === "pending") {
        const { data, error } = await supabase
          .from("profiles")
          .select(
            "st_id, full_name, preferred_name, email, role, status, members(mobile_number, level, member_function, preferred_name)"
          )
          .in("status", ["pending", "rejected"])
          .order("created_at", { ascending: false });

        if (error) {
          alert("Failed to export pending members: " + error.message);
          return;
        }

        headers = ["ST ID", "Full Name", "Preferred Name", "Email", "Role", "Status", "Level", "Mobile Number", "Function"];
        exportData = (data || []).map((p) => [
          p.st_id || "",
          p.full_name || "",
          p.preferred_name || p.members?.preferred_name || "",
          p.email || "",
          p.role || "",
          p.status || "",
          p.members?.level || "",
          p.members?.mobile_number || "",
          p.members?.member_function || "",
        ]);
        fileName = `pending_members_${new Date().toISOString().slice(0, 10)}.csv`;
      } else {
        let query = supabase.from("members").select("*").order("st_id");
        if (viewFilter === "active") query = query.lte("level", 4);
        else if (viewFilter === "alumni") query = query.gt("level", 4);

        const q = search.trim();
        if (q) {
          query = query.or(buildMemberSearchFilter(q));
        }

        const { data, error } = await query;
        if (error) {
          alert("Failed to export members: " + error.message);
          return;
        }

        const filteredExport = hasActiveMemberFilters(memberFilters)
          ? applyMemberFilters(data || [], memberFilters)
          : data || [];

        headers = ["st_id", "name", "preferred_name", "email", "level", "st_position", "member_function", "mobile_number", "profile_image_url", "linkedin_url"];
        exportData = filteredExport.map((m) => [
          m.st_id || "",
          m.name || "",
          m.preferred_name || "",
          m.email || "",
          m.level || "",
          m.st_position || "",
          m.member_function || "",
          m.mobile_number || "",
          m.profile_image_url || "",
          m.linkedin_url || "",
        ]);
        fileName = `members_${viewFilter}_${new Date().toISOString().slice(0, 10)}.csv`;
      }

      if (!exportData || exportData.length === 0) {
        alert("No member records found to export.");
        return;
      }

      const csvRows = [
        headers.join(","),
        ...exportData.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")),
      ];

      const csvContent = csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", fileName);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert("Error exporting CSV: " + err.message);
    }
  };

  const downloadTemplate = () => {
    const headers = ["st_id", "name", "preferred_name", "email", "level", "st_position", "member_function", "mobile_number", "profile_image_url", "linkedin_url"];
    const rows = [
      ["SC/2022/12345", "Pathum Nissanka", "Pathum", "pathum@example.com", "2", "Member", "Logistics", "+94771234567", "https://example.com/avatar.jpg", "https://linkedin.com/in/pathum"],
      ["SC/2023/54321", "Jane Smith", "Jane", "jane.smith@example.com", "1", "Committee Member", "Marketing", "+94777654321", "https://example.com/jane.jpg", "https://linkedin.com/in/janesmith"],
    ];
    const csvContent = [headers.join(","), ...rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "member_import_template.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileSelect = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const parsed = parseCSV(text);
      if (parsed.length < 2) {
        alert("The CSV file must contain a header row and at least one data row.");
        return;
      }

      const headers = parsed[0];
      const rows = parsed.slice(1);
      const mapping = mapHeaders(headers);

      const validRows = [];
      const invalidRows = [];
      const errors = [];

      rows.forEach((row, idx) => {
        const rowNum = idx + 2;
        const st_id = mapping.st_id !== -1 ? row[mapping.st_id]?.trim() : "";
        const name = mapping.name !== -1 ? row[mapping.name]?.trim() : "";
        const preferred_name = mapping.preferred_name !== -1 ? row[mapping.preferred_name]?.trim() : "";
        const email = mapping.email !== -1 ? row[mapping.email]?.trim() : "";
        const levelRaw = mapping.level !== -1 ? row[mapping.level]?.trim() : "";
        const st_position = mapping.st_position !== -1 ? row[mapping.st_position]?.trim() : "";
        const member_function = mapping.member_function !== -1 ? row[mapping.member_function]?.trim() : "";
        const mobile_number = mapping.mobile_number !== -1 ? row[mapping.mobile_number]?.trim() : "";
        const profile_image_url = mapping.profile_image_url !== -1 ? row[mapping.profile_image_url]?.trim() : "";
        const linkedin_url = mapping.linkedin_url !== -1 ? row[mapping.linkedin_url]?.trim() : "";

        let rowValid = true;
        let normalizedStId = st_id;
        if (!st_id) {
          errors.push(`Row ${rowNum}: Student ID is missing.`);
          rowValid = false;
        } else {
          if (/^\d{4}\/\d{5}$/.test(st_id)) {
            normalizedStId = "SC/" + st_id;
          } else if (/^sc\/\d{4}\/\d{5}$/i.test(st_id)) {
            normalizedStId = "SC/" + st_id.substring(3);
          } else {
            errors.push(`Row ${rowNum}: Student ID "${st_id}" is invalid. Correct format: SC/2022/12984`);
            rowValid = false;
          }
        }
        if (!name) {
          errors.push(`Row ${rowNum}: Full Name is missing.`);
          rowValid = false;
        }

        let level = null;
        if (levelRaw) {
          const parsedLevel = parseInt(levelRaw, 10);
          if (isNaN(parsedLevel) || parsedLevel < 1 || parsedLevel > 6) {
            errors.push(`Row ${rowNum}: Level/Year "${levelRaw}" is invalid (must be 1-6). Set to empty.`);
            level = null;
          } else {
            level = parsedLevel;
          }
        }

        const payload = {
          st_id: normalizedStId || "",
          name: name || "",
          preferred_name: preferred_name || null,
          email: email || null,
          level: level,
          st_position: st_position || null,
          member_function: member_function || null,
          mobile_number: mobile_number || null,
          profile_image_url: profile_image_url || null,
          linkedin_url: linkedin_url || null,
        };

        if (rowValid) {
          validRows.push(payload);
        } else {
          invalidRows.push(payload);
        }
      });

      setParsedData({
        headers,
        rows,
        mapping,
        validRows,
        invalidRows,
        errors,
      });
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    if (!parsedData || parsedData.validRows.length === 0) return;

    setImporting(true);
    setImportProgress(10);

    const batchSize = 100;

    if (duplicateStrategy === "ignore") {
      const { data: existing, error: fetchErr } = await supabase.from("members").select("st_id");
      if (fetchErr) {
        alert("Error checking duplicates: " + fetchErr.message);
        setImporting(false);
        return;
      }
      const existingSet = new Set(existing.map((m) => m.st_id));
      const toInsert = parsedData.validRows.filter((row) => !existingSet.has(row.st_id));
      const skippedCount = parsedData.validRows.length - toInsert.length;

      if (toInsert.length === 0) {
        setImportResult({
          success: 0,
          skipped: skippedCount,
          failed: 0,
          validationSkipped: parsedData.invalidRows.length,
        });
        setImporting(false);
        load(page, search);
        return;
      }

      let inserted = 0;
      let failed = 0;

      for (let i = 0; i < toInsert.length; i += batchSize) {
        const chunk = toInsert.slice(i, i + batchSize);
        const { error: insertErr } = await supabase.from("members").insert(chunk);
        if (insertErr) {
          failed += chunk.length;
          console.error(insertErr);
        } else {
          inserted += chunk.length;
        }
        setImportProgress(Math.min(95, Math.round(((i + chunk.length) / toInsert.length) * 80) + 10));
      }

      setImportProgress(100);
      setImportResult({
        success: inserted,
        skipped: skippedCount,
        failed: failed,
        validationSkipped: parsedData.invalidRows.length,
      });
    } else {
      // Upsert strategy
      const toUpsert = parsedData.validRows;
      let upserted = 0;
      let failed = 0;

      for (let i = 0; i < toUpsert.length; i += batchSize) {
        const chunk = toUpsert.slice(i, i + batchSize);
        const { error: upsertErr } = await supabase.from("members").upsert(chunk, { onConflict: "st_id" });
        if (upsertErr) {
          failed += chunk.length;
          console.error(upsertErr);
        } else {
          upserted += chunk.length;
        }
        setImportProgress(Math.min(100, Math.round(((i + chunk.length) / toUpsert.length) * 90) + 10));
      }

      setImportProgress(100);
      setImportResult({
        success: upserted,
        skipped: 0,
        failed: failed,
        validationSkipped: parsedData.invalidRows.length,
      });
    }

    setImporting(false);
    load(page, search);
  };

  const openViewProfile = (stId) => {
    setProfileTarget(stId);
  };

  const handleCopyStId = (stId, e) => {
    if (e) e.stopPropagation();
    if (!stId) return;
    navigator.clipboard.writeText(stId);
    setCopiedStId(stId);
    setTimeout(() => setCopiedStId(null), 1800);
  };

  const handleSave = async () => {
    if (!form.st_id.trim() || !form.name.trim()) {
      setMsg({ type: "error", text: "ST ID and Name are required." });
      return;
    }

    const rawStId = form.st_id.trim();
    let finalStId = "";
    if (/^\d{4}\/\d{5}$/.test(rawStId)) {
      finalStId = "SC/" + rawStId;
    } else if (/^sc\/\d{4}\/\d{5}$/i.test(rawStId)) {
      finalStId = "SC/" + rawStId.substring(3);
    } else {
      setMsg({ type: "error", text: "Invalid Student ID format. Correct format: SC/2022/12984" });
      return;
    }

    setSaving(true);

    if (editProfileTarget) {
      const stIdChanged = finalStId !== editTarget;

      if (stIdChanged) {
        const { data: exists } = await supabase
          .from("members")
          .select("st_id")
          .eq("st_id", finalStId)
          .maybeSingle();

        if (exists) {
          setMsg({ type: "error", text: `Student ID ${finalStId} is already in use.` });
          setSaving(false);
          return;
        }

        await supabase
          .from("profiles")
          .update({ st_id: null })
          .eq("id", editProfileTarget.profile_id);
      }

      const { error: memberErr } = await supabase
        .from("members")
        .update({
          st_id: finalStId,
          name: form.name.trim(),
          preferred_name: form.preferred_name?.trim() || null,
          email: form.email.trim() || null,
          level: form.level ? parseInt(form.level) : null,
          mobile_number: form.mobile_number.trim() || null,
        })
        .eq("st_id", editTarget);

      if (memberErr) {
        setMsg({ type: "error", text: "Error updating member: " + memberErr.message });
        setSaving(false);
        return;
      }

      const { error: profileErr } = await supabase
        .from("profiles")
        .update({
          st_id: finalStId,
          full_name: form.name.trim(),
          preferred_name: form.preferred_name?.trim() || null,
          email: form.email.trim(),
          role: form.role,
        })
        .eq("id", editProfileTarget.profile_id);

      if (profileErr) {
        setMsg({ type: "error", text: "Error updating profile: " + profileErr.message });
        setSaving(false);
        return;
      }

      setSaving(false);
      setMsg({ type: "success", text: "Registration details updated." });
      load(page, search);
      setTimeout(() => {
        closeModal();
      }, 800);
      return;
    }

    const payload = {
      st_id: finalStId,
      name: form.name.trim(),
      preferred_name: form.preferred_name?.trim() || null,
      email: form.email.trim() || null,
      level: form.level ? parseInt(form.level) : null,
      st_position: form.st_position.trim() || null,
      member_function: form.member_function.trim() || null,
      mobile_number: form.mobile_number.trim() || null,
      profile_image_url: form.profile_image_url.trim() || null,
      linkedin_url: form.linkedin_url.trim() || null,
    };
    let error;
    if (editTarget) {
      ({ error } = await supabase.from("members").update(payload).eq("st_id", editTarget));
    } else {
      ({ error } = await supabase.from("members").insert([payload]));
    }
    setSaving(false);
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setMsg({ type: "success", text: editTarget ? "Member updated." : "Member added." });
    load(page, search);
    setTimeout(closeModal, 800);
  };

  const handleDelete = async (id) => {
    const target = members.find((item) => item.st_id === id);
    if (
      !confirm(
        `Delete member ${id}? This will permanently remove their member record, OC/attendance records, and their login account from Supabase Authentication.`
      )
    ) {
      return;
    }

    const { error: rpcErr } = await supabase.rpc("delete_member_and_auth_user", {
      p_st_id: id,
      p_profile_id: target?.profile_id || null,
      p_email: target?.email || null,
    });

    if (rpcErr) {
      const missingRpc =
        rpcErr.code === "PGRST202" ||
        rpcErr.message?.includes("delete_member_and_auth_user");
      if (!missingRpc) {
        alert("Failed to delete member & auth account: " + rpcErr.message);
        return;
      }

      // Fallback if SQL migration has not yet been executed
      await supabase.from("profiles").delete().eq("st_id", id);
      const { error } = await supabase.from("members").delete().eq("st_id", id);
      if (error) {
        alert(error.message);
        return;
      }
    }

    load(page, search);
  };

  const openReviewModal = (m) => {
    setReviewApplicant(m);
    const appealTarget = normalizeFunctionName(m.skills_assessment?.appealFunction);
    const firstChoice = normalizeFunctionName(m.skills_assessment?.firstChoiceFunction);
    const currentFn = normalizeFunctionName(m.member_function);
    if (appealTarget && OFFICIAL_FUNCTIONAL_TEAMS.includes(appealTarget)) {
      setAssignedFunction(appealTarget);
    } else if (firstChoice && OFFICIAL_FUNCTIONAL_TEAMS.includes(firstChoice)) {
      setAssignedFunction(firstChoice);
    } else if (currentFn && OFFICIAL_FUNCTIONAL_TEAMS.includes(currentFn)) {
      setAssignedFunction(currentFn);
    } else {
      setAssignedFunction("Finance");
    }
  };

  const handleApproveWithTeam = async (m, teamToAssign) => {
    if (!m) return;
    setLoading(true);

    const { error: profileErr } = await supabase
      .from("profiles")
      .update({ status: "approved", role: m.role || "member" })
      .eq("id", m.profile_id);

    if (profileErr) {
      alert("Error approving profile: " + profileErr.message);
      setLoading(false);
      return;
    }

    const isExecutiveApplicant = m.skills_assessment?.type === "executive_board";
    const resolvedPosition = isExecutiveApplicant
      ? (m.st_position || m.skills_assessment?.executiveManager || "Executive")
      : (m.role === "member" ? "Member" : m.role === "editor" ? "Editor" : "Admin");

    const { error: memberErr } = await supabase
      .from("members")
      .update({
        st_position: resolvedPosition,
        member_function: teamToAssign || "General",
      })
      .eq("st_id", m.st_id);

    if (memberErr) {
      console.error("Error updating member details: ", memberErr.message);
    }

    alert(`Approved ${m.name} successfully and assigned to ${teamToAssign}!`);
    setReviewApplicant(null);
    load(page, search);
  };

  const handleApprove = async (m) => {
    const isExecutiveApplicant = m.skills_assessment?.type === "executive_board";
    if (!isExecutiveApplicant && (m.skills_assessment || m.status === "pending_editor_review")) {
      openReviewModal(m);
      return;
    }

    if (!confirm(`Approve registration for ${m.name} as a ${m.role}?`)) return;
    setLoading(true);

    const { error: profileErr } = await supabase
      .from("profiles")
      .update({ status: "approved", role: m.role })
      .eq("id", m.profile_id);

    if (profileErr) {
      alert("Error approving profile: " + profileErr.message);
      setLoading(false);
      return;
    }

    const resolvedPosition = isExecutiveApplicant
      ? (m.st_position || m.skills_assessment?.executiveManager || "Executive")
      : (m.role === "member" ? "Member" : m.role === "editor" ? "Editor" : "Admin");

    const resolvedFunction =
      m.role === "member"
        ? m.member_function && m.member_function !== "Pending Review"
          ? m.member_function
          : m.skills_assessment?.executiveFunction || "General"
        : "Staff";

    const { error: memberErr } = await supabase
      .from("members")
      .update({
        st_position: resolvedPosition,
        member_function: resolvedFunction,
      })
      .eq("st_id", m.st_id);

    if (memberErr) {
      console.error("Error updating member details: ", memberErr.message);
    }

    alert(`Approved ${m.name} successfully!`);
    load(page, search);
  };

  const handleReject = async (m) => {
    if (!confirm(`Reject registration for ${m.name}? They will see a rejection notification when attempting to log in.`))
      return;
    setLoading(true);

    const { error } = await supabase.from("profiles").update({ status: "rejected" }).eq("id", m.profile_id);

    if (error) {
      alert("Error rejecting registration: " + error.message);
    } else {
      alert(`Rejected registration for ${m.name}.`);
    }
    load(page, search);
  };

  const handleDeletePending = async (m) => {
    if (
      !confirm(
        `Permanently delete registration, details, and authentication account for ${m.name}? This cannot be undone.`
      )
    )
      return;
    setLoading(true);

    const { error: rpcErr } = await supabase.rpc("delete_member_and_auth_user", {
      p_st_id: m.st_id || null,
      p_profile_id: m.profile_id || null,
      p_email: m.email || null,
    });

    if (rpcErr) {
      const missingRpc =
        rpcErr.code === "PGRST202" ||
        rpcErr.message?.includes("delete_member_and_auth_user");
      if (!missingRpc) {
        alert("Error deleting account: " + rpcErr.message);
        setLoading(false);
        return;
      }

      // Fallback if SQL migration has not yet been executed
      if (m.profile_id) {
        const { error: profileErr } = await supabase.from("profiles").delete().eq("id", m.profile_id);
        if (profileErr) {
          alert("Error deleting profile: " + profileErr.message);
          setLoading(false);
          return;
        }
      }
      if (m.st_id) {
        const { error: memberErr } = await supabase.from("members").delete().eq("st_id", m.st_id);
        if (memberErr) {
          console.error("Error deleting member row: ", memberErr.message);
        }
      }
    }

    alert(`Deleted registration and auth account for ${m.name} completely.`);
    load(page, search);
  };

  // Neutral Graphite ramp + Cobalt accent tokens (matching Dashboard & App Shell)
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
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b8def]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#141415]"
      : "focus-visible:ring-offset-[#fafafa]");
  const easeTransition =
    "transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

  const primaryBtn = isDark
    ? `bg-[#ededed] text-[#141415] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] ${easeTransition} ${focusRing}`
    : `bg-[#171717] text-white hover:bg-[#262626] shadow-[0_1px_2px_rgba(0,0,0,0.06)] active:scale-[0.98] ${easeTransition} ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#232325] text-[#ededed] border border-[rgba(237,237,237,0.1)] hover:border-[rgba(237,237,237,0.2)] hover:bg-[#2a2a2d] active:scale-[0.98] ${easeTransition} ${focusRing}`
    : `bg-white text-[#171717] border border-[rgba(23,23,23,0.12)] hover:border-[rgba(23,23,23,0.24)] hover:bg-[#f4f4f5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:scale-[0.98] ${easeTransition} ${focusRing}`;

  const inputCls = isDark
    ? `w-full h-9 rounded-[8px] px-3 text-[13px] border bg-[#141415] border-[rgba(237,237,237,0.1)] text-[#ededed] placeholder-[#85858b] focus:outline-none focus:border-[#5b8def] disabled:opacity-40 transition-[border-color,background-color] duration-150`
    : `w-full h-9 rounded-[8px] px-3 text-[13px] border bg-white border-[rgba(23,23,23,0.14)] text-[#171717] placeholder-[#737373] focus:outline-none focus:border-[#2557c7] disabled:opacity-40 transition-[border-color,background-color] duration-150`;

  const modalBackdropCls = isDark
    ? "fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/70 backdrop-blur-sm"
    : "fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/35 backdrop-blur-sm";

  const modalPanelCls = isDark
    ? "bg-[#19191b] border border-[rgba(237,237,237,0.1)] text-[#ededed] rounded-[16px]"
    : "bg-white border border-[rgba(23,23,23,0.1)] text-[#171717] rounded-[16px] shadow-[0_8px_24px_rgba(0,0,0,0.08)]";

  const fieldLabelCls = `block text-[12px] font-medium mb-1.5 ${secondaryText}`;

  const viewTabs = [
    { id: "active", label: "Active" },
    { id: "alumni", label: "Alumni" },
    { id: "all", label: "All" },
    { id: "pending", label: "Pending", count: pendingCount },
  ];

  return (
    <div
      className={`adss-landing min-h-screen w-full max-w-[1440px] mx-auto px-6 py-6 pb-20 space-y-6 ${primaryText}`}
    >
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className={`dash-header pb-5 border-b ${hairline}`}>
        <div className="min-w-0">
          <h1
            className={`text-[26px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
          >
            Members
          </h1>
          <div
            className={`flex items-center gap-2 mt-1 text-[12px] adss-mono tabular-nums ${mutedText}`}
          >
            <span>{total} in view</span>
            {pendingCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isDark ? "bg-[#d9a036]" : "bg-[#b45309]"
                    }`}
                  />
                  <span className={isDark ? "text-[#d9a036]" : "text-[#b45309]"}>
                    {pendingCount} pending approval
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={exportMembersCSV}
            className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
            title="Export members list to CSV"
          >
            <Download className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
            <span className="hidden sm:inline">Export</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  loadFunctionAvailability();
                  setFunctionAvailabilityModal(true);
                }}
                className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                title="Manage registration slot limits per function"
              >
                <Users className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
                <span className="hidden md:inline">Availability</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSettingsMsg(null);
                  loadEditPermissions();
                  setEditSettingsModal(true);
                }}
                className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                title="Configure self-edit permissions for members"
              >
                <SlidersHorizontal className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
                <span className="hidden md:inline">Permissions</span>
              </button>

              <button
                type="button"
                onClick={openImportCSV}
                className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                title="Import members from CSV"
              >
                <Upload className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
                <span className="hidden md:inline">Import</span>
              </button>

              {isFullAdmin && (
                <button
                  type="button"
                  onClick={openPromoteModal}
                  className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                  title="Promote all active members to next level (Admin only)"
                >
                  <TrendingUp className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
                  <span className="hidden lg:inline">Promote all</span>
                </button>
              )}

              <button
                type="button"
                onClick={openAdd}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 flex-shrink-0 cursor-pointer ${primaryBtn}`}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Add member</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Filter Strip: View Tabs, Notion Filter & Search ────────────────── */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented View Tabs (outer 10px, p-1 = 4px, inner 6px) */}
          <div
            role="tablist"
            aria-label="Member views"
            className={`inline-flex items-center p-1 rounded-[10px] border overflow-x-auto max-w-full ${raisedSurface}`}
          >
            {viewTabs.map((tab) => {
              const active = viewFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => {
                    setPage(0);
                    setViewFilter(tab.id);
                  }}
                  className={`h-8 px-3 rounded-[6px] text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-2 cursor-pointer ${easeTransition} ${focusRing} ${
                    active
                      ? isDark
                        ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        : "bg-white text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                      : `${secondaryText} ${
                          isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                        }`
                  }`}
                >
                  {tab.id === "pending" && tab.count > 0 && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isDark ? "bg-[#d9a036]" : "bg-[#b45309]"
                      }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  {tab.id === "pending" && tab.count > 0 && (
                    <span className={`adss-mono text-[12px] tabular-nums ${mutedText}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filter Popover & Search Input */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <NotionFilterControl
              filterState={memberFilters}
              onChange={handleMemberFiltersChange}
              availableFunctions={filterMetaOptions.functions}
              availablePositions={filterMetaOptions.positions}
              isDark={isDark}
              open={filterPopoverOpen}
              onOpenChange={setFilterPopoverOpen}
              focusedRuleId={focusedFilterRuleId}
              onClearFocusedRule={() => setFocusedFilterRuleId(null)}
            />

            <div className="relative flex-1 sm:w-64">
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(0);
                  setSearch(e.target.value);
                }}
                placeholder="Search"
                aria-label="Search members"
                className={`w-full !h-9 !min-h-0 rounded-[8px] !px-3 !pr-8 text-[13px] border transition-[border-color,background-color] duration-150 ${
                  isDark
                    ? "bg-[#19191b] border-[rgba(237,237,237,0.08)] text-[#ededed] placeholder-[#85858b] focus:outline-none focus:border-[#5b8def]"
                    : "bg-white border-[rgba(23,23,23,0.1)] text-[#171717] placeholder-[#737373] focus:outline-none focus:border-[#2557c7]"
                }`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setPage(0);
                    setSearch("");
                  }}
                  aria-label="Clear search"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[4px] cursor-pointer ${mutedText} ${
                    isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                  }`}
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Filter Pills Bar */}
        <NotionActiveFilterBar
          filterState={memberFilters}
          onChange={handleMemberFiltersChange}
          onEditRule={(ruleId) => {
            setFocusedFilterRuleId(ruleId);
            setFilterPopoverOpen(true);
          }}
          onAddFilter={() => {
            setFocusedFilterRuleId("__add__");
            setFilterPopoverOpen(true);
          }}
          isDark={isDark}
        />
      </div>

      {/* ── Member Ledger Table ─────────────────────────────────────────────── */}
      <div className={`min-w-0 rounded-[12px] overflow-hidden border ${cardSurface}`}>
        {loading ? (
          <div className={`flex flex-col items-center justify-center py-24 gap-3 ${mutedText}`}>
            <div
              className={`w-5 h-5 border-2 rounded-full animate-spin ${
                isDark
                  ? "border-[rgba(237,237,237,0.12)] border-t-[#5b8def]"
                  : "border-[rgba(23,23,23,0.12)] border-t-[#2557c7]"
              }`}
            />
            <span className="text-[12px] adss-mono">Loading members</span>
          </div>
        ) : members.length === 0 ? (
          <div className="px-6 py-16 text-center flex flex-col items-center justify-center max-w-md mx-auto space-y-2">
            <Users className={`w-5 h-5 ${mutedText}`} strokeWidth={1.5} />
            <h3 className={`text-[14px] font-medium ${primaryText}`}>
              No members found
            </h3>
            <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
              {search || hasActiveMemberFilters(memberFilters)
                ? `No records match your current ${
                    search && hasActiveMemberFilters(memberFilters)
                      ? "search and filters"
                      : search
                      ? `search "${search}"`
                      : "filters"
                  }.`
                : viewFilter === "pending"
                ? "No registrations awaiting approval."
                : "No registered members in this view."}
            </p>
            {(search || hasActiveMemberFilters(memberFilters)) && (
              <button
                type="button"
                onClick={() => {
                  setPage(0);
                  setSearch("");
                  setMemberFilters(EMPTY_MEMBER_FILTERS);
                }}
                className={`mt-2 h-8 px-3 rounded-[8px] text-[12px] font-medium cursor-pointer ${secondaryBtn}`}
              >
                Clear search and filters
              </button>
            )}
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto" role="region" aria-label="Members table" tabIndex={0}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className={`border-b text-[12px] font-medium ${hairline} ${
                    isDark ? "bg-[#141415]/60 text-[#85858b]" : "bg-[#fafafa] text-[#737373]"
                  }`}
                >
                  <th className="py-3 px-4 w-16 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Profile</th>
                  <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Student ID</th>
                  <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Member</th>
                  {viewFilter === "pending" ? (
                    <>
                      <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Request</th>
                      <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Year & function</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Level</th>
                      <th className="py-3 px-4 !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Position & function</th>
                    </>
                  )}
                  <th className="py-3 px-4 !text-right !normal-case !tracking-normal !font-medium !text-[12px] !font-sans">Actions</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y ${
                  isDark ? "divide-[rgba(237,237,237,0.06)]" : "divide-[rgba(23,23,23,0.06)]"
                }`}
              >
                {members.map((m) => {
                  const isCopied = copiedStId === m.st_id;
                  const pendingStatusLabel =
                    m.status === "pending_editor_review"
                      ? "Editorial review"
                      : m.status === "rejected"
                      ? "Rejected"
                      : "Pending";
                  const pendingDotColor =
                    m.status === "rejected"
                      ? isDark
                        ? "bg-[#e5484d]"
                        : "bg-[#dc2626]"
                      : m.status === "pending_editor_review"
                      ? isDark
                        ? "bg-[#5b8def]"
                        : "bg-[#2557c7]"
                      : isDark
                      ? "bg-[#d9a036]"
                      : "bg-[#b45309]";
                  const applicantTypeLabel =
                    m.skills_assessment?.type === "executive_board"
                      ? m.skills_assessment?.executiveTier === "committee" ||
                        (m.st_position || m.skills_assessment?.executiveManager || "") ===
                          "Committee Member"
                        ? "Committee"
                        : (m.st_position || m.skills_assessment?.executiveManager || "").startsWith(
                            "Vice President"
                          )
                        ? "Vice President"
                        : "Executive"
                      : m.skills_assessment?.type === "function_appeal"
                      ? "Appeal"
                      : m.membership_status === "existing"
                      ? "Existing"
                      : "Applicant";

                  return (
                    <tr
                      key={m.st_id}
                      className={`group text-[14px] transition-colors duration-150 ${
                        isDark ? "hover:bg-[#232325]/50" : "hover:bg-[#f4f4f5]/60"
                      }`}
                    >
                      {/* 1. Profile Avatar */}
                      <td className="py-3 px-4 align-middle">
                        <div
                          className={`w-11 h-11 rounded-[10px] overflow-hidden border flex items-center justify-center flex-shrink-0 ${raisedSurface}`}
                        >
                          {m.profile_image_url ? (
                            <img
                              src={m.profile_image_url}
                              alt={m.preferred_name || m.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span
                              className={`text-[13px] adss-mono font-medium ${secondaryText}`}
                            >
                              {getInitials(m.preferred_name || m.name)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Student ID with 1-click Copy (Signature detail) */}
                      <td className={`py-3 px-4 align-middle adss-mono text-[13px] tabular-nums ${primaryText}`}>
                        <div className="inline-flex items-center gap-2">
                          <span>{m.st_id}</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyStId(m.st_id, e)}
                            className={`p-1 rounded-[4px] cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                              isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                            }`}
                            title="Copy Student ID"
                            aria-label={`Copy Student ID ${m.st_id}`}
                          >
                            {isCopied ? (
                              <Check
                                className={`w-3.5 h-3.5 ${
                                  isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                                }`}
                                strokeWidth={1.5}
                              />
                            ) : (
                              <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 3. Member Name & Email */}
                      <td className="py-3 px-4 align-middle">
                        <div className="flex flex-col min-w-0 [overflow-wrap:anywhere]">
                          <StudentNameLink
                            stId={m.st_id}
                            name={m.preferred_name || m.name}
                            className="!text-[14px] !font-medium"
                          />
                          {m.email && (
                            <span className={`text-[12px] max-w-xs ${mutedText}`}>
                              {m.email}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 4/5. View-specific Columns */}
                      {viewFilter === "pending" ? (
                        <>
                          {/* Request Status & Role */}
                          <td className="py-3 px-4 align-middle">
                            <div className="flex flex-col gap-1">
                              <span className={`inline-flex items-center gap-2 text-[13px] font-medium ${primaryText}`}>
                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${pendingDotColor}`} />
                                <span>{pendingStatusLabel}</span>
                              </span>
                              <span className={`text-[12px] adss-mono ${mutedText}`}>
                                {m.role ? `${m.role.charAt(0).toUpperCase()}${m.role.slice(1)}` : "Member"} · {applicantTypeLabel}
                              </span>
                            </div>
                          </td>

                          {/* Academic Year & Function */}
                          <td className="py-3 px-4 align-middle">
                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[13px] font-medium tabular-nums ${primaryText}`}>
                                Year {m.level}
                              </span>
                              <span
                                className={`text-[12px] truncate max-w-[180px] ${
                                  m.member_function === "Pending Review"
                                    ? isDark
                                      ? "text-[#d9a036]"
                                      : "text-[#b45309]"
                                    : secondaryText
                                }`}
                              >
                                {m.member_function || "Unassigned"}
                              </span>
                              {(m.st_position || m.skills_assessment?.executiveManager) &&
                                !["Member", "Pending Review"].includes(m.st_position) && (
                                  <span className={`text-[12px] truncate max-w-[180px] ${mutedText}`}>
                                    {m.st_position || m.skills_assessment?.executiveManager}
                                  </span>
                                )}
                            </div>
                          </td>

                          {/* Pending Actions */}
                          <td className="py-3 px-4 align-middle text-right">
                            <div className="inline-flex max-w-[200px] flex-wrap items-center justify-end gap-1.5 whitespace-nowrap">
                              {m.skills_assessment && m.skills_assessment.type !== "executive_board" ? (
                                <button
                                  type="button"
                                  onClick={() => openReviewModal(m)}
                                  className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${primaryBtn}`}
                                  title="Review appeal and assign function"
                                >
                                  <Award className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Review</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleApprove(m)}
                                  className={`h-8 px-3 rounded-[8px] border text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${easeTransition} ${focusRing} ${
                                    isDark
                                      ? "bg-[#4cc38a]/10 hover:bg-[#4cc38a]/20 text-[#4cc38a] border-[#4cc38a]/25"
                                      : "bg-[#16a34a]/10 hover:bg-[#16a34a]/15 text-[#16a34a] border-[#16a34a]/25"
                                  }`}
                                  title="Approve member"
                                >
                                  <Check className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Approve</span>
                                </button>
                              )}
                              {(m.status === "pending" || m.status === "pending_editor_review") && (
                                <button
                                  type="button"
                                  onClick={() => handleReject(m)}
                                  className={`h-8 px-2.5 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer ${secondaryBtn}`}
                                  title="Reject registration"
                                >
                                  <X className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Reject</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditPending(m)}
                                className={`h-8 px-2.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${secondaryBtn}`}
                                title="Edit details"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePending(m)}
                                className={`h-8 w-8 rounded-[8px] inline-flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                                  isDark
                                    ? "hover:text-[#e5484d] hover:bg-[#e5484d]/10"
                                    : "hover:text-[#dc2626] hover:bg-[#dc2626]/10"
                                }`}
                                title="Permanently delete"
                                aria-label={`Delete ${m.name}`}
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          {/* Academic Level */}
                          <td className="py-3 px-4 align-middle">
                            {m.level ? (
                              <span
                                className={`inline-flex items-center h-6 px-2 rounded-[6px] border adss-mono text-[12px] tabular-nums ${
                                  m.level > 4
                                    ? `${insetSurface} ${mutedText}`
                                    : `${raisedSurface} ${secondaryText}`
                                }`}
                              >
                                {m.level > 4 ? "Alumni" : `Level ${m.level}`}
                              </span>
                            ) : (
                              <span className={`adss-mono text-[12px] ${mutedText}`}>—</span>
                            )}
                          </td>

                          {/* Position & Function */}
                          <td className="py-3 px-4 align-middle">
                            <div className="flex flex-col gap-0.5">
                              <span className={`font-medium text-[14px] leading-snug ${primaryText}`}>
                                {m.st_position || m.member_function || "General member"}
                              </span>
                              {m.st_position && m.member_function && (
                                <span className={`text-[12px] ${mutedText}`}>
                                  {m.member_function}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Active Actions */}
                          <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              {isAdmin ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEdit(m)}
                                    className={`h-8 w-8 rounded-[8px] inline-flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                                      isDark
                                        ? "hover:text-[#ededed] hover:bg-[#232325]"
                                        : "hover:text-[#171717] hover:bg-[#f4f4f5]"
                                    }`}
                                    title="Edit member"
                                    aria-label={`Edit ${m.preferred_name || m.name}`}
                                  >
                                    <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(m.st_id)}
                                    className={`h-8 w-8 rounded-[8px] inline-flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                                      isDark
                                        ? "hover:text-[#e5484d] hover:bg-[#e5484d]/10"
                                        : "hover:text-[#dc2626] hover:bg-[#dc2626]/10"
                                    }`}
                                    title="Delete member"
                                    aria-label={`Delete ${m.preferred_name || m.name}`}
                                  >
                                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openViewProfile(m.st_id)}
                                  className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${secondaryBtn}`}
                                >
                                  <Eye className={`w-4 h-4 ${mutedText}`} strokeWidth={1.5} />
                                  <span>View</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Table Pagination ── */}
        <div className={`border-t px-4 py-3 ${hairline}`}>
          <Pagination page={page} total={total} loading={loading} onPageChange={setPage} />
        </div>
      </div>

      {/* ═══════════════════════════════════════════════
          MODAL 1: Add / Edit Member
         ═══════════════════════════════════════════════ */}
      {modal && (
        <div
          className={modalBackdropCls}
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div
            className={`${modalPanelCls} w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto`}
          >
            {/* Header */}
            <div className={`flex justify-between items-center pb-4 border-b ${hairline}`}>
              <h2 className={`text-[16px] font-medium ${primaryText}`}>
                {editTarget ? `Edit member · ${editTarget}` : "Add member"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                  isDark ? "hover:bg-[#232325] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] hover:text-[#171717]"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {msg && (
              <div
                className={`p-3 rounded-[8px] text-[12px] adss-mono border ${
                  msg.type === "error"
                    ? isDark
                      ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/25"
                      : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/25"
                    : isDark
                    ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/25"
                    : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/25"
                }`}
              >
                {msg.text}
              </div>
            )}

            {/* ST ID & Level */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={fieldLabelCls}>Student ID *</label>
                <input
                  placeholder="SC/2022/12984"
                  value={form.st_id}
                  onChange={(e) => setForm({ ...form, st_id: e.target.value })}
                  disabled={!!editTarget && !editProfileTarget}
                  className={`${inputCls} adss-mono tabular-nums`}
                />
                {form.st_id && !/^(?:SC\/)?\d{4}\/\d{5}$/i.test(form.st_id.trim()) && (
                  <span
                    className={`text-[12px] adss-mono mt-1.5 block ${
                      isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                    }`}
                  >
                    Format: SC/2022/12984
                  </span>
                )}
              </div>
              <div>
                <label className={fieldLabelCls}>Academic level</label>
                <input
                  type="number"
                  placeholder="1–6"
                  min="1"
                  max="6"
                  value={form.level}
                  onChange={(e) => setForm({ ...form, level: e.target.value })}
                  className={`${inputCls} adss-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Full Name & Preferred Calling Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={fieldLabelCls}>Full name *</label>
                <input
                  placeholder="Student full name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={fieldLabelCls}>Preferred name</label>
                <input
                  placeholder="e.g. Pathum"
                  value={form.preferred_name}
                  onChange={(e) => setForm({ ...form, preferred_name: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label className={fieldLabelCls}>Email address</label>
              <input
                type="email"
                placeholder="student@ruh.ac.lk"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </div>

            {/* Role selection for pending profiles OR Position/Function */}
            {editProfileTarget ? (
              <div>
                <label className={fieldLabelCls}>Requested role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className={inputCls}
                >
                  <option value="member">Member</option>
                  <option value="editor">Editor</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={fieldLabelCls}>Position</label>
                  {(() => {
                    const normFn = normalizeFunctionName(form.member_function);
                    const fnVP = normFn ? EXECUTIVE_FUNCTION_VICE_PRESIDENTS[normFn] : null;
                    const fnManagers = normFn ? EXECUTIVE_FUNCTION_MANAGERS[normFn] || [] : [];
                    const allVPs = Object.values(EXECUTIVE_FUNCTION_VICE_PRESIDENTS);
                    const allManagers = Object.values(EXECUTIVE_FUNCTION_MANAGERS).flat();
                    const allKnownPositions = new Set([
                      "Member",
                      EXECUTIVE_COMMITTEE_ROLE,
                      "President",
                      "Secretary",
                      ...allVPs,
                      ...allManagers,
                    ]);
                    const isCustomPos =
                      Boolean(form.st_position) && !allKnownPositions.has(form.st_position);

                    return (
                      <select
                        value={form.st_position}
                        onChange={(e) => {
                          const nextPos = e.target.value;
                          let nextFn = form.member_function;
                          if (!nextFn && nextPos) {
                            const matchedVpFn = Object.entries(EXECUTIVE_FUNCTION_VICE_PRESIDENTS).find(
                              ([, vpTitle]) => vpTitle === nextPos
                            )?.[0];
                            const matchedMgrFn = Object.entries(EXECUTIVE_FUNCTION_MANAGERS).find(
                              ([, mgrs]) => mgrs.includes(nextPos)
                            )?.[0];
                            if (matchedVpFn) nextFn = matchedVpFn;
                            else if (matchedMgrFn) nextFn = matchedMgrFn;
                          }
                          setForm({ ...form, st_position: nextPos, member_function: nextFn });
                        }}
                        className={inputCls}
                      >
                        <option value="">Select position</option>
                        <optgroup label="Membership & Committee">
                          <option value="Member">Member</option>
                          <option value={EXECUTIVE_COMMITTEE_ROLE}>{EXECUTIVE_COMMITTEE_ROLE}</option>
                        </optgroup>
                        <optgroup label="Top Board">
                          <option value="President">President</option>
                          <option value="Secretary">Secretary</option>
                        </optgroup>
                        <optgroup label="Vice Presidents">
                          {fnVP && <option value={fnVP}>{fnVP}</option>}
                          {allVPs
                            .filter((vp) => vp !== fnVP)
                            .map((vp) => (
                              <option key={vp} value={vp}>
                                {vp}
                              </option>
                            ))}
                        </optgroup>
                        {fnManagers.length > 0 && (
                          <optgroup label={`${normFn} Managers`}>
                            {fnManagers.map((mgr) => (
                              <option key={mgr} value={mgr}>
                                {mgr}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label={fnManagers.length > 0 ? "Other Function Managers" : "Function Managers"}>
                          {allManagers
                            .filter((mgr) => !fnManagers.includes(mgr))
                            .map((mgr) => (
                              <option key={mgr} value={mgr}>
                                {mgr}
                              </option>
                            ))}
                        </optgroup>
                        {isCustomPos && (
                          <optgroup label="Current / Custom">
                            <option value={form.st_position}>{form.st_position}</option>
                          </optgroup>
                        )}
                      </select>
                    );
                  })()}
                </div>
                <div>
                  <label className={fieldLabelCls}>Function</label>
                  <select
                    value={form.member_function}
                    onChange={(e) => setForm({ ...form, member_function: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Select function</option>
                    {OFFICIAL_FUNCTIONAL_TEAMS.map((fn) => (
                      <option key={fn} value={fn}>
                        {fn}
                      </option>
                    ))}
                    {form.member_function &&
                      !OFFICIAL_FUNCTIONAL_TEAMS.includes(form.member_function) && (
                        <option value={form.member_function}>
                          {form.member_function}
                        </option>
                      )}
                  </select>
                </div>
              </div>
            )}

            {/* Contact & Social */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={fieldLabelCls}>Mobile / WhatsApp</label>
                <input
                  placeholder="+94771234567"
                  value={form.mobile_number}
                  onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                  className={`${inputCls} adss-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={fieldLabelCls}>LinkedIn URL</label>
                <input
                  placeholder="https://linkedin.com/in/..."
                  value={form.linkedin_url}
                  onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                  className={`${inputCls} adss-mono`}
                />
              </div>
            </div>

            {/* Avatar URL */}
            <div>
              <label className={fieldLabelCls}>Profile photo URL</label>
              <input
                placeholder="https://example.com/avatar.jpg"
                value={form.profile_image_url}
                onChange={(e) => setForm({ ...form, profile_image_url: e.target.value })}
                className={`${inputCls} adss-mono`}
              />
            </div>

            {/* Footer */}
            <div className={`flex justify-end gap-2 pt-4 border-t ${hairline}`}>
              <button
                type="button"
                onClick={closeModal}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium disabled:opacity-40 cursor-pointer ${primaryBtn}`}
              >
                {saving ? "Saving..." : editTarget ? "Save changes" : "Add member"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════
          MODAL 2: CSV Importer
         ═══════════════════════════════════════════════ */}
      {csvModal && (
        <div
          className={modalBackdropCls}
          onClick={(e) => e.target === e.currentTarget && !importing && closeCsvModal()}
        >
          <div
            className={`${modalPanelCls} w-full max-w-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto`}
          >
            <div className={`flex justify-between items-center pb-4 border-b ${hairline}`}>
              <h2 className={`text-[16px] font-medium ${primaryText}`}>
                Import members from CSV
              </h2>
              <button
                type="button"
                onClick={closeCsvModal}
                disabled={importing}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                  isDark ? "hover:bg-[#232325] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] hover:text-[#171717]"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {importResult ? (
              <div className="space-y-4">
                <div
                  className={`p-3 border rounded-[8px] text-[13px] flex items-center gap-2 ${
                    isDark
                      ? "bg-[#4cc38a]/10 border-[#4cc38a]/25 text-[#4cc38a]"
                      : "bg-[#16a34a]/10 border-[#16a34a]/25 text-[#16a34a]"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  <span>Batch import completed</span>
                </div>

                <div
                  className={`border rounded-[10px] p-4 adss-mono text-[12px] tabular-nums space-y-2 ${insetSurface}`}
                >
                  <div className="flex justify-between">
                    <span className={mutedText}>Processed</span>
                    <span className={`font-medium ${primaryText}`}>
                      {importResult.success} members
                    </span>
                  </div>
                  {importResult.skipped > 0 && (
                    <div className="flex justify-between">
                      <span className={mutedText}>Skipped (duplicates)</span>
                      <span className={`font-medium ${isDark ? "text-[#d9a036]" : "text-[#b45309]"}`}>
                        {importResult.skipped} members
                      </span>
                    </div>
                  )}
                  {importResult.validationSkipped > 0 && (
                    <div className="flex justify-between">
                      <span className={mutedText}>Validation failures</span>
                      <span className={`font-medium ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"}`}>
                        {importResult.validationSkipped} rows
                      </span>
                    </div>
                  )}
                  {importResult.failed > 0 && (
                    <div className="flex justify-between">
                      <span className={mutedText}>Database errors</span>
                      <span className={`font-medium ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"}`}>
                        {importResult.failed} records
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${primaryBtn}`}
                    onClick={closeCsvModal}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : importing ? (
              <div className="py-8 text-center space-y-3">
                <div className={`w-full rounded-full h-2 border overflow-hidden ${raisedSurface}`}>
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      isDark ? "bg-[#5b8def]" : "bg-[#2557c7]"
                    }`}
                    style={{ width: `${importProgress}%` }}
                  />
                </div>
                <div className={`flex justify-between adss-mono text-[12px] tabular-nums ${mutedText}`}>
                  <span>Writing records</span>
                  <span>{importProgress}%</span>
                </div>
              </div>
            ) : parsedData ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className={`text-[12px] font-medium ${secondaryText}`}>
                    Header field mapping
                  </span>
                  <span className={`adss-mono text-[12px] tabular-nums ${primaryText}`}>
                    {parsedData.validRows.length} valid / {parsedData.rows.length} rows
                  </span>
                </div>

                <div
                  className={`grid grid-cols-2 gap-3 p-4 rounded-[10px] border adss-mono text-[12px] ${insetSurface}`}
                >
                  <div>
                    <span className={mutedText}>Student ID: </span>
                    {parsedData.mapping.st_id !== -1 ? (
                      <span className={isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}>Mapped</span>
                    ) : (
                      <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>Missing</span>
                    )}
                  </div>
                  <div>
                    <span className={mutedText}>Full name: </span>
                    {parsedData.mapping.name !== -1 ? (
                      <span className={isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}>Mapped</span>
                    ) : (
                      <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>Missing</span>
                    )}
                  </div>
                  <div>
                    <span className={mutedText}>Level: </span>
                    {parsedData.mapping.level !== -1 ? (
                      <span className={primaryText}>Mapped</span>
                    ) : (
                      <span className={mutedText}>Unset</span>
                    )}
                  </div>
                  <div>
                    <span className={mutedText}>Position: </span>
                    {parsedData.mapping.st_position !== -1 ? (
                      <span className={primaryText}>Mapped</span>
                    ) : (
                      <span className={mutedText}>Unset</span>
                    )}
                  </div>
                </div>

                {parsedData.mapping.st_id === -1 || parsedData.mapping.name === -1 ? (
                  <div
                    className={`p-3 border rounded-[8px] text-[12px] adss-mono ${
                      isDark
                        ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]"
                        : "bg-[#dc2626]/10 border-[#dc2626]/25 text-[#dc2626]"
                    }`}
                  >
                    Missing required columns. Include headers for Student ID and Full Name.
                  </div>
                ) : (
                  <>
                    <div
                      className={`flex items-center justify-between gap-2 p-3 rounded-[10px] border ${insetSurface}`}
                    >
                      <span className={`text-[12px] font-medium ${secondaryText}`}>
                        Duplicate policy
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDuplicateStrategy("upsert")}
                          className={`h-8 px-3 rounded-[6px] text-[12px] font-medium border cursor-pointer ${easeTransition} ${
                            duplicateStrategy === "upsert"
                              ? isDark
                                ? "bg-[#232325] text-[#ededed] border-[rgba(237,237,237,0.18)]"
                                : "bg-white text-[#171717] border-[rgba(23,23,23,0.2)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                              : `${mutedText} border-transparent`
                          }`}
                        >
                          Upsert
                        </button>
                        <button
                          type="button"
                          onClick={() => setDuplicateStrategy("ignore")}
                          className={`h-8 px-3 rounded-[6px] text-[12px] font-medium border cursor-pointer ${easeTransition} ${
                            duplicateStrategy === "ignore"
                              ? isDark
                                ? "bg-[#232325] text-[#ededed] border-[rgba(237,237,237,0.18)]"
                                : "bg-white text-[#171717] border-[rgba(23,23,23,0.2)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                              : `${mutedText} border-transparent`
                          }`}
                        >
                          Skip duplicates
                        </button>
                      </div>
                    </div>

                    {parsedData.errors.length > 0 && (
                      <div
                        className={`p-3 border rounded-[8px] adss-mono text-[12px] max-h-28 overflow-y-auto space-y-1 ${
                          isDark
                            ? "bg-[#d9a036]/10 border-[#d9a036]/25 text-[#d9a036]"
                            : "bg-[#b45309]/10 border-[#b45309]/25 text-[#b45309]"
                        }`}
                      >
                        <div className="font-medium">Validation warnings</div>
                        {parsedData.errors.map((err, idx) => (
                          <div key={idx}>· {err}</div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                <div className={`flex justify-end gap-2 pt-4 border-t ${hairline}`}>
                  <button
                    type="button"
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
                    onClick={() => setParsedData(null)}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium disabled:opacity-40 cursor-pointer ${primaryBtn}`}
                    disabled={
                      parsedData.mapping.st_id === -1 ||
                      parsedData.mapping.name === -1 ||
                      parsedData.validRows.length === 0
                    }
                    onClick={handleImportSubmit}
                  >
                    Import {parsedData.validRows.length} members
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className={`border border-dashed rounded-[12px] p-8 text-center cursor-pointer transition-[border-color,background-color] duration-150 ${
                    dragOver
                      ? isDark
                        ? "border-[#5b8def] bg-[#5b8def]/10"
                        : "border-[#2557c7] bg-[#2557c7]/5"
                      : isDark
                      ? "border-[rgba(237,237,237,0.14)] hover:border-[rgba(237,237,237,0.24)] bg-[#141415]"
                      : "border-[rgba(23,23,23,0.16)] hover:border-[rgba(23,23,23,0.28)] bg-[#fafafa]"
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleFileSelect(e.dataTransfer.files[0]);
                    }
                  }}
                  onClick={() => document.getElementById("csv-file-input").click()}
                >
                  <input
                    id="csv-file-input"
                    type="file"
                    accept=".csv"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileSelect(e.target.files[0]);
                      }
                    }}
                  />
                  <Upload className={`w-5 h-5 mx-auto mb-3 ${mutedText}`} strokeWidth={1.5} />
                  <div className={`text-[14px] font-medium mb-1 ${primaryText}`}>
                    Drop a CSV file here, or click to browse
                  </div>
                  <div className={`text-[12px] adss-mono ${mutedText}`}>
                    Required: st_id, name · Optional: preferred_name, email, level, st_position, member_function, mobile_number, linkedin_url
                  </div>
                </div>

                <div className="flex justify-between items-center text-[12px] pt-1">
                  <span className={mutedText}>Need a reference format?</span>
                  <button
                    type="button"
                    className={`underline cursor-pointer ${easeTransition} ${
                      isDark
                        ? "text-[#ededed] hover:text-[#5b8def]"
                        : "text-[#171717] hover:text-[#2557c7]"
                    }`}
                    onClick={downloadTemplate}
                  >
                    Download template CSV
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════
          MODAL 3: Self-Edit Permissions
         ═══════════════════════════════════════════════ */}
      {editSettingsModal && (
        <div
          className={modalBackdropCls}
          onClick={(e) => e.target === e.currentTarget && setEditSettingsModal(false)}
        >
          <div
            className={`${modalPanelCls} w-full max-w-md p-6 space-y-5 max-h-[90vh] overflow-y-auto`}
          >
            <div className={`flex justify-between items-center pb-4 border-b ${hairline}`}>
              <h2 className={`text-[16px] font-medium ${primaryText}`}>
                Member self-edit permissions
              </h2>
              <button
                type="button"
                onClick={() => setEditSettingsModal(false)}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                  isDark ? "hover:bg-[#232325] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] hover:text-[#171717]"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
              Choose which profile fields members can edit from their credentials page.
            </p>

            {settingsMsg && (
              <div
                className={`p-3 rounded-[8px] text-[12px] adss-mono border ${
                  settingsMsg.type === "error"
                    ? isDark
                      ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/25"
                      : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/25"
                    : isDark
                    ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/25"
                    : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/25"
                }`}
              >
                {settingsMsg.text}
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className={`text-[12px] font-medium ${secondaryText}`}>Quick actions</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => toggleAllPermissions(true)}
                  className={`h-8 px-3 rounded-[8px] text-[12px] font-medium cursor-pointer ${secondaryBtn}`}
                >
                  Enable all
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => toggleAllPermissions(false)}
                  className={`h-8 px-3 rounded-[8px] text-[12px] font-medium cursor-pointer ${secondaryBtn}`}
                >
                  Disable all
                </button>
              </div>
            </div>

            <div className={`p-2 rounded-[12px] border divide-y ${insetSurface} ${
              isDark ? "divide-[rgba(237,237,237,0.06)]" : "divide-[rgba(23,23,23,0.06)]"
            }`}>
              {[
                { key: "name", label: "Full name", desc: "Allow editing legal full name" },
                { key: "preferred_name", label: "Preferred name", desc: "Allow editing calling name" },
                { key: "photo", label: "Profile photo", desc: "Allow uploading or updating photo" },
                { key: "whatsapp", label: "WhatsApp / Mobile", desc: "Allow editing mobile number" },
                { key: "linkedin", label: "LinkedIn URL", desc: "Allow linking professional profile" },
                { key: "position", label: "Position", desc: "Allow editing society role" },
                { key: "function", label: "Function", desc: "Allow editing team assignment" },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center justify-between p-2.5 rounded-[8px] transition-colors cursor-pointer ${
                    isDark ? "hover:bg-[#232325]/70" : "hover:bg-[#f4f4f5]"
                  }`}
                >
                  <div>
                    <span className={`text-[13px] font-medium block ${primaryText}`}>
                      {item.label}
                    </span>
                    <span className={`text-[12px] block ${mutedText}`}>
                      {item.desc}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!editPermissions[item.key]}
                    disabled={savingSettings}
                    onChange={(e) => togglePermission(item.key, e.target.checked)}
                    className={`w-4 h-4 rounded cursor-pointer ${
                      isDark ? "accent-[#5b8def]" : "accent-[#2557c7]"
                    }`}
                  />
                </label>
              ))}
            </div>

            <div className={`flex justify-end pt-4 border-t ${hairline}`}>
              <button
                type="button"
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${primaryBtn}`}
                onClick={() => setEditSettingsModal(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════
          MODAL 3B: Function Availability & Capacities
         ═══════════════════════════════════════════════ */}
      {functionAvailabilityModal && (
        <div
          className={modalBackdropCls}
          onClick={(e) => e.target === e.currentTarget && setFunctionAvailabilityModal(false)}
        >
          <div
            className={`${modalPanelCls} w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto`}
          >
            <div className={`flex justify-between items-center pb-4 border-b ${hairline}`}>
              <h2 className={`text-[16px] font-medium ${primaryText}`}>
                Function registration availability
              </h2>
              <button
                type="button"
                onClick={() => setFunctionAvailabilityModal(false)}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                  isDark ? "hover:bg-[#232325] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] hover:text-[#171717]"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Separate Member & Executive Open/Close + Auto-Approve Gates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Members Track */}
              <div className={`p-4 rounded-[12px] border space-y-3 ${insetSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[13px] font-medium ${primaryText}`}>
                    Member registration
                  </span>
                  <button
                    type="button"
                    onClick={() => setRegTrackGates((prev) => ({ ...prev, memberOpen: !prev.memberOpen }))}
                    className={`h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer ${easeTransition} ${
                      regTrackGates.memberOpen
                        ? isDark
                          ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/25"
                          : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/25"
                        : isDark
                        ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/25"
                        : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/25"
                    }`}
                  >
                    {regTrackGates.memberOpen ? "Open" : "Closed"}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[12px] ${mutedText}`}>Approval mode</span>
                  <button
                    type="button"
                    onClick={() => setRegTrackGates((prev) => ({ ...prev, memberAuto: !prev.memberAuto }))}
                    className={`h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer ${easeTransition} ${
                      regTrackGates.memberAuto
                        ? isDark
                          ? "bg-[#5b8def]/15 text-[#5b8def] border-[#5b8def]/30"
                          : "bg-[#2557c7]/10 text-[#2557c7] border-[#2557c7]/25"
                        : `${raisedSurface} ${secondaryText}`
                    }`}
                  >
                    {regTrackGates.memberAuto ? "Auto approve" : "Manual review"}
                  </button>
                </div>
              </div>

              {/* Executives Track */}
              <div className={`p-4 rounded-[12px] border space-y-3 ${insetSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[13px] font-medium ${primaryText}`}>
                    Executive registration
                  </span>
                  <button
                    type="button"
                    onClick={() => setRegTrackGates((prev) => ({ ...prev, execOpen: !prev.execOpen }))}
                    className={`h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer ${easeTransition} ${
                      regTrackGates.execOpen
                        ? isDark
                          ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/25"
                          : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/25"
                        : isDark
                        ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/25"
                        : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/25"
                    }`}
                  >
                    {regTrackGates.execOpen ? "Open" : "Closed"}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[12px] ${mutedText}`}>Approval mode</span>
                  <button
                    type="button"
                    onClick={() => setRegTrackGates((prev) => ({ ...prev, execAuto: !prev.execAuto }))}
                    className={`h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer ${easeTransition} ${
                      regTrackGates.execAuto
                        ? isDark
                          ? "bg-[#5b8def]/15 text-[#5b8def] border-[#5b8def]/30"
                          : "bg-[#2557c7]/10 text-[#2557c7] border-[#2557c7]/25"
                        : `${raisedSurface} ${secondaryText}`
                    }`}
                  >
                    {regTrackGates.execAuto ? "Auto approve" : "Manual review"}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
                Configure slot capacities and open/full status shown on the registration page (default capacity: 30).
              </p>
              <button
                type="button"
                onClick={syncAllCountsFromDb}
                className={`h-8 px-3 rounded-[8px] text-[12px] font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${secondaryBtn}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mutedText}`} strokeWidth={1.5} />
                <span>Sync from DB</span>
              </button>
            </div>

            {funcAvailabilityMsg && (
              <div
                className={`p-3 rounded-[8px] text-[12px] adss-mono border ${
                  funcAvailabilityMsg.type === "error"
                    ? isDark
                      ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/25"
                      : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/25"
                    : isDark
                    ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/25"
                    : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/25"
                }`}
              >
                {funcAvailabilityMsg.text}
              </div>
            )}

            <div className="space-y-2">
              {OFFICIAL_FUNCTIONAL_TEAMS.map((fn) => {
                const cfg = funcAvailability[fn] || { filled: 0, capacity: 30, isFull: false };
                const dbCount = liveFuncCounts[fn] ?? 0;
                const autoFull = cfg.isFull || (cfg.capacity >= 0 && cfg.filled >= cfg.capacity);
                return (
                  <div
                    key={fn}
                    className={`p-3 rounded-[10px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${insetSurface}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[13px] font-medium ${primaryText}`}>{fn}</span>
                        <span className="inline-flex items-center gap-1.5 adss-mono text-[12px] tabular-nums">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              autoFull
                                ? isDark
                                  ? "bg-[#e5484d]"
                                  : "bg-[#dc2626]"
                                : isDark
                                ? "bg-[#4cc38a]"
                                : "bg-[#16a34a]"
                            }`}
                          />
                          <span className={mutedText}>
                            {autoFull ? "Full" : "Open"} ({cfg.filled}/{cfg.capacity})
                          </span>
                        </span>
                      </div>
                      <span className={`adss-mono text-[12px] tabular-nums ${mutedText}`}>
                        Live active count: {dbCount}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="flex items-center gap-1.5 text-[12px]">
                        <span className={mutedText}>Filled</span>
                        <input
                          type="number"
                          min="0"
                          value={cfg.filled}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                            setFuncAvailability((prev) => ({
                              ...prev,
                              [fn]: { ...prev[fn], filled: val },
                            }));
                          }}
                          className={`w-16 h-8 px-2 rounded-[6px] border text-[12px] adss-mono tabular-nums focus:outline-none ${
                            isDark
                              ? "bg-[#19191b] border-[rgba(237,237,237,0.1)] text-[#ededed] focus:border-[#5b8def]"
                              : "bg-white border-[rgba(23,23,23,0.14)] text-[#171717] focus:border-[#2557c7]"
                          }`}
                        />
                      </label>

                      <label className="flex items-center gap-1.5 text-[12px]">
                        <span className={mutedText}>Capacity</span>
                        <input
                          type="number"
                          min="0"
                          value={cfg.capacity}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                            setFuncAvailability((prev) => ({
                              ...prev,
                              [fn]: { ...prev[fn], capacity: val },
                            }));
                          }}
                          className={`w-16 h-8 px-2 rounded-[6px] border text-[12px] adss-mono tabular-nums focus:outline-none ${
                            isDark
                              ? "bg-[#19191b] border-[rgba(237,237,237,0.1)] text-[#ededed] focus:border-[#5b8def]"
                              : "bg-white border-[rgba(23,23,23,0.14)] text-[#171717] focus:border-[#2557c7]"
                          }`}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setFuncAvailability((prev) => ({
                            ...prev,
                            [fn]: { ...prev[fn], isFull: !prev[fn]?.isFull },
                          }))
                        }
                        className={`h-8 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer ${easeTransition} ${
                          cfg.isFull
                            ? isDark
                              ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/30"
                              : "bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/30"
                            : `${raisedSurface} ${secondaryText}`
                        }`}
                      >
                        {cfg.isFull ? "Marked full" : "Open"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`pt-4 flex items-center justify-end gap-2 border-t ${hairline}`}>
              <button
                type="button"
                onClick={() => setFunctionAvailabilityModal(false)}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
              >
                Close
              </button>
              <button
                type="button"
                disabled={savingFuncAvailability}
                onClick={saveFunctionAvailability}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-50 ${primaryBtn}`}
              >
                {savingFuncAvailability ? "Saving..." : "Save availability"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Placement Assessment & Functional Team Assignment Modal ── */}
      {reviewApplicant && (
        <div className={modalBackdropCls}>
          <div
            className={`${modalPanelCls} w-full max-w-[680px] max-h-[90vh] flex flex-col overflow-hidden`}
          >
            {/* Modal Header */}
            <div className={`px-6 py-4 border-b flex items-center justify-between ${hairline}`}>
              <div className="min-w-0">
                <h3 className={`text-[16px] font-medium leading-snug ${primaryText}`}>
                  Placement assessment review
                </h3>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={`text-[13px] ${secondaryText}`}>{reviewApplicant.name}</span>
                  <span className={`text-[12px] adss-mono tabular-nums ${mutedText}`}>
                    {reviewApplicant.st_id}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReviewApplicant(null)}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center cursor-pointer ${easeTransition} ${focusRing} ${mutedText} ${
                  isDark ? "hover:bg-[#232325] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] hover:text-[#171717]"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Applicant Basic Info Bar */}
              <div className={`p-4 rounded-[12px] border grid grid-cols-1 sm:grid-cols-3 gap-4 ${insetSurface}`}>
                <div>
                  <span className={`block text-[12px] mb-0.5 ${mutedText}`}>Email</span>
                  <span
                    className={`text-[13px] adss-mono truncate block ${primaryText}`}
                    title={reviewApplicant.email}
                  >
                    {reviewApplicant.email}
                  </span>
                </div>
                <div>
                  <span className={`block text-[12px] mb-0.5 ${mutedText}`}>Mobile / WhatsApp</span>
                  <span className={`text-[13px] adss-mono tabular-nums block ${primaryText}`}>
                    {reviewApplicant.mobile_number || "Not provided"}
                  </span>
                </div>
                <div>
                  <span className={`block text-[12px] mb-0.5 ${mutedText}`}>Academic standing</span>
                  <span className={`text-[13px] font-medium tabular-nums block ${primaryText}`}>
                    Year {reviewApplicant.level} ({reviewApplicant.skills_assessment?.academicStanding || "Level I"})
                  </span>
                </div>
              </div>

              {/* Functional Team Assignment Card */}
              <div className={`p-4 rounded-[12px] border space-y-3 ${raisedSurface}`}>
                <div>
                  <span className={`text-[14px] font-medium block ${primaryText}`}>
                    Assign functional team
                  </span>
                  <p className={`text-[13px] mt-1 leading-relaxed ${secondaryText}`}>
                    Select the functional team for this member based on their skills evaluation and preferences.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <select
                    value={assignedFunction}
                    onChange={(e) => setAssignedFunction(e.target.value)}
                    className={inputCls}
                  >
                    {OFFICIAL_FUNCTIONAL_TEAMS.map((fn) => {
                      const isAppealTarget =
                        fn === normalizeFunctionName(reviewApplicant.skills_assessment?.appealFunction);
                      const isInitialSelection =
                        fn === normalizeFunctionName(reviewApplicant.skills_assessment?.selectedFunction);
                      const isLegacyFirst = fn === reviewApplicant.skills_assessment?.firstChoiceFunction;
                      const isLegacySecond = fn === reviewApplicant.skills_assessment?.secondChoiceFunction;
                      const tag = isAppealTarget
                        ? "(Appealed function)"
                        : isInitialSelection
                        ? "(Initial selection)"
                        : isLegacyFirst
                        ? "(1st choice)"
                        : isLegacySecond
                        ? "(2nd choice)"
                        : "";
                      return (
                        <option key={fn} value={fn}>
                          {tag ? `${fn} ${tag}` : fn}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleApproveWithTeam(reviewApplicant, assignedFunction)}
                    className={`w-full h-9 px-4 rounded-[8px] text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${primaryBtn}`}
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>Approve and assign</span>
                  </button>
                </div>
              </div>

              {/* Full Skills Assessment Review Body */}
              <div className="space-y-3">
                <span className={`block text-[12px] font-medium ${secondaryText}`}>
                  Submitted placement profile
                </span>
                <SkillsAssessmentReview
                  assessment={reviewApplicant.skills_assessment}
                  isDark={isDark}
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className={`px-6 py-4 border-t flex items-center justify-between gap-3 ${hairline}`}>
              <button
                type="button"
                onClick={() => {
                  handleReject(reviewApplicant);
                  setReviewApplicant(null);
                }}
                className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${easeTransition} ${focusRing} ${
                  isDark
                    ? "bg-[#e5484d]/10 hover:bg-[#e5484d]/20 text-[#e5484d] border-[#e5484d]/25"
                    : "bg-[#dc2626]/10 hover:bg-[#dc2626]/15 text-[#dc2626] border-[#dc2626]/25"
                }`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
                <span>Reject application</span>
              </button>

              <button
                type="button"
                onClick={() => setReviewApplicant(null)}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Promote All / Undo Promotion Modal (Admin only) ── */}
      {promoteModalOpen && isFullAdmin && (
        <div className={modalBackdropCls} onClick={closePromoteModal}>
          <div
            className={`w-full max-w-md overflow-hidden ${modalPanelCls}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between gap-3 ${hairline}`}>
              <div className="flex items-center gap-2.5">
                <TrendingUp className="w-4 h-4 text-[#d9a036]" strokeWidth={1.75} />
                <h2 className={`text-[15px] font-medium ${primaryText}`}>
                  Bulk Level Promotion
                </h2>
              </div>
              <button
                type="button"
                onClick={closePromoteModal}
                disabled={promoteBusy}
                className={`p-1 rounded-[6px] ${mutedText} hover:${primaryText} cursor-pointer`}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              {promoteMsg && (
                <div
                  className={`p-3 rounded-[8px] border text-[12px] flex items-start gap-2 ${
                    promoteMsg.type === "error"
                      ? isDark
                        ? "bg-[#e5484d]/10 border-[#e5484d]/30 text-[#ff8a8e]"
                        : "bg-red-50 border-red-200 text-red-700"
                      : isDark
                      ? "bg-[#30a46c]/10 border-[#30a46c]/30 text-[#6ee7b7]"
                      : "bg-emerald-50 border-emerald-200 text-emerald-700"
                  }`}
                >
                  {promoteMsg.type === "error" ? (
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  )}
                  <span>{promoteMsg.text}</span>
                </div>
              )}

              {lastPromotionSnapshot && (
                <div
                  className={`p-3.5 rounded-[10px] border space-y-2.5 ${
                    isDark
                      ? "bg-[#232325]/60 border-[rgba(237,237,237,0.1)]"
                      : "bg-[#f8f8f9] border-[rgba(23,23,23,0.1)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[12px] font-medium ${primaryText}`}>
                      Undo available
                    </span>
                    <span className={`text-[11px] adss-mono ${mutedText}`}>
                      {new Date(lastPromotionSnapshot.promotedAt).toLocaleString()}
                    </span>
                  </div>
                  <p className={`text-[12px] leading-relaxed ${secondaryText}`}>
                    Last bulk promotion updated <strong>{lastPromotionSnapshot.count}</strong>{" "}
                    members. You can restore only their previous levels without touching any
                    other member details or older Alumni.
                  </p>
                  <button
                    type="button"
                    disabled={promoteBusy}
                    onClick={executeUndoPromotion}
                    className={`w-full h-9 px-3 rounded-[8px] border text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${easeTransition} ${focusRing} ${
                      isDark
                        ? "bg-[#d9a036]/15 hover:bg-[#d9a036]/25 text-[#f5c451] border-[#d9a036]/30"
                        : "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300"
                    } disabled:opacity-50`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{promoteBusy ? "Restoring..." : "Undo last promotion (level only)"}</span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
                  This will advance all active members (<strong>Level 1 → 2</strong>,{" "}
                  <strong>2 → 3</strong>, <strong>3 → 4</strong>, and{" "}
                  <strong>4 → Alumni</strong>). Only the <code>level</code> field is changed,
                  and a restore snapshot is saved automatically.
                </p>
                <label className={fieldLabelCls}>
                  Type <span className={`adss-mono font-semibold ${primaryText}`}>PROMOTE</span> to confirm
                </label>
                <input
                  type="text"
                  value={promoteConfirmText}
                  onChange={(e) => setPromoteConfirmText(e.target.value)}
                  placeholder="PROMOTE"
                  disabled={promoteBusy}
                  className={inputCls}
                />
              </div>
            </div>

            <div className={`px-6 py-4 border-t flex items-center justify-end gap-2 ${hairline}`}>
              <button
                type="button"
                onClick={closePromoteModal}
                disabled={promoteBusy}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={promoteBusy || promoteConfirmText.trim().toUpperCase() !== "PROMOTE"}
                onClick={executePromoteAll}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${primaryBtn}`}
              >
                {promoteBusy ? "Promoting..." : "Confirm Promote All"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Student Profile Modal ── */}
      <StudentProfileModal stId={profileTarget} onClose={() => setProfileTarget(null)} />
    </div>
  );
}
