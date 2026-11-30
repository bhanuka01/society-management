import { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import PhoneContact from "./PhoneContact";
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Mail,
  Phone,
  MessageSquare,
} from "lucide-react";

export default function StudentProfileModal({ stId, onClose }) {
  const [profileTarget, setProfileTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "attendance" | "oc" | "letters"
  const [copiedField, setCopiedField] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 1800);
    });
  };

  useEffect(() => {
    if (!stId) return;
    let isMounted = true;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    const loadProfile = async () => {
      setLoading(true);
      try {
        const cleanId = typeof stId === "string" ? stId.trim() : String(stId);

        const { data: member, error: memberErr } = await supabase
          .from("members")
          .select("*")
          .eq("st_id", cleanId)
          .maybeSingle();

        if (memberErr) throw memberErr;
        if (!member) {
          alert(`Student profile not found for ID: ${cleanId}`);
          onClose?.();
          return;
        }

        const canonicalStId = member.st_id || cleanId;

        const { data: ocRecords, error: ocErr } = await supabase
          .from("oc")
          .select("oc_position, apply_status, events(name, date), functions(function_name)")
          .eq("st_id", canonicalStId);
        if (ocErr) throw ocErr;

        const { data: attRecords, error: attErr } = await supabase
          .from("attendance")
          .select("attend, events(name, date)")
          .eq("st_id", canonicalStId);
        if (attErr) throw attErr;

        const { data: letterRecords, error: letterErr } = await supabase
          .from("letter_requests")
          .select("id, st_id, name_on_letter, selected_events, additional_details, status, created_at")
          .eq("st_id", canonicalStId)
          .order("created_at", { ascending: false });
        if (letterErr) console.warn("Could not fetch letter requests:", letterErr);

        if (isMounted) {
          setProfileTarget({
            ...member,
            oc: ocRecords || [],
            attendance: attRecords || [],
            letters: letterRecords || [],
          });
        }
      } catch (err) {
        if (isMounted) {
          alert("Error loading profile: " + err.message);
          onClose?.();
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [stId, onClose]);

  if (!stId) return null;

  const totalAttCount = profileTarget?.attendance?.length || 0;
  const yesAttCount = profileTarget?.attendance?.filter((a) => a.attend === "YES").length || 0;
  const attendancePct = totalAttCount > 0 ? Math.round((yesAttCount / totalAttCount) * 100) : 0;
  const ocCount = profileTarget?.oc?.length || 0;
  const acceptedOcCount = profileTarget?.oc?.filter((o) => o.apply_status === "Accept").length || 0;
  const lettersCount = profileTarget?.letters?.length || 0;
  const issuedLettersCount =
    profileTarget?.letters?.filter((l) => l.status === "done" || l.status === "completed").length || 0;

  const copyDossierSummary = () => {
    if (!profileTarget) return;
    const summary = `Student Dossier: ${profileTarget.preferred_name || profileTarget.name}
ID: ${profileTarget.st_id}
Full Name: ${profileTarget.name || "—"}
Calling Name: ${profileTarget.preferred_name || "—"}
Academic Level: ${profileTarget.level ? (profileTarget.level > 4 ? "Alumni" : `Year ${profileTarget.level}`) : "—"}
Society Position: ${profileTarget.st_position || "General Member"}
Division: ${profileTarget.member_function || "Unassigned"}
Email: ${profileTarget.email || "—"}
Phone: ${profileTarget.mobile_number || "—"}
Attendance Rate: ${attendancePct}% (${yesAttCount}/${totalAttCount} events)
Committee Roles: ${ocCount} (${acceptedOcCount} accepted)
Letter Requests: ${lettersCount} (${issuedLettersCount} issued)
LinkedIn: ${profileTarget.linkedin_url || "None"}`;

    navigator.clipboard.writeText(summary).then(() => {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    });
  };

  const cleanPhone = (profileTarget?.mobile_number || "").replace(/\D/g, "");
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone.startsWith("0") ? "94" + cleanPhone.substring(1) : cleanPhone}`
    : null;

  const linkedinLink = profileTarget?.linkedin_url
    ? profileTarget.linkedin_url.trim().toLowerCase().startsWith("http")
      ? profileTarget.linkedin_url.trim()
      : `https://${profileTarget.linkedin_url.trim()}`
    : null;

  const getInitials = (n) => {
    if (!n) return "S";
    const parts = n.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const formatDate = (value) => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const displayName = profileTarget?.preferred_name || profileTarget?.name || "";
  const showFullName =
    Boolean(profileTarget?.preferred_name) &&
    Boolean(profileTarget?.name) &&
    profileTarget.preferred_name.trim() !== profileTarget.name.trim();

  const academicLabel = profileTarget?.level
    ? profileTarget.level > 4
      ? "Alumni"
      : `Year ${profileTarget.level}`
    : null;

  const tabs = [
    { id: "overview", label: "Overview", count: null },
    { id: "attendance", label: "Attendance", count: totalAttCount },
    { id: "oc", label: "Committee", count: ocCount },
    { id: "letters", label: "Letters", count: lettersCount },
  ];

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557c7] dark:focus-visible:ring-[#5b8def] focus-visible:ring-offset-1 focus-visible:ring-offset-[#ffffff] dark:focus-visible:ring-offset-[#141415]";

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#0f0f10]/45 dark:bg-[#0f0f10]/75 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
      role="dialog"
      aria-modal="true"
      aria-label="Student dossier"
    >
      <div className="dossier-modal-enter font-['IBM_Plex_Sans',ui-sans-serif,system-ui,sans-serif] bg-[#ffffff] dark:bg-[#141415] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[16px] shadow-[0_12px_32px_rgba(0,0,0,0.08)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.45)] w-full max-w-[680px] max-h-[90vh] flex flex-col overflow-hidden text-[#171717] dark:text-[#ededed] my-auto">
        {/* ── Top Bar ── */}
        <div className="px-6 py-4 border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] bg-[#fafafa] dark:bg-[#19191b] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[13px] leading-[20px] font-medium text-[#525252] dark:text-[#a1a1a6]">
              Student dossier
            </span>
            {profileTarget?.st_id && (
              <>
                <span
                  aria-hidden="true"
                  className="w-[1px] h-3 bg-[#171717]/[0.14] dark:bg-[#ededed]/[0.14]"
                />
                <span className="adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] truncate">
                  {profileTarget.st_id}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-[8px] text-[#6e6e73] dark:text-[#85858b] hover:text-[#171717] dark:hover:text-[#ededed] hover:bg-[#171717]/[0.05] dark:hover:bg-[#ededed]/[0.06] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center ${focusRing}`}
            aria-label="Close student dossier"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* ── Body Content ── */}
        <div className="overflow-y-auto p-6 space-y-6 flex-1 custom-scrollbar">
          {loading || !profileTarget ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-5 h-5 border-2 border-[#2557c7] dark:border-[#5b8def] border-t-transparent rounded-full animate-spin" />
              <p className="text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                Loading student record
              </p>
            </div>
          ) : (
            <>
              {/* ── Identity Header ── */}
              <div className="dossier-hero flex flex-col sm:!flex-row gap-4 sm:gap-5 items-center sm:!items-center text-center sm:!text-left">
                <div className="flex-shrink-0">
                  {profileTarget.profile_image_url ? (
                    <img
                      src={profileTarget.profile_image_url}
                      alt={displayName}
                      className="dossier-avatar w-20 h-20 sm:!w-24 sm:!h-24 rounded-[12px] object-cover border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] bg-[#f4f4f5] dark:bg-[#19191b]"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src =
                          "https://api.dicebear.com/7.x/initials/svg?seed=" +
                          encodeURIComponent(displayName);
                      }}
                    />
                  ) : (
                    <div className="dossier-avatar w-20 h-20 sm:!w-24 sm:!h-24 rounded-[12px] bg-[#f4f4f5] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] flex items-center justify-center adss-mono text-[24px] font-medium text-[#525252] dark:text-[#a1a1a6]">
                      {getInitials(displayName)}
                    </div>
                  )}
                </div>

                <div className="dossier-hero-info flex-1 min-w-0 w-full space-y-2">
                  <div className="space-y-1">
                    <h1 className="text-[20px] sm:text-[22px] leading-[28px] font-medium text-[#171717] dark:text-[#ededed] truncate">
                      {displayName}
                    </h1>
                    {showFullName && (
                      <p className="text-[13px] leading-[20px] text-[#525252] dark:text-[#a1a1a6] truncate">
                        {profileTarget.name}
                      </p>
                    )}
                  </div>

                  {/* Signature Index ID + Quiet Registrar Tags */}
                  <div className="dossier-hero-row flex items-center justify-center sm:!justify-start gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(profileTarget.st_id, "st_id")}
                      className={`h-7 px-2 rounded-[6px] bg-[#f4f4f5] dark:bg-[#232325] hover:bg-[#ededef] dark:hover:bg-[#2c2c30] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#171717] dark:text-[#ededed] adss-mono text-[12px] leading-[16px] inline-flex items-center gap-2 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`}
                      title="Copy student ID"
                    >
                      <span>{profileTarget.st_id}</span>
                      {copiedField === "st_id" ? (
                        <Check
                          className="w-4 h-4 text-[#16a34a] dark:text-[#4cc38a]"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <Copy
                          className="w-4 h-4 text-[#6e6e73] dark:text-[#85858b]"
                          strokeWidth={1.5}
                        />
                      )}
                    </button>

                    {academicLabel && (
                      <span className="h-7 px-2 rounded-[6px] bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#525252] dark:text-[#a1a1a6] text-[12px] leading-[16px] inline-flex items-center">
                        {academicLabel}
                      </span>
                    )}

                    {profileTarget.st_position && (
                      <span className="h-7 px-2 rounded-[6px] bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#525252] dark:text-[#a1a1a6] text-[12px] leading-[16px] inline-flex items-center">
                        {profileTarget.st_position}
                      </span>
                    )}

                    {profileTarget.member_function && (
                      <span className="h-7 px-2 rounded-[6px] bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#525252] dark:text-[#a1a1a6] text-[12px] leading-[16px] inline-flex items-center">
                        {profileTarget.member_function}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Metrics Strip (3 real metrics, tabular figures) ── */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] p-4 space-y-2">
                  <span className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] block">
                    Attendance rate
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="adss-mono text-[24px] leading-[28px] font-medium text-[#171717] dark:text-[#ededed]">
                      {attendancePct}%
                    </span>
                    <span className="adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                      {yesAttCount}/{totalAttCount} events
                    </span>
                  </div>
                </div>

                <div className="bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] p-4 space-y-2">
                  <span className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] block">
                    Committee roles
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="adss-mono text-[24px] leading-[28px] font-medium text-[#171717] dark:text-[#ededed]">
                      {ocCount}
                    </span>
                    <span className="adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                      {acceptedOcCount} accepted
                    </span>
                  </div>
                </div>

                <div className="bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] p-4 space-y-2">
                  <span className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] block">
                    Letter requests
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="adss-mono text-[24px] leading-[28px] font-medium text-[#171717] dark:text-[#ededed]">
                      {lettersCount}
                    </span>
                    <span className="adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                      {issuedLettersCount} issued
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Contact Row (flat, single layer) ── */}
              <div className="flex items-center gap-2 flex-wrap">
                {profileTarget.email ? (
                  <div className="h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] inline-flex items-center gap-2 min-w-0 max-w-full">
                    <Mail
                      className="w-4 h-4 text-[#6e6e73] dark:text-[#85858b] flex-shrink-0"
                      strokeWidth={1.5}
                    />
                    <a
                      href={`mailto:${profileTarget.email}`}
                      className={`text-[13px] leading-[20px] text-[#171717] dark:text-[#ededed] hover:text-[#2557c7] dark:hover:text-[#5b8def] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] truncate max-w-[200px] ${focusRing} rounded-[4px]`}
                      title={`Email ${profileTarget.email}`}
                    >
                      {profileTarget.email}
                    </a>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(profileTarget.email, "email")}
                      className={`w-6 h-6 rounded-[6px] text-[#6e6e73] dark:text-[#85858b] hover:text-[#171717] dark:hover:text-[#ededed] hover:bg-[#171717]/[0.05] dark:hover:bg-[#ededed]/[0.06] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] inline-flex items-center justify-center flex-shrink-0 ${focusRing}`}
                      aria-label="Copy email address"
                      title="Copy email"
                    >
                      {copiedField === "email" ? (
                        <Check
                          className="w-4 h-4 text-[#16a34a] dark:text-[#4cc38a]"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <Copy className="w-4 h-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                ) : (
                  <span className="text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                    No email on file
                  </span>
                )}

                {profileTarget.mobile_number ? (
                  <div className="h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] inline-flex items-center gap-2">
                    <Phone
                      className="w-4 h-4 text-[#6e6e73] dark:text-[#85858b] flex-shrink-0"
                      strokeWidth={1.5}
                    />
                    <span className="adss-mono text-[13px] leading-[20px] text-[#171717] dark:text-[#ededed]">
                      <PhoneContact phone={profileTarget.mobile_number} />
                    </span>
                    {whatsappUrl && (
                      <>
                        <span
                          aria-hidden="true"
                          className="w-[1px] h-4 bg-[#171717]/[0.12] dark:bg-[#ededed]/[0.12]"
                        />
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`text-[12px] leading-[16px] font-medium text-[#525252] dark:text-[#a1a1a6] hover:text-[#16a34a] dark:hover:text-[#4cc38a] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] inline-flex items-center gap-1 rounded-[4px] ${focusRing}`}
                          title="Message on WhatsApp"
                        >
                          <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
                          <span>WhatsApp</span>
                        </a>
                      </>
                    )}
                  </div>
                ) : (
                  <span className="text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                    No phone on file
                  </span>
                )}

                {linkedinLink && (
                  <a
                    href={linkedinLink}
                    target="_blank"
                    rel="noreferrer"
                    className={`h-9 px-3 rounded-[8px] bg-[#fafafa] dark:bg-[#19191b] hover:bg-[#f4f4f5] dark:hover:bg-[#232325] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[13px] leading-[20px] font-medium text-[#2557c7] dark:text-[#5b8def] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] inline-flex items-center gap-2 sm:ml-auto ${focusRing}`}
                    title="Open LinkedIn profile"
                  >
                    <span>LinkedIn</span>
                    <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                  </a>
                )}
              </div>

              {/* ── Tabs (sentence case, quiet counts, cobalt active rule) ── */}
              <div>
                <div
                  role="tablist"
                  aria-label="Dossier sections"
                  className="border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] flex items-center gap-6 overflow-x-auto"
                >
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative pb-3 text-[14px] leading-[20px] font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing} ${
                          isActive
                            ? "text-[#171717] dark:text-[#ededed]"
                            : "text-[#6e6e73] dark:text-[#85858b] hover:text-[#171717] dark:hover:text-[#ededed]"
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                          <span className="adss-mono text-[12px] leading-[16px] font-normal text-[#6e6e73] dark:text-[#85858b]">
                            {tab.count}
                          </span>
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2557c7] dark:bg-[#5b8def]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* ── Tab Panels ── */}
                <div className="pt-5">
                  {/* 1. Overview Tab — Registrar Definition Ledger */}
                  {activeTab === "overview" && (
                    <dl className="grid grid-cols-1 sm:grid-cols-2 border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] bg-[#fafafa]/60 dark:bg-[#19191b]/60 divide-y divide-[#171717]/[0.08] dark:divide-[#ededed]/[0.08] sm:divide-y-0">
                      <div className="p-4 space-y-1 sm:border-b sm:border-r border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Full legal name
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed]">
                          {profileTarget.name || "—"}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Calling name
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed]">
                          {profileTarget.preferred_name || (
                            <span className="font-normal text-[#6e6e73] dark:text-[#85858b]">
                              Not provided
                            </span>
                          )}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:border-b sm:border-r border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Division
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed]">
                          {profileTarget.member_function || (
                            <span className="font-normal text-[#6e6e73] dark:text-[#85858b]">
                              General pool
                            </span>
                          )}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Society position
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed]">
                          {profileTarget.st_position || "Active member"}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:border-b sm:border-r border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Academic standing
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed]">
                          {profileTarget.level
                            ? profileTarget.level > 4
                              ? "Alumni"
                              : `Undergraduate year ${profileTarget.level}`
                            : "Undergraduate"}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08]">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Registered
                        </dt>
                        <dd className="adss-mono text-[13px] leading-[20px] text-[#525252] dark:text-[#a1a1a6]">
                          {profileTarget.created_at ? formatDate(profileTarget.created_at) : "Not recorded"}
                        </dd>
                      </div>

                      <div className="p-4 space-y-1 sm:col-span-2">
                        <dt className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                          Membership status
                        </dt>
                        <dd className="text-[14px] leading-[20px] font-medium text-[#171717] dark:text-[#ededed] flex items-center justify-between gap-4">
                          <span className="capitalize">{profileTarget.role || "Member"}</span>
                          <span className="inline-flex items-center gap-2 text-[12px] leading-[16px] font-normal text-[#525252] dark:text-[#a1a1a6]">
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-[#16a34a] dark:bg-[#4cc38a]"
                            />
                            Verified profile
                          </span>
                        </dd>
                      </div>
                    </dl>
                  )}

                  {/* 2. Attendance Tab */}
                  {activeTab === "attendance" && (
                    <div>
                      {profileTarget.attendance.length === 0 ? (
                        <div className="py-12 px-4 text-center bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                          No attendance records on file
                        </div>
                      ) : (
                        <div className="border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] overflow-hidden bg-[#ffffff] dark:bg-[#141415]">
                          <div className="max-h-[260px] overflow-y-auto">
                            <table className="w-full text-left text-[13px] leading-[20px]">
                              <thead className="sticky top-0 bg-[#fafafa] dark:bg-[#19191b] border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                                <tr>
                                  <th className="py-3 px-4 font-medium">Event</th>
                                  <th className="py-3 px-4 font-medium">Date</th>
                                  <th className="py-3 px-4 font-medium text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#171717]/[0.06] dark:divide-[#ededed]/[0.06]">
                                {profileTarget.attendance.map((att, idx) => {
                                  const attended = att.attend === "YES";
                                  return (
                                    <tr
                                      key={idx}
                                      className="hover:bg-[#fafafa] dark:hover:bg-[#19191b] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                      <td className="py-3 px-4 font-medium text-[#171717] dark:text-[#ededed]">
                                        {att.events?.name || "Society session"}
                                      </td>
                                      <td className="py-3 px-4 adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] whitespace-nowrap">
                                        {formatDate(att.events?.date)}
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <span className="inline-flex items-center gap-2 text-[12px] leading-[16px] text-[#525252] dark:text-[#a1a1a6]">
                                          <span
                                            aria-hidden="true"
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              attended
                                                ? "bg-[#16a34a] dark:bg-[#4cc38a]"
                                                : "bg-[#dc2626] dark:bg-[#e5484d]"
                                            }`}
                                          />
                                          {attended ? "Attended" : "Absent"}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Committee (OC) Tab */}
                  {activeTab === "oc" && (
                    <div>
                      {profileTarget.oc.length === 0 ? (
                        <div className="py-12 px-4 text-center bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                          No committee appointments logged
                        </div>
                      ) : (
                        <div className="border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] overflow-hidden bg-[#ffffff] dark:bg-[#141415]">
                          <div className="max-h-[260px] overflow-y-auto">
                            <table className="w-full text-left text-[13px] leading-[20px]">
                              <thead className="sticky top-0 bg-[#fafafa] dark:bg-[#19191b] border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                                <tr>
                                  <th className="py-3 px-4 font-medium">Event and team</th>
                                  <th className="py-3 px-4 font-medium">Role</th>
                                  <th className="py-3 px-4 font-medium text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#171717]/[0.06] dark:divide-[#ededed]/[0.06]">
                                {profileTarget.oc.map((o, idx) => {
                                  const statusDot =
                                    o.apply_status === "Accept"
                                      ? "bg-[#16a34a] dark:bg-[#4cc38a]"
                                      : o.apply_status === "Reject"
                                      ? "bg-[#dc2626] dark:bg-[#e5484d]"
                                      : o.apply_status === "Interview Scheduled"
                                      ? "bg-[#2557c7] dark:bg-[#5b8def]"
                                      : "bg-[#b45309] dark:bg-[#d9a036]";
                                  const statusLabel =
                                    o.apply_status === "Accept"
                                      ? "Accepted"
                                      : o.apply_status === "Reject"
                                      ? "Rejected"
                                      : o.apply_status === "Interview Scheduled"
                                      ? "Interview"
                                      : "Pending";

                                  return (
                                    <tr
                                      key={idx}
                                      className="hover:bg-[#fafafa] dark:hover:bg-[#19191b] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                      <td className="py-3 px-4">
                                        <span className="font-medium text-[#171717] dark:text-[#ededed] block">
                                          {o.events?.name || "Society event"}
                                        </span>
                                        <span className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                                          {o.functions?.function_name || "General committee"}
                                        </span>
                                      </td>
                                      <td className="py-3 px-4">
                                        <div className="flex flex-wrap gap-2">
                                          {o.oc_position ? (
                                            o.oc_position.split(",").map((pos, pIdx) => (
                                              <span
                                                key={pIdx}
                                                className="text-[12px] leading-[16px] px-2 py-0.5 rounded-[6px] bg-[#f4f4f5] dark:bg-[#232325] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#525252] dark:text-[#a1a1a6]"
                                              >
                                                {pos.trim()}
                                              </span>
                                            ))
                                          ) : (
                                            <span className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                                              Committee member
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <span className="inline-flex items-center gap-2 text-[12px] leading-[16px] text-[#525252] dark:text-[#a1a1a6]">
                                          <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                                          {statusLabel}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. Letters Tab */}
                  {activeTab === "letters" && (
                    <div>
                      {profileTarget.letters.length === 0 ? (
                        <div className="py-12 px-4 text-center bg-[#fafafa] dark:bg-[#19191b] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] text-[13px] leading-[20px] text-[#6e6e73] dark:text-[#85858b]">
                          No letter requests submitted
                        </div>
                      ) : (
                        <div className="border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] rounded-[12px] overflow-hidden bg-[#ffffff] dark:bg-[#141415]">
                          <div className="max-h-[260px] overflow-y-auto">
                            <table className="w-full text-left text-[13px] leading-[20px]">
                              <thead className="sticky top-0 bg-[#fafafa] dark:bg-[#19191b] border-b border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b]">
                                <tr>
                                  <th className="py-3 px-4 font-medium">Document</th>
                                  <th className="py-3 px-4 font-medium">Submitted</th>
                                  <th className="py-3 px-4 font-medium text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#171717]/[0.06] dark:divide-[#ededed]/[0.06]">
                                {profileTarget.letters.map((l) => {
                                  const isIssued = l.status === "done" || l.status === "completed";
                                  const statusDot = isIssued
                                    ? "bg-[#16a34a] dark:bg-[#4cc38a]"
                                    : l.status === "inprogress"
                                    ? "bg-[#2557c7] dark:bg-[#5b8def]"
                                    : l.status === "rejected"
                                    ? "bg-[#dc2626] dark:bg-[#e5484d]"
                                    : "bg-[#b45309] dark:bg-[#d9a036]";
                                  const statusLabel = isIssued
                                    ? "Issued"
                                    : l.status === "inprogress"
                                    ? "In progress"
                                    : l.status === "rejected"
                                    ? "Rejected"
                                    : "Pending";

                                  return (
                                    <tr
                                      key={l.id}
                                      className="hover:bg-[#fafafa] dark:hover:bg-[#19191b] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                      <td className="py-3 px-4">
                                        <div className="font-medium text-[#171717] dark:text-[#ededed]">
                                          Appreciation letter
                                        </div>
                                        {l.name_on_letter && (
                                          <div className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] mt-0.5">
                                            Name on letter: {l.name_on_letter}
                                          </div>
                                        )}
                                        {l.selected_events &&
                                          Array.isArray(l.selected_events) &&
                                          l.selected_events.length > 0 && (
                                            <div className="flex flex-wrap gap-2 mt-2">
                                              {l.selected_events.map((ev, eIdx) => (
                                                <span
                                                  key={eIdx}
                                                  className="text-[12px] leading-[16px] px-2 py-0.5 rounded-[6px] bg-[#f4f4f5] dark:bg-[#232325] border border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] text-[#525252] dark:text-[#a1a1a6]"
                                                >
                                                  {ev}
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        {l.additional_details && (
                                          <p className="text-[12px] leading-[18px] text-[#6e6e73] dark:text-[#85858b] mt-2 line-clamp-2">
                                            {l.additional_details}
                                          </p>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 adss-mono text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] whitespace-nowrap align-top">
                                        {formatDate(l.created_at)}
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                                        <span className="inline-flex items-center gap-2 text-[12px] leading-[16px] text-[#525252] dark:text-[#a1a1a6]">
                                          <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                                          {statusLabel}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-[#171717]/[0.08] dark:border-[#ededed]/[0.08] bg-[#fafafa] dark:bg-[#19191b] flex items-center justify-between gap-4">
          <div className="text-[12px] leading-[16px] text-[#6e6e73] dark:text-[#85858b] hidden sm:flex items-center gap-2">
            <span>Press</span>
            <kbd className="adss-mono text-[11px] leading-[16px] px-1.5 py-0.5 rounded-[4px] bg-[#ffffff] dark:bg-[#232325] border border-[#171717]/[0.12] dark:border-[#ededed]/[0.12] text-[#525252] dark:text-[#a1a1a6]">
              Esc
            </kbd>
            <span>to close</span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {profileTarget && (
              <button
                type="button"
                onClick={copyDossierSummary}
                className={`h-9 px-4 rounded-[8px] bg-[#ffffff] dark:bg-[#232325] hover:bg-[#f4f4f5] dark:hover:bg-[#2c2c30] border border-[#171717]/[0.10] dark:border-[#ededed]/[0.10] text-[#171717] dark:text-[#ededed] text-[13px] leading-[20px] font-medium transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] inline-flex items-center gap-2 ${focusRing}`}
              >
                {copiedSummary ? (
                  <>
                    <Check
                      className="w-4 h-4 text-[#16a34a] dark:text-[#4cc38a]"
                      strokeWidth={1.5}
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="w-4 h-4 text-[#6e6e73] dark:text-[#85858b]"
                      strokeWidth={1.5}
                    />
                    <span>Copy summary</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className={`h-9 px-4 rounded-[8px] bg-[#171717] dark:bg-[#ededed] hover:bg-[#2c2c30] dark:hover:bg-[#ffffff] text-[#ffffff] dark:text-[#141415] text-[13px] leading-[20px] font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] inline-flex items-center ${focusRing}`}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
