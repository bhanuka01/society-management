import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "../supabaseClient";
import EventSelect from "../components/EventSelect";
import { StudentNameLink } from "../components/StudentProfileContext";
import GatePassScannerModal from "../components/GatePassScannerModal";
import AttendanceLinkGenerator from "../components/AttendanceLinkGenerator";
import { useCycle } from "../context/CycleContext";
import CycleSelector from "../components/CycleSelector";
import {
  CheckCircle2,
  XCircle,
  Users,
  QrCode,
  Upload,
  Download,
  Search,
  X,
  Copy,
  Trash2,
  UserCheck,
  AlertTriangle,
  ExternalLink,
  Maximize2,
  Minimize2,
  RefreshCw,
  Plus,
  Phone,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Check,
  Info,
  Camera
} from "lucide-react";

const PAGE_SIZE = 10;

export default function Attendance({
  isAdmin = false,
  session = { role: "guest", stId: "" },
  role = "guest",
  onNavigate,
  theme
}) {
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark") || 
             document.documentElement.getAttribute("data-theme") === "dark" 
             ? "dark" : "light";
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
    const observer = new MutationObserver(() => {
      const isDocDark = document.documentElement.classList.contains("dark") || 
                        document.documentElement.getAttribute("data-theme") === "dark";
      setCurrentTheme(isDocDark ? "dark" : "light");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, []);

  const isDark = currentTheme === "dark";

  const isStaff = isAdmin || role === "admin" || role === "editor" || session?.role === "admin" || session?.role === "editor";
  const hasStId = Boolean(session?.stId);
  const { selectedCycle, isWithinCycle } = useCycle();

  // Perspective tab:
  // For staff: "members" | "csv" | "my"
  // For non-staff members: "my" | "live"
  const [activeTab, setActiveTab] = useState(isStaff ? "members" : "my");

  // Events & selection
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [eventsLoading, setEventsLoading] = useState(true);

  // Society Members Attendance State
  const [attendance, setAttendance] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "YES" | "NO"
  const [levelFilter, setLevelFilter] = useState("all"); // "all" | "1" | "2" | "3" | "4"
  const [attendanceCounts, setAttendanceCounts] = useState({ yes: 0, no: 0, total: 0 });
  const [allSocietyMembers, setAllSocietyMembers] = useState([]);

  // Add Member Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addStIdInput, setAddStIdInput] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addModalMsg, setAddModalMsg] = useState(null);

  // Gate Pass Camera Scanner State
  const [showGatePassScanner, setShowGatePassScanner] = useState(false);

  // Bulk confirmation state
  const [confirmDialog, setConfirmDialog] = useState(null); // { type: "all_yes" | "all_no" | "clear_csv", title: "", message: "", onConfirm: () => {} }

  // Personal "My Attendance" State
  const [myAttendance, setMyAttendance] = useState([]);
  const [myPage, setMyPage] = useState(0);
  const [myTotal, setMyTotal] = useState(0);
  const [myCounts, setMyCounts] = useState({ yes: 0, no: 0 });
  const [mySearch, setMySearch] = useState("");
  const [myLoading, setMyLoading] = useState(false);

  // Live Self-Attendance (Today's active events)
  const [activeTodayEvents, setActiveTodayEvents] = useState([]);
  const [loadingActiveEvents, setLoadingActiveEvents] = useState(false);
  const [markingMap, setMarkingMap] = useState({});

  // External CSV Registration State
  const [csvFile, setCsvFile] = useState(null);
  const [csvRegistrations, setCsvRegistrations] = useState([]);
  const [csvTotal, setCsvTotal] = useState(0);
  const [csvPage, setCsvPage] = useState(0);
  const [csvSearch, setCsvSearch] = useState("");
  const [csvStatusFilter, setCsvStatusFilter] = useState("all"); // "all" | "YES" | "NO"
  const [csvMemberFilter, setCsvMemberFilter] = useState("all"); // "all" | "members" | "non_members"
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvMsg, setCsvMsg] = useState(null);
  const [csvStats, setCsvStats] = useState({ total: 0, members: 0, nonMembers: 0, present: 0 });
  const [memberIds, setMemberIds] = useState(new Set());
  const [dbSetupRequired, setDbSetupRequired] = useState(false);

  // Dynamic QR Code State
  const [showQR, setShowQR] = useState(false);
  const [qrToken, setQrToken] = useState("");
  const [qrCountdown, setQrCountdown] = useState(60);
  const [liveScans, setLiveScans] = useState(0);
  const [isProjectorMode, setIsProjectorMode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Toast / Status Message
  const [notification, setNotification] = useState(null);

  const showNotification = (type, text) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 3500);
  };

  // CSV Parser
  const parseCSV = (text) => {
    const lines = [];
    let row = [""];
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i + 1];
      if (c === '"') {
        if (inQuotes && next === '"') {
          row[row.length - 1] += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === ',' && !inQuotes) {
        row.push("");
      } else if ((c === '\r' || c === '\n') && !inQuotes) {
        if (c === '\r' && next === '\n') i++;
        lines.push(row);
        row = [""];
      } else {
        row[row.length - 1] += c;
      }
    }
    if (row.length > 1 || row[0] !== "") lines.push(row);
    return lines;
  };

  // Fetch Member IDs and full profiles for fast offline lookup & instant photo display
  useEffect(() => {
    supabase
      .from("members")
      .select("st_id, name, preferred_name, level, st_position, member_function, email, mobile_number, profile_image_url, linkedin_url")
      .order("name")
      .then(({ data, error }) => {
        if (!error && data) {
          setAllSocietyMembers(data);
          const ids = new Set(data.map(m => m.st_id));
          setMemberIds(ids);
        }
      });
  }, []);

  // Fetch Events
  useEffect(() => {
    setEventsLoading(true);
    supabase.from("events")
      .select("event_id, name, date, time, self_attendance_enabled")
      .order("date", { ascending: false })
      .then(({ data }) => {
        const evs = data || [];
        setEvents(evs);
        if (evs.length && !selectedEvent) {
          setSelectedEvent(evs[0].event_id);
        }
        setEventsLoading(false);
      });
  }, []);

  // Filter events based on active/selected academic cycle
  const cycleEvents = useMemo(() => {
    return events.filter(e => isWithinCycle(e.date));
  }, [events, isWithinCycle]);

  // When cycle filter changes, update selectedEvent if current event is not in cycle
  useEffect(() => {
    if (cycleEvents.length > 0) {
      const exists = cycleEvents.some(e => e.event_id === selectedEvent);
      if (!exists) {
        setSelectedEvent(cycleEvents[0].event_id);
      }
    } else {
      setSelectedEvent("");
    }
  }, [cycleEvents, selectedEvent]);

  // Selected Event Object
  const selectedEventInfo = useMemo(() => {
    return events.find(e => e.event_id === selectedEvent);
  }, [events, selectedEvent]);

  // Today string
  const todayStr = useMemo(() => new Date().toLocaleDateString("sv-SE"), []);

  // Event status calculation
  const selectedEventStatus = useMemo(() => {
    if (!selectedEventInfo?.date) return null;
    if (selectedEventInfo.date > todayStr) return {
      label: "Upcoming",
      color: isDark ? "text-[#5b8def]" : "text-[#2557c7]",
      dot: isDark ? "bg-[#5b8def]" : "bg-[#2557c7]",
      live: false
    };
    if (selectedEventInfo.date === todayStr) return {
      label: "Today",
      color: isDark ? "text-[#4cc38a]" : "text-[#16a34a]",
      dot: isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]",
      live: true
    };
    return {
      label: "Completed",
      color: isDark ? "text-[#85858b]" : "text-[#737373]",
      dot: isDark ? "bg-[#85858b]" : "bg-[#737373]",
      live: false
    };
  }, [selectedEventInfo, todayStr, isDark]);

  // Time range check
  const isTimeWithinRange = (timeStr) => {
    if (!timeStr) return true;
    try {
      const cleanStr = timeStr.toLowerCase().replace(/\s+/g, ' ');
      const parts = cleanStr.split(/[-–—]| to /);
      if (parts.length !== 2) return true;

      const parseTime = (str) => {
        const match = str.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
        if (!match) return null;
        let hours = parseInt(match[1], 10);
        const minutes = match[2] ? parseInt(match[2], 10) : 0;
        const ampm = match[3];
        if (ampm === 'pm' && hours < 12) hours += 12;
        if (ampm === 'am' && hours === 12) hours = 0;
        return hours * 60 + minutes;
      };

      const startMin = parseTime(parts[0].trim());
      const endMin = parseTime(parts[1].trim());
      if (startMin === null || endMin === null) return true;

      const now = new Date();
      const currentMin = now.getHours() * 60 + now.getMinutes();
      if (startMin > endMin) return currentMin >= startMin || currentMin <= endMin;
      return currentMin >= startMin && currentMin <= endMin;
    } catch {
      return true;
    }
  };

  // ──────────────────────────────────────────────
  // 1. FETCH SOCIETY MEMBERS ATTENDANCE
  // ──────────────────────────────────────────────
  const rosterRequest = useRef(0);
  const fetchSocietyAttendance = async () => {
    const request = ++rosterRequest.current;
    if (!selectedEvent) {
      setLoading(false);
      setAttendance([]);
      setTotal(0);
      setAttendanceCounts({ yes: 0, no: 0, total: 0 });
      return;
    }
    setLoading(true);

    try {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const q = search.trim();
      // An inner join filters attendance rows before counting and pagination.
      let selectStr = "st_id, attend, members(name, level)";
      if (q || levelFilter !== "all") {
        selectStr = "st_id, attend, members!inner(name, level)";
      }

      let query = supabase
        .from("attendance")
        .select(selectStr, { count: "exact" })
        .eq("event_id", selectedEvent)
        .order("st_id")
        .range(from, to);

      if (levelFilter !== "all") {
        query = query.eq("members.level", parseInt(levelFilter, 10));
      }

      if (statusFilter !== "all") {
        query = query.eq("attend", statusFilter);
      }

      if (q) {
        const pattern = JSON.stringify(`%${q}%`);
        query = query.or(`st_id.ilike.${pattern},name.ilike.${pattern}`, {
          referencedTable: "members",
        });
      }

      const [recordsRes, yesRes, noRes, totalRes] = await Promise.all([
        query,
        supabase.from("attendance").select("*", { count: "exact", head: true }).eq("event_id", selectedEvent).eq("attend", "YES"),
        supabase.from("attendance").select("*", { count: "exact", head: true }).eq("event_id", selectedEvent).eq("attend", "NO"),
        supabase.from("attendance").select("*", { count: "exact", head: true }).eq("event_id", selectedEvent)
      ]);

      if (request !== rosterRequest.current) return;
      if (recordsRes.error) {
        console.error("Attendance query error:", recordsRes.error);
        showNotification("error", recordsRes.error.message);
      } else {
        setAttendance(recordsRes.data || []);
        setTotal(recordsRes.count || 0);
      }

      setAttendanceCounts({
        yes: yesRes.count || 0,
        no: noRes.count || 0,
        total: totalRes.count || 0
      });
    } catch (err) {
      if (request !== rosterRequest.current) return;
      console.error(err);
      showNotification("error", err.message);
    } finally {
      if (request === rosterRequest.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "members") {
      fetchSocietyAttendance();
    }
  }, [selectedEvent, page, search, statusFilter, levelFilter, activeTab]);

  // Toggle single member attendance (Syncs both attendance table and event_registrations)
  const toggleAttendance = async (stId, currentVal) => {
    if (!isStaff) return;
    const newVal = currentVal === "YES" ? "NO" : "YES";
    setSaving(s => ({ ...s, [stId]: true }));

    const { error } = await supabase
      .from("attendance")
      .update({ attend: newVal })
      .eq("st_id", stId)
      .eq("event_id", selectedEvent);

    if (error) {
      showNotification("error", "Failed to update attendance: " + error.message);
    } else {
      setAttendance(prev => prev.map(a => a.st_id === stId ? { ...a, attend: newVal } : a));
      setAttendanceCounts(prev => ({
        ...prev,
        yes: prev.yes + (newVal === "YES" ? 1 : -1),
        no: prev.no + (newVal === "NO" ? 1 : -1)
      }));

      // SYNC TO CSV REGISTRATIONS ROSTER AS WELL
      const norm = stId.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "");
      const scVariant = `SC/${norm}`;
      supabase
        .from("event_registrations")
        .update({ attend: newVal, is_member: true })
        .eq("event_id", selectedEvent)
        .or(`st_id.ilike.${stId},st_id.ilike.${norm},st_id.ilike.${scVariant}`)
        .then(({ error: csvErr }) => {
          if (!csvErr) {
            setCsvRegistrations(prev => prev.map(r => {
              const rNorm = r.st_id?.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "");
              if (rNorm === norm || r.st_id === stId) {
                return { ...r, attend: newVal, is_member: true };
              }
              return r;
            }));
            setCsvStats(prev => ({
              ...prev,
              present: Math.max(0, prev.present + (newVal === "YES" ? 1 : -1))
            }));
          }
        });
    }
    setSaving(s => ({ ...s, [stId]: false }));
  };

  // Bulk mark all (Syncs both attendance table and event_registrations)
  const handleMarkAll = async (val) => {
    if (!isStaff || !selectedEvent) return;
    setSaving({ _all: true });

    const { error } = await supabase
      .from("attendance")
      .update({ attend: val })
      .eq("event_id", selectedEvent);

    if (error) {
      showNotification("error", "Bulk update failed: " + error.message);
    } else {
      setAttendance(prev => prev.map(a => ({ ...a, attend: val })));
      setAttendanceCounts(prev => ({
        ...prev,
        yes: val === "YES" ? prev.total : 0,
        no: val === "NO" ? prev.total : 0
      }));

      // Also sync all is_member rows in event_registrations
      supabase
        .from("event_registrations")
        .update({ attend: val })
        .eq("event_id", selectedEvent)
        .eq("is_member", true)
        .then(() => {
          setCsvRegistrations(prev => prev.map(r => r.is_member ? { ...r, attend: val } : r));
        });

      showNotification("success", `Marked all attendees as ${val === "YES" ? "present" : "absent"}`);
    }
    setSaving({});
    setConfirmDialog(null);
  };

  // Add Member manually
  const handleAddMember = async (e) => {
    if (e) e.preventDefault();
    if (!isStaff || !selectedEvent) return;
    const stId = addStIdInput.trim();
    if (!stId) {
      setAddModalMsg({ type: "error", text: "Please enter a valid Student ID." });
      return;
    }

    setAddLoading(true);
    setAddModalMsg(null);

    const { error } = await supabase
      .from("attendance")
      .insert([{ st_id: stId, event_id: selectedEvent, attend: "NO" }]);

    setAddLoading(false);
    if (error) {
      if (error.code === "23505") {
        setAddModalMsg({ type: "error", text: "This student is already in the attendance list for this event." });
      } else {
        setAddModalMsg({ type: "error", text: error.message });
      }
    } else {
      showNotification("success", `Added ${stId} to attendance roster`);
      setAddStIdInput("");
      setShowAddModal(false);
      fetchSocietyAttendance();
    }
  };

  // Export Society Member Attendance CSV
  const handleExportSocietyMembersCSV = async () => {
    if (!selectedEvent) return;
    setLoading(true);

    try {
      const { data, error } = await supabase
        .from("attendance")
        .select("st_id, attend, members(name, level)")
        .eq("event_id", selectedEvent)
        .order("st_id");

      if (error) throw error;
      if (!data || data.length === 0) {
        showNotification("error", "No attendance records found to export.");
        setLoading(false);
        return;
      }

      const escape = (val) => {
        if (val === null || val === undefined) return "";
        const str = String(val);
        if (str.includes(",") || str.includes('"') || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const header = ["Student ID", "Full Name", "Level", "Attendance Status"];
      const rows = data.map(r => [
        r.st_id,
        r.members?.name || "-",
        r.members?.level ? `Year ${r.members.level}` : "-",
        r.attend === "YES" ? "Present" : "Absent"
      ]);

      const csvContent = [header.join(","), ...rows.map(row => row.map(escape).join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance_society_${selectedEvent}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showNotification("success", "Exported attendance report");
    } catch (err) {
      showNotification("error", "Export failed: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ──────────────────────────────────────────────
  // 2. FETCH EXTERNAL CSV REGISTRATIONS
  // ──────────────────────────────────────────────
  const fetchCSVRegistrations = async () => {
    if (!selectedEvent) return;
    setCsvLoading(true);
    setDbSetupRequired(false);

    try {
      // 1. Fetch counts
      const { data: statsData, error: statsError } = await supabase
        .from("event_registrations")
        .select("id, is_member, attend")
        .eq("event_id", selectedEvent);

      if (statsError) {
        if (statsError.code === "42P01") {
          setDbSetupRequired(true);
          setCsvLoading(false);
          return;
        }
        throw statsError;
      }

      const stats = { total: 0, members: 0, nonMembers: 0, present: 0 };
      statsData?.forEach(r => {
        stats.total++;
        if (r.is_member) stats.members++;
        else stats.nonMembers++;
        if (r.attend === "YES") stats.present++;
      });
      setCsvStats(stats);
      setLiveScans(stats.present);

      // 2. Fetch paginated
      const from = csvPage * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from("event_registrations")
        .select("*", { count: "exact" })
        .eq("event_id", selectedEvent)
        .order("st_id")
        .range(from, to);

      if (csvStatusFilter !== "all") {
        query = query.eq("attend", csvStatusFilter);
      }

      if (csvMemberFilter === "members") {
        query = query.eq("is_member", true);
      } else if (csvMemberFilter === "non_members") {
        query = query.eq("is_member", false);
      }

      const q = csvSearch.trim();
      if (q) {
        query = query.or(`st_id.ilike.%${q}%,name.ilike.%${q}%,phone.ilike.%${q}%`);
      }

      const { data, count, error } = await query;
      if (error) throw error;

      setCsvRegistrations(data || []);
      setCsvTotal(count || 0);
    } catch (err) {
      console.error("Error fetching CSV registrations:", err);
      setCsvMsg({ type: "error", text: err.message });
    } finally {
      setCsvLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "csv" && selectedEvent) {
      fetchCSVRegistrations();
    }
  }, [selectedEvent, csvPage, csvSearch, csvStatusFilter, csvMemberFilter, activeTab]);

  // Dynamic QR Token Generator (server-signed HMAC-SHA256 via Postgres RPC)
  const fetchSignedQrToken = async (eventIdToSign) => {
    const { data, error } = await supabase.rpc("generate_attendance_qr_token", {
      p_event_id: eventIdToSign,
    });
    if (error || !data?.token) {
      throw new Error(error?.message || "Failed to generate signed QR token.");
    }
    return data.token;
  };

  // QR Countdown Effect
  useEffect(() => {
    if (!showQR || !selectedEvent) return;
    let alive = true;

    const updateToken = async () => {
      try {
        const token = await fetchSignedQrToken(selectedEvent);
        if (alive) setQrToken(token);
      } catch (err) {
        console.error("Failed to generate attendance QR token:", err);
        if (alive) {
          setQrToken("");
          setCsvMsg({
            type: "error",
            text: err.message || "Failed to generate signed QR token. Ensure security SQL migration is applied.",
          });
        }
      }
    };

    updateToken();
    const initialSecs = 60 - new Date().getSeconds();
    setQrCountdown(initialSecs);

    const timer = setInterval(() => {
      setQrCountdown(prev => {
        if (prev <= 1) {
          updateToken();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [showQR, selectedEvent]);

  // Live Scans Sync
  useEffect(() => {
    if (!showQR || !selectedEvent) return;

    const fetchCount = () => {
      supabase.from("event_registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", selectedEvent)
        .eq("attend", "YES")
        .then(({ count }) => {
          if (count !== undefined) setLiveScans(count);
        });
    };

    fetchCount();
    const syncTimer = setInterval(fetchCount, 5000);
    return () => clearInterval(syncTimer);
  }, [showQR, selectedEvent]);

  const handleCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setCsvFile(file);
    showNotification("info", `Selected ${file.name}`);
  };

  const importCSVData = async () => {
    if (!csvFile || !selectedEvent) return;
    setCsvLoading(true);
    setCsvMsg(null);

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const text = event.target.result;
        const rows = parseCSV(text);

        if (rows.length < 2) {
          setCsvMsg({ type: "error", text: "The CSV file is empty or has no header." });
          setCsvLoading(false);
          return;
        }

        const headers = rows[0].map(h => h.trim().toLowerCase());
        const stIdIdx = headers.findIndex(h => h.includes("index") || h.includes("student") || h.includes("st") || h.includes("id") || h.includes("reg"));
        const nameIdx = headers.findIndex(h => h.includes("name") || h.includes("full"));
        const emailIdx = headers.findIndex(h => h.includes("email") || h.includes("mail"));
        const phoneIdx = headers.findIndex(h => (h.includes("phone") || h.includes("mobile") || h.includes("contact") || h.includes("whatsapp") || h.includes("number")) && !h.includes("index") && !h.includes("student") && !h.includes("st id") && !h.includes("reg"));
        const degreeIdx = headers.findIndex(h => h.includes("degree") || h.includes("program") || h.includes("course"));
        const levelIdx = headers.findIndex(h => h.includes("level") || h.includes("year"));
        const attendIdx = headers.findIndex(h => h.includes("attend") || h.includes("present") || h.includes("status"));

        if (stIdIdx === -1 || nameIdx === -1) {
          setCsvMsg({ type: "error", text: "Could not find 'Index Number/Student ID' and 'Name' columns in CSV headers." });
          setCsvLoading(false);
          return;
        }

        const registrationsToInsert = [];
        const seen = new Set();

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row.length <= Math.max(stIdIdx, nameIdx) || !row[stIdIdx]?.trim()) continue;

          const stId = row[stIdIdx].trim();
          const normalized = stId.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "");

          if (seen.has(normalized)) continue;
          seen.add(normalized);

          let attendStatus = "NO";
          if (attendIdx !== -1 && row[attendIdx]) {
            const rawVal = row[attendIdx].trim().toUpperCase();
            if (rawVal.startsWith("Y") || rawVal.startsWith("P") || rawVal === "PRESENT" || rawVal === "YES") {
              attendStatus = "YES";
            }
          }

          let isMember = false;
          for (let mId of memberIds) {
            if (mId.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "") === normalized) {
              isMember = true;
              break;
            }
          }

          registrationsToInsert.push({
            event_id: selectedEvent,
            st_id: stId,
            name: row[nameIdx].trim(),
            email: emailIdx !== -1 ? row[emailIdx]?.trim() || null : null,
            phone: phoneIdx !== -1 ? row[phoneIdx]?.trim() || null : null,
            degree_program: degreeIdx !== -1 ? row[degreeIdx]?.trim() || null : null,
            level: levelIdx !== -1 ? row[levelIdx]?.trim() || null : null,
            attend: attendStatus,
            is_member: isMember
          });
        }

        if (registrationsToInsert.length === 0) {
          setCsvMsg({ type: "error", text: "No valid registration rows found in CSV." });
          setCsvLoading(false);
          return;
        }

        const { error } = await supabase
          .from("event_registrations")
          .upsert(registrationsToInsert, { onConflict: "event_id,st_id" });

        if (error) {
          if (error.code === '42P01') {
            setDbSetupRequired(true);
            setCsvMsg({ type: "error", text: "Database table does not exist. Please run the SQL migration." });
          } else {
            setCsvMsg({ type: "error", text: error.message });
          }
        } else {
          // If any imported society members are already marked 'YES', sync them to attendance table
          const presentMembers = registrationsToInsert.filter(r => r.is_member && r.attend === "YES");
          if (presentMembers.length > 0) {
            const attendanceRows = presentMembers.map(pm => {
              const pmNorm = pm.st_id ? pm.st_id.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "") : "";
              const matched = allSocietyMembers.find(m => 
                m.st_id?.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "") === pmNorm
              );
              return {
                st_id: matched ? matched.st_id : pm.st_id,
                event_id: selectedEvent,
                attend: "YES"
              };
            });
            await supabase.from("attendance").upsert(attendanceRows, { onConflict: "st_id,event_id" });
            fetchSocietyAttendance();
          }

          showNotification("success", `Imported ${registrationsToInsert.length} registrations`);
          setCsvFile(null);
          const fileInput = document.getElementById("csv-file-input");
          if (fileInput) fileInput.value = "";
          fetchCSVRegistrations();
        }
        setCsvLoading(false);
      };
      reader.readAsText(csvFile);
    } catch (err) {
      setCsvMsg({ type: "error", text: "Failed to read CSV: " + err.message });
      setCsvLoading(false);
    }
  };

  const downloadExternalRegistrationTemplate = () => {
    const headers = ["Student ID", "Full Name", "Phone", "Degree", "Level"];
    const sampleRows = [
      ["SC/2022/12345", "John Doe", "+94771234567", "Computer Science", "Year 4"],
      ["SC/2023/54321", "Jane Smith", "0777654321", "Physical Science", "Year 1"]
    ];
    const csvContent = [
      headers.join(","),
      ...sampleRows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(","))
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "external_registration_template.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Toggle CSV registration attendance (Syncs with attendance table if member)
  const handleToggleCSVAttend = async (row) => {
    const newVal = row.attend === "YES" ? "NO" : "YES";
    setSaving(s => ({ ...s, [row.id]: true }));

    try {
      // Robust normalized check if student is a society member
      const rowNorm = row.st_id ? row.st_id.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "") : "";
      const matchedMember = allSocietyMembers.find(m => 
        m.st_id?.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "") === rowNorm
      );
      const isMember = Boolean(row.is_member || matchedMember);
      const officialStId = matchedMember ? matchedMember.st_id : row.st_id;

      // 1. Update event_registrations table
      const { error } = await supabase
        .from("event_registrations")
        .update({ attend: newVal, is_member: isMember })
        .eq("id", row.id);

      if (error) throw error;

      // 2. If student is a society member, synchronize to attendance table
      if (isMember) {
        if (newVal === "YES") {
          await supabase.from("attendance").upsert({
            st_id: officialStId,
            event_id: selectedEvent,
            attend: "YES"
          }, { onConflict: "st_id,event_id" });
        } else {
          await supabase.from("attendance")
            .update({ attend: "NO" })
            .eq("event_id", selectedEvent)
            .or(`st_id.ilike.${officialStId},st_id.ilike.${row.st_id}`);
        }

        // Keep local attendance state in memory in sync
        setAttendance(prev => prev.map(a => {
          const aNorm = a.st_id?.toLowerCase().replace(/^sc\//i, "").replace(/\s+/g, "");
          if (aNorm === rowNorm || a.st_id === officialStId || a.st_id === row.st_id) {
            return { ...a, attend: newVal };
          }
          return a;
        }));
        setAttendanceCounts(prev => ({
          ...prev,
          yes: prev.yes + (newVal === "YES" ? 1 : -1),
          no: prev.no + (newVal === "NO" ? 1 : -1)
        }));
      }

      setCsvRegistrations(prev => prev.map(r => r.id === row.id ? { ...r, attend: newVal, is_member: isMember } : r));
      setCsvStats(prev => ({
        ...prev,
        present: Math.max(0, prev.present + (newVal === "YES" ? 1 : -1))
      }));
    } catch (err) {
      showNotification("error", "Toggle failed: " + err.message);
    } finally {
      setSaving(s => ({ ...s, [row.id]: false }));
    }
  };

  const handleClearCSVRegistrations = async () => {
    if (!selectedEvent) return;
    setCsvLoading(true);
    try {
      const { error } = await supabase
        .from("event_registrations")
        .delete()
        .eq("event_id", selectedEvent);

      if (error) throw error;

      setCsvRegistrations([]);
      setCsvTotal(0);
      setCsvStats({ total: 0, members: 0, nonMembers: 0, present: 0 });
      showNotification("success", "Cleared CSV registrations for this event");
    } catch (err) {
      showNotification("error", err.message);
    } finally {
      setCsvLoading(false);
      setConfirmDialog(null);
    }
  };

  const handleExportCSVReport = () => {
    if (!selectedEvent) return;
    setCsvLoading(true);
    supabase.from("event_registrations")
      .select("*")
      .eq("event_id", selectedEvent)
      .order("st_id")
      .then(({ data, error }) => {
        setCsvLoading(false);
        if (error) {
          showNotification("error", "Failed to export: " + error.message);
          return;
        }
        if (!data || data.length === 0) {
          showNotification("error", "No records to export.");
          return;
        }

        const escape = (val) => {
          if (val === null || val === undefined) return "";
          const str = String(val);
          if (str.includes(",") || str.includes('"') || str.includes("\n")) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        };

        const header = ["Name", "Index Number", "Degree Program", "Level", "WhatsApp Number", "Attendance Status", "Society Member"];
        const rows = data.map(r => [
          r.name,
          r.st_id,
          r.degree_program,
          r.level,
          r.phone,
          r.attend === "YES" ? "Present" : "Absent",
          r.is_member ? "Yes" : "No"
        ]);

        const csvContent = [header.join(","), ...rows.map(row => row.map(escape).join(","))].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `attendance_report_${selectedEvent}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showNotification("success", "Exported CSV attendance report");
      });
  };

  // ──────────────────────────────────────────────
  // 3. PERSONAL "MY ATTENDANCE"
  // ──────────────────────────────────────────────
  const fetchMyAttendance = async () => {
    if (!hasStId) {
      setMyAttendance([]);
      setMyTotal(0);
      setMyCounts({ yes: 0, no: 0 });
      return;
    }
    setMyLoading(true);

    try {
      const from = myPage * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from("attendance")
        .select("st_id, event_id, attend, events(name, date, time)", { count: "exact" })
        .eq("st_id", session.stId)
        .order("event_id", { ascending: false })
        .range(from, to);

      const [recordsRes, yesRes, noRes] = await Promise.all([
        query,
        supabase.from("attendance").select("*", { count: "exact", head: true }).eq("st_id", session.stId).eq("attend", "YES"),
        supabase.from("attendance").select("*", { count: "exact", head: true }).eq("st_id", session.stId).eq("attend", "NO")
      ]);

      setMyAttendance(recordsRes.data || []);
      setMyTotal(recordsRes.count || 0);
      setMyCounts({ yes: yesRes.count || 0, no: noRes.count || 0 });
    } catch (err) {
      console.error(err);
    } finally {
      setMyLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "my" && hasStId) {
      fetchMyAttendance();
    }
  }, [session?.stId, myPage, activeTab]);

  // ──────────────────────────────────────────────
  // 4. LIVE ACTIVE EVENT CHECK-IN (TODAY)
  // ──────────────────────────────────────────────
  const fetchActiveTodayEvents = async () => {
    if (!hasStId) return;
    setLoadingActiveEvents(true);

    const { data: eventsData, error: eventsError } = await supabase
      .from("events")
      .select("event_id, name, date, time, self_attendance_enabled")
      .eq("date", todayStr)
      .eq("self_attendance_enabled", true);

    if (!eventsError && eventsData?.length) {
      const eventIds = eventsData.map(e => e.event_id);
      const { data: attData } = await supabase
        .from("attendance")
        .select("event_id, attend")
        .eq("st_id", session.stId)
        .in("event_id", eventIds);

      const attMap = {};
      attData?.forEach(a => {
        attMap[a.event_id] = a.attend;
      });

      const combined = eventsData.map(e => ({
        ...e,
        myAttendanceStatus: attMap[e.event_id] || "NO"
      }));
      setActiveTodayEvents(combined);
    } else {
      setActiveTodayEvents([]);
    }
    setLoadingActiveEvents(false);
  };

  useEffect(() => {
    fetchActiveTodayEvents();
  }, [session?.stId, todayStr]);

  const handleSelfMarkAttendance = async (eventId) => {
    if (!session.stId) return;
    setMarkingMap(prev => ({ ...prev, [eventId]: true }));

    const { error } = await supabase
      .from("attendance")
      .upsert({
        st_id: session.stId,
        event_id: eventId,
        attend: "YES"
      }, { onConflict: "st_id,event_id" });

    setMarkingMap(prev => ({ ...prev, [eventId]: false }));

    if (error) {
      showNotification("error", "Check-in failed: " + error.message);
    } else {
      showNotification("success", "Attendance marked present");
      fetchMyAttendance();
      fetchActiveTodayEvents();
    }
  };

  // Math percentages
  const pct = attendanceCounts.total ? Math.round((attendanceCounts.yes / attendanceCounts.total) * 100) : 0;
  const myTotalEvents = myCounts.yes + myCounts.no;
  const myPct = myTotalEvents ? Math.round((myCounts.yes / myTotalEvents) * 100) : 0;

  // Filtered personal records for search
  const filteredMyAttendance = useMemo(() => {
    if (!mySearch.trim()) return myAttendance;
    const q = mySearch.toLowerCase();
    return myAttendance.filter(a => {
      const name = (a.events?.name || a.event_id || "").toLowerCase();
      const status = (a.attend || "").toLowerCase();
      return name.includes(q) || status.includes(q);
    });
  }, [myAttendance, mySearch]);

  // Shared Graphite + Cobalt design tokens
  const cardSurface = isDark
    ? "bg-[#19191b] border-[#ededed]/[0.08]"
    : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";
  const raisedSurface = isDark
    ? "bg-[#232325] border-[#ededed]/[0.08]"
    : "bg-[#f4f4f5] border-[#171717]/[0.08]";
  const hairline = isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]";
  const divideHairline = isDark ? "divide-[#ededed]/[0.08]" : "divide-[#171717]/[0.08]";
  const textPrimary = isDark ? "text-[#ededed]" : "text-[#171717]";
  const textSecondary = isDark ? "text-[#b0b0b6]" : "text-[#525252]";
  const textMuted = isDark ? "text-[#94949c]" : "text-[#666666]";
  const accentText = isDark ? "text-[#5b8def]" : "text-[#2557c7]";
  const positiveText = isDark ? "text-[#4cc38a]" : "text-[#16a34a]";
  const negativeText = isDark ? "text-[#e5484d]" : "text-[#dc2626]";
  const positiveBg = isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]";
  const negativeBg = isDark ? "bg-[#e5484d]" : "bg-[#dc2626]";
  const warningBg = isDark ? "bg-[#d9a036]" : "bg-[#b45309]";
  const focusRing = isDark
    ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5b8def]"
    : "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557c7]";
  const motionBtn = "transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]";
  const primaryBtn = isDark
    ? "bg-[#ededed] text-[#141415] hover:bg-[#ffffff] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] disabled:bg-[#232325] disabled:text-[#94949c] disabled:border disabled:border-[#ededed]/[0.08] disabled:shadow-none disabled:cursor-not-allowed"
    : "bg-[#171717] text-[#ffffff] hover:bg-[#262626] disabled:bg-[#f4f4f5] disabled:text-[#737373] disabled:border disabled:border-[#171717]/[0.08] disabled:cursor-not-allowed";
  const secondaryBtn = isDark
    ? "bg-[#232325] hover:bg-[#2c2c2f] border-[#ededed]/[0.10] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] disabled:opacity-55 disabled:cursor-not-allowed"
    : "bg-[#ffffff] hover:bg-[#f4f4f5] border-[#171717]/[0.12] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)] disabled:opacity-55 disabled:cursor-not-allowed";
  const ghostBtn = isDark
    ? "bg-[#19191b] hover:bg-[#232325] border-[#ededed]/[0.10] text-[#d0d0d6] hover:text-[#ededed] disabled:opacity-55 disabled:cursor-not-allowed"
    : "bg-[#ffffff] hover:bg-[#f4f4f5] border-[#171717]/[0.10] text-[#404040] hover:text-[#171717] disabled:opacity-55 disabled:cursor-not-allowed";
  const inputSurface = isDark
    ? "bg-[#232325] border-[#ededed]/[0.10] text-[#ededed] placeholder-[#94949c] focus:border-[#5b8def]"
    : "bg-[#f4f4f5] border-[#171717]/[0.10] text-[#171717] placeholder-[#666666] focus:border-[#2557c7]";
  const qrProgressPct = Math.max(0, Math.min(100, (qrCountdown / 60) * 100));

  return (
    <div className={`att-page ${textPrimary}`}>
      {/* ── TOAST NOTIFICATION ── */}
      {notification && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-[10px] border ${
            isDark
              ? "bg-[#19191b] border-[#ededed]/[0.12] text-[#ededed]"
              : "bg-[#ffffff] border-[#171717]/[0.10] text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          }`}
        >
          {notification.type === "success" && <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${positiveText}`} strokeWidth={1.5} />}
          {notification.type === "error" && <XCircle className={`w-4 h-4 flex-shrink-0 ${negativeText}`} strokeWidth={1.5} />}
          {notification.type === "info" && <Info className={`w-4 h-4 flex-shrink-0 ${accentText}`} strokeWidth={1.5} />}
          <span className="text-[13px] font-medium">{notification.text}</span>
        </div>
      )}

      {/* ── MAIN CONTENT CONTAINER ── */}
      <div className="att-content space-y-6">
        {/* ── PAGE HEADER ── */}
        <header className={`flex flex-col gap-4 pb-5 border-b ${hairline}`}>
          <div className="att-header-row">
            <div className="att-header-copy">
              <div className="flex items-baseline gap-3 flex-wrap">
                <h1 className={`text-[24px] font-medium leading-[1.2] tracking-[-0.015em] ${textPrimary}`}>
                  Attendance
                </h1>
                <span className={`font-mono text-[12px] ${textMuted}`}>
                  {isStaff ? "Staff" : "Member"}
                </span>
                {activeTodayEvents.length > 0 && (
                  <span className={`inline-flex items-center gap-2 text-[12px] font-medium ${positiveText}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${positiveBg}`} />
                    <span>Live today: {activeTodayEvents[0].name}</span>
                  </span>
                )}
              </div>
              <p className={`text-[13px] leading-5 ${textSecondary} mt-1`}>
                Event rosters, gate pass check-in, and member attendance history
              </p>
            </div>

            {/* Event selection and staff check-in tools */}
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <CycleSelector variant="toolbar" theme={currentTheme} />
              {(activeTab === "members" || activeTab === "csv") && (
                <div className="w-56 sm:w-64">
                  <EventSelect
                    events={cycleEvents}
                    value={selectedEvent}
                    theme={currentTheme}
                    onChange={(id) => {
                      setPage(0);
                      setCsvPage(0);
                      setSelectedEvent(id);
                    }}
                    placeholder="Select event"
                  />
                </div>
              )}

              {(role === "admin" || role === "editor") && selectedEventInfo && activeTab !== "my" && (
                <AttendanceLinkGenerator key={selectedEvent} event={selectedEventInfo} />
              )}

              {isStaff && (
                <button
                  onClick={() => setShowGatePassScanner(true)}
                  disabled={!selectedEvent}
                  className={`h-9 px-4 ${primaryBtn} ${motionBtn} ${focusRing} font-medium text-[13px] rounded-[8px] flex items-center gap-2 flex-shrink-0`}
                  title="Scan member gate pass QR with camera"
                >
                  <Camera className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  <span>Scan gate pass</span>
                </button>
              )}
            </div>
          </div>

          {/* Perspective Tabs */}
          <div className="flex items-center justify-between gap-4 overflow-x-auto scrollbar-none">
            <div className={`inline-flex items-center p-1 rounded-[10px] border ${raisedSurface} flex-shrink-0 gap-1`}>
              {isStaff ? (
                <>
                  <button
                    onClick={() => setActiveTab("members")}
                    className={`h-8 px-3 rounded-[6px] text-[13px] font-medium flex items-center gap-2 ${motionBtn} ${focusRing} ${
                      activeTab === "members"
                        ? (isDark
                            ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                            : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
                        : `${textSecondary} hover:${textPrimary}`
                    }`}
                  >
                    <Users className={`w-4 h-4 flex-shrink-0 ${activeTab === "members" ? accentText : textMuted}`} strokeWidth={1.5} />
                    <span>Society members</span>
                    {attendanceCounts.total > 0 && (
                      <span className={`font-mono tabular-nums text-[12px] ${textMuted}`}>
                        {attendanceCounts.total}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setActiveTab("csv")}
                    className={`h-8 px-3 rounded-[6px] text-[13px] font-medium flex items-center gap-2 ${motionBtn} ${focusRing} ${
                      activeTab === "csv"
                        ? (isDark
                            ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                            : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
                        : `${textSecondary} hover:${textPrimary}`
                    }`}
                  >
                    <FileSpreadsheet className={`w-4 h-4 flex-shrink-0 ${activeTab === "csv" ? accentText : textMuted}`} strokeWidth={1.5} />
                    <span>External registrations</span>
                    {csvStats.total > 0 && (
                      <span className={`font-mono tabular-nums text-[12px] ${textMuted}`}>
                        {csvStats.total}
                      </span>
                    )}
                  </button>

                  {hasStId && (
                    <button
                      onClick={() => setActiveTab("my")}
                      className={`h-8 px-3 rounded-[6px] text-[13px] font-medium flex items-center gap-2 ${motionBtn} ${focusRing} ${
                        activeTab === "my"
                          ? (isDark
                              ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                              : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
                          : `${textSecondary} hover:${textPrimary}`
                      }`}
                    >
                      <UserCheck className={`w-4 h-4 flex-shrink-0 ${activeTab === "my" ? accentText : textMuted}`} strokeWidth={1.5} />
                      <span>My records</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={() => setActiveTab("my")}
                    className={`h-8 px-3 rounded-[6px] text-[13px] font-medium flex items-center gap-2 ${motionBtn} ${focusRing} ${
                      activeTab === "my"
                        ? (isDark
                            ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                            : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
                        : `${textSecondary} hover:${textPrimary}`
                    }`}
                  >
                    <UserCheck className={`w-4 h-4 flex-shrink-0 ${activeTab === "my" ? accentText : textMuted}`} strokeWidth={1.5} />
                    <span>My attendance</span>
                  </button>
                  {activeTodayEvents.length > 0 && (
                    <button
                      onClick={() => setActiveTab("live")}
                      className={`h-8 px-3 rounded-[6px] text-[13px] font-medium flex items-center gap-2 ${motionBtn} ${focusRing} ${
                        activeTab === "live"
                          ? (isDark
                              ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                              : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]")
                          : `${textSecondary} hover:${textPrimary}`
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${positiveBg}`} />
                      <span>Live check-in</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </header>

        {/* ── 1. LIVE TODAY EVENT CHECK-IN BANNER ── */}
        {hasStId && activeTodayEvents.length > 0 && (
          <section className={`${cardSurface} border rounded-[12px] p-5`}>
            <div className="att-row-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${positiveBg}`} />
                  <span className={`text-[12px] font-medium ${positiveText}`}>Live check-in open</span>
                  <span className={`font-mono text-[12px] ${textMuted}`}>· Today</span>
                </div>
                <h2 className={`text-[16px] font-medium ${textPrimary} mt-1 truncate`}>
                  {activeTodayEvents[0].name}
                </h2>
                <p className={`text-[13px] ${textSecondary} mt-1`}>
                  Scheduled time{" "}
                  <span className={`font-mono tabular-nums ${textPrimary}`}>
                    {activeTodayEvents[0].time || "All day"}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-3 flex-shrink-0">
                {activeTodayEvents.map(event => {
                  const isPresent = event.myAttendanceStatus === "YES";
                  const inTimeRange = isTimeWithinRange(event.time);

                  if (isPresent) {
                    return (
                      <div
                        key={event.event_id}
                        className={`h-9 px-3 rounded-[8px] border ${hairline} ${raisedSurface} flex items-center gap-2 text-[13px] font-medium ${positiveText}`}
                      >
                        <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                        <span>Checked in</span>
                      </div>
                    );
                  }

                  if (!inTimeRange) {
                    return (
                      <div key={event.event_id} className="flex flex-col items-end gap-1">
                        <button
                          disabled
                          className={`h-9 px-3 rounded-[8px] border ${raisedSurface} ${textMuted} text-[13px] font-medium cursor-not-allowed`}
                        >
                          Outside time window
                        </button>
                        <span className={`text-[12px] ${negativeText}`}>Check-in closed</span>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={event.event_id}
                      onClick={() => handleSelfMarkAttendance(event.event_id)}
                      disabled={markingMap[event.event_id]}
                      className={`h-9 px-4 ${primaryBtn} ${motionBtn} ${focusRing} font-medium text-[13px] rounded-[8px] flex items-center gap-2 flex-shrink-0`}
                    >
                      {markingMap[event.event_id] ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" strokeWidth={1.5} />
                          <span>Marking</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                          <span>Mark present</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ────────────────────────────────────────────── */}
        {/* VIEW 1: SOCIETY MEMBERS ATTENDANCE (STAFF)   */}
        {/* ────────────────────────────────────────────── */}
        {activeTab === "members" && (
          <div className="space-y-4">
            {/* Event Context & Turnout Moment */}
            {selectedEventInfo && (
              <section className={`${cardSurface} border rounded-[12px] p-5`}>
                <div className="att-row-end-lg">
                  {/* Left: Event Details */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {selectedEventStatus && (
                        <span className={`inline-flex items-center gap-2 text-[12px] font-medium ${selectedEventStatus.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${selectedEventStatus.dot}`} />
                          <span>{selectedEventStatus.label}</span>
                        </span>
                      )}
                      <span className={`font-mono tabular-nums text-[12px] ${textMuted}`}>
                        {selectedEventInfo.date}{selectedEventInfo.time ? ` · ${selectedEventInfo.time}` : ""}
                      </span>
                    </div>
                    <h2 className={`text-[18px] font-medium leading-[1.25] ${textPrimary} mt-1 truncate`}>
                      {selectedEventInfo.name}
                    </h2>
                  </div>

                  {/* Right: Tabular Turnout Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 flex-shrink-0">
                    <div>
                      <div className={`text-[12px] ${textMuted}`}>Present</div>
                      <div className={`text-[24px] leading-none font-mono tabular-nums font-medium mt-1 ${positiveText}`}>
                        {attendanceCounts.yes}
                      </div>
                    </div>

                    <div>
                      <div className={`text-[12px] ${textMuted}`}>Absent</div>
                      <div className={`text-[24px] leading-none font-mono tabular-nums font-medium mt-1 ${negativeText}`}>
                        {attendanceCounts.no}
                      </div>
                    </div>

                    <div>
                      <div className={`text-[12px] ${textMuted}`}>Turnout</div>
                      <div className={`text-[24px] leading-none font-mono tabular-nums font-medium mt-1 ${accentText}`}>
                        {pct}%
                      </div>
                    </div>

                    <div>
                      <div className={`text-[12px] ${textMuted}`}>Enrolled</div>
                      <div className={`text-[24px] leading-none font-mono tabular-nums font-medium mt-1 ${textPrimary}`}>
                        {attendanceCounts.total}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hairline Progress Track */}
                <div className="w-full mt-5">
                  <div className={`w-full h-1.5 ${isDark ? "bg-[#232325]" : "bg-[#f4f4f5]"} rounded-full overflow-hidden`}>
                    <div
                      className={`h-full ${positiveBg} transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              </section>
            )}

            {/* Filter & Action Toolbar */}
            <section className={`${cardSurface} border rounded-[12px] p-4 space-y-4`}>
              <div className="att-row-md">
                {/* Search Bar */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${textMuted}`} strokeWidth={1.5} />
                  <input
                    type="text"
                    value={search}
                    onChange={e => { setPage(0); setSearch(e.target.value); }}
                    placeholder="Search student ID or name"
                    className={`att-search-input w-full h-9 ${inputSurface} border rounded-[8px] pl-9 pr-8 text-[13px] transition-colors duration-150 focus:outline-none`}
                  />
                  {search && (
                    <button
                      onClick={() => { setPage(0); setSearch(""); }}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[4px] ${textMuted} hover:${textPrimary} transition-colors duration-150`}
                      aria-label="Clear search"
                    >
                      <X className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}
                </div>

                {/* Secondary Roster Actions */}
                <div className="flex items-center gap-2 flex-wrap">
                  {isStaff && (
                    <>
                      <button
                        onClick={() => setShowAddModal(true)}
                        className={`h-9 px-3 border rounded-[8px] text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${motionBtn} ${focusRing}`}
                      >
                        <Plus className={`w-4 h-4 flex-shrink-0 ${textMuted}`} strokeWidth={1.5} />
                        <span>Enroll member</span>
                      </button>

                      <button
                        onClick={handleExportSocietyMembersCSV}
                        disabled={loading || total === 0}
                        className={`h-9 px-3 border rounded-[8px] text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${motionBtn} ${focusRing}`}
                        title="Download attendance CSV"
                      >
                        <Download className={`w-4 h-4 flex-shrink-0 ${textMuted}`} strokeWidth={1.5} />
                        <span>Export CSV</span>
                      </button>

                      <button
                        onClick={() => setConfirmDialog({
                          type: "all_yes",
                          title: "Mark all attendees present",
                          message: `Mark all ${attendanceCounts.total} enrolled members as present for ${selectedEventInfo?.name || "this event"}?`,
                          onConfirm: () => handleMarkAll("YES")
                        })}
                        disabled={saving._all || total === 0}
                        className={`h-9 px-3 border rounded-[8px] text-[13px] font-medium flex items-center gap-2 ${ghostBtn} ${motionBtn} ${focusRing}`}
                      >
                        <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${positiveText}`} strokeWidth={1.5} />
                        <span>All present</span>
                      </button>

                      <button
                        onClick={() => setConfirmDialog({
                          type: "all_no",
                          title: "Mark all attendees absent",
                          message: `Mark all ${attendanceCounts.total} enrolled members as absent for ${selectedEventInfo?.name || "this event"}?`,
                          onConfirm: () => handleMarkAll("NO")
                        })}
                        disabled={saving._all || total === 0}
                        className={`h-9 px-3 border rounded-[8px] text-[13px] font-medium flex items-center gap-2 ${ghostBtn} ${motionBtn} ${focusRing}`}
                      >
                        <XCircle className={`w-4 h-4 flex-shrink-0 ${negativeText}`} strokeWidth={1.5} />
                        <span>All absent</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status and Academic Level Filters */}
              <div className={`flex flex-wrap items-center justify-between gap-3 pt-3 border-t ${hairline}`}>
                {/* Status Segment */}
                <div className="flex items-center gap-1">
                  <span className={`text-[12px] ${textMuted} mr-2`}>Status</span>
                  {[
                    { id: "all", label: "All" },
                    { id: "YES", label: "Present" },
                    { id: "NO", label: "Absent" }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => { setPage(0); setStatusFilter(tab.id); }}
                      className={`h-8 px-3 rounded-[6px] text-[13px] font-medium ${motionBtn} ${focusRing} ${
                        statusFilter === tab.id
                          ? (isDark ? "bg-[#232325] text-[#ededed]" : "bg-[#f4f4f5] text-[#171717]")
                          : `${textSecondary} hover:${textPrimary}`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Academic Level Filter */}
                <div className="flex items-center gap-1 flex-wrap">
                  <span className={`text-[12px] ${textMuted} mr-2`}>Level</span>
                  {["all", "1", "2", "3", "4"].map(lvl => (
                    <button
                      key={lvl}
                      onClick={() => { setPage(0); setLevelFilter(lvl); }}
                      className={`h-8 px-3 rounded-[6px] text-[13px] font-medium ${motionBtn} ${focusRing} ${
                        levelFilter === lvl
                          ? (isDark ? "bg-[#232325] text-[#ededed]" : "bg-[#f4f4f5] text-[#171717]")
                          : `${textSecondary} hover:${textPrimary}`
                      }`}
                    >
                      {lvl === "all" ? "All years" : `Year ${lvl}`}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Attendance Roster Display */}
            {loading ? (
              <div className={`flex flex-col items-center justify-center py-20 gap-3 ${textMuted}`}>
                <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                <span className="text-[13px]">Loading roster</span>
              </div>
            ) : total === 0 ? (
              <div className={`${cardSurface} border rounded-[12px] p-12 text-center flex flex-col items-center justify-center gap-2`}>
                <Users className={`w-5 h-5 ${textMuted}`} strokeWidth={1.5} />
                <h3 className={`text-[15px] font-medium ${textPrimary} mt-1`}>No attendance records</h3>
                <p className={`text-[13px] ${textSecondary} max-w-sm`}>
                  {search
                    ? `No matching records for "${search}". Try adjusting your filters.`
                    : "No members are enrolled for this event yet. Use Enroll member or seed the roster from Events."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Desktop Table View (>= 640px) */}
                <div className={`hidden sm:block ${cardSurface} border rounded-[12px] overflow-hidden`}>
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className={`border-b ${hairline} ${textMuted} text-[12px]`}>
                        <th className="py-3 px-4 font-medium">Student ID</th>
                        <th className="py-3 px-4 font-medium">Name</th>
                        <th className="py-3 px-4 font-medium">Level</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        {isStaff && <th className="py-3 px-4 font-medium text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${divideHairline}`}>
                      {attendance.map(a => {
                        const isPresent = a.attend === "YES";
                        return (
                          <tr
                            key={a.st_id}
                            className={`transition-colors duration-150 ${isDark ? "hover:bg-[#232325]/60" : "hover:bg-[#f4f4f5]/70"}`}
                          >
                            <td className={`py-3 px-4 font-mono tabular-nums ${textPrimary}`}>
                              <StudentNameLink stId={a.st_id} name={a.st_id} showIcon={false} size="sm" />
                            </td>
                            <td className={`py-3 px-4 ${textSecondary}`}>
                              <StudentNameLink stId={a.st_id} name={a.members?.name || "—"} />
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums text-[12px] ${textMuted}`}>
                              {a.members?.level ? `Year ${a.members.level}` : "—"}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-flex items-center gap-2 text-[13px] font-medium ${isPresent ? positiveText : negativeText}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                                <span>{isPresent ? "Present" : "Absent"}</span>
                              </span>
                            </td>
                            {isStaff && (
                              <td className="py-3 px-4 text-right">
                                <button
                                  onClick={() => toggleAttendance(a.st_id, a.attend)}
                                  disabled={saving[a.st_id]}
                                  className={`h-8 px-3 rounded-[8px] text-[12px] font-medium border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                                >
                                  {saving[a.st_id] ? "Saving" : isPresent ? "Mark absent" : "Mark present"}
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List (< 640px) */}
                <div className="sm:hidden flex flex-col gap-3">
                  {attendance.map(a => {
                    const isPresent = a.attend === "YES";
                    return (
                      <div
                        key={a.st_id}
                        className={`${cardSurface} border rounded-[12px] p-4 flex flex-col gap-3`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className={`text-[14px] font-medium ${textPrimary} truncate`}>
                              <StudentNameLink stId={a.st_id} name={a.members?.name || a.st_id} />
                            </div>
                            <div className={`flex items-center gap-2 mt-1 font-mono tabular-nums text-[12px] ${textMuted}`}>
                              <span>{a.st_id}</span>
                              {a.members?.level && <span>· Year {a.members.level}</span>}
                            </div>
                          </div>

                          <span className={`inline-flex items-center gap-2 text-[12px] font-medium flex-shrink-0 ${isPresent ? positiveText : negativeText}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                            <span>{isPresent ? "Present" : "Absent"}</span>
                          </span>
                        </div>

                        {isStaff && (
                          <button
                            onClick={() => toggleAttendance(a.st_id, a.attend)}
                            disabled={saving[a.st_id]}
                            className={`w-full min-h-[44px] px-4 rounded-[8px] text-[13px] font-medium flex items-center justify-center gap-2 border ${secondaryBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                          >
                            {saving[a.st_id] ? (
                              <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                            ) : isPresent ? (
                              <>
                                <XCircle className={`w-4 h-4 ${negativeText}`} strokeWidth={1.5} />
                                <span>Mark absent</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className={`w-4 h-4 ${positiveText}`} strokeWidth={1.5} />
                                <span>Mark present</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Controls */}
                <div className={`flex items-center justify-between px-1 py-2 font-mono tabular-nums text-[12px] ${textMuted}`}>
                  <span>
                    Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={page <= 0}
                      onClick={() => setPage(p => Math.max(0, p - 1))}
                      className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                      title="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <span className={`px-2 font-medium ${textPrimary}`}>
                      {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))}
                    </span>
                    <button
                      disabled={page + 1 >= Math.ceil(total / PAGE_SIZE)}
                      onClick={() => setPage(p => p + 1)}
                      className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                      title="Next page"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ────────────────────────────────────────────── */}
        {/* VIEW 2: EXTERNAL CSV REGISTRATIONS (STAFF)   */}
        {/* ────────────────────────────────────────────── */}
        {activeTab === "csv" && (
          <div className="space-y-4">
            {dbSetupRequired ? (
              <div className={`${cardSurface} border rounded-[12px] p-6 text-center flex flex-col items-center gap-3`}>
                <AlertTriangle className={`w-5 h-5 ${negativeText}`} strokeWidth={1.5} />
                <h3 className={`text-[15px] font-medium ${textPrimary}`}>Database table required</h3>
                <p className={`text-[13px] ${textSecondary} max-w-md`}>
                  The <code className="font-mono">event_registrations</code> table is not initialized in Supabase. Run the SQL schema to enable CSV imports and rotating QR check-ins.
                </p>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`CREATE TABLE IF NOT EXISTS public.event_registrations (
  id BIGSERIAL PRIMARY KEY,
  event_id VARCHAR(50) REFERENCES public.events(event_id) ON DELETE CASCADE,
  st_id VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  degree_program VARCHAR(255),
  level VARCHAR(50),
  attend VARCHAR(10) DEFAULT 'NO',
  is_member BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (event_id, st_id)
);`);
                    showNotification("success", "SQL copied to clipboard");
                  }}
                  className={`h-9 px-3 border rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 ${secondaryBtn} ${motionBtn} ${focusRing}`}
                >
                  <Copy className={`w-4 h-4 ${textMuted}`} strokeWidth={1.5} />
                  <span>Copy SQL migration</span>
                </button>
              </div>
            ) : (
              <>
                {/* CSV Stat Strip — numbers only, uniform padding */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className={`${cardSurface} border rounded-[12px] p-5`}>
                    <div className={`text-[12px] ${textMuted}`}>Registered</div>
                    <div className={`text-[28px] leading-none font-mono tabular-nums font-medium ${textPrimary} mt-2`}>
                      {csvStats.total}
                    </div>
                  </div>

                  <div className={`${cardSurface} border rounded-[12px] p-5`}>
                    <div className={`text-[12px] ${textMuted}`}>Present</div>
                    <div className={`text-[28px] leading-none font-mono tabular-nums font-medium ${positiveText} mt-2`}>
                      {csvStats.present}
                    </div>
                  </div>

                  <div className={`${cardSurface} border rounded-[12px] p-5`}>
                    <div className={`text-[12px] ${textMuted}`}>Absent</div>
                    <div className={`text-[28px] leading-none font-mono tabular-nums font-medium ${negativeText} mt-2`}>
                      {csvStats.total - csvStats.present}
                    </div>
                  </div>

                  <div className={`${cardSurface} border rounded-[12px] p-5`}>
                    <div className={`text-[12px] ${textMuted}`}>Society members</div>
                    <div className={`text-[28px] leading-none font-mono tabular-nums font-medium ${accentText} mt-2`}>
                      {csvStats.members}
                    </div>
                  </div>
                </div>

                {/* CSV Management Toolbar */}
                <div className={`${cardSurface} border rounded-[12px] p-4`}>
                  <div className="att-row-md">
                    {/* File Upload Controls */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="file"
                        accept=".csv"
                        id="csv-file-input"
                        onChange={handleCSVUpload}
                        className="hidden"
                      />
                      <label
                        htmlFor="csv-file-input"
                        className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 cursor-pointer ${secondaryBtn} ${motionBtn}`}
                      >
                        <Upload className={`w-4 h-4 flex-shrink-0 ${textMuted}`} strokeWidth={1.5} />
                        <span className="truncate max-w-[200px]">{csvFile ? csvFile.name : "Select CSV file"}</span>
                      </label>

                      <button
                        onClick={importCSVData}
                        disabled={!csvFile || csvLoading}
                        className={`h-9 px-4 ${primaryBtn} ${motionBtn} ${focusRing} disabled:opacity-40 font-medium text-[13px] rounded-[8px] flex items-center gap-2`}
                      >
                        {csvLoading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" strokeWidth={1.5} />
                            <span>Importing</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                            <span>Import CSV</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={downloadExternalRegistrationTemplate}
                        className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${ghostBtn} ${motionBtn} ${focusRing}`}
                        title="Download starter CSV template"
                      >
                        <Download className={`w-4 h-4 flex-shrink-0 ${textMuted}`} strokeWidth={1.5} />
                        <span className="hidden sm:inline">Template</span>
                      </button>
                    </div>

                    {/* QR Code, Export & Clear Tools */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => {
                          setShowQR(!showQR);
                          setQrCountdown(60);
                        }}
                        disabled={csvStats.total === 0}
                        className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                      >
                        <QrCode className={`w-4 h-4 flex-shrink-0 ${showQR ? accentText : textMuted}`} strokeWidth={1.5} />
                        <span>{showQR ? "Hide QR" : "Show check-in QR"}</span>
                      </button>

                      <button
                        onClick={handleExportCSVReport}
                        disabled={csvStats.total === 0 || csvLoading}
                        className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                      >
                        <Download className={`w-4 h-4 flex-shrink-0 ${textMuted}`} strokeWidth={1.5} />
                        <span>Export report</span>
                      </button>

                      <button
                        onClick={() => setConfirmDialog({
                          type: "clear_csv",
                          title: "Delete all registration records",
                          message: `Delete all ${csvStats.total} external registration and attendance records for this event? This cannot be undone.`,
                          onConfirm: handleClearCSVRegistrations
                        })}
                        disabled={csvStats.total === 0 || csvLoading}
                        className={`w-9 h-9 rounded-[8px] border flex items-center justify-center ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                        title="Clear CSV records for event"
                        aria-label="Clear CSV records for event"
                      >
                        <Trash2 className={`w-4 h-4 ${negativeText}`} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dynamic QR Drawer (Moment 2) */}
                {showQR && (
                  <section className={`${cardSurface} border rounded-[12px] p-6`}>
                    <div className="att-row-md gap-6">
                      {/* Left: High-Contrast QR Card */}
                      <div className="flex flex-col items-center p-4 bg-[#ffffff] rounded-[12px] border border-[#171717]/[0.08] flex-shrink-0">
                        {qrToken ? (
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                              `${window.location.origin}${window.location.pathname}#/scan-attendance?event_id=${selectedEvent}&token=${qrToken}`
                            )}`}
                            alt="Event attendance QR code"
                            className="w-44 h-44"
                          />
                        ) : (
                          <div className="w-44 h-44 flex items-center justify-center text-[#525252] text-[12px] font-mono">
                            Generating token
                          </div>
                        )}
                        <div className="w-full mt-3 space-y-2">
                          <div className="flex items-center justify-between font-mono tabular-nums text-[12px] text-[#171717]">
                            <span className="inline-flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />
                              <span>Rotates in</span>
                            </span>
                            <span className="font-medium">{qrCountdown}s</span>
                          </div>
                          <div className="w-full h-1 bg-[#f4f4f5] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2557c7] transition-[width] duration-1000 ease-linear"
                              style={{ width: `${qrProgressPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right: Verification Details & Live Count */}
                      <div className="flex-1 min-w-0 space-y-4 w-full">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className={`text-[12px] font-medium ${positiveText}`}>Time-signed verification</div>
                            <h3 className={`text-[18px] font-medium ${textPrimary} mt-1`}>Rotating check-in QR</h3>
                          </div>

                          <button
                            onClick={() => setIsProjectorMode(true)}
                            className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 flex-shrink-0 ${secondaryBtn} ${motionBtn} ${focusRing}`}
                          >
                            <Maximize2 className={`w-4 h-4 ${textMuted}`} strokeWidth={1.5} />
                            <span>Projector view</span>
                          </button>
                        </div>

                        <p className={`text-[13px] leading-5 ${textSecondary} max-w-xl`}>
                          Each QR code carries a signed 60-second token so remote photo sharing expires automatically.
                        </p>

                        <div className={`p-4 ${raisedSurface} border rounded-[8px] flex items-center justify-between gap-4`}>
                          <div>
                            <div className={`text-[12px] ${textMuted}`}>Checked in</div>
                            <div className={`text-[24px] leading-none font-mono tabular-nums font-medium ${positiveText} mt-1`}>
                              {liveScans} <span className={`text-[14px] ${textMuted}`}>/ {csvStats.total}</span>
                            </div>
                          </div>
                          <span className={`text-[12px] font-mono tabular-nums ${textMuted}`}>Syncs every 5s</span>
                        </div>

                        {/* Copy Link */}
                        <div className="flex items-center gap-2">
                          <input
                            readOnly
                            value={`${window.location.origin}${window.location.pathname}#/scan-attendance?event_id=${selectedEvent}&token=${qrToken}`}
                            className={`flex-1 h-9 px-3 ${inputSurface} border rounded-[8px] text-[12px] font-mono truncate focus:outline-none`}
                          />
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#/scan-attendance?event_id=${selectedEvent}&token=${qrToken}`);
                              setCopiedLink(true);
                              setTimeout(() => setCopiedLink(false), 2000);
                            }}
                            className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 flex-shrink-0 ${secondaryBtn} ${motionBtn} ${focusRing}`}
                          >
                            {copiedLink ? (
                              <Check className={`w-4 h-4 ${positiveText}`} strokeWidth={1.5} />
                            ) : (
                              <Copy className={`w-4 h-4 ${textMuted}`} strokeWidth={1.5} />
                            )}
                            <span>{copiedLink ? "Copied" : "Copy link"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* CSV Search & Filter Strip */}
                <section className={`${cardSurface} border rounded-[12px] p-4`}>
                  <div className="att-row-lg">
                    <div className="relative flex-1">
                      <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${textMuted}`} strokeWidth={1.5} />
                      <input
                        type="text"
                        value={csvSearch}
                        onChange={e => { setCsvPage(0); setCsvSearch(e.target.value); }}
                        placeholder="Search name, ID, or phone"
                        className={`att-search-input w-full h-9 ${inputSurface} border rounded-[8px] pl-9 pr-8 text-[13px] focus:outline-none transition-colors duration-150`}
                      />
                      {csvSearch && (
                        <button
                          onClick={() => { setCsvPage(0); setCsvSearch(""); }}
                          className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[4px] ${textMuted} hover:${textPrimary} transition-colors duration-150`}
                          aria-label="Clear search"
                        >
                          <X className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      {[
                        { id: "all", label: "All" },
                        { id: "YES", label: "Present" },
                        { id: "NO", label: "Absent" }
                      ].map(t => (
                        <button
                          key={t.id}
                          onClick={() => { setCsvPage(0); setCsvStatusFilter(t.id); }}
                          className={`h-8 px-3 rounded-[6px] text-[13px] font-medium ${motionBtn} ${focusRing} ${
                            csvStatusFilter === t.id
                              ? (isDark ? "bg-[#232325] text-[#ededed]" : "bg-[#f4f4f5] text-[#171717]")
                              : `${textSecondary} hover:${textPrimary}`
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}

                      <span className={`h-4 w-px mx-2 ${isDark ? "bg-[#ededed]/[0.08]" : "bg-[#171717]/[0.08]"}`} />

                      {[
                        { id: "all", label: "All types" },
                        { id: "members", label: "Members" },
                        { id: "non_members", label: "Guests" }
                      ].map(t => (
                        <button
                          key={t.id}
                          onClick={() => { setCsvPage(0); setCsvMemberFilter(t.id); }}
                          className={`h-8 px-3 rounded-[6px] text-[13px] font-medium ${motionBtn} ${focusRing} ${
                            csvMemberFilter === t.id
                              ? (isDark ? "bg-[#232325] text-[#ededed]" : "bg-[#f4f4f5] text-[#171717]")
                              : `${textSecondary} hover:${textPrimary}`
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* CSV Table / Card Display */}
                {csvLoading ? (
                  <div className={`flex flex-col items-center justify-center py-20 gap-3 ${textMuted}`}>
                    <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    <span className="text-[13px]">Loading registrations</span>
                  </div>
                ) : csvTotal === 0 ? (
                  <div className={`${cardSurface} border rounded-[12px] p-12 text-center flex flex-col items-center justify-center gap-2`}>
                    <FileSpreadsheet className={`w-5 h-5 ${textMuted}`} strokeWidth={1.5} />
                    <h3 className={`text-[15px] font-medium ${textPrimary} mt-1`}>No registration records</h3>
                    <p className={`text-[13px] ${textSecondary} max-w-sm`}>
                      {csvSearch
                        ? `No records matching "${csvSearch}".`
                        : "Select a CSV file above to import external event registrations."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Desktop Table View */}
                    <div className={`hidden sm:block ${cardSurface} border rounded-[12px] overflow-hidden`}>
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className={`border-b ${hairline} ${textMuted} text-[12px]`}>
                            <th className="py-3 px-4 font-medium">Index number</th>
                            <th className="py-3 px-4 font-medium">Name</th>
                            <th className="py-3 px-4 font-medium">Program</th>
                            <th className="py-3 px-4 font-medium">WhatsApp</th>
                            <th className="py-3 px-4 font-medium">Type</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${divideHairline}`}>
                          {csvRegistrations.map(r => {
                            const isPresent = r.attend === "YES";
                            return (
                              <tr
                                key={r.id}
                                className={`transition-colors duration-150 ${isDark ? "hover:bg-[#232325]/60" : "hover:bg-[#f4f4f5]/70"}`}
                              >
                                <td className={`py-3 px-4 font-mono tabular-nums ${textPrimary}`}>
                                  <StudentNameLink stId={r.st_id} name={r.st_id} showIcon={false} size="sm" />
                                </td>
                                <td className={`py-3 px-4 font-medium ${textPrimary}`}>
                                  <StudentNameLink stId={r.st_id} name={r.name} />
                                </td>
                                <td className={`py-3 px-4 ${textSecondary}`}>
                                  <div className="truncate max-w-[180px]">{r.degree_program || "—"}</div>
                                  {r.level && <div className={`text-[12px] font-mono tabular-nums ${textMuted}`}>{r.level}</div>}
                                </td>
                                <td className={`py-3 px-4 font-mono tabular-nums ${textSecondary}`}>
                                  {r.phone ? (
                                    <a
                                      href={`https://wa.me/${r.phone.replace(/[^0-9]/g, "")}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className={`inline-flex items-center gap-1.5 hover:${textPrimary} transition-colors duration-150`}
                                    >
                                      <span>{r.phone}</span>
                                      <ExternalLink className={`w-3.5 h-3.5 ${textMuted}`} strokeWidth={1.5} />
                                    </a>
                                  ) : "—"}
                                </td>
                                <td className="py-3 px-4">
                                  <span className={`font-mono text-[12px] ${r.is_member ? accentText : textMuted}`}>
                                    {r.is_member ? "Member" : "Guest"}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <span className={`inline-flex items-center gap-2 text-[13px] font-medium ${isPresent ? positiveText : negativeText}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                                    <span>{isPresent ? "Present" : "Absent"}</span>
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    onClick={() => handleToggleCSVAttend(r)}
                                    disabled={saving[r.id]}
                                    className={`h-8 px-3 rounded-[8px] text-[12px] font-medium border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                                  >
                                    {saving[r.id] ? "Saving" : isPresent ? "Mark absent" : "Mark present"}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="sm:hidden flex flex-col gap-3">
                      {csvRegistrations.map(r => {
                        const isPresent = r.attend === "YES";
                        return (
                          <div
                            key={r.id}
                            className={`${cardSurface} border rounded-[12px] p-4 flex flex-col gap-3`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className={`text-[14px] font-medium ${textPrimary} truncate`}>
                                  <StudentNameLink stId={r.st_id} name={r.name} />
                                </div>
                                <div className={`flex items-center gap-2 mt-1 font-mono tabular-nums text-[12px] ${textMuted}`}>
                                  <span>{r.st_id}</span>
                                  {r.is_member && <span className={accentText}>· Member</span>}
                                </div>
                              </div>

                              <span className={`inline-flex items-center gap-2 text-[12px] font-medium flex-shrink-0 ${isPresent ? positiveText : negativeText}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                                <span>{isPresent ? "Present" : "Absent"}</span>
                              </span>
                            </div>

                            {(r.degree_program || r.level || r.phone) && (
                              <div className={`pt-3 border-t ${hairline} ${textSecondary} text-[12px] flex items-center justify-between gap-2`}>
                                <span className="truncate">{r.degree_program || r.level || "—"}</span>
                                {r.phone && (
                                  <a
                                    href={`https://wa.me/${r.phone.replace(/[^0-9]/g, "")}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`font-mono ${positiveText} flex items-center gap-1.5 flex-shrink-0`}
                                  >
                                    <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
                                    <span>WhatsApp</span>
                                  </a>
                                )}
                              </div>
                            )}

                            <button
                              onClick={() => handleToggleCSVAttend(r)}
                              disabled={saving[r.id]}
                              className={`w-full min-h-[44px] px-4 rounded-[8px] text-[13px] font-medium flex items-center justify-center gap-2 border ${secondaryBtn} ${motionBtn} ${focusRing} disabled:opacity-40`}
                            >
                              {saving[r.id] ? (
                                <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                              ) : isPresent ? (
                                <>
                                  <XCircle className={`w-4 h-4 ${negativeText}`} strokeWidth={1.5} />
                                  <span>Mark absent</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className={`w-4 h-4 ${positiveText}`} strokeWidth={1.5} />
                                  <span>Mark present</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Pagination */}
                    <div className={`flex items-center justify-between px-1 py-2 font-mono tabular-nums text-[12px] ${textMuted}`}>
                      <span>
                        Showing {csvPage * PAGE_SIZE + 1}–{Math.min((csvPage + 1) * PAGE_SIZE, csvTotal)} of {csvTotal}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={csvPage <= 0}
                          onClick={() => setCsvPage(p => Math.max(0, p - 1))}
                          className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                          title="Previous page"
                        >
                          <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <span className={`px-2 font-medium ${textPrimary}`}>
                          {csvPage + 1} / {Math.max(1, Math.ceil(csvTotal / PAGE_SIZE))}
                        </span>
                        <button
                          disabled={csvPage + 1 >= Math.ceil(csvTotal / PAGE_SIZE)}
                          onClick={() => setCsvPage(p => p + 1)}
                          className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                          title="Next page"
                        >
                          <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ────────────────────────────────────────────── */}
        {/* VIEW 3: PERSONAL "MY ATTENDANCE"            */}
        {/* ────────────────────────────────────────────── */}
        {(activeTab === "my" || activeTab === "live") && (
          <div className="space-y-4">
            {/* Student ID Banner & Performance Metrics */}
            <section className={`${cardSurface} border rounded-[12px] p-5`}>
              <div className="att-row-end-sm">
                <div className="min-w-0">
                  <div className={`text-[12px] ${textMuted}`}>Member attendance record</div>
                  <div className="flex items-baseline gap-3 mt-1 flex-wrap">
                    <h2 className={`text-[18px] font-medium ${textPrimary}`}>{session.name || "Member"}</h2>
                    {session.stId && (
                      <span className={`font-mono tabular-nums text-[12px] ${accentText}`}>
                        {session.stId}
                      </span>
                    )}
                  </div>
                </div>

                {/* 3 Tabular Metrics */}
                <div className="flex items-center gap-6 flex-shrink-0">
                  <div>
                    <div className={`text-[12px] ${textMuted}`}>Present</div>
                    <div className={`text-[24px] leading-none font-mono tabular-nums font-medium ${positiveText} mt-1`}>
                      {myCounts.yes}
                    </div>
                  </div>

                  <div>
                    <div className={`text-[12px] ${textMuted}`}>Absent</div>
                    <div className={`text-[24px] leading-none font-mono tabular-nums font-medium ${negativeText} mt-1`}>
                      {myCounts.no}
                    </div>
                  </div>

                  <div>
                    <div className={`text-[12px] ${textMuted}`}>Rate</div>
                    <div className={`text-[24px] leading-none font-mono tabular-nums font-medium ${textPrimary} mt-1`}>
                      {myPct}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Attendance Progress Track */}
              <div className="w-full mt-5">
                <div className={`w-full h-1.5 ${isDark ? "bg-[#232325]" : "bg-[#f4f4f5]"} rounded-full overflow-hidden`}>
                  <div
                    className={`h-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      myPct >= 75 ? positiveBg : myPct >= 50 ? warningBg : negativeBg
                    }`}
                    style={{ width: `${Math.min(myPct, 100)}%` }}
                  />
                </div>
              </div>
            </section>

            {/* Search Filter Strip */}
            <section className={`${cardSurface} border rounded-[12px] p-4 att-row-sm`}>
              <div className="relative flex-1 max-w-sm">
                <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${textMuted}`} strokeWidth={1.5} />
                <input
                  type="text"
                  value={mySearch}
                  onChange={e => setMySearch(e.target.value)}
                  placeholder="Search events"
                  className={`att-search-input w-full h-9 ${inputSurface} border rounded-[8px] pl-9 pr-8 text-[13px] focus:outline-none transition-colors duration-150`}
                />
                {mySearch && (
                  <button
                    onClick={() => setMySearch("")}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[4px] ${textMuted} hover:${textPrimary} transition-colors duration-150`}
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              <span className={`text-[12px] font-mono tabular-nums ${textMuted}`}>
                {myTotal} {myTotal === 1 ? "event" : "events"} recorded
              </span>
            </section>

            {/* Attendance History Table & Cards */}
            {myLoading ? (
              <div className={`flex flex-col items-center justify-center py-20 gap-3 ${textMuted}`}>
                <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                <span className="text-[13px]">Loading history</span>
              </div>
            ) : filteredMyAttendance.length === 0 ? (
              <div className={`${cardSurface} border rounded-[12px] p-12 text-center flex flex-col items-center gap-2`}>
                <CheckCircle2 className={`w-5 h-5 ${textMuted}`} strokeWidth={1.5} />
                <h3 className={`text-[15px] font-medium ${textPrimary} mt-1`}>No attendance history</h3>
                <p className={`text-[13px] ${textSecondary} max-w-sm`}>
                  {mySearch
                    ? `No events matching "${mySearch}".`
                    : "No attendance entries are recorded for your Student ID yet."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Desktop View */}
                <div className={`hidden sm:block ${cardSurface} border rounded-[12px] overflow-hidden`}>
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className={`border-b ${hairline} ${textMuted} text-[12px]`}>
                        <th className="py-3 px-4 font-medium">Event</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                        <th className="py-3 px-4 font-medium">Time</th>
                        <th className="py-3 px-4 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${divideHairline}`}>
                      {filteredMyAttendance.map(a => {
                        const isPresent = a.attend === "YES";
                        return (
                          <tr
                            key={a.event_id}
                            className={`transition-colors duration-150 ${isDark ? "hover:bg-[#232325]/60" : "hover:bg-[#f4f4f5]/70"}`}
                          >
                            <td className={`py-3 px-4 font-medium ${textPrimary}`}>
                              {a.events?.name || a.event_id}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums ${textSecondary}`}>
                              {a.events?.date || "—"}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums ${textSecondary}`}>
                              {a.events?.time || "Standard"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span className={`inline-flex items-center gap-2 text-[13px] font-medium ${isPresent ? positiveText : negativeText}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                                <span>{isPresent ? "Present" : "Absent"}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile View */}
                <div className="sm:hidden flex flex-col gap-3">
                  {filteredMyAttendance.map(a => {
                    const isPresent = a.attend === "YES";
                    return (
                      <div
                        key={a.event_id}
                        className={`${cardSurface} border rounded-[12px] p-4 flex items-center justify-between gap-3`}
                      >
                        <div className="min-w-0">
                          <h4 className={`text-[14px] font-medium ${textPrimary} truncate`}>
                            {a.events?.name || a.event_id}
                          </h4>
                          <div className={`font-mono tabular-nums text-[12px] ${textMuted} mt-1`}>
                            {a.events?.date || "—"}{a.events?.time ? ` · ${a.events.time}` : ""}
                          </div>
                        </div>

                        <span className={`inline-flex items-center gap-2 text-[12px] font-medium flex-shrink-0 ${isPresent ? positiveText : negativeText}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isPresent ? positiveBg : negativeBg}`} />
                          <span>{isPresent ? "Present" : "Absent"}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination */}
                <div className={`flex items-center justify-between px-1 py-2 font-mono tabular-nums text-[12px] ${textMuted}`}>
                  <span>
                    Showing {myPage * PAGE_SIZE + 1}–{Math.min((myPage + 1) * PAGE_SIZE, myTotal)} of {myTotal}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={myPage <= 0}
                      onClick={() => setMyPage(p => Math.max(0, p - 1))}
                      className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                      title="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <span className={`px-2 font-medium ${textPrimary}`}>
                      {myPage + 1} / {Math.max(1, Math.ceil(myTotal / PAGE_SIZE))}
                    </span>
                    <button
                      disabled={myPage + 1 >= Math.ceil(myTotal / PAGE_SIZE)}
                      onClick={() => setMyPage(p => p + 1)}
                      className={`w-8 h-8 flex items-center justify-center rounded-[8px] border ${ghostBtn} ${motionBtn} ${focusRing} disabled:opacity-30`}
                      title="Next page"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ────────────────────────────────────────────── */}
      {/* MODAL 1: ADD MEMBER TO EVENT ATTENDANCE       */}
      {/* ────────────────────────────────────────────── */}
      {showAddModal && (
        <div className={`fixed inset-0 z-50 ${isDark ? "bg-black/70" : "bg-black/35"} flex items-center justify-center p-4`}>
          <div className={`${
            isDark
              ? "bg-[#19191b] border-[#ededed]/[0.10]"
              : "bg-[#ffffff] border-[#171717]/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          } border rounded-[16px] p-6 max-w-md w-full space-y-4`}>
            <div className={`flex items-start justify-between border-b ${hairline} pb-4`}>
              <div className="min-w-0">
                <h3 className={`text-[16px] font-medium ${textPrimary}`}>Enroll member</h3>
                <div className={`text-[12px] ${textMuted} mt-1 truncate`}>
                  {selectedEventInfo?.name}
                </div>
              </div>
              <button
                onClick={() => { setShowAddModal(false); setAddModalMsg(null); }}
                className={`p-1 rounded-[6px] ${textMuted} hover:${textPrimary} transition-colors duration-150 ${focusRing}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {addModalMsg && (
              <div className={`p-3 rounded-[8px] border ${hairline} ${raisedSurface} ${negativeText} text-[13px]`}>
                {addModalMsg.text}
              </div>
            )}

            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className={`block text-[12px] font-medium ${textSecondary}`}>
                  Student ID
                </label>
                <input
                  type="text"
                  placeholder="SC/2022/12345"
                  value={addStIdInput}
                  onChange={e => setAddStIdInput(e.target.value)}
                  autoFocus
                  className={`w-full h-9 mt-2 px-3 ${inputSurface} border rounded-[8px] text-[13px] outline-none font-mono`}
                />
              </div>

              {/* Member Quick Match Dropdown */}
              {addStIdInput.trim().length >= 2 && (
                <div className={`max-h-40 overflow-y-auto ${raisedSurface} border rounded-[8px] divide-y ${divideHairline}`}>
                  {allSocietyMembers
                    .filter(m =>
                      m.st_id.toLowerCase().includes(addStIdInput.toLowerCase()) ||
                      m.name.toLowerCase().includes(addStIdInput.toLowerCase())
                    )
                    .slice(0, 5)
                    .map(m => (
                      <button
                        key={m.st_id}
                        type="button"
                        onClick={() => setAddStIdInput(m.st_id)}
                        className={`w-full px-3 py-2 text-left transition-colors duration-150 flex items-center justify-between gap-2 text-[13px] ${
                          isDark ? "hover:bg-[#2c2c2f] text-[#ededed]" : "hover:bg-[#e8e8ea] text-[#171717]"
                        }`}
                      >
                        <span className="truncate">{m.name}</span>
                        <span className={`font-mono tabular-nums text-[12px] ${textMuted} flex-shrink-0`}>{m.st_id}</span>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddModal(false); setAddModalMsg(null); }}
                  className={`h-9 px-4 border rounded-[8px] text-[13px] font-medium ${secondaryBtn} ${motionBtn} ${focusRing}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className={`h-9 px-4 ${primaryBtn} ${motionBtn} ${focusRing} disabled:opacity-50 font-medium text-[13px] rounded-[8px] flex items-center gap-2`}
                >
                  {addLoading ? <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} /> : <Plus className="w-4 h-4" strokeWidth={1.5} />}
                  <span>Enroll member</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────── */}
      {/* MODAL 2: CONFIRMATION ACTION DIALOG           */}
      {/* ────────────────────────────────────────────── */}
      {confirmDialog && (
        <div className={`fixed inset-0 z-50 ${isDark ? "bg-black/70" : "bg-black/35"} flex items-center justify-center p-4`}>
          <div className={`${
            isDark
              ? "bg-[#19191b] border-[#ededed]/[0.10]"
              : "bg-[#ffffff] border-[#171717]/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          } border rounded-[16px] p-6 max-w-sm w-full space-y-4`}>
            <div className="flex items-center gap-3">
              <AlertTriangle className={`w-5 h-5 flex-shrink-0 ${negativeText}`} strokeWidth={1.5} />
              <h3 className={`text-[16px] font-medium ${textPrimary}`}>{confirmDialog.title}</h3>
            </div>
            <p className={`text-[13px] ${textSecondary} leading-relaxed`}>
              {confirmDialog.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmDialog(null)}
                className={`h-9 px-4 border rounded-[8px] text-[13px] font-medium ${secondaryBtn} ${motionBtn} ${focusRing}`}
              >
                Cancel
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className={`h-9 px-4 ${negativeBg} hover:opacity-90 text-[#ffffff] font-medium text-[13px] rounded-[8px] ${motionBtn} ${focusRing}`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────── */}
      {/* MODAL 3: AUDITORIUM PROJECTOR KIOSK MODE     */}
      {/* ────────────────────────────────────────────── */}
      {isProjectorMode && (
        <div className="fixed inset-0 z-50 bg-[#141415] text-[#ededed] flex flex-col items-center justify-between p-8">
          {/* Top Kiosk Bar */}
          <div className="w-full flex items-center justify-between max-w-5xl gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <img src="/logo_trans_light.png" alt="ADSS" className="h-9 w-auto flex-shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[#4cc38a]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" />
                  <span>Live attendance check-in</span>
                </div>
                <h2 className="text-[20px] font-medium text-[#ededed] leading-tight truncate mt-0.5">
                  {selectedEventInfo?.name}
                </h2>
              </div>
            </div>

            <button
              onClick={() => setIsProjectorMode(false)}
              className="h-9 px-4 bg-[#232325] hover:bg-[#2c2c2f] border border-[#ededed]/[0.08] text-[#ededed] text-[13px] font-medium rounded-[8px] flex items-center gap-2 flex-shrink-0 transition-colors duration-150"
            >
              <Minimize2 className="w-4 h-4 text-[#85858b]" strokeWidth={1.5} />
              <span>Exit projector</span>
            </button>
          </div>

          {/* Main Giant QR & Instructions */}
          <div className="flex flex-col items-center justify-center gap-6 my-auto">
            <div className="p-6 bg-[#ffffff] rounded-[16px] flex flex-col items-center">
              {qrToken && (
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(
                    `${window.location.origin}${window.location.pathname}#/scan-attendance?event_id=${selectedEvent}&token=${qrToken}`
                  )}`}
                  alt="Scan QR to check in"
                  className="w-72 h-72"
                />
              )}
              <div className="w-full mt-4 space-y-2">
                <div className="flex items-center justify-between text-[#171717] font-mono tabular-nums text-[13px]">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />
                    <span>Next token rotation</span>
                  </span>
                  <span className="font-medium">{qrCountdown}s</span>
                </div>
                <div className="w-full h-1.5 bg-[#f4f4f5] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2557c7] transition-[width] duration-1000 ease-linear"
                    style={{ width: `${qrProgressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Instruction Steps */}
            <div className="flex flex-wrap items-center justify-center gap-6 text-[13px] text-[#a1a1a6]">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-[6px] bg-[#232325] border border-[#ededed]/[0.08] flex items-center justify-center font-mono text-[#ededed] text-[12px]">1</span>
                <span>Open phone camera</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-[6px] bg-[#232325] border border-[#ededed]/[0.08] flex items-center justify-center font-mono text-[#ededed] text-[12px]">2</span>
                <span>Scan rotating QR</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-[6px] bg-[#232325] border border-[#ededed]/[0.08] flex items-center justify-center font-mono text-[#4cc38a] text-[12px]">3</span>
                <span>Enter ID and check in</span>
              </div>
            </div>

            {/* Live Count Strip */}
            <div className="px-6 py-3 rounded-[12px] bg-[#19191b] border border-[#ededed]/[0.08] flex items-center gap-3">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" />
              <span className="text-[13px] text-[#a1a1a6]">Verified attendees</span>
              <span className="text-[22px] font-mono tabular-nums font-medium text-[#4cc38a]">
                {liveScans} <span className="text-[14px] text-[#85858b]">/ {csvStats.total}</span>
              </span>
            </div>
          </div>

          {/* Bottom Security Footer */}
          <div className="text-[12px] font-mono text-[#85858b]">
            Actuarial &amp; Data Science Society · Time-signed attendance verification
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────── */}
      {/* MODAL 4: CAMERA GATE PASS SCANNER MODAL      */}
      {/* ────────────────────────────────────────────── */}
      <GatePassScannerModal
        isOpen={showGatePassScanner}
        onClose={() => setShowGatePassScanner(false)}
        eventId={selectedEvent}
        eventName={selectedEventInfo?.name}
        societyMembers={allSocietyMembers}
        theme={currentTheme}
        onAttendanceUpdated={() => {
          fetchSocietyAttendance();
          fetchCSVRegistrations();
        }}
      />
    </div>
  );
}
