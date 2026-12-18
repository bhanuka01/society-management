import { useState, useEffect, useRef } from "react";
import { supabase } from "../supabaseClient";
import { invalidateCache, CACHE_KEYS } from "../lib/queryCache";
import { isSupportedImageFile, resizeImage } from "../utils/imageOptimizer";
import PhoneContact from "../components/PhoneContact";
import MinimalFooter from "../components/MinimalFooter";
import { useStudentProfile } from "../components/StudentProfileContext";
import { useCycle } from "../context/CycleContext";
import { OFFICIAL_FUNCTIONAL_TEAMS } from "../components/PlacementQuestionnaire";
import {
  User,
  Edit3,
  FileText,
  Mail,
  ExternalLink,
  X,
  AlertCircle,
  Upload,
  Video,
  Check,
  Copy,
  ShieldCheck,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

export default function MyInfo({ session, theme }) {
  const { openStudentProfile } = useStudentProfile();
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return document.documentElement.getAttribute("data-theme") || 
             (document.documentElement.classList.contains("dark") ? "dark" : "light");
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
  const { activeCycle } = useCycle();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    preferred_name: "",
    profile_image_url: "",
    mobile_number: "",
    linkedin_url: "",
    st_position: "",
    member_function: ""
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  const profilePhotoInputRef = useRef(null);
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [requests, setRequests] = useState([]);
  const [requestModal, setRequestModal] = useState(false);
  const [requestForm, setRequestForm] = useState({ name_on_letter: "", selected_events: [], additional_details: "" });
  const [settings, setSettings] = useState({
    letter_show_name: true,
    letter_show_events: true,
    letter_show_details: true,
    member_edit_name: false,
    member_edit_preferred_name: true,
    member_edit_photo: true,
    member_edit_whatsapp: false,
    member_edit_linkedin: true,
    member_edit_position: false,
    member_edit_function: false
  });
  const [thisYearEvents, setThisYearEvents] = useState([]);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const [staffMap, setStaffMap] = useState({});
  const [attPage, setAttPage] = useState(0);
  const [ocPage, setOcPage] = useState(0);

  const handleCopyId = () => {
    if (session?.stId) {
      navigator.clipboard.writeText(session.stId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleFileChange = (e) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;

    e.currentTarget.value = "";
    if (!isSupportedImageFile(file)) {
      setMsg({ type: "error", text: "Select a valid image file" });
      return;
    }

    setMsg(null);
    setProfileImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const openEditModal = () => {
    loadSettingsAndEvents();
    setEditForm({
      name: profile?.name || "",
      preferred_name: profile?.preferred_name || "",
      profile_image_url: profile?.profile_image_url || "",
      mobile_number: profile?.mobile_number || "",
      linkedin_url: profile?.linkedin_url || "",
      st_position: profile?.st_position || "",
      member_function: profile?.member_function || ""
    });
    setProfileImageFile(null);
    setPreviewUrl(null);
    setMsg(null);
    setEditModal(true);
  };

  const closeEditModal = () => {
    setEditModal(false);
    setProfileImageFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setMsg(null);
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const updates = {};
      const profileUpdates = {};

      if (settings.member_edit_name) {
        if (!editForm.name.trim()) {
          throw new Error("Full name cannot be empty");
        }
        updates.name = editForm.name.trim();
        profileUpdates.full_name = editForm.name.trim();
      }

      if (settings.member_edit_preferred_name) {
        updates.preferred_name = editForm.preferred_name.trim() || null;
        profileUpdates.preferred_name = editForm.preferred_name.trim() || null;
      }

      if (settings.member_edit_photo) {
        let finalImageUrl = editForm.profile_image_url.trim() || null;

        if (profileImageFile) {
          const optimizedFile = await resizeImage(profileImageFile, 500, 600, 0.85);
          const cleanStId = session.stId.replace(/\//g, "-");
          const fileName = `${cleanStId}_${Date.now()}.jpg`;

          const { error: uploadError } = await supabase.storage
            .from("profile_images")
            .upload(fileName, optimizedFile, {
              cacheControl: "3600",
              upsert: true
            });

          if (uploadError) {
            throw new Error("Failed to upload profile image: " + uploadError.message);
          }

          const { data: urlData } = supabase.storage
            .from("profile_images")
            .getPublicUrl(fileName);

          finalImageUrl = urlData?.publicUrl || finalImageUrl;
        }

        updates.profile_image_url = finalImageUrl;
      }

      if (settings.member_edit_whatsapp) {
        updates.mobile_number = editForm.mobile_number.trim() || null;
      }

      if (settings.member_edit_linkedin) {
        updates.linkedin_url = editForm.linkedin_url.trim() || null;
      }

      if (settings.member_edit_position) {
        updates.st_position = editForm.st_position.trim() || null;
      }

      if (settings.member_edit_function) {
        updates.member_function = editForm.member_function.trim() || null;
      }

      if (Object.keys(updates).length === 0) {
        throw new Error("No editable fields are enabled");
      }

      const { error } = await supabase
        .from("members")
        .update(updates)
        .eq("st_id", session.stId);

      if (error) throw error;

      if (Object.keys(profileUpdates).length > 0) {
        await supabase
          .from("profiles")
          .update(profileUpdates)
          .eq("st_id", session.stId);
      }

      setProfile(prev => ({
        ...prev,
        ...updates
      }));

      setMsg({ type: "success", text: "Profile updated" });
      setTimeout(closeEditModal, 800);
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const loadRequests = async () => {
    try {
      const { data, error } = await supabase
        .from("letter_requests")
        .select("*")
        .eq("st_id", session.stId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setRequests(data || []);
    } catch (err) {
      console.error("Error loading letter requests:", err);
    }
  };

  const loadSettingsAndEvents = async () => {
    try {
      const [settingsRes, eventsRes] = await Promise.all([
        supabase
          .from("system_settings")
          .select("key, value")
          .in("key", [
            "letter_show_name", "letter_show_events", "letter_show_details",
            "member_edit_name", "member_edit_preferred_name", "member_edit_photo", "member_edit_whatsapp",
            "member_edit_linkedin", "member_edit_position", "member_edit_function"
          ]),
        supabase
          .from("events")
          .select("event_id, name, date")
          .gte("date", activeCycle?.startDate || `${new Date().getFullYear()}-01-01`)
          .lte("date", activeCycle?.endDate || `${new Date().getFullYear()}-12-31`)
          .order("date", { ascending: false })
      ]);

      if (settingsRes.data) {
        const config = {};
        settingsRes.data.forEach(item => {
          config[item.key] = item.value === "true";
        });
        setSettings(prev => ({ ...prev, ...config }));
      }

      if (eventsRes.data) {
        setThisYearEvents(eventsRes.data);
      }
    } catch (err) {
      console.error("Error loading settings/events:", err);
    }
  };

  const getInterviewerName = (email) => {
    if (!email) return null;
    const key = email.toLowerCase();
    return staffMap[key] || email.split("@")[0];
  };

  useEffect(() => {
    if (!session.stId) {
      setProfile(null);
      setLoading(false);
      return;
    }

    let active = true;
    setProfile(null);

    const loadInfo = async () => {
      setLoading(true);
      try {
        const { data: member } = await supabase
          .from("members")
          .select("*")
          .eq("st_id", session.stId)
          .maybeSingle();

        if (!active) return;

        if (member) {
          const [ocRecords, attRecords] = await Promise.all([
            supabase
              .from("oc")
              .select("oc_position, apply_status, interviewer_email, interview_date, interview_link, events(name, date), functions(function_name)")
              .eq("st_id", session.stId),
            supabase
              .from("attendance")
              .select("attend, events(name, date)")
              .eq("st_id", session.stId)
          ]);

          if (!active) return;

          const interviewerEmails = Array.from(
            new Set((ocRecords.data || []).map(o => o.interviewer_email).filter(Boolean))
          );

          const map = {};
          if (interviewerEmails.length > 0) {
            const [profileRes, memberRes] = await Promise.all([
              supabase
                .from("profiles")
                .select("email, full_name, preferred_name")
                .in("email", interviewerEmails),
              supabase
                .from("members")
                .select("email, name, preferred_name")
                .in("email", interviewerEmails)
            ]);

            if (!active) return;

            if (profileRes.data) {
              profileRes.data.forEach(p => {
                if (p.email) map[p.email.toLowerCase()] = p.preferred_name || p.full_name || p.email;
              });
            }
            if (memberRes.data) {
              memberRes.data.forEach(m => {
                if (m.email && !map[m.email.toLowerCase()]) map[m.email.toLowerCase()] = m.preferred_name || m.name || m.email;
              });
            }
          }
          setStaffMap(map);

          setProfile({
            ...member,
            oc: ocRecords.data || [],
            attendance: attRecords.data || []
          });
        }
      } catch (err) {
        console.error("Error loading info:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    Promise.all([loadInfo(), loadRequests(), loadSettingsAndEvents()]);
    return () => {
      active = false;
    };
  }, [session.stId, session.userId]);

  const openRequestModal = () => {
    setRequestForm({
      name_on_letter: profile?.name || "",
      selected_events: [],
      additional_details: ""
    });
    setMsg(null);
    setRequestModal(true);
  };

  const closeRequestModal = () => {
    setRequestModal(false);
    setMsg(null);
  };

  const handleSubmitRequest = async () => {
    setSubmittingRequest(true);
    setMsg(null);
    try {
      const payload = {
        st_id: session.stId,
        name_on_letter: settings.letter_show_name ? requestForm.name_on_letter.trim() : null,
        selected_events: settings.letter_show_events ? requestForm.selected_events : [],
        additional_details: settings.letter_show_details ? requestForm.additional_details.trim() : null,
        status: "not start"
      };

      const { error } = await supabase.from("letter_requests").insert(payload);
      if (error) throw error;
      
      invalidateCache(CACHE_KEYS.DASHBOARD_STATS);
      setMsg({ type: "success", text: "Letter request submitted" });
      await loadRequests();
      setTimeout(closeRequestModal, 800);
    } catch (err) {
      console.error("Error submitting letter request:", err);
      setMsg({ type: "error", text: err.message });
    } finally {
      setSubmittingRequest(false);
    }
  };

  // Shared Graphite + Cobalt surface & control tokens
  const surfaceCard = isDark
    ? "bg-[#19191b] border-white/[0.08]"
    : "bg-white border-[#171717]/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
  const surfaceInset = isDark
    ? "bg-[#141415] border-white/[0.08]"
    : "bg-[#fafafa] border-[#171717]/[0.08]";
  const hairline = isDark ? "border-white/[0.08]" : "border-[#171717]/[0.08]";
  const textPrimary = isDark ? "text-[#ededed]" : "text-[#171717]";
  const textSecondary = isDark ? "text-[#a1a1a6]" : "text-[#525252]";
  const textMuted = isDark ? "text-[#85858b]" : "text-[#737373]";
  const focusRing = isDark
    ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b8def] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141415]"
    : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557c7] focus-visible:ring-offset-2 focus-visible:ring-offset-white";
  const btnPrimary = isDark
    ? `h-9 px-4 rounded-[8px] text-[13px] font-medium bg-[#ededed] text-[#0f0f10] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] inline-flex items-center gap-2 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`
    : `h-9 px-4 rounded-[8px] text-[13px] font-medium bg-[#171717] text-white hover:bg-[#27272a] shadow-[0_1px_2px_rgba(0,0,0,0.05)] inline-flex items-center gap-2 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`;
  const btnSecondary = isDark
    ? `h-9 px-4 rounded-[8px] text-[13px] font-medium bg-[#232325] text-[#ededed] border border-white/[0.08] hover:bg-[#2a2a2d] hover:border-white/[0.14] inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`
    : `h-9 px-4 rounded-[8px] text-[13px] font-medium bg-white text-[#171717] border border-[#171717]/[0.10] hover:bg-[#f4f4f5] hover:border-[#171717]/[0.16] shadow-[0_1px_2px_rgba(0,0,0,0.04)] inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`;
  const btnGhost = isDark
    ? `h-9 px-3 rounded-[8px] text-[13px] font-medium text-[#a1a1a6] hover:text-[#ededed] hover:bg-white/[0.04] inline-flex items-center gap-2 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`
    : `h-9 px-3 rounded-[8px] text-[13px] font-medium text-[#525252] hover:text-[#171717] hover:bg-[#171717]/[0.04] inline-flex items-center gap-2 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${focusRing}`;
  const inputClass = isDark
    ? "w-full h-10 rounded-[8px] px-3 text-[14px] bg-[#141415] border border-white/[0.10] text-[#ededed] placeholder:text-[#85858b] focus:outline-none focus:border-[#5b8def] transition-colors duration-150"
    : "w-full h-10 rounded-[8px] px-3 text-[14px] bg-white border border-[#171717]/[0.14] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#2557c7] transition-colors duration-150";

  const hasEditableFields =
    settings.member_edit_name ||
    settings.member_edit_preferred_name ||
    settings.member_edit_photo ||
    settings.member_edit_whatsapp ||
    settings.member_edit_linkedin ||
    settings.member_edit_position ||
    settings.member_edit_function;

  const formatOcStatus = (status) => {
    if (!status) return "Pending";
    if (status === "Accept") return "Accepted";
    if (status === "Reject") return "Rejected";
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  };

  const formatLetterStatus = (status) => {
    if (!status || status === "not start") return "Pending";
    if (status === "inprogress") return "In progress";
    if (status === "done" || status === "completed") return "Completed";
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  };

  if (!session.stId) {
    return (
      <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-12 font-inter-variable">
        <div className={`p-12 text-center flex flex-col items-center justify-center gap-3 rounded-[16px] border ${surfaceCard}`}>
          <User className={`w-6 h-6 ${textMuted}`} strokeWidth={1.5} />
          <p className={`text-[15px] font-medium ${textPrimary}`}>Account not linked</p>
          <p className={`text-[14px] max-w-sm ${textSecondary}`}>
            This account is not linked to a registered student record in the society directory.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center py-24 gap-3 font-inter-variable ${textMuted}`}>
        <div className={`w-6 h-6 border-2 rounded-full animate-spin ${
          isDark ? "border-white/[0.12] border-t-[#ededed]" : "border-[#171717]/[0.12] border-t-[#171717]"
        }`} />
        <span className="text-[13px]">Loading credentials</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-12 font-inter-variable">
        <div className={`p-12 text-center flex flex-col items-center justify-center gap-3 rounded-[16px] border ${surfaceCard}`}>
          <AlertCircle className={`w-6 h-6 ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"}`} strokeWidth={1.5} />
          <p className={`text-[15px] font-medium ${textPrimary}`}>Student record not found</p>
          <p className={`text-[14px] max-w-sm ${textSecondary}`}>
            Index <span className="font-berkeley-mono">{session.stId}</span> could not be found in the member registry.
          </p>
        </div>
      </div>
    );
  }

  const attendanceList = profile?.attendance || [];
  const ocList = profile?.oc || [];

  const totalEvents = attendanceList.length;
  const attendedEvents = attendanceList.filter(a => a.attend === "YES").length;
  const absentEvents = totalEvents - attendedEvents;
  const attendanceRate = totalEvents ? Math.round((attendedEvents / totalEvents) * 100) : 0;

  const pageSize = 5;
  const totalAttPages = Math.ceil(attendanceList.length / pageSize) || 1;
  const paginatedAttendance = attendanceList.slice(attPage * pageSize, (attPage + 1) * pageSize);

  const totalOcPages = Math.ceil(ocList.length / pageSize) || 1;
  const paginatedOc = ocList.slice(ocPage * pageSize, (ocPage + 1) * pageSize);

  // Check if member has an upcoming interview scheduled
  const activeInterview = ocList.find(o => o.interview_date && new Date(o.interview_date) >= new Date());

  // High-contrast QR code on crisp white plate for reliable physical gate scanning
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(session.stId)}&color=09090b&bgcolor=ffffff`;
  const cycleLabel = activeCycle?.name || "2025/26";

  return (
    <div className={`w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8 font-inter-variable space-y-6 transition-colors duration-150 ${textPrimary}`}>
      {/* ── Page Header ──────────────────────────────────────────────────── */}
      <div className={`cred-header pb-6 border-b ${hairline}`}>
        <div className="space-y-1 text-left">
          <h1 className={`text-[28px] leading-[1.15] font-medium tracking-[-0.02em] ${textPrimary}`}>
            My Credentials
          </h1>
          <p className={`text-[14px] leading-[20px] ${textSecondary}`}>
            Official society gate pass, attendance record, and appreciation letter requests
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openStudentProfile(session.stId)}
            className={btnGhost}
            title="Open full student dossier"
          >
            <User className="w-4 h-4" strokeWidth={1.5} />
            <span>View dossier</span>
          </button>

          <button
            type="button"
            onClick={openEditModal}
            className={btnSecondary}
          >
            <Edit3 className="w-4 h-4" strokeWidth={1.5} />
            <span>Edit profile</span>
          </button>

          <button
            type="button"
            onClick={openRequestModal}
            className={btnPrimary}
          >
            <FileText className="w-4 h-4" strokeWidth={1.5} />
            <span>Request letter</span>
          </button>
        </div>
      </div>

      {/* ── Focal Moment: Tactile Digital Member Credential Pass ─────────── */}
      <section
        aria-label="Digital member credential pass"
        className={`relative rounded-[16px] border overflow-hidden transition-colors duration-150 ${surfaceCard}`}
      >
        {/* Cobalt institutional top rule */}
        <div className={`h-[2px] w-full ${isDark ? "bg-[#5b8def]" : "bg-[#2557c7]"}`} />

        {/* Institutional Header Strip */}
        <div className={`px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${surfaceInset}`}>
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#5b8def]" : "text-[#2557c7]"}`}
              strokeWidth={1.5}
            />
            <span className={`text-[13px] font-medium truncate ${textPrimary}`}>
              Actuarial & Data Science Society · University of Ruhuna
            </span>
          </div>
          <span className={`text-[12px] font-berkeley-mono tabular-nums ${textMuted}`}>
            Member gate pass · {cycleLabel}
          </span>
        </div>

        {/* Pass Body */}
        <div className="cred-pass-body p-4 sm:p-6">
          {/* Left: Portrait + Structured Registry Identity */}
          <div className="cred-pass-profile">
            {/* Portrait Frame */}
            <button
              type="button"
              onClick={() => openStudentProfile(session.stId)}
              className={`relative w-28 h-32 sm:w-32 sm:h-36 rounded-[12px] overflow-hidden border flex-shrink-0 cursor-pointer transition-colors duration-150 ${
                isDark
                  ? "border-white/[0.10] hover:border-[#5b8def] bg-[#141415]"
                  : "border-[#171717]/[0.10] hover:border-[#2557c7] bg-[#f4f4f5]"
              } ${focusRing}`}
              title="Open full student dossier"
            >
              {profile.profile_image_url ? (
                <img
                  src={profile.profile_image_url}
                  alt={profile.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "https://api.dicebear.com/7.x/initials/svg?seed=" + encodeURIComponent(profile.name);
                  }}
                />
              ) : (
                <div className={`w-full h-full flex items-center justify-center font-berkeley-mono text-[18px] font-medium ${textMuted}`}>
                  {profile.name ? profile.name.slice(0, 2).toUpperCase() : "—"}
                </div>
              )}
            </button>

            {/* Identity & Registry Fields */}
            <div className="flex-1 min-w-0 w-full space-y-4">
              <div className="space-y-1">
                <div className="cred-name-row">
                  <button
                    type="button"
                    onClick={() => openStudentProfile(session.stId)}
                    className={`text-[20px] leading-[1.2] font-medium truncate cursor-pointer transition-colors duration-150 ${
                      isDark ? "text-[#ededed] hover:text-[#5b8def]" : "text-[#171717] hover:text-[#2557c7]"
                    } ${focusRing} rounded-[4px]`}
                    title="Open full student dossier"
                  >
                    {profile.preferred_name || profile.name}
                  </button>
                  {profile.preferred_name && profile.name && (
                    <span className={`text-[13px] truncate ${textMuted}`}>
                      {profile.name}
                    </span>
                  )}
                </div>

                {/* Signature Detail: Monospace Student Index Stamp */}
                <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className={`inline-flex items-center gap-2 px-2 py-1 rounded-[6px] border font-berkeley-mono text-[12px] leading-[16px] tabular-nums cursor-pointer transition-colors duration-150 ${
                      isDark
                        ? "bg-[#232325] border-white/[0.08] hover:border-white/[0.16] text-[#ededed]"
                        : "bg-[#f4f4f5] border-[#171717]/[0.08] hover:border-[#171717]/[0.16] text-[#171717]"
                    } ${focusRing}`}
                    title="Copy student index"
                  >
                    <span>{profile.st_id}</span>
                    {copiedId ? (
                      <Check className={`w-3.5 h-3.5 ${isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}`} strokeWidth={1.5} />
                    ) : (
                      <Copy className={`w-3.5 h-3.5 ${textMuted}`} strokeWidth={1.5} />
                    )}
                  </button>
                  {copiedId && (
                    <span className={`text-[12px] ${isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}`}>
                      Copied
                    </span>
                  )}
                </div>
              </div>

              {/* Structured Registry Fields */}
              <dl className={`grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 pt-3 border-t text-left ${hairline}`}>
                <div>
                  <dt className={`text-[12px] leading-[16px] ${textMuted}`}>Position</dt>
                  <dd className={`text-[14px] leading-[20px] font-medium mt-0.5 truncate ${textPrimary}`}>
                    {profile.st_position || "Society Member"}
                  </dd>
                </div>

                {profile.member_function && (
                  <div>
                    <dt className={`text-[12px] leading-[16px] ${textMuted}`}>Team</dt>
                    <dd className={`text-[14px] leading-[20px] mt-0.5 truncate ${textPrimary}`}>
                      {profile.member_function}
                    </dd>
                  </div>
                )}

                {profile.level && (
                  <div>
                    <dt className={`text-[12px] leading-[16px] ${textMuted}`}>Academic year</dt>
                    <dd className={`text-[14px] leading-[20px] font-berkeley-mono tabular-nums mt-0.5 ${textPrimary}`}>
                      Year {profile.level}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Contact Strip */}
              {(profile.email || profile.mobile_number || profile.linkedin_url) && (
                <div className={`pt-3 border-t flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-[13px] ${hairline} ${textSecondary}`}>
                  {profile.email && (
                    <a
                      href={`mailto:${profile.email}`}
                      className={`inline-flex items-center gap-2 transition-colors duration-150 ${
                        isDark ? "hover:text-[#ededed]" : "hover:text-[#171717]"
                      }`}
                    >
                      <Mail className={`w-4 h-4 ${textMuted}`} strokeWidth={1.5} />
                      <span className="truncate max-w-[240px]">{profile.email}</span>
                    </a>
                  )}

                  {profile.mobile_number && (
                    <div className="inline-flex items-center font-berkeley-mono text-[12px] tabular-nums">
                      <PhoneContact phone={profile.mobile_number} />
                    </div>
                  )}

                  {profile.linkedin_url && (
                    <a
                      href={profile.linkedin_url.trim().toLowerCase().startsWith("http") ? profile.linkedin_url.trim() : "https://" + profile.linkedin_url.trim()}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1.5 transition-colors duration-150 ${
                        isDark ? "hover:text-[#5b8def]" : "hover:text-[#2557c7]"
                      }`}
                    >
                      <span>LinkedIn</span>
                      <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Gate QR Check-in Dock */}
          <div className={`cred-pass-qr p-4 rounded-[12px] border ${
            isDark
              ? "bg-[#141415] border-white/[0.08]"
              : "bg-[#fafafa] border-[#171717]/[0.08]"
          }`}>
            <div className={`w-48 h-48 md:w-28 md:h-28 rounded-[10px] p-2 bg-white border flex items-center justify-center flex-shrink-0 ${
              isDark ? "border-white/[0.12]" : "border-[#171717]/[0.10]"
            }`}>
              <img
                src={qrCodeUrl}
                alt={`Gate check-in QR for ${profile.st_id}`}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="cred-pass-qr-meta space-y-1">
              <div className="inline-flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]"}`} />
                <span className={`text-[13px] font-medium ${textPrimary}`}>Gate pass active</span>
              </div>
              <p className={`text-[12px] leading-[16px] ${textMuted}`}>
                Show at event entry for check-in
              </p>
              <p className={`text-[12px] leading-[16px] font-berkeley-mono tabular-nums pt-1 ${textSecondary}`}>
                {profile.st_id}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Upcoming Committee Interview Notice (Conditional) ────────────── */}
      {activeInterview && (
        <div className={`cred-interview p-4 sm:p-5 rounded-[12px] border transition-colors duration-150 ${surfaceCard}`}>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-[8px] border flex items-center justify-center flex-shrink-0 ${
              isDark
                ? "bg-[#5b8def]/10 border-[#5b8def]/25 text-[#5b8def]"
                : "bg-[#2557c7]/10 border-[#2557c7]/20 text-[#2557c7]"
            }`}>
              <Video className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[14px] font-medium ${textPrimary}`}>
                  Upcoming committee interview
                </span>
                <span className={`text-[12px] font-berkeley-mono px-2 py-0.5 rounded-[6px] ${
                  isDark ? "bg-[#232325] text-[#a1a1a6]" : "bg-[#f4f4f5] text-[#525252]"
                }`}>
                  {activeInterview.events?.name || "Society role"}
                </span>
              </div>
              <p className={`text-[13px] mt-0.5 tabular-nums ${textSecondary}`}>
                {new Date(activeInterview.interview_date).toLocaleString()} · {getInterviewerName(activeInterview.interviewer_email) || "Assigned executive"}
              </p>
            </div>
          </div>

          {activeInterview.interview_link && (
            <a
              href={activeInterview.interview_link}
              target="_blank"
              rel="noreferrer"
              className={`h-9 px-4 rounded-[8px] text-[13px] font-medium self-start sm:self-center inline-flex items-center gap-2 flex-shrink-0 transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                isDark
                  ? "bg-[#5b8def] text-[#0f0f10] hover:bg-[#6e9cf2]"
                  : "bg-[#2557c7] text-white hover:bg-[#1e4ab0]"
              } ${focusRing}`}
            >
              <Video className="w-4 h-4" strokeWidth={1.5} />
              <span>Join call</span>
            </a>
          )}
        </div>
      )}

      {/* ── Attendance Summary Row (Numbers Only) ────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`p-5 rounded-[12px] border space-y-2 transition-colors duration-150 ${surfaceCard}`}>
          <div className={`text-[13px] ${textSecondary}`}>Attended sessions</div>
          <div className={`text-[28px] leading-none font-medium font-berkeley-mono tabular-nums ${textPrimary}`}>
            {attendedEvents}
          </div>
          <p className={`text-[12px] leading-[16px] tabular-nums ${textMuted}`}>
            Of {totalEvents} logged sessions
          </p>
        </div>

        <div className={`p-5 rounded-[12px] border space-y-2 transition-colors duration-150 ${surfaceCard}`}>
          <div className={`text-[13px] ${textSecondary}`}>Missed sessions</div>
          <div className={`text-[28px] leading-none font-medium font-berkeley-mono tabular-nums ${textPrimary}`}>
            {absentEvents}
          </div>
          <p className={`text-[12px] leading-[16px] ${textMuted}`}>
            Across logged society events
          </p>
        </div>

        <div className={`p-5 rounded-[12px] border space-y-2 transition-colors duration-150 ${surfaceCard}`}>
          <div className={`text-[13px] ${textSecondary}`}>Attendance rate</div>
          <div className={`text-[28px] leading-none font-medium font-berkeley-mono tabular-nums ${
            attendanceRate >= 80
              ? isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
              : textPrimary
          }`}>
            {attendanceRate}%
          </div>
          <p className={`text-[12px] leading-[16px] ${textMuted}`}>
            {attendanceRate >= 80 ? "Good standing (80%+ threshold)" : "80% required for good standing"}
          </p>
        </div>
      </div>

      {/* ── Asymmetric Ledger: Attendance History (7) & Committee Roles (5) ─ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Attendance History */}
        <section className={`lg:col-span-7 rounded-[12px] border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors duration-150 ${surfaceCard}`}>
          <div>
            <div className={`flex items-center justify-between border-b pb-3 mb-4 ${hairline}`}>
              <h3 className={`text-[15px] leading-[22px] font-medium ${textPrimary}`}>
                Attendance history
              </h3>
              <span className={`text-[12px] leading-[16px] font-berkeley-mono tabular-nums ${textMuted}`}>
                {attendanceList.length} {attendanceList.length === 1 ? "session" : "sessions"}
              </span>
            </div>

            {attendanceList.length === 0 ? (
              <div className={`py-8 text-center text-[13px] ${textMuted}`}>
                No attendance records yet
              </div>
            ) : (
              <div className={`divide-y ${isDark ? "divide-white/[0.06]" : "divide-[#171717]/[0.06]"}`}>
                {paginatedAttendance.map((att, idx) => {
                  const attended = att.attend === "YES";
                  return (
                    <div
                      key={idx}
                      className={`py-3 px-2 -mx-2 rounded-[8px] flex items-center justify-between gap-4 transition-colors duration-150 ${
                        isDark ? "hover:bg-white/[0.03]" : "hover:bg-[#171717]/[0.03]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-[14px] leading-[20px] truncate ${textPrimary}`}>
                          {att.events?.name || "Society session"}
                        </div>
                        <div className={`text-[12px] leading-[16px] font-berkeley-mono tabular-nums mt-0.5 ${textMuted}`}>
                          {att.events?.date || "—"}
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-[12px] leading-[16px] font-medium flex-shrink-0 ${
                        attended
                          ? isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                          : isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          attended
                            ? isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]"
                            : isDark ? "bg-[#e5484d]" : "bg-[#dc2626]"
                        }`} />
                        {attended ? "Attended" : "Absent"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {totalAttPages > 1 && (
            <div className={`flex items-center justify-between pt-4 border-t text-[12px] font-berkeley-mono tabular-nums ${hairline} ${textMuted}`}>
              <button
                type="button"
                onClick={() => setAttPage(p => Math.max(0, p - 1))}
                disabled={attPage === 0}
                className={`h-8 px-3 rounded-[6px] border text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 ${
                  isDark
                    ? "bg-[#232325] border-white/[0.08] text-[#ededed] hover:border-white/[0.16]"
                    : "bg-white border-[#171717]/[0.10] text-[#171717] hover:bg-[#f4f4f5]"
                } ${focusRing}`}
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                <span>Prev</span>
              </button>
              <span>Page {attPage + 1} of {totalAttPages}</span>
              <button
                type="button"
                onClick={() => setAttPage(p => Math.min(totalAttPages - 1, p + 1))}
                disabled={attPage >= totalAttPages - 1}
                className={`h-8 px-3 rounded-[6px] border text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 ${
                  isDark
                    ? "bg-[#232325] border-white/[0.08] text-[#ededed] hover:border-white/[0.16]"
                    : "bg-white border-[#171717]/[0.10] text-[#171717] hover:bg-[#f4f4f5]"
                } ${focusRing}`}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </section>

        {/* Committee Roles */}
        <section className={`lg:col-span-5 rounded-[12px] border p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors duration-150 ${surfaceCard}`}>
          <div>
            <div className={`flex items-center justify-between border-b pb-3 mb-4 ${hairline}`}>
              <h3 className={`text-[15px] leading-[22px] font-medium ${textPrimary}`}>
                Committee roles
              </h3>
              <span className={`text-[12px] leading-[16px] font-berkeley-mono tabular-nums ${textMuted}`}>
                {ocList.length} {ocList.length === 1 ? "role" : "roles"}
              </span>
            </div>

            {ocList.length === 0 ? (
              <div className={`py-8 text-center text-[13px] ${textMuted}`}>
                No committee roles on file
              </div>
            ) : (
              <div className={`divide-y ${isDark ? "divide-white/[0.06]" : "divide-[#171717]/[0.06]"}`}>
                {paginatedOc.map((o, idx) => {
                  const statusLabel = formatOcStatus(o.apply_status);
                  const statusColor =
                    o.apply_status === "Accept"
                      ? isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                      : o.apply_status === "Reject"
                      ? isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                      : isDark ? "text-[#d9a036]" : "text-[#b45309]";

                  return (
                    <div key={idx} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <div className={`text-[14px] leading-[20px] font-medium truncate ${textPrimary}`}>
                          {o.events?.name || "Society event"}
                        </div>
                        <span className={`text-[12px] leading-[16px] font-medium flex-shrink-0 ${statusColor}`}>
                          {statusLabel}
                        </span>
                      </div>

                      <div className={`flex items-center gap-2 text-[13px] leading-[20px] ${textSecondary}`}>
                        <span className="truncate">{o.functions?.function_name || "General team"}</span>
                        {o.oc_position && (
                          <>
                            <span className={textMuted}>·</span>
                            <span className={`truncate ${textPrimary}`}>{o.oc_position}</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {totalOcPages > 1 && (
            <div className={`flex items-center justify-between pt-4 border-t text-[12px] font-berkeley-mono tabular-nums ${hairline} ${textMuted}`}>
              <button
                type="button"
                onClick={() => setOcPage(p => Math.max(0, p - 1))}
                disabled={ocPage === 0}
                className={`h-8 px-3 rounded-[6px] border text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 ${
                  isDark
                    ? "bg-[#232325] border-white/[0.08] text-[#ededed] hover:border-white/[0.16]"
                    : "bg-white border-[#171717]/[0.10] text-[#171717] hover:bg-[#f4f4f5]"
                } ${focusRing}`}
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                <span>Prev</span>
              </button>
              <span>Page {ocPage + 1} of {totalOcPages}</span>
              <button
                type="button"
                onClick={() => setOcPage(p => Math.min(totalOcPages - 1, p + 1))}
                disabled={ocPage >= totalOcPages - 1}
                className={`h-8 px-3 rounded-[6px] border text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 ${
                  isDark
                    ? "bg-[#232325] border-white/[0.08] text-[#ededed] hover:border-white/[0.16]"
                    : "bg-white border-[#171717]/[0.10] text-[#171717] hover:bg-[#f4f4f5]"
                } ${focusRing}`}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* ── Appreciation Letter Requests ─────────────────────────────────── */}
      <section className={`rounded-[12px] border p-5 sm:p-6 space-y-4 transition-colors duration-150 ${surfaceCard}`}>
        <div className={`flex items-center justify-between border-b pb-3 ${hairline}`}>
          <h3 className={`text-[15px] leading-[22px] font-medium ${textPrimary}`}>
            Appreciation letters
          </h3>
          <button
            type="button"
            onClick={openRequestModal}
            className={`text-[13px] font-medium cursor-pointer transition-colors duration-150 rounded-[6px] px-2 py-1 ${
              isDark ? "text-[#5b8def] hover:text-[#7aa3f4]" : "text-[#2557c7] hover:text-[#1d46a3]"
            } ${focusRing}`}
          >
            New request
          </button>
        </div>

        {requests.length === 0 ? (
          <div className={`py-8 text-center text-[13px] ${textMuted}`}>
            No letter requests yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className={`border-b ${hairline} ${textMuted}`}>
                <tr className="text-[12px] leading-[16px]">
                  <th className="pb-3 pr-4 font-normal">Name on letter</th>
                  <th className="pb-3 px-4 font-normal">Events</th>
                  <th className="pb-3 px-4 font-normal">Submitted</th>
                  <th className="pb-3 pl-4 text-right font-normal">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y text-[14px] leading-[20px] ${isDark ? "divide-white/[0.06]" : "divide-[#171717]/[0.06]"}`}>
                {requests.map(r => {
                  const statusLabel = formatLetterStatus(r.status);
                  const statusColor =
                    r.status === "done" || r.status === "completed"
                      ? isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                      : r.status === "inprogress"
                      ? isDark ? "text-[#d9a036]" : "text-[#b45309]"
                      : textMuted;

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors duration-150 ${
                        isDark ? "hover:bg-white/[0.03]" : "hover:bg-[#171717]/[0.03]"
                      }`}
                    >
                      <td className={`py-3 pr-4 font-medium ${textPrimary}`}>
                        {r.name_on_letter || "—"}
                      </td>
                      <td className={`py-3 px-4 ${textSecondary}`}>
                        {r.selected_events && Array.isArray(r.selected_events) && r.selected_events.length > 0
                          ? r.selected_events.join(", ")
                          : "—"}
                      </td>
                      <td className={`py-3 px-4 font-berkeley-mono text-[12px] tabular-nums ${textMuted}`}>
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <span className={`text-[12px] leading-[16px] font-medium ${statusColor}`}>
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <MinimalFooter session={session} className="mt-8 mb-4" />

      {/* ── Edit Profile Modal ───────────────────────────────────────────── */}
      {editModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]"
          onClick={closeEditModal}
        >
          <div
            className={`w-full max-w-md rounded-[16px] border overflow-hidden transition-colors duration-150 ${
              isDark
                ? "bg-[#19191b] border-white/[0.10] shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
                : "bg-white border-[#171717]/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between ${hairline}`}>
              <h3 className={`text-[15px] font-medium ${textPrimary}`}>Edit profile</h3>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Close modal"
                className={`p-1 rounded-[6px] cursor-pointer transition-colors duration-150 ${
                  isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-white/[0.06]" : "text-[#737373] hover:text-[#171717] hover:bg-[#171717]/[0.06]"
                } ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {msg && (
              <div className={`mx-6 mt-4 p-3 rounded-[8px] border text-[13px] flex items-center gap-2 ${
                msg.type === "error"
                  ? isDark ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]" : "bg-[#dc2626]/10 border-[#dc2626]/20 text-[#dc2626]"
                  : isDark ? "bg-[#4cc38a]/10 border-[#4cc38a]/25 text-[#4cc38a]" : "bg-[#16a34a]/10 border-[#16a34a]/20 text-[#16a34a]"
              }`}>
                {msg.type === "error"
                  ? <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  : <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                <span>{msg.text}</span>
              </div>
            )}

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {settings.member_edit_name && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Full name</label>
                  <input
                    type="text"
                    placeholder="Legal full name"
                    value={editForm.name}
                    onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )}

              {settings.member_edit_preferred_name && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Preferred name</label>
                  <input
                    type="text"
                    placeholder="Preferred name"
                    value={editForm.preferred_name}
                    onChange={e => setEditForm({ ...editForm, preferred_name: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )}

              {settings.member_edit_photo && (
                <div className="space-y-1.5">
                  <p className={`block text-[13px] font-medium ${textSecondary}`}>Profile photo</p>
                  <div className={`flex items-center gap-4 p-3 rounded-[10px] border ${surfaceInset}`}>
                    <div className={`w-12 h-12 rounded-[8px] border overflow-hidden flex-shrink-0 flex items-center justify-center ${
                      isDark ? "bg-[#232325] border-white/[0.08]" : "bg-white border-[#171717]/[0.08]"
                    }`}>
                      {previewUrl ? (
                        <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
                      ) : editForm.profile_image_url ? (
                        <img src={editForm.profile_image_url} alt="Current" className="w-full h-full object-cover" />
                      ) : (
                        <User className={`w-5 h-5 ${textMuted}`} strokeWidth={1.5} />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <input
                        ref={profilePhotoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        hidden
                      />
                      <button
                        type="button"
                        onClick={() => profilePhotoInputRef.current?.click()}
                        disabled={saving}
                        className={`${btnSecondary} disabled:cursor-not-allowed disabled:opacity-50`}
                      >
                        <Upload className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                        <span>Select photo</span>
                      </button>
                      {profileImageFile && (
                        <p className={`truncate text-[12px] ${textMuted}`} role="status">
                          {profileImageFile.name}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {settings.member_edit_whatsapp && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>WhatsApp or phone</label>
                  <input
                    type="text"
                    placeholder="0770458751"
                    value={editForm.mobile_number}
                    onChange={e => setEditForm({ ...editForm, mobile_number: e.target.value })}
                    className={`${inputClass} font-berkeley-mono`}
                  />
                </div>
              )}

              {settings.member_edit_linkedin && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>LinkedIn URL</label>
                  <input
                    type="text"
                    placeholder="https://www.linkedin.com/in/username"
                    value={editForm.linkedin_url}
                    onChange={e => setEditForm({ ...editForm, linkedin_url: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )}

              {settings.member_edit_position && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Position</label>
                  <input
                    type="text"
                    placeholder="President, Secretary, or Member"
                    value={editForm.st_position}
                    onChange={e => setEditForm({ ...editForm, st_position: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )}

              {settings.member_edit_function && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Functional team</label>
                  <select
                    value={editForm.member_function}
                    onChange={e => setEditForm({ ...editForm, member_function: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">Select a team</option>
                    {OFFICIAL_FUNCTIONAL_TEAMS.map((fn) => (
                      <option key={fn} value={fn}>
                        {fn}
                      </option>
                    ))}
                    {editForm.member_function &&
                      !OFFICIAL_FUNCTIONAL_TEAMS.includes(editForm.member_function) && (
                        <option value={editForm.member_function}>
                          {editForm.member_function}
                        </option>
                      )}
                  </select>
                </div>
              )}

              {!hasEditableFields && (
                <div className={`p-6 text-center rounded-[10px] border space-y-1 ${surfaceInset}`}>
                  <p className={`text-[14px] font-medium ${textPrimary}`}>No self-editable fields enabled</p>
                  <p className={`text-[13px] ${textMuted}`}>
                    Contact a society administrator to update your registry details.
                  </p>
                </div>
              )}
            </div>

            <div className={`px-6 py-4 border-t flex items-center justify-end gap-2 ${surfaceInset}`}>
              <button type="button" onClick={closeEditModal} className={btnSecondary}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={saving || !hasEditableFields}
                className={
                  saving || !hasEditableFields
                    ? `h-9 px-4 rounded-[8px] text-[13px] font-medium opacity-40 cursor-not-allowed ${
                        isDark ? "bg-[#232325] text-[#85858b]" : "bg-[#e5e5e5] text-[#737373]"
                      }`
                    : btnPrimary
                }
              >
                {saving ? "Saving" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Request Appreciation Letter Modal ────────────────────────────── */}
      {requestModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]"
          onClick={closeRequestModal}
        >
          <div
            className={`w-full max-w-md rounded-[16px] border overflow-hidden transition-colors duration-150 ${
              isDark
                ? "bg-[#19191b] border-white/[0.10] shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
                : "bg-white border-[#171717]/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between ${hairline}`}>
              <h3 className={`text-[15px] font-medium ${textPrimary}`}>Request appreciation letter</h3>
              <button
                type="button"
                onClick={closeRequestModal}
                aria-label="Close modal"
                className={`p-1 rounded-[6px] cursor-pointer transition-colors duration-150 ${
                  isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-white/[0.06]" : "text-[#737373] hover:text-[#171717] hover:bg-[#171717]/[0.06]"
                } ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {msg && (
              <div className={`mx-6 mt-4 p-3 rounded-[8px] border text-[13px] flex items-center gap-2 ${
                msg.type === "error"
                  ? isDark ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]" : "bg-[#dc2626]/10 border-[#dc2626]/20 text-[#dc2626]"
                  : isDark ? "bg-[#4cc38a]/10 border-[#4cc38a]/25 text-[#4cc38a]" : "bg-[#16a34a]/10 border-[#16a34a]/20 text-[#16a34a]"
              }`}>
                {msg.type === "error"
                  ? <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  : <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                <span>{msg.text}</span>
              </div>
            )}

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {settings.letter_show_name && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Name on official letter</label>
                  <input
                    type="text"
                    value={requestForm.name_on_letter}
                    onChange={e => setRequestForm({ ...requestForm, name_on_letter: e.target.value })}
                    className={inputClass}
                    required
                  />
                </div>
              )}

              {settings.letter_show_events && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Events participated or organized</label>
                  {thisYearEvents.length === 0 ? (
                    <p className={`text-[13px] ${textMuted}`}>
                      No events logged for the {activeCycle?.name || "active"} academic cycle
                    </p>
                  ) : (
                    <div className={`space-y-2 max-h-40 overflow-y-auto p-3 rounded-[8px] border text-[13px] ${surfaceInset}`}>
                      {thisYearEvents.map(e => (
                        <label
                          key={e.event_id}
                          className={`flex items-center gap-2.5 cursor-pointer transition-colors duration-150 ${
                            isDark ? "text-[#a1a1a6] hover:text-[#ededed]" : "text-[#525252] hover:text-[#171717]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={requestForm.selected_events.includes(e.name)}
                            onChange={(evt) => {
                              const name = e.name;
                              if (evt.target.checked) {
                                setRequestForm(prev => ({ ...prev, selected_events: [...prev.selected_events, name] }));
                              } else {
                                setRequestForm(prev => ({ ...prev, selected_events: prev.selected_events.filter(n => n !== name) }));
                              }
                            }}
                            className={`rounded-[4px] cursor-pointer ${
                              isDark ? "accent-[#5b8def]" : "accent-[#2557c7]"
                            }`}
                          />
                          <span>{e.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {settings.letter_show_details && (
                <div className="space-y-1.5">
                  <label className={`block text-[13px] font-medium ${textSecondary}`}>Roles and contributions</label>
                  <textarea
                    rows={3}
                    value={requestForm.additional_details}
                    onChange={e => setRequestForm({ ...requestForm, additional_details: e.target.value })}
                    placeholder="Roles, tasks, or recognition to mention"
                    className={`w-full rounded-[8px] p-3 text-[14px] border focus:outline-none resize-none transition-colors duration-150 ${
                      isDark
                        ? "bg-[#141415] border-white/[0.10] text-[#ededed] placeholder:text-[#85858b] focus:border-[#5b8def]"
                        : "bg-white border-[#171717]/[0.14] text-[#171717] placeholder:text-[#737373] focus:border-[#2557c7]"
                    }`}
                  />
                </div>
              )}
            </div>

            <div className={`px-6 py-4 border-t flex items-center justify-end gap-2 ${surfaceInset}`}>
              <button type="button" onClick={closeRequestModal} className={btnSecondary}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitRequest}
                disabled={submittingRequest}
                className={
                  submittingRequest
                    ? `h-9 px-4 rounded-[8px] text-[13px] font-medium opacity-40 cursor-not-allowed ${
                        isDark ? "bg-[#232325] text-[#85858b]" : "bg-[#e5e5e5] text-[#737373]"
                      }`
                    : btnPrimary
                }
              >
                {submittingRequest ? "Submitting" : "Submit request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
