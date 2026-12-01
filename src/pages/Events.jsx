import { useState, useEffect, useMemo } from "react";
import { supabase } from "../supabaseClient";
import { resizeImage } from "../utils/imageOptimizer";
import Pagination, { PAGE_SIZE } from "../components/Pagination";
import DatePicker from "../components/DatePicker";
import {
  Calendar,
  Clock,
  Plus,
  Users,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Lock,
  Edit3,
  Trash2,
  QrCode,
  Search,
  X,
  Copy,
} from "lucide-react";
import { StudentNameLink } from "../components/StudentProfileContext";
import { useCycle } from "../context/CycleContext";
import CycleSelector from "../components/CycleSelector";

const STANDARD_OC_POSITIONS = [
  "OC President",
  "OC Secretary",
  "Content & Communication",
  "Marketing",
  "Session Moderating",
  "Public Relations",
  "Technical & Platform Management",
  "Event & Logistics",
];

const parsePositionsList = (val) => {
  if (!val) return STANDARD_OC_POSITIONS;
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
    return val
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return STANDARD_OC_POSITIONS;
};

const parseDateTile = (dateStr) => {
  if (!dateStr) return { month: "TBD", day: "—", year: "" };
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return { month: "TBD", day: "—", year: "" };
  return {
    month: d.toLocaleDateString("en-US", { month: "short" }),
    day: String(d.getDate()).padStart(2, "0"),
    year: String(d.getFullYear()),
  };
};

const EMPTY = {
  event_id: "",
  name: "",
  date: "",
  oc_st_id: "",
  apply_start_date: "",
  apply_end_date: "",
  description: "",
  time: "",
  tally_link: "",
  flyer_url: "",
  is_public: true,
  self_attendance_enabled: false,
  available_oc_positions: STANDARD_OC_POSITIONS,
};

const APPLY_EMPTY = {
  function_id: "",
  selected_positions: [],
  member_function_name: "",
};

export default function Events({ isAdmin = false, session, theme }) {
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
    const observer = new MutationObserver(() => {
      const isDocDark =
        document.documentElement.classList.contains("dark") ||
        document.documentElement.getAttribute("data-theme") === "dark";
      setCurrentTheme(isDocDark ? "dark" : "light");
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const isDark = currentTheme === "dark";
  const { selectedCycle, activeCycle } = useCycle();
  const [events, setEvents] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all", "upcoming", "ongoing", "past"
  const [modal, setModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [flyerFile, setFlyerFile] = useState(null);
  const [flyerPreview, setFlyerPreview] = useState(null);
  const [applyModal, setApplyModal] = useState(false);
  const [applyTarget, setApplyTarget] = useState(null);
  const [applyForm, setApplyForm] = useState(APPLY_EMPTY);
  const [functions, setFunctions] = useState([]);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [myAttendanceMap, setMyAttendanceMap] = useState({});
  const [markingMap, setMarkingMap] = useState({});
  const [eventOcMembers, setEventOcMembers] = useState([]);
  const [existingApp, setExistingApp] = useState(null);
  const [customPosInput, setCustomPosInput] = useState("");
  const [ocCountsMap, setOcCountsMap] = useState({});
  const [attendanceCountMap, setAttendanceCountMap] = useState({});
  const [copiedEventId, setCopiedEventId] = useState(null);

  const today = new Date().toLocaleDateString("sv-SE");

  const load = async (pageToLoad = page, searchText = search) => {
    setLoading(true);
    const from = pageToLoad * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let eventQuery = supabase
      .from("events")
      .select(
        "event_id, name, date, time, oc_st_id, apply_start_date, apply_end_date, description, tally_link, flyer_url, is_public, self_attendance_enabled, available_oc_positions",
        { count: "exact" }
      )
      .order("date", { ascending: false })
      .range(from, to);

    if (selectedCycle) {
      if (selectedCycle.startDate) {
        eventQuery = eventQuery.gte("date", selectedCycle.startDate);
      }
      if (selectedCycle.endDate) {
        eventQuery = eventQuery.lte("date", selectedCycle.endDate);
      }
    }

    const q = searchText.trim();
    if (q) {
      eventQuery = eventQuery.or(
        `event_id.ilike.%${q}%,name.ilike.%${q}%,oc_st_id.ilike.%${q}%`
      );
    }

    const [eventRes, memberRes] = await Promise.all([
      eventQuery,
      supabase
        .from("members")
        .select("st_id, name")
        .lte("level", 4)
        .order("name"),
    ]);
    const eventsData = eventRes.data || [];
    setEvents(eventsData);
    setTotal(eventRes.count || 0);
    setMembers(memberRes.data || []);

    if (eventsData.length > 0) {
      const eventIds = eventsData.map((e) => e.event_id);

      const promises = [];

      if (session?.stId) {
        promises.push(
          supabase
            .from("attendance")
            .select("event_id, attend")
            .eq("st_id", session.stId)
            .in("event_id", eventIds)
        );
      } else {
        promises.push(Promise.resolve({ data: [] }));
      }

      promises.push(
        supabase
          .from("oc")
          .select("event_id, apply_status, st_id")
          .in("event_id", eventIds)
      );

      promises.push(
        supabase
          .from("attendance")
          .select("event_id")
          .eq("attend", "YES")
          .in("event_id", eventIds)
      );

      const [attRes, ocRes, attCountsRes] = await Promise.all(promises);

      const attMap = {};
      attRes.data?.forEach((a) => {
        attMap[a.event_id] = a.attend;
      });
      setMyAttendanceMap(attMap);

      const ocMap = {};
      ocRes.data?.forEach((o) => {
        if (o.apply_status === "Accept") {
          ocMap[o.event_id] = (ocMap[o.event_id] || 0) + 1;
        }
      });
      setOcCountsMap(ocMap);

      const attCountMap = {};
      attCountsRes.data?.forEach((a) => {
        attCountMap[a.event_id] = (attCountMap[a.event_id] || 0) + 1;
      });
      setAttendanceCountMap(attCountMap);
    } else {
      setMyAttendanceMap({});
      setOcCountsMap({});
      setAttendanceCountMap({});
    }
    setLoading(false);
  };

  useEffect(() => {
    load(page, search);
  }, [page, search, selectedCycle]);

  const openAdd = () => {
    setForm(EMPTY);
    setEditTarget(null);
    setEventOcMembers([]);
    setModal(true);
    setMsg(null);
    setCustomPosInput("");
  };

  const openEdit = async (e) => {
    setForm({
      event_id: e.event_id,
      name: e.name,
      date: e.date,
      oc_st_id: e.oc_st_id || "",
      apply_start_date: e.apply_start_date || "",
      apply_end_date: e.apply_end_date || "",
      description: e.description || "",
      time: e.time || "",
      tally_link: e.tally_link || "",
      flyer_url: e.flyer_url || "",
      is_public: e.is_public !== false,
      self_attendance_enabled: e.self_attendance_enabled === true,
      available_oc_positions: parsePositionsList(e.available_oc_positions),
    });
    setEditTarget(e.event_id);
    setModal(true);
    setMsg(null);
    setCustomPosInput("");
    setFlyerFile(null);
    setFlyerPreview(null);
    setEventOcMembers([]);
    try {
      const { data, error } = await supabase
        .from("oc")
        .select("st_id, members(name)")
        .eq("event_id", e.event_id)
        .eq("apply_status", "Accept");
      if (error) throw error;
      if (data) {
        setEventOcMembers(
          data.map((d) => ({
            st_id: d.st_id,
            name: d.members?.name || d.st_id,
          }))
        );
      }
    } catch (err) {
      console.error("Error loading event OC members:", err);
    }
  };

  const closeModal = () => {
    setModal(false);
    setMsg(null);
    setFlyerFile(null);
    if (flyerPreview) {
      URL.revokeObjectURL(flyerPreview);
      setFlyerPreview(null);
    }
  };

  const handleFlyerChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setMsg({ type: "error", text: "Select a valid image file" });
        return;
      }
      setFlyerFile(file);
      setFlyerPreview(URL.createObjectURL(file));
    }
  };

  const openApply = async (e) => {
    setApplyTarget(e);
    setApplyForm(APPLY_EMPTY);
    setExistingApp(null);
    setApplyModal(true);
    setMsg(null);

    if (session?.stId) {
      try {
        const { data: member, error: memberErr } = await supabase
          .from("members")
          .select("member_function")
          .eq("st_id", session.stId)
          .maybeSingle();

        if (memberErr) throw memberErr;

        const memberFunc = member?.member_function || "General";

        let allFuncs = functions;
        if (allFuncs.length === 0) {
          const { data, error: funcErr } = await supabase
            .from("functions")
            .select("*")
            .order("function_name");
          if (funcErr) throw funcErr;
          allFuncs = data || [];
          setFunctions(allFuncs);
        }

        let matchedFunc = allFuncs.find(
          (f) =>
            f.function_name.trim().toLowerCase() ===
            memberFunc.trim().toLowerCase()
        );

        if (!matchedFunc && memberFunc.trim()) {
          const { data: newFunc, error: insertErr } = await supabase
            .from("functions")
            .insert([{ function_name: memberFunc.trim() }])
            .select()
            .maybeSingle();

          if (insertErr) throw insertErr;
          if (newFunc) {
            matchedFunc = newFunc;
            setFunctions((prev) =>
              [...prev, newFunc].sort((a, b) =>
                a.function_name.localeCompare(b.function_name)
              )
            );
          }
        }

        const { data: existingData } = await supabase
          .from("oc")
          .select("*, functions(function_name)")
          .eq("event_id", e.event_id)
          .eq("st_id", session.stId)
          .maybeSingle();

        let selectedPos = [];
        if (existingData) {
          setExistingApp(existingData);
          if (existingData.oc_position) {
            selectedPos = existingData.oc_position
              .split(",")
              .map((p) => p.trim())
              .filter(Boolean);
          }
        }

        setApplyForm((prev) => ({
          ...prev,
          function_id: matchedFunc
            ? matchedFunc.id.toString()
            : existingData?.function_id?.toString() || prev.function_id,
          member_function_name: matchedFunc
            ? matchedFunc.function_name
            : existingData?.functions?.function_name || memberFunc,
          selected_positions: selectedPos,
        }));
      } catch (err) {
        console.error("Error in openApply:", err);
        setMsg({
          type: "error",
          text: "Failed to load member profile: " + err.message,
        });
      }
    }
  };

  const closeApplyModal = () => {
    setApplyModal(false);
    setMsg(null);
    setExistingApp(null);
  };

  const getMemberName = (stId) =>
    members.find((m) => m.st_id === stId)?.name || stId;

  const handleSave = async () => {
    if (!form.event_id.trim() || !form.name.trim() || !form.date) {
      setMsg({ type: "error", text: "Event ID, name, and date are required" });
      return;
    }
    setSaving(true);

    let flyerUrl = form.flyer_url || null;
    if (flyerFile) {
      try {
        const optimizedFile = await resizeImage(flyerFile, 800, 1000, 0.85);
        const cleanEventId = form.event_id.trim().replace(/\//g, "-");
        const fileName = `flyer_${cleanEventId}_${Date.now()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from("event_flyers")
          .upload(fileName, optimizedFile, {
            cacheControl: "3600",
            upsert: true,
          });

        if (uploadError) {
          throw new Error("Failed to upload flyer: " + uploadError.message);
        }

        const { data: urlData } = supabase.storage
          .from("event_flyers")
          .getPublicUrl(fileName);

        flyerUrl = urlData?.publicUrl;
      } catch (imgErr) {
        setMsg({ type: "error", text: imgErr.message });
        setSaving(false);
        return;
      }
    }

    const payload = {
      event_id: form.event_id.trim(),
      name: form.name.trim(),
      date: form.date,
      oc_st_id: form.oc_st_id || null,
      apply_start_date: form.apply_start_date || null,
      apply_end_date: form.apply_end_date || null,
      description: form.description || null,
      time: form.time || null,
      tally_link: form.tally_link || null,
      flyer_url: flyerUrl,
      is_public: form.is_public !== false,
      self_attendance_enabled: form.self_attendance_enabled === true,
      available_oc_positions: Array.isArray(form.available_oc_positions)
        ? JSON.stringify(form.available_oc_positions)
        : form.available_oc_positions || null,
    };

    let error;
    if (editTarget) {
      ({ error } = await supabase
        .from("events")
        .update(payload)
        .eq("event_id", editTarget));
    } else {
      ({ error } = await supabase.from("events").insert([payload]));
    }

    if (error && error.message && error.message.includes("available_oc_positions")) {
      const fallbackPayload = { ...payload };
      delete fallbackPayload.available_oc_positions;
      if (editTarget) {
        ({ error } = await supabase
          .from("events")
          .update(fallbackPayload)
          .eq("event_id", editTarget));
      } else {
        ({ error } = await supabase.from("events").insert([fallbackPayload]));
      }
      if (!error) {
        setSaving(false);
        setMsg({
          type: "success",
          text:
            (editTarget ? "Event updated" : "Event created") +
            " — run available-oc-positions-setup.sql to save role presets",
        });
        load(page, search);
        setTimeout(closeModal, 1500);
        return;
      }
    }

    setSaving(false);
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setMsg({
      type: "success",
      text: editTarget ? "Event updated" : "Event created",
    });
    load(page, search);
    setTimeout(closeModal, 800);
  };

  const handleApplySave = async () => {
    if (!applyForm.function_id) {
      setMsg({ type: "error", text: "Function is required" });
      return;
    }
    if (
      !applyForm.selected_positions ||
      applyForm.selected_positions.length === 0
    ) {
      setMsg({ type: "error", text: "Select at least one preferred role" });
      return;
    }
    setSaving(true);
    const positionStr = applyForm.selected_positions.join(", ");

    let error;
    if (existingApp) {
      ({ error } = await supabase
        .from("oc")
        .update({ oc_position: positionStr })
        .eq("event_id", applyTarget.event_id)
        .eq("st_id", session.stId));
    } else {
      const payload = {
        event_id: applyTarget.event_id,
        st_id: session.stId,
        function_id: parseInt(applyForm.function_id),
        oc_position: positionStr,
        apply_status: "Pending",
      };
      ({ error } = await supabase.from("oc").insert([payload]));
    }

    setSaving(false);
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setMsg({
      type: "success",
      text: existingApp ? "Application updated" : "Application submitted",
    });
    setTimeout(closeApplyModal, 1200);
  };

  const handleDelete = async (id) => {
    if (
      !confirm(
        `Delete event "${id}"? This will remove all associated records.`
      )
    )
      return;
    const { error } = await supabase.from("events").delete().eq("event_id", id);
    if (error) alert(error.message);
    else load(page, search);
  };

  const seedAttendance = async (eventId) => {
    const { data: membersData } = await supabase
      .from("members")
      .select("st_id")
      .lte("level", 4);
    if (!membersData?.length) {
      alert("No members found to seed attendance for.");
      return;
    }
    const rows = membersData.map((m) => ({
      st_id: m.st_id,
      event_id: eventId,
      attend: "NO",
    }));
    const { error } = await supabase
      .from("attendance")
      .upsert(rows, { onConflict: "st_id,event_id" });
    if (error) alert(error.message);
    else alert(`Seeded attendance for ${membersData.length} members.`);
  };

  const isTimeWithinRange = (timeStr) => {
    if (!timeStr) return true;
    try {
      const cleanStr = timeStr.toLowerCase().replace(/\s+/g, " ");
      const parts = cleanStr.split(/[-–—]| to /);
      if (parts.length !== 2) return true;

      const parseTime = (str) => {
        const match = str.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
        if (!match) return null;
        let hours = parseInt(match[1], 10);
        const minutes = match[2] ? parseInt(match[2], 10) : 0;
        const ampm = match[3];
        if (ampm === "pm" && hours < 12) hours += 12;
        if (ampm === "am" && hours === 12) hours = 0;
        return hours * 60 + minutes;
      };

      const startMin = parseTime(parts[0].trim());
      const endMin = parseTime(parts[1].trim());

      if (startMin === null || endMin === null) return true;

      const now = new Date();
      const currentMin = now.getHours() * 60 + now.getMinutes();

      if (startMin > endMin) {
        return currentMin >= startMin || currentMin <= endMin;
      }
      return currentMin >= startMin && currentMin <= endMin;
    } catch (e) {
      return true;
    }
  };

  const toggleSelfAttendance = async (eventId, currentVal) => {
    const newVal = !currentVal;
    const { error } = await supabase
      .from("events")
      .update({ self_attendance_enabled: newVal })
      .eq("event_id", eventId);
    if (error) {
      alert("Failed to toggle self-attendance: " + error.message);
    } else {
      load(page, search);
    }
  };

  const handleSelfMarkAttendance = async (eventId) => {
    if (!session?.stId) return;
    setMarkingMap((prev) => ({ ...prev, [eventId]: true }));
    const { error } = await supabase
      .from("attendance")
      .upsert(
        { st_id: session.stId, event_id: eventId, attend: "YES" },
        { onConflict: "st_id,event_id" }
      );
    setMarkingMap((prev) => ({ ...prev, [eventId]: false }));
    if (error) {
      alert("Failed to mark attendance: " + error.message);
    } else {
      load(page, search);
    }
  };

  const handleCopyEventLink = (eventId) => {
    const url = `${window.location.origin}/event?id=${encodeURIComponent(
      eventId
    )}`;
    navigator.clipboard.writeText(url);
    setCopiedEventId(eventId);
    setTimeout(() => setCopiedEventId(null), 1800);
  };

  const getStatusInfo = (date) => {
    if (date > today) {
      return {
        type: "upcoming",
        label: "Upcoming",
        dotClass: isDark ? "bg-[#5b8def]" : "bg-[#2557c7]",
        textClass: isDark ? "text-[#5b8def]" : "text-[#2557c7]",
      };
    }
    if (date === today) {
      return {
        type: "ongoing",
        label: "Ongoing",
        dotClass: isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]",
        textClass: isDark ? "text-[#4cc38a]" : "text-[#16a34a]",
      };
    }
    return {
      type: "past",
      label: "Completed",
      dotClass: isDark ? "bg-[#85858b]" : "bg-[#737373]",
      textClass: isDark ? "text-[#85858b]" : "text-[#737373]",
    };
  };

  const isAccepting = (e) => {
    if (!e.apply_start_date || !e.apply_end_date) return false;
    return today >= e.apply_start_date && today <= e.apply_end_date;
  };

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      const status = getStatusInfo(e.date).type;
      if (statusFilter === "upcoming") return status === "upcoming";
      if (statusFilter === "ongoing") return status === "ongoing";
      if (statusFilter === "past") return status === "past";
      return true;
    });
  }, [events, statusFilter, today, isDark]);

  const telemetry = useMemo(() => {
    let upcoming = 0;
    let ongoing = 0;
    let past = 0;
    events.forEach((e) => {
      if (e.date > today) upcoming++;
      else if (e.date === today) ongoing++;
      else past++;
    });
    return { upcoming, ongoing, past };
  }, [events, today]);

  // ── Graphite + Cobalt tokens (matching Dashboard, Sidebar & Messages) ──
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
  const accentText = isDark ? "text-[#5b8def]" : "text-[#2557c7]";
  const positiveText = isDark ? "text-[#4cc38a]" : "text-[#16a34a]";
  const negativeText = isDark ? "text-[#e5484d]" : "text-[#dc2626]";

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b8def]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#141415]"
      : "focus-visible:ring-offset-[#fafafa]");

  const primaryBtn = isDark
    ? `bg-[#ededed] text-[#141415] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-[#171717] text-white hover:bg-[#262626] shadow-[0_1px_2px_rgba(0,0,0,0.06)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#232325] text-[#ededed] border border-[rgba(237,237,237,0.1)] hover:border-[rgba(237,237,237,0.2)] hover:bg-[#2a2a2d] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-white text-[#171717] border border-[rgba(23,23,23,0.12)] hover:border-[rgba(23,23,23,0.24)] hover:bg-[#f4f4f5] shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const ghostIconBtn = isDark
    ? `text-[#85858b] hover:text-[#ededed] hover:bg-[#232325] active:scale-[0.98] transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5] active:scale-[0.98] transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const inputBase = isDark
    ? `bg-[#141415] border-[rgba(237,237,237,0.12)] text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def] focus:outline-none focus:ring-2 focus:ring-[#5b8def]/25 transition-[border-color,box-shadow] duration-150`
    : `bg-white border-[rgba(23,23,23,0.14)] text-[#171717] placeholder-[#737373] focus:border-[#2557c7] focus:outline-none focus:ring-2 focus:ring-[#2557c7]/20 transition-[border-color,box-shadow] duration-150`;

  const cycleLabel = selectedCycle?.name || activeCycle?.name || "All cycles";

  const summaryItems = [
    {
      label: "Total events",
      value: total,
      meta: cycleLabel,
      tone: primaryText,
    },
    {
      label: "Upcoming",
      value: telemetry.upcoming,
      meta: "On this page",
      tone: telemetry.upcoming > 0 ? accentText : primaryText,
    },
    {
      label: "Ongoing today",
      value: telemetry.ongoing,
      meta: today,
      tone: telemetry.ongoing > 0 ? positiveText : primaryText,
    },
    {
      label: "Completed",
      value: telemetry.past,
      meta: "Past schedule",
      tone: primaryText,
    },
  ];

  return (
    <div
      className={`ev-page adss-landing adss-enter w-full max-w-[1440px] mx-auto px-6 py-5 space-y-5 pb-16 ${primaryText}`}
    >
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className={`ev-header pb-4 border-b ${hairline}`}>
        <div className="min-w-0">
          <h1 className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em]">
            Events & Initiatives
          </h1>
          <p className={`text-[13px] mt-1 ${secondaryText}`}>
            Society schedule, organizing committees, and event check-ins
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <CycleSelector variant="toolbar" theme={currentTheme} />
          {isAdmin && (
            <button
              type="button"
              onClick={openAdd}
              className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span>Create event</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Schedule Summary Strip ──────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryItems.map((item) => (
          <div
            key={item.label}
            className={`rounded-[10px] border px-4 py-3 flex flex-col justify-between gap-1.5 ${cardSurface}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[12px] ${secondaryText}`}>{item.label}</span>
              <span className={`text-[12px] adss-mono truncate ${mutedText}`}>
                {item.meta}
              </span>
            </div>
            <span
              className={`text-[22px] font-medium leading-none adss-mono ${item.tone}`}
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* ── Filter Toolbar ──────────────────────────────────────────────────── */}
      <div className="ev-toolbar">
        <div
          className={`inline-flex items-center p-1 h-9 rounded-[8px] border ${raisedSurface}`}
          role="tablist"
          aria-label="Filter events by status"
        >
          {[
            { id: "all", label: "All" },
            { id: "upcoming", label: "Upcoming" },
            { id: "ongoing", label: "Ongoing", live: telemetry.ongoing > 0 },
            { id: "past", label: "Past" },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`h-7 px-3 rounded-[6px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing} ${
                  active
                    ? isDark
                      ? "bg-[#19191b] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "bg-white text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : `${mutedText} ${
                        isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                      }`
                }`}
              >
                {tab.live && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]"
                    }`}
                  />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10 ${mutedText}`}
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Search"
            aria-label="Search events"
            className={`ev-search-input w-full h-9 border rounded-[8px] text-[13px] ${inputBase}`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setPage(0);
                setSearch("");
              }}
              aria-label="Clear search"
              className={`w-6 h-6 rounded-[4px] absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center cursor-pointer ${ghostIconBtn}`}
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* ── Events Grid ─────────────────────────────────────────────────────── */}
      {loading ? (
        <div
          className={`flex flex-col items-center justify-center py-16 gap-3 ${mutedText}`}
        >
          <div
            className={`w-5 h-5 border-2 rounded-full animate-spin ${
              isDark
                ? "border-[rgba(237,237,237,0.12)] border-t-[#5b8def]"
                : "border-[rgba(23,23,23,0.12)] border-t-[#2557c7]"
            }`}
          />
          <span className="text-[13px] adss-mono">Loading events</span>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div
          className={`border rounded-[12px] py-8 px-6 text-center flex flex-col items-center justify-center max-w-sm mx-auto my-4 gap-2 ${cardSurface}`}
        >
          <div
            className={`w-9 h-9 rounded-[8px] border flex items-center justify-center ${raisedSurface} ${mutedText}`}
          >
            <Calendar className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <h3 className={`text-[14px] font-medium mt-1 ${primaryText}`}>
            No events found
          </h3>
          <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
            {search
              ? `No events match "${search}"`
              : `No ${
                  statusFilter !== "all" ? statusFilter : ""
                } events in this cycle`.trim()}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredEvents.map((e) => {
            const statusInfo = getStatusInfo(e.date);
            const dateTile = parseDateTile(e.date);
            const isPast = statusInfo.type === "past";
            const userAttended = myAttendanceMap[e.event_id] === "YES";
            const acceptingApps = isAccepting(e);
            const ocCount = ocCountsMap[e.event_id];
            const attCount = attendanceCountMap[e.event_id];

            return (
              <article
                key={e.event_id}
                className={`border rounded-[12px] p-4 flex flex-col gap-3 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${cardSurface} ${
                  isDark
                    ? "hover:border-[rgba(237,237,237,0.16)]"
                    : "hover:border-[rgba(23,23,23,0.16)]"
                }`}
              >
                {/* Signature Header Row: Event code + live status dot + quiet visibility */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-2 text-[12px] adss-mono font-medium ${statusInfo.textClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dotClass}`}
                      />
                      <span>{statusInfo.label}</span>
                    </span>

                    <span className={`text-[12px] adss-mono ${mutedText}`}>
                      #{e.event_id}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-[12px] ${mutedText}`}
                    >
                      {e.is_public !== false ? (
                        <>
                          <Globe className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span>Public</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span>Internal</span>
                        </>
                      )}
                    </span>

                    {acceptingApps && (
                      <span
                        className={`text-[12px] font-medium ${accentText}`}
                      >
                        Applications open
                      </span>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(e)}
                        className={`w-8 h-8 rounded-[6px] inline-flex items-center justify-center cursor-pointer ${ghostIconBtn}`}
                        title="Edit event"
                        aria-label={`Edit ${e.name}`}
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(e.event_id)}
                        className={`w-8 h-8 rounded-[6px] inline-flex items-center justify-center cursor-pointer ${
                          isDark
                            ? "text-[#85858b] hover:text-[#e5484d] hover:bg-[#e5484d]/10"
                            : "text-[#737373] hover:text-[#dc2626] hover:bg-[#dc2626]/10"
                        } active:scale-[0.98] transition-[background-color,color,transform] duration-150 ${focusRing}`}
                        title="Delete event"
                        aria-label={`Delete ${e.name}`}
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Main Moment: Calendar Date Tile + Title/Description + Flyer Poster */}
                <div className="flex items-start gap-3">
                  <div
                    className={`w-12 shrink-0 rounded-[8px] border py-1.5 px-1 text-center flex flex-col items-center justify-center ${
                      statusInfo.type === "ongoing"
                        ? isDark
                          ? "bg-[#4cc38a]/10 border-[#4cc38a]/25 text-[#4cc38a]"
                          : "bg-[#16a34a]/8 border-[#16a34a]/25 text-[#16a34a]"
                        : statusInfo.type === "upcoming"
                        ? isDark
                          ? "bg-[#5b8def]/10 border-[#5b8def]/25 text-[#5b8def]"
                          : "bg-[#2557c7]/8 border-[#2557c7]/25 text-[#2557c7]"
                        : `${insetSurface} ${mutedText}`
                    }`}
                  >
                    <span className="text-[12px] adss-mono leading-4">
                      {dateTile.month}
                    </span>
                    <span
                      className={`text-[18px] font-medium adss-mono leading-tight ${
                        statusInfo.type === "past" ? secondaryText : ""
                      }`}
                    >
                      {dateTile.day}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div>
                      <h2
                        className={`text-[15px] font-medium leading-snug ${primaryText}`}
                      >
                        {e.name}
                      </h2>
                      <div
                        className={`flex items-center gap-3 mt-0.5 text-[12px] adss-mono ${mutedText} flex-wrap`}
                      >
                        <span>{e.date}</span>
                        {e.time && (
                          <span className="inline-flex items-center gap-1">
                            <Clock
                              className="w-4 h-4 shrink-0"
                              strokeWidth={1.5}
                            />
                            <span>{e.time}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p
                      className={`text-[13px] leading-5 line-clamp-2 ${
                        e.description ? secondaryText : mutedText
                      }`}
                    >
                      {e.description || "No description added"}
                    </p>
                  </div>

                  {e.flyer_url && (
                    <div
                      className={`w-16 h-20 rounded-[8px] overflow-hidden border shrink-0 ${insetSurface}`}
                    >
                      <img
                        src={e.flyer_url}
                        alt={`${e.name} flyer`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Quiet Metadata Strip */}
                <div
                  className={`grid grid-cols-3 gap-4 pt-3 border-t ${hairline}`}
                >
                  <div className="min-w-0">
                    <span className={`block text-[12px] ${mutedText}`}>
                      OC lead
                    </span>
                    <div className="truncate mt-0.5 text-[13px]">
                      {e.oc_st_id ? (
                        <StudentNameLink
                          stId={e.oc_st_id}
                          name={getMemberName(e.oc_st_id)}
                          size="sm"
                          className="!text-[13px]"
                        />
                      ) : (
                        <span className={mutedText}>Unassigned</span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <span className={`block text-[12px] ${mutedText}`}>
                      Committee
                    </span>
                    <span
                      className={`block mt-0.5 text-[13px] adss-mono truncate ${primaryText}`}
                    >
                      {ocCount !== undefined
                        ? `${ocCount} ${ocCount === 1 ? "member" : "members"}`
                        : "Not formed"}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className={`block text-[12px] ${mutedText}`}>
                      Attendance
                    </span>
                    <span
                      className={`block mt-0.5 text-[13px] adss-mono truncate ${primaryText}`}
                    >
                      {attCount !== undefined
                        ? `${attCount} checked in`
                        : isPast
                        ? "Completed"
                        : "Scheduled"}
                    </span>
                  </div>
                </div>

                {session?.stId && userAttended && (
                  <div
                    className={`flex items-center justify-between gap-2 text-[12px] adss-mono ${positiveText}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2
                        className="w-4 h-4 shrink-0"
                        strokeWidth={1.5}
                      />
                      <span>Attendance recorded</span>
                    </span>
                  </div>
                )}

                {/* Card Footer Actions */}
                <div
                  className={`mt-auto pt-3 border-t ${hairline} flex items-center justify-between gap-2 flex-wrap`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {acceptingApps && session?.stId ? (
                      <button
                        type="button"
                        onClick={() => openApply(e)}
                        className={`h-8 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
                      >
                        <Users className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        <span>Apply for OC</span>
                      </button>
                    ) : isAdmin ? (
                      <button
                        type="button"
                        onClick={() => openEdit(e)}
                        className={`h-8 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                      >
                        <Users className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        <span>{ocCount ? "Manage OC" : "Form OC"}</span>
                      </button>
                    ) : null}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => seedAttendance(e.event_id)}
                        className={`h-8 px-3 rounded-[8px] text-[13px] inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                        title="Seed attendance records for members"
                      >
                        <QrCode className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        <span className="hidden sm:inline">Seed attendance</span>
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleSelfAttendance(
                            e.event_id,
                            e.self_attendance_enabled
                          )
                        }
                        className={`h-8 px-3 rounded-[8px] border text-[12px] adss-mono inline-flex items-center gap-2 cursor-pointer transition-[background-color,border-color,color] duration-150 ${focusRing} ${
                          e.self_attendance_enabled
                            ? isDark
                              ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#4cc38a]"
                              : "bg-[#16a34a]/8 border-[#16a34a]/30 text-[#16a34a]"
                            : `${insetSurface} ${mutedText} ${
                                isDark
                                  ? "hover:text-[#ededed]"
                                  : "hover:text-[#171717]"
                              }`
                        }`}
                        title="Toggle member self check-in"
                      >
                        <span>
                          Self check-in:{" "}
                          {e.self_attendance_enabled ? "On" : "Off"}
                        </span>
                      </button>
                    )}

                    {session?.role &&
                      session.role !== "guest" &&
                      e.date === today &&
                      e.self_attendance_enabled &&
                      (userAttended ? (
                        <span
                          className={`h-8 px-3 rounded-[8px] border text-[12px] adss-mono inline-flex items-center gap-2 ${
                            isDark
                              ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#4cc38a]"
                              : "bg-[#16a34a]/8 border-[#16a34a]/30 text-[#16a34a]"
                          }`}
                        >
                          <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span>Present</span>
                        </span>
                      ) : isTimeWithinRange(e.time) ? (
                        <button
                          type="button"
                          onClick={() => handleSelfMarkAttendance(e.event_id)}
                          disabled={markingMap[e.event_id]}
                          className={`h-8 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 ${primaryBtn}`}
                        >
                          <CheckCircle2
                            className="w-4 h-4 shrink-0"
                            strokeWidth={1.5}
                          />
                          <span>
                            {markingMap[e.event_id]
                              ? "Marking..."
                              : "Mark present"}
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`h-8 px-3 rounded-[8px] border text-[12px] adss-mono inline-flex items-center ${insetSurface} ${mutedText}`}
                        >
                          Outside window
                        </span>
                      ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyEventLink(e.event_id)}
                      className={`h-8 px-3 rounded-[8px] text-[13px] inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                      title="Copy public event link"
                    >
                      {copiedEventId === e.event_id ? (
                        <Check
                          className={`w-4 h-4 shrink-0 ${positiveText}`}
                          strokeWidth={1.5}
                        />
                      ) : (
                        <Copy
                          className={`w-4 h-4 shrink-0 ${mutedText}`}
                          strokeWidth={1.5}
                        />
                      )}
                      <span className="hidden sm:inline">
                        {copiedEventId === e.event_id ? "Copied" : "Copy link"}
                      </span>
                    </button>

                    <a
                      href={`/event?id=${encodeURIComponent(e.event_id)}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`h-8 px-3 rounded-[8px] text-[13px] inline-flex items-center gap-2 ${secondaryBtn}`}
                    >
                      <ExternalLink
                        className={`w-4 h-4 shrink-0 ${mutedText}`}
                        strokeWidth={1.5}
                      />
                      <span>
                        {e.is_public !== false ? "Public page" : "Preview"}
                      </span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── Pagination ──────────────────────────────────────────────────────── */}
      <div className={`pt-4 border-t ${hairline}`}>
        <Pagination
          page={page}
          total={total}
          loading={loading}
          onPageChange={setPage}
        />
      </div>

      {/* ── Modal 1: Create / Edit Event ────────────────────────────────────── */}
      {modal && (
        <div
          className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div
            className={`border rounded-[16px] w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto ${cardSurface} ${
              isDark
                ? "shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
                : "shadow-[0_12px_32px_rgba(0,0,0,0.12)]"
            }`}
          >
            <div
              className={`flex justify-between items-center pb-4 border-b ${hairline}`}
            >
              <div>
                <h2 className={`text-[16px] font-medium ${primaryText}`}>
                  {editTarget ? `Edit event #${editTarget}` : "Create event"}
                </h2>
                <p className={`text-[13px] mt-0.5 ${mutedText}`}>
                  Configure schedule details, visibility, and OC positions
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[6px] inline-flex items-center justify-center cursor-pointer ${ghostIconBtn}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {msg && (
              <div
                className={`p-3 rounded-[8px] text-[13px] border ${
                  msg.type === "error"
                    ? isDark
                      ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/30"
                      : "bg-[#dc2626]/8 text-[#dc2626] border-[#dc2626]/25"
                    : isDark
                    ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/30"
                    : "bg-[#16a34a]/8 text-[#16a34a] border-[#16a34a]/25"
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  Event ID <span className={negativeText}>*</span>
                </label>
                <input
                  placeholder="e.g. 20261"
                  value={form.event_id}
                  onChange={(e) =>
                    setForm({ ...form, event_id: e.target.value })
                  }
                  disabled={!!editTarget}
                  className={`w-full h-9 border rounded-[8px] px-3 text-[13px] adss-mono disabled:opacity-45 ${inputBase}`}
                />
              </div>
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  Date <span className={negativeText}>*</span>
                </label>
                <DatePicker
                  value={form.date}
                  onChange={(v) => setForm({ ...form, date: v })}
                  placeholder="Select date"
                />
              </div>
            </div>

            <div>
              <label
                className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
              >
                Event name <span className={negativeText}>*</span>
              </label>
              <input
                placeholder="Event title"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={`w-full h-9 border rounded-[8px] px-3 text-[13px] ${inputBase}`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                className={`flex items-start gap-3 p-3 rounded-[8px] border cursor-pointer select-none ${insetSurface}`}
              >
                <input
                  type="checkbox"
                  checked={form.is_public !== false}
                  onChange={(e) =>
                    setForm({ ...form, is_public: e.target.checked })
                  }
                  className="w-4 h-4 mt-0.5 rounded accent-[#2557c7]"
                />
                <div>
                  <span className={`text-[13px] font-medium block ${primaryText}`}>
                    Public visibility
                  </span>
                  <span className={`text-[12px] block mt-0.5 ${mutedText}`}>
                    Show on the public society website
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-[8px] border cursor-pointer select-none ${insetSurface}`}
              >
                <input
                  type="checkbox"
                  checked={form.self_attendance_enabled === true}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      self_attendance_enabled: e.target.checked,
                    })
                  }
                  className="w-4 h-4 mt-0.5 rounded accent-[#2557c7]"
                />
                <div>
                  <span className={`text-[13px] font-medium block ${primaryText}`}>
                    Self check-in
                  </span>
                  <span className={`text-[12px] block mt-0.5 ${mutedText}`}>
                    Allow members to mark their own attendance
                  </span>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  Time window
                </label>
                <input
                  placeholder="10:00 AM - 1:00 PM"
                  value={form.time || ""}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                  className={`w-full h-9 border rounded-[8px] px-3 text-[13px] adss-mono ${inputBase}`}
                />
              </div>
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  Tally form ID or URL
                </label>
                <input
                  placeholder="mBQKkN"
                  value={form.tally_link || ""}
                  onChange={(e) =>
                    setForm({ ...form, tally_link: e.target.value })
                  }
                  className={`w-full h-9 border rounded-[8px] px-3 text-[13px] adss-mono ${inputBase}`}
                />
              </div>
            </div>

            <div>
              <label
                className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
              >
                Description
              </label>
              <textarea
                placeholder="Agenda, speakers, venue"
                value={form.description || ""}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className={`w-full h-24 border rounded-[8px] p-3 text-[13px] resize-none ${inputBase}`}
              />
            </div>

            <div>
              <label
                className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
              >
                Event flyer
              </label>
              <div
                className={`flex items-center gap-4 p-3 rounded-[8px] border ${insetSurface}`}
              >
                {flyerPreview || form.flyer_url ? (
                  <img
                    src={flyerPreview || form.flyer_url}
                    alt="Flyer preview"
                    className={`w-14 h-16 object-cover rounded-[6px] border shrink-0 ${hairline}`}
                  />
                ) : (
                  <div
                    className={`w-14 h-16 rounded-[6px] border border-dashed flex items-center justify-center text-[12px] shrink-0 ${hairline} ${mutedText}`}
                  >
                    None
                  </div>
                )}
                <div className="flex flex-col gap-1.5 min-w-0">
                  <input
                    type="file"
                    accept="image/*"
                    id="event-flyer-upload"
                    onChange={handleFlyerChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="event-flyer-upload"
                    className={`h-8 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center self-start cursor-pointer ${secondaryBtn}`}
                  >
                    Choose image
                  </label>
                  <span
                    className={`text-[12px] adss-mono truncate max-w-[260px] ${mutedText}`}
                  >
                    {flyerFile
                      ? flyerFile.name
                      : form.flyer_url
                      ? "Existing flyer retained"
                      : "JPEG or PNG"}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  OC application start
                </label>
                <DatePicker
                  value={form.apply_start_date}
                  onChange={(v) => setForm({ ...form, apply_start_date: v })}
                  placeholder="Start date"
                />
              </div>
              <div>
                <label
                  className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
                >
                  OC application end
                </label>
                <DatePicker
                  value={form.apply_end_date}
                  onChange={(v) => setForm({ ...form, apply_end_date: v })}
                  placeholder="Deadline"
                />
              </div>
            </div>

            <div className={`p-4 rounded-[8px] border space-y-3 ${insetSurface}`}>
              <label className={`block text-[13px] font-medium ${secondaryText}`}>
                Available OC positions
              </label>
              <div className="flex flex-wrap gap-2">
                {STANDARD_OC_POSITIONS.map((pos) => {
                  const currentArr = Array.isArray(form.available_oc_positions)
                    ? form.available_oc_positions
                    : STANDARD_OC_POSITIONS;
                  const isSelected = currentArr.includes(pos);
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        const nextArr = isSelected
                          ? currentArr.filter((p) => p !== pos)
                          : [...currentArr, pos];
                        setForm({ ...form, available_oc_positions: nextArr });
                      }}
                      className={`h-7 px-2.5 rounded-[6px] text-[12px] inline-flex items-center gap-1.5 border cursor-pointer transition-[background-color,border-color,color] duration-150 ${focusRing} ${
                        isSelected
                          ? isDark
                            ? "bg-[#232325] text-[#ededed] border-[rgba(237,237,237,0.2)]"
                            : "bg-[#2557c7]/10 text-[#2557c7] border-[#2557c7]/30 font-medium"
                          : `${cardSurface} ${mutedText} ${
                              isDark
                                ? "hover:text-[#ededed]"
                                : "hover:text-[#171717]"
                            }`
                      }`}
                    >
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      ) : (
                        <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      )}
                      <span>{pos}</span>
                    </button>
                  );
                })}
                {Array.isArray(form.available_oc_positions) &&
                  form.available_oc_positions
                    .filter((p) => !STANDARD_OC_POSITIONS.includes(p))
                    .map((customPos) => (
                      <button
                        key={customPos}
                        type="button"
                        onClick={() => {
                          const nextArr = form.available_oc_positions.filter(
                            (p) => p !== customPos
                          );
                          setForm({ ...form, available_oc_positions: nextArr });
                        }}
                        className={`h-7 px-2.5 rounded-[6px] text-[12px] inline-flex items-center gap-1.5 border cursor-pointer ${
                          isDark
                            ? "bg-[#232325] text-[#ededed] border-[rgba(237,237,237,0.2)]"
                            : "bg-[#2557c7]/10 text-[#2557c7] border-[#2557c7]/30 font-medium"
                        }`}
                      >
                        <span>{customPos}</span>
                        <X className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      </button>
                    ))}
              </div>
              <div className="flex gap-2">
                <input
                  placeholder="Add custom position"
                  value={customPosInput}
                  onChange={(e) => setCustomPosInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (customPosInput.trim()) {
                        const currentArr = Array.isArray(
                          form.available_oc_positions
                        )
                          ? form.available_oc_positions
                          : STANDARD_OC_POSITIONS;
                        if (!currentArr.includes(customPosInput.trim())) {
                          setForm({
                            ...form,
                            available_oc_positions: [
                              ...currentArr,
                              customPosInput.trim(),
                            ],
                          });
                        }
                        setCustomPosInput("");
                      }
                    }
                  }}
                  className={`flex-1 h-8 border rounded-[8px] px-3 text-[13px] ${inputBase}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customPosInput.trim()) {
                      const currentArr = Array.isArray(
                        form.available_oc_positions
                      )
                        ? form.available_oc_positions
                        : STANDARD_OC_POSITIONS;
                      if (!currentArr.includes(customPosInput.trim())) {
                        setForm({
                          ...form,
                          available_oc_positions: [
                            ...currentArr,
                            customPosInput.trim(),
                          ],
                        });
                      }
                      setCustomPosInput("");
                    }
                  }}
                  className={`h-8 px-3 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
                >
                  Add
                </button>
              </div>
            </div>

            <div>
              <label
                className={`block text-[13px] font-medium mb-2 ${secondaryText}`}
              >
                Assigned OC lead
              </label>
              <select
                value={form.oc_st_id}
                onChange={(e) => setForm({ ...form, oc_st_id: e.target.value })}
                className={`w-full h-9 border rounded-[8px] px-3 text-[13px] ${inputBase}`}
              >
                <option value="">No OC assigned</option>
                {(() => {
                  const options = [...eventOcMembers];
                  if (
                    form.oc_st_id &&
                    !options.some((o) => o.st_id === form.oc_st_id)
                  ) {
                    options.push({
                      st_id: form.oc_st_id,
                      name: getMemberName(form.oc_st_id),
                    });
                  }
                  return options.map((m) => (
                    <option key={m.st_id} value={m.st_id}>
                      {m.st_id} — {m.name}
                    </option>
                  ));
                })()}
              </select>
            </div>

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
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-40 ${primaryBtn}`}
              >
                {saving
                  ? "Saving..."
                  : editTarget
                  ? "Save changes"
                  : "Create event"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 2: Apply for Organizing Committee ─────────────────────────── */}
      {applyModal && (
        <div
          className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && closeApplyModal()}
        >
          <div
            className={`border rounded-[16px] w-full max-w-lg flex flex-col max-h-[88vh] overflow-hidden my-auto ${cardSurface} ${
              isDark
                ? "shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
                : "shadow-[0_12px_32px_rgba(0,0,0,0.12)]"
            }`}
          >
            <div
              className={`flex justify-between items-center px-6 py-4 border-b shrink-0 ${hairline}`}
            >
              <div className="min-w-0 pr-2">
                <h2 className={`text-[16px] font-medium truncate ${primaryText}`}>
                  Apply for organizing committee
                </h2>
                <p className={`text-[12px] adss-mono truncate mt-0.5 ${mutedText}`}>
                  {applyTarget?.name} · #{applyTarget?.event_id}
                </p>
              </div>
              <button
                type="button"
                onClick={closeApplyModal}
                aria-label="Close modal"
                className={`w-8 h-8 rounded-[6px] inline-flex items-center justify-center shrink-0 cursor-pointer ${ghostIconBtn}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {msg && (
                <div
                  className={`p-3 rounded-[8px] text-[13px] border ${
                    msg.type === "error"
                      ? isDark
                        ? "bg-[#e5484d]/10 text-[#e5484d] border-[#e5484d]/30"
                        : "bg-[#dc2626]/8 text-[#dc2626] border-[#dc2626]/25"
                      : isDark
                      ? "bg-[#4cc38a]/10 text-[#4cc38a] border-[#4cc38a]/30"
                      : "bg-[#16a34a]/8 text-[#16a34a] border-[#16a34a]/25"
                  }`}
                >
                  {msg.text}
                </div>
              )}

              {existingApp && (
                <div
                  className={`p-3 rounded-[8px] border text-[13px] ${
                    existingApp.apply_status === "Accept"
                      ? isDark
                        ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#4cc38a]"
                        : "bg-[#16a34a]/8 border-[#16a34a]/25 text-[#16a34a]"
                      : existingApp.apply_status === "Reject"
                      ? isDark
                        ? "bg-[#e5484d]/10 border-[#e5484d]/30 text-[#e5484d]"
                        : "bg-[#dc2626]/8 border-[#dc2626]/25 text-[#dc2626]"
                      : isDark
                      ? "bg-[#d9a036]/10 border-[#d9a036]/30 text-[#d9a036]"
                      : "bg-[#b45309]/8 border-[#b45309]/25 text-[#b45309]"
                  }`}
                >
                  <div className="font-medium inline-flex items-center gap-2">
                    {existingApp.apply_status === "Accept" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    ) : existingApp.apply_status === "Reject" ? (
                      <X className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    ) : (
                      <Clock className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    )}
                    <span>
                      {existingApp.apply_status === "Accept"
                        ? "Application accepted"
                        : existingApp.apply_status === "Reject"
                        ? "Application rejected"
                        : "Application under review"}
                    </span>
                  </div>
                  <div className={`text-[12px] mt-1 ${secondaryText}`}>
                    {existingApp.apply_status === "Pending"
                      ? "You can update your preferred roles before review"
                      : `Recorded status: ${existingApp.apply_status}`}
                  </div>
                </div>
              )}

              {applyForm.member_function_name && (
                <div
                  className={`px-4 py-3 rounded-[8px] border flex items-center justify-between ${insetSurface}`}
                >
                  <span className={`text-[13px] ${secondaryText}`}>
                    Assigned function
                  </span>
                  <span className={`text-[13px] font-medium ${primaryText}`}>
                    {applyForm.member_function_name}
                  </span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className={`text-[13px] font-medium ${secondaryText}`}>
                    Preferred roles <span className={negativeText}>*</span>
                  </label>
                  <span className={`text-[12px] adss-mono ${mutedText}`}>
                    {(applyForm.selected_positions || []).length} selected
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-1">
                  {(() => {
                    const available = parsePositionsList(
                      applyTarget?.available_oc_positions
                    );
                    const selected = applyForm.selected_positions || [];
                    const isLocked =
                      existingApp && existingApp.apply_status !== "Pending";

                    if (available.length === 0) {
                      return (
                        <div
                          className={`col-span-2 text-center py-6 text-[13px] rounded-[8px] border ${insetSurface} ${mutedText}`}
                        >
                          No specific roles listed for this event
                        </div>
                      );
                    }

                    return available.map((pos) => {
                      const checked = selected.includes(pos);
                      return (
                        <label
                          key={pos}
                          className={`flex items-center gap-2.5 p-3 rounded-[8px] border cursor-pointer select-none transition-[background-color,border-color,color] duration-150 ${
                            checked
                              ? isDark
                                ? "bg-[#232325] border-[#5b8def]/50 text-[#ededed]"
                                : "bg-[#2557c7]/8 border-[#2557c7]/35 text-[#171717]"
                              : `${insetSurface} ${secondaryText} ${
                                  isDark
                                    ? "hover:border-[rgba(237,237,237,0.18)] hover:text-[#ededed]"
                                    : "hover:border-[rgba(23,23,23,0.18)] hover:text-[#171717]"
                                }`
                          } ${isLocked ? "opacity-50 cursor-not-allowed" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isLocked}
                            onChange={() => {
                              if (isLocked) return;
                              const nextSelected = checked
                                ? selected.filter((p) => p !== pos)
                                : [...selected, pos];
                              setApplyForm({
                                ...applyForm,
                                selected_positions: nextSelected,
                              });
                            }}
                            className="w-4 h-4 rounded accent-[#2557c7] shrink-0"
                          />
                          <span
                            className="text-[13px] leading-tight truncate"
                            title={pos}
                          >
                            {pos}
                          </span>
                        </label>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>

            <div
              className={`flex items-center justify-between gap-3 px-6 py-4 border-t shrink-0 ${hairline}`}
            >
              <div className={`text-[12px] adss-mono hidden sm:block ${mutedText}`}>
                {existingApp && existingApp.apply_status !== "Pending"
                  ? "Application locked"
                  : (applyForm.selected_positions || []).length > 0
                  ? `${(applyForm.selected_positions || []).length} selected`
                  : "Select at least 1 role"}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={closeApplyModal}
                  className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
                >
                  Cancel
                </button>
                {(!existingApp || existingApp.apply_status === "Pending") && (
                  <button
                    type="button"
                    onClick={handleApplySave}
                    disabled={
                      saving ||
                      !applyForm.function_id ||
                      (applyForm.selected_positions || []).length === 0
                    }
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${primaryBtn}`}
                  >
                    {saving
                      ? "Submitting..."
                      : existingApp
                      ? "Update choices"
                      : "Submit application"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
