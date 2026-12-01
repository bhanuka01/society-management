import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "../supabaseClient";
import Pagination, { PAGE_SIZE } from "../components/Pagination";
import {
  ALLOWED_CATEGORIES,
  ALL_CATEGORY_IDS,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_TOTAL_STORAGE_BYTES,
  validateDocumentFile,
  validateStorageQuota,
  formatBytes,
  formatGb,
  getFileTypeCategory,
  uploadDocument,
  getDocumentSignedUrl,
  downloadDocumentFile,
  deleteDocument,
  updateDocumentMetadata,
  checkR2Config,
  normalizeDocAccessMap,
  getMemberCategoriesFromMap
} from "../lib/documentService";
import { getMemberDocCategories } from "../App";
import { useCycle } from "../context/CycleContext";
import CycleSelector from "../components/CycleSelector";
import {
  Folder,
  FolderOpen,
  FileArchive,
  FileText,
  FileSpreadsheet,
  FileCheck,
  FileCode,
  Image as ImageIcon,
  File,
  UploadCloud,
  Search,
  Plus,
  Download,
  ExternalLink,
  Eye,
  Trash2,
  Edit3,
  Copy,
  Check,
  Calendar,
  User,
  Users,
  ShieldAlert,
  Lock,
  Globe,
  X,
  AlertCircle,
  CheckCircle2,
  LayoutGrid,
  List as ListIcon,
  RefreshCw,
  Loader2,
  Info,
  ChevronDown,
  ChevronUp
} from "lucide-react";

const CATEGORY_ICONS = {
  Events: Calendar,
  Budgets: FileSpreadsheet,
  Permissions: FileCheck,
  Guidance: FileText
};

function getCategoryDotColor(category, isDark = true) {
  const darkMap = {
    Events: "bg-[#5b8def]",
    Budgets: "bg-[#4cc38a]",
    Permissions: "bg-[#d9a036]",
    Guidance: "bg-[#a1a1a6]"
  };
  const lightMap = {
    Events: "bg-[#2557c7]",
    Budgets: "bg-[#16a34a]",
    Permissions: "bg-[#b45309]",
    Guidance: "bg-[#525252]"
  };
  const map = isDark ? darkMap : lightMap;
  return map[category] || map.Guidance;
}

const FILE_TYPE_CONFIG = {
  PDF: { icon: FileText, label: "PDF" },
  Word: { icon: FileCode, label: "Word" },
  Image: { icon: ImageIcon, label: "Image" },
  Archive: { icon: FileArchive, label: "Archive" },
  Other: { icon: File, label: "File" }
};

function getDocTypeInfo(doc) {
  if (!doc) {
    return { type: "Other", config: FILE_TYPE_CONFIG.Other };
  }
  let type = "Other";
  if (doc.file_type === "Archive" || (doc.file_type && FILE_TYPE_CONFIG[doc.file_type] && doc.file_type !== "Other")) {
    type = doc.file_type;
  } else {
    const ext = (doc.file_name || "").split(".").pop()?.toLowerCase();
    if (ext === "zip" || ext === "7z") {
      type = "Archive";
    } else {
      type = doc.file_type || "Other";
    }
  }
  const config = FILE_TYPE_CONFIG[type] || FILE_TYPE_CONFIG.Other;
  return { type, config };
}

function formatCatalogDate(dateString) {
  if (!dateString) return "—";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

const INITIAL_FORM = {
  name: "",
  category: "Events",
  visibility: "public_to_members",
  eventId: "",
  stId: "",
  description: ""
};

export default function Documents({
  isAdmin = false,
  role = "member",
  session,
  onNavigate,
  docAccessMembers: propDocAccessMembers,
  setDocAccessMembers: propSetDocAccessMembers,
  theme
}) {
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (theme) return theme;
    if (typeof document !== "undefined") {
      return document.documentElement.getAttribute("data-theme") || 
             (document.documentElement.classList.contains("dark") ? "dark" : "light");
    }
    return "dark";
  });

  useEffect(() => {
    if (theme) setCurrentTheme(theme);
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
  const isOfficer = isAdmin; // Only admin or editor can upload, edit, and delete
  const { selectedCycle, selectedCycleId, setSelectedCycleId } = useCycle();

  // Data states
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [eventsList, setEventsList] = useState([]);
  const [membersList, setMembersList] = useState([]);
  const [allMembersList, setAllMembersList] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);

  // Document Member Access Control (Admin-selected members with granular categories)
  const [docAccessMap, setDocAccessMap] = useState(() => normalizeDocAccessMap(propDocAccessMembers));
  const [accessSettingsLoaded, setAccessSettingsLoaded] = useState(
    Boolean(propDocAccessMembers && Object.keys(normalizeDocAccessMap(propDocAccessMembers)).length > 0)
  );
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessSearch, setAccessSearch] = useState("");
  const [tempAccessMap, setTempAccessMap] = useState({});
  const [savingAccess, setSavingAccess] = useState(false);

  // Category counts and storage sizes
  const [categoryCounts, setCategoryCounts] = useState({
    All: 0,
    Events: 0,
    Budgets: 0,
    Permissions: 0,
    Guidance: 0
  });
  const [totalStorageBytes, setTotalStorageBytes] = useState(0);
  const [categorySizes, setCategorySizes] = useState({
    All: 0,
    Events: 0,
    Budgets: 0,
    Permissions: 0,
    Guidance: 0
  });
  const [typeSizes, setTypeSizes] = useState({
    PDF: 0,
    Word: 0,
    Image: 0,
    Archive: 0,
    Other: 0
  });
  const [showStorageBreakdown, setShowStorageBreakdown] = useState(false);

  // Filters & views
  const [selectedFolder, setSelectedFolder] = useState("All");
  const [search, setSearch] = useState("");
  const [fileTypeFilter, setFileTypeFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "list"
  const [sortBy, setSortBy] = useState("newest"); // "newest", "oldest", "name", "size"

  // Modals & form state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const [activeDoc, setActiveDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadBytes, setUploadBytes] = useState({ loaded: 0, total: 0 });
  const [uploadStage, setUploadStage] = useState("");
  const [uploadBatchInfo, setUploadBatchInfo] = useState({ currentIndex: 0, totalFiles: 0, currentFileName: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [downloadingIds, setDownloadingIds] = useState(() => new Set());
  const [downloadedIds, setDownloadedIds] = useState(() => new Set());
  const [downloadToast, setDownloadToast] = useState(null);
  const activeDownloadIdsRef = useRef(new Set());
  const downloadToastTimerRef = useRef(null);
  const downloadedResetTimersRef = useRef(new Map());
  const [r2ConfigStatus, setR2ConfigStatus] = useState(null);

  useEffect(() => {
    return () => {
      if (downloadToastTimerRef.current) clearTimeout(downloadToastTimerRef.current);
      downloadedResetTimersRef.current.forEach((timer) => clearTimeout(timer));
      downloadedResetTimersRef.current.clear();
    };
  }, []);

  // Check R2 status on mount
  useEffect(() => {
    checkR2Config().then(status => {
      setR2ConfigStatus(status);
    }).catch(() => {});
  }, []);

  // Fetch linked events and members for dropdowns and access modal
  useEffect(() => {
    async function loadRelations() {
      try {
        let evQuery = supabase.from("events").select("event_id, name, date").order("date", { ascending: false }).limit(100);
        if (selectedCycle) {
          if (selectedCycle.startDate) evQuery = evQuery.gte("date", selectedCycle.startDate);
          if (selectedCycle.endDate) evQuery = evQuery.lte("date", selectedCycle.endDate);
        }

        const [eventRes, memberRes, allMemRes, profRes] = await Promise.all([
          evQuery,
          supabase.from("members").select("st_id, name").order("name").limit(100),
          supabase.from("members").select("st_id, name, level, email").order("name"),
          supabase.from("profiles").select("id, email, full_name, preferred_name, st_id, role")
        ]);
        if (eventRes.data) setEventsList(eventRes.data);
        if (memberRes.data) setMembersList(memberRes.data);

        // Merge members roster and profiles so all members and registered users can be granted access
        const memberMap = new Map();
        (allMemRes.data || []).forEach(m => {
          const key = (m.st_id || m.email || "").trim().toUpperCase();
          if (key) {
            memberMap.set(key, {
              st_id: m.st_id || "",
              name: m.name || "",
              level: m.level || "",
              email: m.email || "",
              idKey: m.st_id || m.email || ""
            });
          }
        });
        (profRes.data || []).forEach(p => {
          const key = (p.st_id || p.email || "").trim().toUpperCase();
          if (key) {
            const existing = memberMap.get(key) || {};
            memberMap.set(key, {
              st_id: p.st_id || existing.st_id || "",
              name: existing.name || p.preferred_name || p.full_name || p.email,
              level: existing.level || "",
              email: p.email || existing.email || "",
              role: p.role || "member",
              idKey: p.st_id || existing.st_id || p.email || ""
            });
          }
        });
        setAllMembersList(Array.from(memberMap.values()).sort((a, b) => (a.name || "").localeCompare(b.name || "")));
      } catch (err) {
        console.warn("Could not load relation dropdowns:", err);
      }
    }
    loadRelations();
  }, [selectedCycle]);

  // Load document access member permissions from system_settings
  useEffect(() => {
    async function loadAccessSettings() {
      try {
        const { data } = await supabase
          .from("system_settings")
          .select("value")
          .eq("key", "document_access_members")
          .maybeSingle();

        if (data?.value) {
          try {
            const parsed = JSON.parse(data.value);
            const normalized = normalizeDocAccessMap(parsed);
            setDocAccessMap(normalized);
            if (propSetDocAccessMembers) propSetDocAccessMembers(normalized);
          } catch (_) {}
        }
      } catch (err) {
        console.warn("Could not load document access settings:", err);
      } finally {
        setAccessSettingsLoaded(true);
      }
    }

    if (!propDocAccessMembers || Object.keys(normalizeDocAccessMap(propDocAccessMembers)).length === 0) {
      loadAccessSettings();
    } else {
      const normalized = normalizeDocAccessMap(propDocAccessMembers);
      setDocAccessMap(normalized);
      setAccessSettingsLoaded(true);
    }
  }, [propDocAccessMembers]);

  // Determine permitted categories for current user
  const userPermittedCategories = useMemo(() => {
    if (isOfficer) return ALL_CATEGORY_IDS;
    const cats = getMemberDocCategories(session?.stId, session?.email, docAccessMap);
    if (cats.length > 0) return cats;
    return getMemberCategoriesFromMap(docAccessMap, session);
  }, [isOfficer, session?.stId, session?.email, session, docAccessMap]);

  const isAuthorized = isOfficer || userPermittedCategories.length > 0;

  // Auto-reset folder if selected folder is not permitted for this member
  useEffect(() => {
    if (!isOfficer && selectedFolder !== "All" && !userPermittedCategories.includes(selectedFolder)) {
      setSelectedFolder("All");
    }
  }, [isOfficer, userPermittedCategories, selectedFolder]);

  // Load documents and category counts
  const loadReqRef = useRef(0);
  const loadDocuments = async (pageToLoad = page) => {
    // Guard against stale responses (e.g. first load before access settings arrive) overwriting newer results
    const reqId = ++loadReqRef.current;
    setLoading(true);
    try {
      const myStId = (session?.stId || "").trim().toUpperCase();

      if (!isOfficer && userPermittedCategories.length === 0 && !myStId) {
        setDocuments([]);
        setTotalCount(0);
        setCategoryCounts({ All: 0, Events: 0, Budgets: 0, Permissions: 0, Guidance: 0 });
        setCategorySizes({ All: 0, Events: 0, Budgets: 0, Permissions: 0, Guidance: 0 });
        setTypeSizes({ PDF: 0, Word: 0, Image: 0, Archive: 0, Other: 0 });
        setTotalStorageBytes(0);
        setLoading(false);
        return;
      }

      // 1. Fetch category counts and storage sizes
      let countsQuery = supabase.from("documents").select("category, visibility, file_size, file_type, created_at, st_id");
      if (!isOfficer) {
        if (myStId && userPermittedCategories.length > 0) {
          countsQuery = countsQuery.or(`category.in.(${userPermittedCategories.join(",")}),st_id.eq.${myStId}`);
        } else if (userPermittedCategories.length > 0) {
          countsQuery = countsQuery.in("category", userPermittedCategories);
        } else if (myStId) {
          countsQuery = countsQuery.eq("st_id", myStId);
        }
      }
      const countsRes = await countsQuery;
      if (reqId !== loadReqRef.current) return;
      if (countsRes.error) {
        console.error("Error loading document counts:", countsRes.error);
      }
      if (countsRes.data) {
        const counts = { All: 0, Events: 0, Budgets: 0, Permissions: 0, Guidance: 0 };
        const sizes = { All: 0, Events: 0, Budgets: 0, Permissions: 0, Guidance: 0 };
        const tSizes = { PDF: 0, Word: 0, Image: 0, Archive: 0, Other: 0 };
        let totalBytes = 0;

        countsRes.data.forEach(d => {
          const sz = Number(d.file_size) || 0;
          totalBytes += sz;

          const isAssignedToMe = Boolean(myStId && d.st_id && d.st_id.trim().toUpperCase() === myStId);

          // If not officer and doc is officers_only, skip in count unless directly assigned to this member
          if (!isOfficer && d.visibility === "officers_only" && !isAssignedToMe) return;
          if (!isOfficer && !userPermittedCategories.includes(d.category) && !isAssignedToMe) return;

          // If a cycle is selected, only tally folder counts and type sizes for documents within the cycle (unless directly assigned)
          if (selectedCycle && !isAssignedToMe) {
            if (selectedCycle.startDate && d.created_at < `${selectedCycle.startDate}T00:00:00.000Z`) return;
            if (selectedCycle.endDate && d.created_at > `${selectedCycle.endDate}T23:59:59.999Z`) return;
          }

          counts.All += 1;
          sizes.All += sz;

          if (counts[d.category] !== undefined) {
            counts[d.category] += 1;
            sizes[d.category] = (sizes[d.category] || 0) + sz;
          }

          const ft = d.file_type || "Other";
          if (tSizes[ft] !== undefined) {
            tSizes[ft] += sz;
          } else {
            tSizes.Other = (tSizes.Other || 0) + sz;
          }
        });

        setCategoryCounts(counts);
        setCategorySizes(sizes);
        setTypeSizes(tSizes);
        setTotalStorageBytes(totalBytes);
      }

      // 2. Query documents with filters
      // Note: We intentionally query documents table directly without PostgREST foreign key embedding
      // to prevent "Could not embed because more than one relationship was found" errors.
      const from = pageToLoad * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from("documents")
        .select("*", { count: "exact" });

      // Non-officers query categories they are permitted to view OR files linked to their student ID
      if (!isOfficer) {
        if (myStId && userPermittedCategories.length > 0) {
          query = query.or(`category.in.(${userPermittedCategories.join(",")}),st_id.eq.${myStId}`);
        } else if (userPermittedCategories.length > 0) {
          query = query.in("category", userPermittedCategories);
        } else if (myStId) {
          query = query.eq("st_id", myStId);
        }
      }

      // Active Academic Cycle date filter
      // Note: Documents directly assigned to this member are always shown regardless of cycle date
      if (selectedCycle) {
        if (selectedCycle.startDate) query = query.gte("created_at", `${selectedCycle.startDate}T00:00:00.000Z`);
        if (selectedCycle.endDate) query = query.lte("created_at", `${selectedCycle.endDate}T23:59:59.999Z`);
      }

      // Category / Folder filter
      if (selectedFolder !== "All") {
        query = query.eq("category", selectedFolder);
      }

      // Search filter
      const q = search.trim();
      if (q) {
        query = query.or(`name.ilike.%${q}%,file_name.ilike.%${q}%,description.ilike.%${q}%,uploader_name.ilike.%${q}%`);
      }

      // File type filter
      if (fileTypeFilter !== "ALL") {
        if (fileTypeFilter === "Archive") {
          query = query.or("file_type.eq.Archive,file_name.ilike.%.zip,file_name.ilike.%.7z");
        } else {
          query = query.eq("file_type", fileTypeFilter);
        }
      }

      // Date filter
      if (dateFilter === "7d") {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        query = query.gte("created_at", d.toISOString());
      } else if (dateFilter === "30d") {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        query = query.gte("created_at", d.toISOString());
      } else if (dateFilter === "year") {
        const startOfYear = new Date(new Date().getFullYear(), 0, 1).toISOString();
        query = query.gte("created_at", startOfYear);
      }

      // Sorting
      if (sortBy === "newest") {
        query = query.order("created_at", { ascending: false });
      } else if (sortBy === "oldest") {
        query = query.order("created_at", { ascending: true });
      } else if (sortBy === "name") {
        query = query.order("name", { ascending: true });
      } else if (sortBy === "size") {
        query = query.order("file_size", { ascending: false });
      }

      query = query.range(from, to);

      const { data, count, error } = await query;
      if (reqId !== loadReqRef.current) return;

      if (error) {
        console.error("Error loading documents:", error);
        setFeedbackMsg({ type: "error", text: `Failed to load documents: ${error.message}` });
      } else {
        const rawDocs = data || [];
        if (rawDocs.length > 0) {
          // Resolve linked events and members safely using batch query
          const eventIds = [...new Set(rawDocs.map(d => d.event_id).filter(Boolean))];
          const stIds = [...new Set(rawDocs.map(d => d.st_id).filter(Boolean))];

          const [eventsRes, membersRes] = await Promise.all([
            eventIds.length > 0
              ? supabase.from("events").select("event_id, name, date").in("event_id", eventIds)
              : { data: [] },
            stIds.length > 0
              ? supabase.from("members").select("st_id, name").in("st_id", stIds)
              : { data: [] }
          ]);

          const evMap = {};
          (eventsRes.data || []).forEach(e => { evMap[e.event_id] = e; });
          const memMap = {};
          (membersRes.data || []).forEach(m => { memMap[m.st_id] = m; });

          const enriched = rawDocs.map(d => ({
            ...d,
            event: d.event_id ? evMap[d.event_id] || null : null,
            member: d.st_id ? memMap[d.st_id] || null : null
          }));

          setDocuments(enriched);
        } else {
          setDocuments([]);
        }
        setTotalCount(count || 0);
      }
    } catch (err) {
      console.error("Load documents error:", err);
      setFeedbackMsg({ type: "error", text: "Network or database connection error." });
    } finally {
      if (reqId === loadReqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
  }, [selectedCycle]);

  useEffect(() => {
    loadDocuments(page);
  }, [page, selectedFolder, fileTypeFilter, dateFilter, sortBy, isOfficer, userPermittedCategories, selectedCycle]);

  // Handle Search submit / reset
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    loadDocuments(0);
  };

  const formatTitleFromFilename = (fileName = "") =>
    fileName.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ").trim();

  const totalSelectedBytes = selectedFiles.reduce((sum, item) => sum + (item.file?.size || 0), 0);

  const addFilesToSelection = (incomingFileList) => {
    const incoming = Array.from(incomingFileList || []);
    if (incoming.length === 0) return;

    const errors = [];
    const nextItems = [...selectedFiles];

    for (const file of incoming) {
      const alreadyExists = nextItems.some(
        (item) =>
          item.file.name === file.name &&
          item.file.size === file.size &&
          item.file.lastModified === file.lastModified
      );
      if (alreadyExists) continue;

      // Validate type and single-file size limit (50 MB)
      const validation = validateDocumentFile(file);
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error}`);
        continue;
      }

      nextItems.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        title: formatTitleFromFilename(file.name) || file.name
      });
    }

    // Validate combined size against 9 GB total repository quota
    const nextTotalSize = nextItems.reduce((sum, item) => sum + item.file.size, 0);
    const quota = validateStorageQuota(totalStorageBytes, nextTotalSize);
    if (!quota.valid) {
      errors.push(quota.error);
    }

    setFileError(errors.length > 0 ? errors.join(" ") : null);
    setSelectedFiles(nextItems);

    // Auto-fill single Document Title input when 1 file is selected
    if (nextItems.length === 1 && !form.name) {
      setForm((prev) => ({ ...prev, name: nextItems[0].title }));
    }
  };

  // Handle file selection in Upload Modal
  const handleFileChange = (e) => {
    addFilesToSelection(e.target.files);
    e.target.value = "";
  };

  const handleDropFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    if (isStorageFull || isSubmitting) return;
    addFilesToSelection(e.dataTransfer?.files);
  };

  const handleDragOverFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isStorageFull && !isSubmitting) {
      setIsDraggingFiles(true);
    }
  };

  const handleDragLeaveFiles = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDraggingFiles(false);
    }
  };

  const handleRemoveSelectedFile = (itemId) => {
    const remaining = selectedFiles.filter((item) => item.id !== itemId);
    setSelectedFiles(remaining);

    const remainingBytes = remaining.reduce((sum, item) => sum + item.file.size, 0);
    const quota = validateStorageQuota(totalStorageBytes, remainingBytes);
    setFileError(quota.valid ? null : quota.error);

    if (remaining.length === 1) {
      setForm((prev) => ({ ...prev, name: remaining[0].title }));
    } else if (remaining.length === 0) {
      setForm((prev) => ({ ...prev, name: "" }));
    }
  };

  const handleSelectedFileTitleChange = (itemId, newTitle) => {
    setSelectedFiles((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, title: newTitle } : item))
    );
  };

  // Upload handler (supports single and multiple files)
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      setFileError("Please select at least one file to upload.");
      return;
    }

    // Double check 9 GB repository quota for all selected files combined
    const quota = validateStorageQuota(totalStorageBytes, totalSelectedBytes);
    if (!quota.valid) {
      setFileError(quota.error);
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setUploadBytes({ loaded: 0, total: selectedFiles[0].file.size });
    setUploadStage("Preparing upload...");
    setUploadBatchInfo({
      currentIndex: 1,
      totalFiles: selectedFiles.length,
      currentFileName: selectedFiles[0].file.name
    });
    setFeedbackMsg(null);

    let uploadedCount = 0;
    let uploadedBytesSoFar = 0;
    const remainingFiles = [...selectedFiles];

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const item = selectedFiles[i];
        const docTitle =
          selectedFiles.length === 1
            ? (form.name || item.file.name).trim()
            : (item.title || item.file.name).trim();

        setUploadBatchInfo({
          currentIndex: i + 1,
          totalFiles: selectedFiles.length,
          currentFileName: item.file.name
        });
        setUploadProgress(0);
        setUploadBytes({ loaded: 0, total: item.file.size });
        setUploadStage(
          selectedFiles.length > 1
            ? `Uploading file ${i + 1} of ${selectedFiles.length}...`
            : "Preparing upload..."
        );

        await uploadDocument({
          file: item.file,
          name: docTitle,
          category: form.category,
          description: form.description,
          visibility: form.visibility,
          eventId: form.eventId || null,
          stId: form.stId || null,
          session,
          currentTotalBytes: totalStorageBytes + uploadedBytesSoFar,
          onProgress: ({ stage, percent, loaded, total }) => {
            if (stage) setUploadStage(stage);
            if (percent !== undefined) setUploadProgress(percent);
            if (loaded !== undefined && total !== undefined) {
              setUploadBytes({ loaded, total });
            }
          }
        });

        uploadedCount += 1;
        uploadedBytesSoFar += item.file.size;
        remainingFiles.shift();
      }

      setUploadProgress(100);
      setUploadStage("Upload complete");
      setFeedbackMsg({
        type: "success",
        text:
          selectedFiles.length === 1
            ? `Uploaded "${form.name || selectedFiles[0].file.name}"`
            : `Uploaded ${uploadedCount} documents`
      });
      setUploadModalOpen(false);
      setForm(INITIAL_FORM);
      setSelectedFiles([]);
      setPage(0);
      loadDocuments(0);
    } catch (err) {
      console.error("Upload error:", err);
      if (uploadedCount > 0) {
        setSelectedFiles(remainingFiles);
        loadDocuments(0);
      }
      setFeedbackMsg({
        type: "error",
        text:
          uploadedCount > 0
            ? `Uploaded ${uploadedCount} of ${selectedFiles.length} files, then failed: ${err.message || "Failed to upload document."}`
            : err.message || "Failed to upload document."
      });
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
      setUploadBytes({ loaded: 0, total: 0 });
      setUploadStage("");
      setUploadBatchInfo({ currentIndex: 0, totalFiles: 0, currentFileName: "" });
    }
  };

  // Open / Preview document handler
  const handlePreviewDocument = async (doc) => {
    setActiveDoc(doc);
    setPreviewLoading(true);
    setPreviewModalOpen(true);
    setPreviewUrl(null);

    try {
      const { downloadUrl } = await getDocumentSignedUrl(doc.id, doc.r2_key);
      setPreviewUrl(downloadUrl);
    } catch (err) {
      console.error("Preview URL error:", err);
      setFeedbackMsg({ type: "error", text: err.message || "Unable to retrieve document preview." });
    } finally {
      setPreviewLoading(false);
    }
  };

  const showDownloadToast = (nextToast, autoHideMs = 0) => {
    if (downloadToastTimerRef.current) {
      clearTimeout(downloadToastTimerRef.current);
      downloadToastTimerRef.current = null;
    }
    setDownloadToast(nextToast);
    if (autoHideMs > 0) {
      downloadToastTimerRef.current = setTimeout(() => {
        setDownloadToast(null);
        downloadToastTimerRef.current = null;
      }, autoHideMs);
    }
  };

  // Download document handler with duplicate-click guard and immediate feedback
  const handleDownloadDocument = async (doc) => {
    if (!doc?.id) return;
    if (activeDownloadIdsRef.current.has(doc.id)) {
      return;
    }

    activeDownloadIdsRef.current.add(doc.id);
    setDownloadingIds((prev) => {
      const next = new Set(prev);
      next.add(doc.id);
      return next;
    });

    showDownloadToast({
      type: "loading",
      text: `Preparing download for "${doc.name}"...`
    });

    let started = false;
    try {
      await downloadDocumentFile(doc);
      started = true;

      setDownloadedIds((prev) => {
        const next = new Set(prev);
        next.add(doc.id);
        return next;
      });

      showDownloadToast(
        {
          type: "success",
          text: `Download started for "${doc.name}". Check your browser downloads.`
        },
        3500
      );

      if (downloadedResetTimersRef.current.has(doc.id)) {
        clearTimeout(downloadedResetTimersRef.current.get(doc.id));
      }
      const timer = setTimeout(() => {
        activeDownloadIdsRef.current.delete(doc.id);
        setDownloadedIds((prev) => {
          const next = new Set(prev);
          next.delete(doc.id);
          return next;
        });
        downloadedResetTimersRef.current.delete(doc.id);
      }, 2500);
      downloadedResetTimersRef.current.set(doc.id, timer);
    } catch (err) {
      console.error("Download error:", err);
      const errText = err.message || "Failed to download document.";
      setFeedbackMsg({ type: "error", text: errText });
      showDownloadToast({ type: "error", text: errText }, 5000);
    } finally {
      setDownloadingIds((prev) => {
        const next = new Set(prev);
        next.delete(doc.id);
        return next;
      });
      if (!started) {
        activeDownloadIdsRef.current.delete(doc.id);
      }
    }
  };

  const renderDownloadButton = (doc, { variant = "icon", label = "Download", title = "Download file" } = {}) => {
    if (!doc) return null;
    const isDownloading = downloadingIds.has(doc.id);
    const isStarted = downloadedIds.has(doc.id);
    const isBusy = isDownloading || isStarted;

    if (variant === "icon") {
      return (
        <button
          onClick={() => handleDownloadDocument(doc)}
          disabled={isBusy}
          className={`h-8 w-8 rounded-[8px] border flex items-center justify-center transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 ${
            isDark ? "focus-visible:ring-[#5b8def]" : "focus-visible:ring-[#2557c7]"
          } disabled:cursor-not-allowed ${
            isDownloading
              ? isDark
                ? "bg-[#5b8def]/[0.12] text-[#5b8def] border-[#5b8def]/[0.35]"
                : "bg-[#2557c7]/10 text-[#2557c7] border-[#2557c7]/30"
              : isStarted
              ? isDark
                ? "bg-[#4cc38a]/[0.12] text-[#4cc38a] border-[#4cc38a]/[0.35]"
                : "bg-[#16a34a]/10 text-[#16a34a] border-[#16a34a]/30"
              : isDark
              ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
              : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
          }`}
          title={isDownloading ? "Preparing download" : isStarted ? "Download started" : title}
          aria-label={isDownloading ? `Preparing download for ${doc.name}` : isStarted ? `Download started for ${doc.name}` : `Download ${doc.name}`}
        >
          {isDownloading ? (
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
          ) : isStarted ? (
            <Check className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Download className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      );
    }

    return (
      <button
        onClick={() => handleDownloadDocument(doc)}
        disabled={isBusy}
        className={`h-9 ${variant === "cta" ? "px-4 inline-flex" : "px-4 flex"} rounded-[8px] text-[13px] font-medium items-center gap-2 transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 ${
          isDark ? "focus-visible:ring-[#5b8def]" : "focus-visible:ring-[#2557c7]"
        } disabled:cursor-not-allowed ${
          isStarted
            ? isDark
              ? "bg-[#4cc38a] text-[#141415]"
              : "bg-[#16a34a] text-[#ffffff]"
            : isDark
            ? "bg-[#ededed] hover:bg-[#ffffff] disabled:opacity-70 text-[#141415]"
            : "bg-[#171717] hover:bg-[#2b2b2b] disabled:opacity-70 text-[#ffffff]"
        }`}
      >
        {isDownloading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
            Preparing
          </>
        ) : isStarted ? (
          <>
            <Check className="w-4 h-4" strokeWidth={1.5} />
            Download started
          </>
        ) : (
          <>
            <Download className="w-4 h-4" strokeWidth={1.5} />
            {label}
          </>
        )}
      </button>
    );
  };

  // Copy signed link handler
  const handleCopyLink = async (doc) => {
    try {
      const { downloadUrl } = await getDocumentSignedUrl(doc.id, doc.r2_key);
      await navigator.clipboard.writeText(downloadUrl);
      setCopiedId(doc.id);
      setTimeout(() => setCopiedId(null), 2500);
      setFeedbackMsg({
        type: "success",
        text: "Temporary 1-hour link copied to clipboard"
      });
    } catch (err) {
      console.error("Copy link error:", err);
      setFeedbackMsg({ type: "error", text: "Failed to generate link" });
    }
  };

  // Edit metadata handler
  const handleEditClick = (doc) => {
    setActiveDoc(doc);
    setForm({
      name: doc.name,
      category: doc.category,
      visibility: doc.visibility,
      eventId: doc.event_id || "",
      stId: doc.st_id || "",
      description: doc.description || ""
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!activeDoc) return;

    setIsSubmitting(true);
    try {
      await updateDocumentMetadata(activeDoc.id, {
        name: form.name,
        category: form.category,
        visibility: form.visibility,
        event_id: form.eventId,
        st_id: form.stId,
        description: form.description
      });

      setFeedbackMsg({ type: "success", text: "Document details updated successfully." });
      setEditModalOpen(false);
      setActiveDoc(null);
      loadDocuments(page);
    } catch (err) {
      setFeedbackMsg({ type: "error", text: err.message || "Failed to update document." });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete document handler
  const handleDeleteClick = (doc) => {
    setActiveDoc(doc);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!activeDoc) return;
    setIsSubmitting(true);

    try {
      await deleteDocument(activeDoc.id, activeDoc.r2_key);
      setFeedbackMsg({ type: "success", text: `Document "${activeDoc.name}" deleted from R2 and database.` });
      setDeleteModalOpen(false);
      setActiveDoc(null);
      loadDocuments(page);
    } catch (err) {
      setFeedbackMsg({ type: "error", text: err.message || "Failed to delete document." });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Member Access Management Handlers (Granular per-category permissions)
  const toggleMemberCategory = (member, catId) => {
    const memberKey = (member?.st_id || member?.email || member?.idKey || "").trim();
    if (!memberKey) return;

    setTempAccessMap(prev => {
      const copy = { ...prev };
      const stId = (member.st_id || "").trim().toUpperCase();
      const email = (member.email || "").trim().toLowerCase();
      let matchedKey = memberKey;
      let existingCats = [];

      for (const [k, cats] of Object.entries(copy)) {
        const kTrim = k.trim();
        if (
          (stId && kTrim.toUpperCase() === stId) ||
          (email && kTrim.toLowerCase() === email) ||
          (kTrim.toUpperCase() === memberKey.toUpperCase())
        ) {
          matchedKey = k;
          existingCats = Array.isArray(cats) ? [...cats] : [];
          break;
        }
      }

      let updatedCats;
      if (existingCats.includes(catId)) {
        updatedCats = existingCats.filter(c => c !== catId);
      } else {
        updatedCats = [...existingCats, catId];
      }

      if (updatedCats.length === 0) {
        delete copy[matchedKey];
      } else {
        copy[matchedKey] = updatedCats;
      }
      return copy;
    });
  };

  const toggleMemberAllCategories = (member) => {
    const memberKey = (member?.st_id || member?.email || member?.idKey || "").trim();
    if (!memberKey) return;

    setTempAccessMap(prev => {
      const copy = { ...prev };
      const stId = (member.st_id || "").trim().toUpperCase();
      const email = (member.email || "").trim().toLowerCase();
      let matchedKey = memberKey;
      let existingCats = [];

      for (const [k, cats] of Object.entries(copy)) {
        const kTrim = k.trim();
        if (
          (stId && kTrim.toUpperCase() === stId) ||
          (email && kTrim.toLowerCase() === email) ||
          (kTrim.toUpperCase() === memberKey.toUpperCase())
        ) {
          matchedKey = k;
          existingCats = Array.isArray(cats) ? [...cats] : [];
          break;
        }
      }

      if (existingCats.length > 0) {
        delete copy[matchedKey];
      } else {
        copy[matchedKey] = [...ALL_CATEGORY_IDS];
      }
      return copy;
    });
  };

  const setFilteredMembersCategories = (categories) => {
    setTempAccessMap(prev => {
      const copy = { ...prev };
      filteredAccessMembers.forEach(m => {
        const memberKey = (m.st_id || m.email || m.idKey || "").trim();
        if (!memberKey) return;
        const stId = (m.st_id || "").trim().toUpperCase();
        const email = (m.email || "").trim().toLowerCase();
        let matchedKey = memberKey;
        for (const k of Object.keys(copy)) {
          const kTrim = k.trim();
          if ((stId && kTrim.toUpperCase() === stId) || (email && kTrim.toLowerCase() === email)) {
            matchedKey = k;
            break;
          }
        }
        if (!categories || categories.length === 0) {
          delete copy[matchedKey];
        } else {
          copy[matchedKey] = [...categories];
        }
      });
      return copy;
    });
  };

  const filteredAccessMembers = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    if (!q) return allMembersList;
    return allMembersList.filter(
      m => (m.name || "").toLowerCase().includes(q) || (m.st_id || "").toLowerCase().includes(q) || (m.email || "").toLowerCase().includes(q)
    );
  }, [allMembersList, accessSearch]);

  const handleClearAll = () => {
    setTempAccessMap({});
  };

  const saveMemberAccess = async () => {
    setSavingAccess(true);
    try {
      const { error } = await supabase
        .from("system_settings")
        .upsert({
          key: "document_access_members",
          value: JSON.stringify(tempAccessMap)
        }, { onConflict: "key" });

      if (error) throw error;

      setDocAccessMap(tempAccessMap);
      if (propSetDocAccessMembers) propSetDocAccessMembers(tempAccessMap);
      const authorizedCount = Object.keys(tempAccessMap).length;
      setFeedbackMsg({
        type: "success",
        text: `Updated document access: ${authorizedCount} member(s) configured.`
      });
      setAccessModalOpen(false);
    } catch (err) {
      setFeedbackMsg({ type: "error", text: "Failed to save member access: " + err.message });
    } finally {
      setSavingAccess(false);
    }
  };

  // Shared palette classes (Graphite + Cobalt)
  const uiFont = "font-['IBM_Plex_Sans',ui-sans-serif,system-ui,sans-serif]";
  const monoFont = "font-['IBM_Plex_Mono',ui-monospace,monospace] tabular-nums";
  const focusRing = isDark
    ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b8def]"
    : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557c7]";
  const btnMotion = "transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]";
  const secondaryBtn = isDark
    ? `bg-[#19191b] border-[#ededed]/[0.08] hover:bg-[#232325] hover:border-[#ededed]/[0.14] text-[#ededed]`
    : `bg-[#ffffff] border-[#171717]/10 hover:bg-[#f4f4f5] hover:border-[#171717]/[0.16] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]`;
  const primaryBtn = isDark
    ? `bg-[#ededed] hover:bg-[#ffffff] text-[#141415]`
    : `bg-[#171717] hover:bg-[#2b2b2b] text-[#ffffff]`;

  // If user is a member but NOT in the admin-selected list:
  if (accessSettingsLoaded && !isAuthorized) {
    return (
      <div className={`min-h-screen ${isDark ? "bg-[#141415] text-[#ededed]" : "bg-[#fafafa] text-[#171717]"} px-6 py-8 md:px-8 ${uiFont} flex items-center justify-center`}>
        <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.06)]"} border rounded-[16px] p-6 max-w-md w-full`}>
          <div className="flex items-center gap-3 mb-4">
            <Lock className={`w-5 h-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} flex-shrink-0`} strokeWidth={1.5} />
            <h2 className={`text-[18px] font-medium leading-[1.2] ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
              Document access restricted
            </h2>
          </div>
          <p className={`text-[14px] leading-[1.55] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-5`}>
            The Document Repository is currently limited to selected members and officers. Your account {session?.stId ? `(${session.stId})` : ""} has not been granted access yet.
          </p>
          <div className={`p-4 ${isDark ? "bg-[#232325] border-[#ededed]/[0.08] text-[#a1a1a6]" : "bg-[#f4f4f5] border-[#171717]/[0.08] text-[#525252]"} border rounded-[8px] text-[12px] leading-[18px] ${monoFont} mb-6 space-y-1`}>
            <div>Account: {session?.name || session?.email}</div>
            <div>Role: {role}</div>
            <div>Status: Not authorized</div>
          </div>
          {onNavigate && (
            <button
              onClick={() => onNavigate(role === "member" ? "attendance" : "dashboard")}
              className={`w-full h-9 rounded-[8px] text-[13px] font-medium ${primaryBtn} ${btnMotion} ${focusRing}`}
            >
              Back to portal
            </button>
          )}
        </div>
      </div>
    );
  }

  const storagePercent = Math.min(100, (totalStorageBytes / MAX_TOTAL_STORAGE_BYTES) * 100);
  const remainingStorageBytes = Math.max(0, MAX_TOTAL_STORAGE_BYTES - totalStorageBytes);
  const isStorageCritical = storagePercent >= 90 && storagePercent < 100;
  const isStorageFull = totalStorageBytes >= MAX_TOTAL_STORAGE_BYTES;

  return (
    <div className={`doc-repo min-h-screen ${isDark ? "bg-[#141415] text-[#ededed]" : "bg-[#fafafa] text-[#171717]"} ${uiFont}`}>
      <div className="max-w-[1440px] mx-auto px-6 py-5 md:px-8 md:py-6">
      {/* ── Page Header ────────────────────────────────────────────────────────── */}
      <header className={`flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]"}`}>
        <div className="min-w-0">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h1 className={`text-[24px] font-medium leading-[1.2] tracking-[-0.015em] ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
              Document Repository
            </h1>
            <span className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
              {totalCount} {totalCount === 1 ? "file" : "files"}
            </span>
          </div>
          <p className={`text-[13px] leading-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mt-1`}>
            Society flyers, budget reports, permission letters, and guidance manuals
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
          <button
            onClick={() => loadDocuments(page)}
            className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${btnMotion} ${focusRing}`}
            title="Refresh repository"
          >
            <RefreshCw className={`w-4 h-4 ${isDark ? "text-[#85858b]" : "text-[#737373]"} ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
            <span>Refresh</span>
          </button>

          {isOfficer && (
            <>
              <button
                onClick={() => {
                  setTempAccessMap({ ...docAccessMap });
                  setAccessSearch("");
                  setAccessModalOpen(true);
                }}
                className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${btnMotion} ${focusRing}`}
                title="Manage member access to document categories"
              >
                <Users className={`w-4 h-4 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                <span>Member access</span>
                <span className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                  {Object.keys(docAccessMap).length}
                </span>
              </button>

              <button
                disabled={isStorageFull}
                onClick={() => {
                  if (isStorageFull) return;
                  setForm(INITIAL_FORM);
                  setSelectedFiles([]);
                  setIsDraggingFiles(false);
                  setFileError(null);
                  setUploadModalOpen(true);
                }}
                className={`h-9 px-4 rounded-[8px] font-medium flex items-center gap-2 text-[13px] ${btnMotion} ${focusRing} ${
                  isStorageFull
                    ? isDark ? "bg-[#232325] text-[#85858b] cursor-not-allowed" : "bg-[#f4f4f5] text-[#737373] cursor-not-allowed"
                    : primaryBtn
                }`}
                title={isStorageFull ? "Storage limit reached (9.0 GB)" : "Upload document"}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>{isStorageFull ? "Storage full" : "Upload document"}</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* ── Feedback Message Banner ────────────────────────────────────────────── */}
      {feedbackMsg && (
        <div
          className={`mb-4 px-4 py-3 rounded-[10px] flex items-center justify-between gap-3 text-[13px] border ${
            feedbackMsg.type === "error"
              ? isDark ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]" : "bg-[#dc2626]/[0.08] border-[#dc2626]/20 text-[#dc2626]"
              : feedbackMsg.type === "success"
              ? isDark ? "bg-[#4cc38a]/10 border-[#4cc38a]/25 text-[#4cc38a]" : "bg-[#16a34a]/[0.08] border-[#16a34a]/20 text-[#16a34a]"
              : isDark ? "bg-[#5b8def]/10 border-[#5b8def]/25 text-[#5b8def]" : "bg-[#2557c7]/[0.08] border-[#2557c7]/20 text-[#2557c7]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMsg.type === "error" ? (
              <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            ) : feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            ) : (
              <Info className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMsg(null)}
            className={`p-1 rounded-[6px] text-current opacity-75 hover:opacity-100 transition-opacity ${focusRing}`}
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* ── Storage Limit Full Warning ────────────────────────────────────────── */}
      {isStorageFull && (
        <div className={`mb-4 px-4 py-3 rounded-[10px] border text-[13px] flex items-center gap-3 ${
          isDark ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]" : "bg-[#dc2626]/[0.08] border-[#dc2626]/20 text-[#dc2626]"
        }`}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
          <div>
            <span className="font-medium">Storage limit reached (9.0 GB): </span>
            <span>Uploads are paused until existing files are removed.</span>
          </div>
        </div>
      )}

      {/* ── Storage Near Capacity Warning ─────────────────────────────────────── */}
      {!isStorageFull && isStorageCritical && (
        <div className={`mb-4 px-4 py-3 rounded-[10px] border text-[13px] flex items-center gap-3 ${
          isDark ? "bg-[#d9a036]/10 border-[#d9a036]/25 text-[#d9a036]" : "bg-[#b45309]/[0.08] border-[#b45309]/20 text-[#b45309]"
        }`}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
          <div>
            <span className="font-medium">Storage space low: </span>
            <span className={monoFont}>{storagePercent.toFixed(1)}%</span> used ({formatBytes(remainingStorageBytes, 1)} remaining of 9.0 GB)
          </div>
        </div>
      )}

      {/* ── Storage Configuration Alert (if not yet configured) ───────────────── */}
      {r2ConfigStatus && !r2ConfigStatus.configured && (
        <div className={`mb-4 px-4 py-3 rounded-[10px] border text-[13px] flex items-center gap-3 ${
          isDark ? "bg-[#d9a036]/10 border-[#d9a036]/25 text-[#d9a036]" : "bg-[#b45309]/[0.08] border-[#b45309]/20 text-[#b45309]"
        }`}>
          <ShieldAlert className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
          <div>
            <span className="font-medium">Storage setup required: </span>
            <span>Configure storage credentials in Supabase Secrets to enable uploads.</span>
          </div>
        </div>
      )}

      {/* ── Moment 1: Storage Capacity Strip ──────────────────────────────────── */}
      <section className={`${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"} border rounded-[12px] px-4 py-3 mb-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className={`text-[13px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
              Storage allocation
            </h2>
            <span className={`text-[12px] ${monoFont} ${
              isStorageFull
                ? isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                : isStorageCritical
                ? isDark ? "text-[#d9a036]" : "text-[#b45309]"
                : isDark ? "text-[#ededed]" : "text-[#171717]"
            }`}>
              {formatBytes(totalStorageBytes, 1)} <span className={isDark ? "text-[#85858b]" : "text-[#737373]"}>/ 9.0 GB</span>
            </span>
            <span className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
              {storagePercent.toFixed(1)}% used · {formatBytes(remainingStorageBytes, 1)} free
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowStorageBreakdown(!showStorageBreakdown)}
            className={`h-8 px-3 rounded-[8px] border text-[12px] font-medium flex items-center gap-1.5 ${secondaryBtn} ${btnMotion} ${focusRing}`}
          >
            <span>{showStorageBreakdown ? "Hide breakdown" : "Breakdown"}</span>
            {showStorageBreakdown ? (
              <ChevronUp className={`w-4 h-4 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
            ) : (
              <ChevronDown className={`w-4 h-4 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Segmented Storage Allocation Bar */}
        <div className="space-y-2">
          <div className={`w-full h-1.5 ${isDark ? "bg-[#232325]" : "bg-[#f4f4f5]"} rounded-full overflow-hidden flex gap-[2px]`}>
            {totalStorageBytes > 0 &&
              ALLOWED_CATEGORIES.map(cat => {
                const catBytes = categorySizes[cat.id] || 0;
                if (!catBytes) return null;
                const widthPct = (catBytes / MAX_TOTAL_STORAGE_BYTES) * 100;
                return (
                  <div
                    key={cat.id}
                    style={{ width: `${Math.max(widthPct, 0.8)}%` }}
                    className={`h-full ${getCategoryDotColor(cat.id, isDark)} first:rounded-l-full last:rounded-r-full`}
                    title={`${cat.label}: ${formatBytes(catBytes, 1)}`}
                  />
                );
              })}
          </div>

          {/* Signature Category Dot Legend */}
          <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {ALLOWED_CATEGORIES.map(cat => {
                const catBytes = categorySizes[cat.id] || 0;
                return (
                  <div key={cat.id} className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${getCategoryDotColor(cat.id, isDark)}`} />
                    <span className={`${uiFont} ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>{cat.label}</span>
                    <span>{formatBytes(catBytes, 1)}</span>
                  </div>
                );
              })}
            </div>
            <span>Max 50 MB per file</span>
          </div>
        </div>

        {/* Expandable Breakdown Drawer */}
        {showStorageBreakdown && (
          <div className={`mt-3 pt-3 border-t ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]"} space-y-3`}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {ALLOWED_CATEGORIES.map(cat => {
                const catBytes = categorySizes[cat.id] || 0;
                const catCount = categoryCounts[cat.id] || 0;
                const pctOfUsed = totalStorageBytes > 0 ? ((catBytes / totalStorageBytes) * 100).toFixed(1) : "0.0";
                return (
                  <div key={cat.id} className={`${isDark ? "bg-[#232325] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"} border rounded-[8px] p-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <span className={`w-1.5 h-1.5 rounded-full ${getCategoryDotColor(cat.id, isDark)}`} />
                        <span className={isDark ? "text-[#ededed]" : "text-[#171717]"}>{cat.label}</span>
                      </span>
                      <span className={`text-[12px] ${monoFont} ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                        {formatBytes(catBytes, 1)}
                      </span>
                    </div>
                    <div className={`flex items-center justify-between text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-1.5`}>
                      <span>{catCount} {catCount === 1 ? "file" : "files"}</span>
                      <span>{pctOfUsed}%</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
              <span className={uiFont}>By format</span>
              {["PDF", "Word", "Image", "Archive"].map(ft => (
                <div key={ft} className="flex items-center gap-1.5">
                  <span className={isDark ? "text-[#a1a1a6]" : "text-[#525252]"}>{ft}</span>
                  <span>{formatBytes(typeSizes[ft] || 0, 1)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── Category / Folder Selector (Compact) ───────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
        <button
          onClick={() => {
            setSelectedFolder("All");
            setPage(0);
          }}
          className={`text-left px-4 py-3 rounded-[10px] border ${btnMotion} ${focusRing} ${
            selectedFolder === "All"
              ? isDark
                ? "bg-[#232325] border-[#5b8def]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : "bg-[#ffffff] border-[#2557c7]/50 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
              : isDark
              ? "bg-[#19191b] border-[#ededed]/[0.08] hover:border-[#ededed]/[0.14] hover:bg-[#232325]/60"
              : "bg-[#ffffff] border-[#171717]/[0.08] hover:border-[#171717]/[0.16] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpen
                className={`w-4 h-4 flex-shrink-0 ${
                  selectedFolder === "All"
                    ? isDark ? "text-[#5b8def]" : "text-[#2557c7]"
                    : isDark ? "text-[#85858b]" : "text-[#737373]"
                }`}
                strokeWidth={1.5}
              />
              <span className={`text-[13px] font-medium truncate ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                All documents
              </span>
            </div>
            <span className={`text-[12px] ${monoFont} flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
              {categoryCounts.All}
            </span>
          </div>
          <div className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-1 pl-6`}>
            {formatBytes(categorySizes.All || 0, 1)}
          </div>
        </button>

        {ALLOWED_CATEGORIES
          .filter(cat => isOfficer || userPermittedCategories.includes(cat.id))
          .map(cat => {
            const IconComponent = CATEGORY_ICONS[cat.id] || Folder;
            const isSelected = selectedFolder === cat.id;
            const count = categoryCounts[cat.id] || 0;
            const catSize = categorySizes[cat.id] || 0;

            return (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedFolder(cat.id);
                  setPage(0);
                }}
                title={cat.description}
                className={`text-left px-4 py-3 rounded-[10px] border ${btnMotion} ${focusRing} ${
                  isSelected
                    ? isDark
                      ? "bg-[#232325] border-[#5b8def]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "bg-[#ffffff] border-[#2557c7]/50 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    : isDark
                    ? "bg-[#19191b] border-[#ededed]/[0.08] hover:border-[#ededed]/[0.14] hover:bg-[#232325]/60"
                    : "bg-[#ffffff] border-[#171717]/[0.08] hover:border-[#171717]/[0.16] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <IconComponent
                      className={`w-4 h-4 flex-shrink-0 ${
                        isSelected
                          ? isDark ? "text-[#5b8def]" : "text-[#2557c7]"
                          : isDark ? "text-[#85858b]" : "text-[#737373]"
                      }`}
                      strokeWidth={1.5}
                    />
                    <span className={`text-[13px] font-medium truncate ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                      {cat.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className={`w-1.5 h-1.5 rounded-full ${getCategoryDotColor(cat.id, isDark)}`} />
                    <span className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                      {count}
                    </span>
                  </div>
                </div>
                <div className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-1 pl-6`}>
                  {formatBytes(catSize, 1)}
                </div>
              </button>
            );
          })}
      </div>

      {/* ── Search, Filters, and Display Controls (Single Compact Row) ────────── */}
      <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"} border rounded-[12px] p-2 mb-4 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2`}>
        {/* Search input */}
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-52 xl:w-56 flex-shrink-0">
          <Search
            className={`w-4 h-4 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents"
            className={`doc-repo-search w-full h-9 text-[13px] rounded-[8px] border transition-colors duration-150 focus:outline-none ${
              isDark
                ? "bg-[#232325] border-[#ededed]/[0.08] text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def]"
                : "bg-[#f4f4f5] border-[#171717]/[0.08] text-[#171717] placeholder-[#737373] focus:bg-[#ffffff] focus:border-[#2557c7]"
            }`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(0);
                loadDocuments(0);
              }}
              aria-label="Clear search"
              className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[4px] ${isDark ? "text-[#85858b] hover:text-[#ededed]" : "text-[#737373] hover:text-[#171717]"} ${focusRing}`}
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </form>

        {/* Filter controls */}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <CycleSelector variant="toolbar" theme={currentTheme} />

          {/* File Type Segmented Filter (nested radius: 10px - 4px = 6px) */}
          <div className={`flex items-center rounded-[10px] p-1 border ${isDark ? "bg-[#141415] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"}`}>
            {["ALL", "PDF", "Word", "Image", "Archive"].map((type) => (
              <button
                key={type}
                onClick={() => {
                  setFileTypeFilter(type);
                  setPage(0);
                }}
                className={`h-7 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 ${focusRing} ${
                  fileTypeFilter === type
                    ? isDark
                      ? "bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    : isDark
                    ? "text-[#85858b] hover:text-[#ededed]"
                    : "text-[#737373] hover:text-[#171717]"
                }`}
              >
                {type === "ALL" ? "All types" : type}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <select
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by date"
            className={`h-9 px-3 text-[13px] rounded-[8px] border transition-colors duration-150 focus:outline-none ${
              isDark
                ? "bg-[#232325] border-[#ededed]/[0.08] text-[#a1a1a6] hover:text-[#ededed] focus:border-[#5b8def]"
                : "bg-[#ffffff] border-[#171717]/10 text-[#525252] hover:text-[#171717] focus:border-[#2557c7]"
            }`}
          >
            <option value="ALL">All time</option>
            <option value="7d">Past 7 days</option>
            <option value="30d">Past 30 days</option>
            <option value="year">This year</option>
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(0);
            }}
            aria-label="Sort documents"
            className={`h-9 px-3 text-[13px] rounded-[8px] border transition-colors duration-150 focus:outline-none ${
              isDark
                ? "bg-[#232325] border-[#ededed]/[0.08] text-[#a1a1a6] hover:text-[#ededed] focus:border-[#5b8def]"
                : "bg-[#ffffff] border-[#171717]/10 text-[#525252] hover:text-[#171717] focus:border-[#2557c7]"
            }`}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Title (A–Z)</option>
            <option value="size">Largest first</option>
          </select>

          {/* View Mode Toggle */}
          <div className={`flex items-center rounded-[10px] p-1 border ${isDark ? "bg-[#141415] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"}`}>
            <button
              onClick={() => setViewMode("grid")}
              className={`h-7 w-7 rounded-[6px] flex items-center justify-center transition-colors duration-150 ${focusRing} ${
                viewMode === "grid"
                  ? isDark
                    ? "bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                  : isDark
                  ? "text-[#85858b] hover:text-[#ededed]"
                  : "text-[#737373] hover:text-[#171717]"
              }`}
              title="Grid view"
              aria-label="Grid view"
            >
              <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`h-7 w-7 rounded-[6px] flex items-center justify-center transition-colors duration-150 ${focusRing} ${
                viewMode === "list"
                  ? isDark
                    ? "bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "bg-[#ffffff] text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                  : isDark
                  ? "text-[#85858b] hover:text-[#ededed]"
                  : "text-[#737373] hover:text-[#171717]"
              }`}
              title="Table view"
              aria-label="Table view"
            >
              <ListIcon className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Document List / Grid ──────────────────────────────────────────────── */}
      {loading ? (
        <div className="py-24 text-center">
          <Loader2
            className={`w-5 h-5 animate-spin mx-auto mb-3 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
            strokeWidth={1.5}
          />
          <p className={`text-[13px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
            Loading documents
          </p>
        </div>
      ) : documents.length === 0 ? (
        <div className={`py-16 px-6 text-center border rounded-[12px] mb-6 ${isDark ? "border-[#ededed]/[0.08] bg-[#19191b]" : "border-[#171717]/[0.08] bg-[#ffffff] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"}`}>
          <FolderOpen className={`w-5 h-5 ${isDark ? "text-[#85858b]" : "text-[#737373]"} mx-auto mb-3`} strokeWidth={1.5} />
          <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"} mb-1`}>
            No documents found
          </h3>
          <p className={`text-[13px] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} max-w-md mx-auto mb-5`}>
            {search || selectedFolder !== "All" || fileTypeFilter !== "ALL" || dateFilter !== "ALL"
              ? "No files matched your active filters. Try clearing your search or switching categories."
              : selectedCycle
              ? `No documents uploaded for the ${selectedCycle.name} cycle yet.`
              : "No documents uploaded to this category yet."}
          </p>
          {!isOfficer && (
            <p className={`text-[12px] ${monoFont} mb-5 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
              ID {session?.stId || "—"} · Categories: {userPermittedCategories.join(", ") || "none"} · Cycle: {selectedCycle?.name || "All"}
            </p>
          )}
          <div className="flex items-center justify-center gap-3 flex-wrap">
            {selectedCycle && (
              <button
                type="button"
                onClick={() => setSelectedCycleId("all")}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium border inline-flex items-center gap-2 ${secondaryBtn} ${btnMotion} ${focusRing}`}
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                View all academic cycles
              </button>
            )}
            {isOfficer && (
              <button
                onClick={() => {
                  setForm(prev => ({ ...prev, category: selectedFolder === "All" ? "Events" : selectedFolder }));
                  setSelectedFiles([]);
                  setIsDraggingFiles(false);
                  setFileError(null);
                  setUploadModalOpen(true);
                }}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 ${primaryBtn} ${btnMotion} ${focusRing}`}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                Upload document
              </button>
            )}
          </div>
        </div>
      ) : viewMode === "grid" ? (
        /* ── Moment 2a: GRID VIEW ───────────────────────────────────────────── */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
          {documents.map((doc) => {
            const { type: displayType, config: typeConfig } = getDocTypeInfo(doc);
            const TypeIcon = typeConfig.icon;

            return (
              <article
                key={doc.id}
                className={`${
                  isDark
                    ? "bg-[#19191b] border-[#ededed]/[0.08] hover:border-[#ededed]/[0.16]"
                    : "bg-[#ffffff] border-[#171717]/[0.08] hover:border-[#171717]/[0.16] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                } border rounded-[12px] p-4 flex flex-col justify-between transition-colors duration-150 group`}
              >
                <div>
                  {/* Card Top: Type icon + Category dot + Visibility */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2 min-w-0">
                      <TypeIcon className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`} strokeWidth={1.5} />
                      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${getCategoryDotColor(doc.category, isDark)}`} />
                      <span className={`text-[12px] truncate ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
                        {doc.category}
                      </span>
                    </div>

                    {doc.visibility === "officers_only" ? (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[12px] flex-shrink-0 ${isDark ? "text-[#d9a036]" : "text-[#b45309]"}`}
                        title="Visible to society officers only"
                      >
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Officers
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[12px] flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
                        title="Visible to authorized society members"
                      >
                        <Globe className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Members
                      </span>
                    )}
                  </div>

                  {/* Document Title */}
                  <h3
                    className={`text-[14px] font-medium leading-5 ${
                      isDark ? "text-[#ededed] group-hover:text-[#5b8def]" : "text-[#171717] group-hover:text-[#2557c7]"
                    } line-clamp-1 transition-colors duration-150 mb-1`}
                    title={doc.name}
                  >
                    {doc.name}
                  </h3>

                  {/* Original filename */}
                  <p className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} truncate mb-3`} title={doc.file_name}>
                    {doc.file_name}
                  </p>

                  {/* Description if present */}
                  {doc.description && (
                    <p className={`text-[13px] leading-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} line-clamp-2 mb-3`}>
                      {doc.description}
                    </p>
                  )}

                  {/* Linked Event / Member */}
                  {(doc.event || doc.member) && (
                    <div className="space-y-1.5 mb-4">
                      {doc.event && (
                        <div className={`flex items-center gap-2 text-[12px] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} truncate`}>
                          <Calendar className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                          <span className="truncate">{doc.event.name}</span>
                        </div>
                      )}
                      {doc.member && (
                        <div className={`flex items-center gap-2 text-[12px] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} truncate`}>
                          <User className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                          <span className="truncate">{doc.member.name}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Bottom: Signature Catalog Metadata & Actions */}
                <div className={`pt-4 border-t ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]"}`}>
                  <div className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mb-3 truncate`}>
                    {displayType} · {formatBytes(doc.file_size, 1)} · {formatCatalogDate(doc.created_at)}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handlePreviewDocument(doc)}
                        className={`h-8 px-3 rounded-[8px] border text-[12px] font-medium flex items-center gap-1.5 ${
                          isDark
                            ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#ededed] border-[#ededed]/[0.08]"
                            : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#171717] border-[#171717]/10"
                        } ${btnMotion} ${focusRing}`}
                        title="Preview document"
                      >
                        <Eye className={`w-4 h-4 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`} strokeWidth={1.5} />
                        View
                      </button>

                      {renderDownloadButton(doc, { variant: "icon", title: "Download file" })}

                      <button
                        onClick={() => handleCopyLink(doc)}
                        className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                          isDark
                            ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
                            : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
                        } ${btnMotion} ${focusRing}`}
                        title="Copy temporary 1-hour link"
                        aria-label="Copy link"
                      >
                        {copiedId === doc.id ? (
                          <Check className={`w-4 h-4 ${isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}`} strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>

                    {isOfficer && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleEditClick(doc)}
                          className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                            isDark
                              ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
                              : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
                          } ${btnMotion} ${focusRing}`}
                          title="Edit details"
                          aria-label="Edit details"
                        >
                          <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          onClick={() => handleDeleteClick(doc)}
                          className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                            isDark
                              ? "bg-[#232325] hover:bg-[#e5484d]/15 text-[#a1a1a6] hover:text-[#e5484d] border-[#ededed]/[0.08]"
                              : "bg-[#ffffff] hover:bg-[#dc2626]/10 text-[#525252] hover:text-[#dc2626] border-[#171717]/10"
                          } ${btnMotion} ${focusRing}`}
                          title="Delete file"
                          aria-label="Delete file"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* ── Moment 2b: TABLE LEDGER VIEW ───────────────────────────────────── */
        <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"} border rounded-[12px] overflow-x-auto mb-6`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={`border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]/60 text-[#85858b]" : "border-[#171717]/[0.08] bg-[#fafafa] text-[#737373]"} text-[12px] font-medium`}>
                <th className="py-3 px-4 font-medium">Document</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Format &amp; size</th>
                <th className="py-3 px-4 font-medium">Linked records</th>
                <th className="py-3 px-4 font-medium">Access</th>
                <th className="py-3 px-4 font-medium">Uploaded</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? "divide-[#ededed]/[0.08]" : "divide-[#171717]/[0.08]"}`}>
              {documents.map((doc) => {
                const { type: displayType, config: typeConfig } = getDocTypeInfo(doc);
                const TypeIcon = typeConfig.icon;

                return (
                  <tr
                    key={doc.id}
                    className={`${
                      isDark
                        ? "hover:bg-[#232325]/60 focus-within:bg-[#232325]/60"
                        : "hover:bg-[#f4f4f5]/70 focus-within:bg-[#f4f4f5]/70"
                    } transition-colors duration-150`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <TypeIcon className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`} strokeWidth={1.5} />
                        <div className="min-w-0">
                          <div className={`text-[14px] font-medium leading-5 ${isDark ? "text-[#ededed]" : "text-[#171717]"} truncate max-w-xs`} title={doc.name}>
                            {doc.name}
                          </div>
                          <div className={`text-[12px] leading-4 ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} truncate max-w-xs`} title={doc.file_name}>
                            {doc.file_name}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-2 text-[13px] ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${getCategoryDotColor(doc.category, isDark)}`} />
                        {doc.category}
                      </span>
                    </td>

                    <td className={`py-3 px-4 text-[12px] ${monoFont}`}>
                      <div className={isDark ? "text-[#ededed]" : "text-[#171717]"}>{displayType}</div>
                      <div className={isDark ? "text-[#85858b]" : "text-[#737373]"}>{formatBytes(doc.file_size, 1)}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-1">
                        {doc.event && (
                          <span className={`text-[12px] flex items-center gap-1.5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
                            <Calendar className={`w-3.5 h-3.5 flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                            <span className="truncate max-w-[180px]">{doc.event.name}</span>
                          </span>
                        )}
                        {doc.member && (
                          <span className={`text-[12px] flex items-center gap-1.5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
                            <User className={`w-3.5 h-3.5 flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                            <span className="truncate max-w-[180px]">{doc.member.name}</span>
                          </span>
                        )}
                        {!doc.event && !doc.member && (
                          <span className={`text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>—</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {doc.visibility === "officers_only" ? (
                        <span className={`inline-flex items-center gap-1.5 text-[12px] ${isDark ? "text-[#d9a036]" : "text-[#b45309]"}`}>
                          <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
                          Officers
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1.5 text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                          <Globe className="w-3.5 h-3.5" strokeWidth={1.5} />
                          Members
                        </span>
                      )}
                    </td>

                    <td className={`py-3 px-4 text-[12px] ${monoFont}`}>
                      <div className={isDark ? "text-[#a1a1a6]" : "text-[#525252]"}>{formatCatalogDate(doc.created_at)}</div>
                      <div className={`${uiFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} truncate max-w-[120px]`}>{doc.uploader_name || "Officer"}</div>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handlePreviewDocument(doc)}
                          className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                            isDark
                              ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
                              : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
                          } ${btnMotion} ${focusRing}`}
                          title="Preview"
                          aria-label="Preview"
                        >
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        {renderDownloadButton(doc, { variant: "icon", title: "Download" })}
                        <button
                          onClick={() => handleCopyLink(doc)}
                          className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                            isDark
                              ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
                              : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
                          } ${btnMotion} ${focusRing}`}
                          title="Copy link"
                          aria-label="Copy link"
                        >
                          {copiedId === doc.id ? (
                            <Check className={`w-4 h-4 ${isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}`} strokeWidth={1.5} />
                          ) : (
                            <Copy className="w-4 h-4" strokeWidth={1.5} />
                          )}
                        </button>
                        {isOfficer && (
                          <>
                            <button
                              onClick={() => handleEditClick(doc)}
                              className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                                isDark
                                  ? "bg-[#232325] hover:bg-[#2b2b2e] text-[#a1a1a6] hover:text-[#ededed] border-[#ededed]/[0.08]"
                                  : "bg-[#ffffff] hover:bg-[#f4f4f5] text-[#525252] hover:text-[#171717] border-[#171717]/10"
                              } ${btnMotion} ${focusRing}`}
                              title="Edit"
                              aria-label="Edit"
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                            <button
                              onClick={() => handleDeleteClick(doc)}
                              className={`h-8 w-8 rounded-[8px] border flex items-center justify-center ${
                                isDark
                                  ? "bg-[#232325] hover:bg-[#e5484d]/15 text-[#a1a1a6] hover:text-[#e5484d] border-[#ededed]/[0.08]"
                                  : "bg-[#ffffff] hover:bg-[#dc2626]/10 text-[#525252] hover:text-[#dc2626] border-[#171717]/10"
                              } ${btnMotion} ${focusRing}`}
                              title="Delete"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Pagination ───────────────────────────────────────────────────────── */}
      <Pagination
        page={page}
        total={totalCount}
        loading={loading}
        onPageChange={setPage}
      />

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 1: Upload Document (Officers Only)
         ══════════════════════════════════════════════════════════════════════════ */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px] overflow-hidden">
          <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/10 shadow-[0_16px_48px_rgba(0,0,0,0.45)]" : "bg-[#ffffff] border-[#171717]/10 shadow-[0_16px_48px_rgba(0,0,0,0.12)]"} border rounded-[16px] w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden`}>
            {/* Modal Header */}
            <div className={`px-6 py-4 border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-between flex-shrink-0`}>
              <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                Upload document
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setUploadModalOpen(false)}
                aria-label="Close modal"
                className={`h-8 w-8 rounded-[8px] flex items-center justify-center transition-colors duration-150 ${isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-[#232325]" : "text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5]"} ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleUploadSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Form Body */}
              <div className="p-6 space-y-5 overflow-y-auto flex-1 overscroll-contain">
                {/* Storage Quota Summary */}
                <div className={`${isDark ? "bg-[#232325] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"} border rounded-[10px] p-4`}>
                  <div className="flex items-center justify-between text-[13px] mb-2">
                    <span className={`font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                      Storage quota
                    </span>
                    <span className={`${monoFont} text-[12px] ${
                      isStorageFull
                        ? isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                        : isStorageCritical
                        ? isDark ? "text-[#d9a036]" : "text-[#b45309]"
                        : isDark ? "text-[#ededed]" : "text-[#171717]"
                    }`}>
                      {formatBytes(totalStorageBytes, 1)} / 9.0 GB
                    </span>
                  </div>

                  <div className={`w-full h-2 ${isDark ? "bg-[#141415]" : "bg-[#e5e5e6]"} rounded-full overflow-hidden flex`}>
                    <div
                      className={`h-full ${
                        totalStorageBytes >= MAX_TOTAL_STORAGE_BYTES
                          ? isDark ? "bg-[#e5484d]" : "bg-[#dc2626]"
                          : (totalStorageBytes / MAX_TOTAL_STORAGE_BYTES) > 0.85
                          ? isDark ? "bg-[#d9a036]" : "bg-[#b45309]"
                          : isDark ? "bg-[#5b8def]" : "bg-[#2557c7]"
                      }`}
                      style={{ width: `${Math.min(100, (totalStorageBytes / MAX_TOTAL_STORAGE_BYTES) * 100)}%` }}
                    />
                    {selectedFiles.length > 0 && !fileError && totalStorageBytes + totalSelectedBytes <= MAX_TOTAL_STORAGE_BYTES && (
                      <div
                        className={`h-full ${isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]"}`}
                        style={{
                          width: `${Math.min(
                            100 - (totalStorageBytes / MAX_TOTAL_STORAGE_BYTES) * 100,
                            (totalSelectedBytes / MAX_TOTAL_STORAGE_BYTES) * 100
                          )}%`
                        }}
                      />
                    )}
                  </div>

                  <div className={`flex items-center justify-between text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-2`}>
                    <span>{formatBytes(remainingStorageBytes, 1)} available</span>
                    {selectedFiles.length > 0 ? (
                      totalStorageBytes + totalSelectedBytes > MAX_TOTAL_STORAGE_BYTES ? (
                        <span className={`${isDark ? "text-[#e5484d]" : "text-[#dc2626]"} flex items-center gap-1`}>
                          <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                          Exceeds 9.0 GB limit
                        </span>
                      ) : (
                        <span className={isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}>
                          +{formatBytes(totalSelectedBytes, 1)} ({selectedFiles.length} {selectedFiles.length === 1 ? "file" : "files"})
                        </span>
                      )
                    ) : (
                      <span>{storagePercent.toFixed(1)}% used</span>
                    )}
                  </div>
                </div>

                {/* Warning if repository is full */}
                {isStorageFull && (
                  <div className={`p-3 rounded-[8px] border text-[13px] flex items-start gap-2 ${
                    isDark ? "bg-[#e5484d]/10 border-[#e5484d]/25 text-[#e5484d]" : "bg-[#dc2626]/[0.08] border-[#dc2626]/20 text-[#dc2626]"
                  }`}>
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                    <div>
                      <div className="font-medium">Storage quota full (9.0 GB)</div>
                      <div className="text-[12px] mt-1 opacity-90">
                        Delete existing documents before uploading new files.
                      </div>
                    </div>
                  </div>
                )}

                {/* Drag & drop file selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"}`}>
                      Files <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>*</span>
                    </label>
                    {selectedFiles.length > 0 && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setSelectedFiles([]);
                          setFileError(null);
                          setForm((prev) => ({ ...prev, name: "" }));
                        }}
                        className={`text-[12px] transition-colors disabled:opacity-50 ${
                          isDark ? "text-[#85858b] hover:text-[#ededed]" : "text-[#737373] hover:text-[#171717]"
                        }`}
                      >
                        Clear all ({selectedFiles.length})
                      </button>
                    )}
                  </div>
                  <div
                    onDragEnter={handleDragOverFiles}
                    onDragOver={handleDragOverFiles}
                    onDragLeave={handleDragLeaveFiles}
                    onDrop={handleDropFiles}
                    className={`relative border border-dashed ${
                      isStorageFull
                        ? isDark ? "border-[#e5484d]/30 bg-[#e5484d]/5 cursor-not-allowed" : "border-[#dc2626]/30 bg-[#dc2626]/5 cursor-not-allowed"
                        : isDraggingFiles
                        ? isDark ? "border-[#5b8def] bg-[#5b8def]/10" : "border-[#2557c7] bg-[#2557c7]/5"
                        : isDark ? "border-[#ededed]/[0.16] hover:border-[#ededed]/[0.28] bg-[#232325]/60" : "border-[#171717]/[0.16] hover:border-[#171717]/[0.28] bg-[#f4f4f5]/70"
                    } rounded-[10px] p-6 text-center transition-colors duration-150`}
                  >
                    <input
                      type="file"
                      multiple
                      disabled={isStorageFull || isSubmitting}
                      onChange={handleFileChange}
                      accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.zip,.7z,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,image/*,application/zip,application/x-zip-compressed,application/x-7z-compressed"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <UploadCloud
                      className={`w-5 h-5 mx-auto mb-2 ${
                        isDraggingFiles
                          ? isDark ? "text-[#5b8def]" : "text-[#2557c7]"
                          : isDark ? "text-[#85858b]" : "text-[#737373]"
                      }`}
                      strokeWidth={1.5}
                    />
                    <p className={`text-[13px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                      {isDraggingFiles
                        ? "Drop files to add"
                        : selectedFiles.length > 0
                        ? "Click or drop more files"
                        : "Click or drop files to upload"}
                    </p>
                    <p className={`text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-1`}>
                      PDF, Word, Images, or Archives up to 50 MB each
                    </p>
                  </div>

                  {/* Selected files queue */}
                  {selectedFiles.length > 0 && (
                    <div className="mt-3 space-y-2 max-h-44 overflow-y-auto">
                      {selectedFiles.map((item) => (
                        <div
                          key={item.id}
                          className={`p-3 rounded-[8px] border flex items-center gap-3 ${
                            isDark ? "bg-[#232325] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            {selectedFiles.length > 1 ? (
                              <input
                                type="text"
                                required
                                disabled={isSubmitting}
                                value={item.title}
                                onChange={(e) => handleSelectedFileTitleChange(item.id, e.target.value)}
                                placeholder="Document title"
                                className={`w-full h-8 px-2.5 text-[13px] rounded-[6px] border focus:outline-none mb-1.5 ${
                                  isDark
                                    ? "bg-[#19191b] border-[#ededed]/10 text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def]"
                                    : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] placeholder-[#737373] focus:border-[#2557c7]"
                                }`}
                              />
                            ) : null}
                            <div className="flex items-center gap-2 text-[12px]">
                              <span className={`font-medium truncate ${isDark ? "text-[#ededed]" : "text-[#171717]"}`} title={item.file.name}>
                                {item.file.name}
                              </span>
                              <span className={`${monoFont} flex-shrink-0 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                                {formatBytes(item.file.size, 1)} · {getFileTypeCategory(item.file.type, item.file.name)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleRemoveSelectedFile(item.id)}
                            title="Remove file"
                            aria-label="Remove file"
                            className={`h-7 w-7 rounded-[6px] flex items-center justify-center transition-colors disabled:opacity-50 ${
                              isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-[#2b2b2e]" : "text-[#737373] hover:text-[#171717] hover:bg-[#e5e5e6]"
                            }`}
                          >
                            <X className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {fileError && (
                    <p className={`text-[12px] ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"} mt-2 flex items-center gap-1.5`}>
                      <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                      {fileError}
                    </p>
                  )}
                </div>

                {/* Title (single-file upload) */}
                {selectedFiles.length <= 1 && (
                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Document title <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Annual Hackathon 2026 Budget Report"
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border transition-colors focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] placeholder-[#737373] focus:border-[#2557c7]"
                      }`}
                    />
                  </div>
                )}

                {/* Category & Visibility */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Category <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>*</span>
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      {ALLOWED_CATEGORIES.map(c => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Access level <span className={isDark ? "text-[#e5484d]" : "text-[#dc2626]"}>*</span>
                    </label>
                    <select
                      value={form.visibility}
                      onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="public_to_members">Authorized members</option>
                      <option value="officers_only">Officers only</option>
                    </select>
                  </div>
                </div>

                {/* Optional Links */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Linked event (optional)
                    </label>
                    <select
                      value={form.eventId}
                      onChange={(e) => setForm({ ...form, eventId: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="">None</option>
                      {eventsList.map(ev => (
                        <option key={ev.event_id} value={ev.event_id}>
                          {ev.name} ({ev.date})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Linked member (optional)
                    </label>
                    <select
                      value={form.stId}
                      onChange={(e) => setForm({ ...form, stId: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="">None</option>
                      {membersList.map(m => (
                        <option key={m.st_id} value={m.st_id}>
                          {m.name} ({m.st_id})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                    Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Add brief context or meeting reference"
                    className={`w-full p-3 text-[13px] rounded-[8px] border resize-none focus:outline-none ${
                      isDark
                        ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def]"
                        : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] placeholder-[#737373] focus:border-[#2557c7]"
                    }`}
                  />
                </div>

                {/* Upload progress */}
                {isSubmitting && selectedFiles.length > 0 && (
                  <div className={`p-4 rounded-[10px] border ${isDark ? "bg-[#232325] border-[#ededed]/[0.08]" : "bg-[#f4f4f5] border-[#171717]/[0.08]"}`}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Loader2 className={`w-4 h-4 flex-shrink-0 animate-spin ${isDark ? "text-[#5b8def]" : "text-[#2557c7]"}`} strokeWidth={1.5} />
                        <span
                          className={`text-[13px] font-medium truncate ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}
                          title={uploadBatchInfo.currentFileName || selectedFiles[0].file.name}
                        >
                          {uploadBatchInfo.totalFiles > 1
                            ? `Uploading ${uploadBatchInfo.currentIndex}/${uploadBatchInfo.totalFiles}: `
                            : "Uploading "}
                          <span className={monoFont}>
                            {uploadBatchInfo.currentFileName || selectedFiles[0].file.name}
                          </span>
                        </span>
                      </div>
                      <span className={`text-[12px] ${monoFont} flex-shrink-0 ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                        {uploadProgress}%
                      </span>
                    </div>

                    <div className={`flex items-center justify-between text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mb-2`}>
                      <span className="truncate">{uploadStage || "Uploading file"}</span>
                      <span className="flex-shrink-0">
                        {uploadBytes.total > 0
                          ? `${formatBytes(uploadBytes.loaded, 1)} / ${formatBytes(uploadBytes.total, 1)}`
                          : formatBytes(selectedFiles[0].file.size, 1)}
                      </span>
                    </div>

                    <div className={`w-full h-1.5 ${isDark ? "bg-[#141415]" : "bg-[#e5e5e6]"} rounded-full overflow-hidden`}>
                      <div
                        className={`h-full w-full origin-left ${isDark ? "bg-[#5b8def]" : "bg-[#2557c7]"} transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-full`}
                        style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, uploadProgress / 100))})` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className={`px-6 py-4 border-t ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-end gap-2 flex-shrink-0`}>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setUploadModalOpen(false)}
                  className={`h-9 px-4 rounded-[8px] text-[13px] font-medium transition-colors ${isDark ? "text-[#a1a1a6] hover:text-[#ededed]" : "text-[#525252] hover:text-[#171717]"} ${focusRing}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    selectedFiles.length === 0 ||
                    Boolean(fileError) ||
                    (selectedFiles.length > 0 && totalStorageBytes + totalSelectedBytes > MAX_TOTAL_STORAGE_BYTES) ||
                    isStorageFull
                  }
                  className={`h-9 px-4 text-[13px] font-medium rounded-[8px] flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${primaryBtn} ${btnMotion} ${focusRing}`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                      <span className={monoFont}>
                        {uploadBatchInfo.totalFiles > 1
                          ? `${uploadBatchInfo.currentIndex}/${uploadBatchInfo.totalFiles} (${uploadProgress}%)`
                          : `${uploadProgress > 0 ? `${uploadProgress}%` : "Uploading"}`}
                      </span>
                    </>
                  ) : selectedFiles.length > 0 && totalStorageBytes + totalSelectedBytes > MAX_TOTAL_STORAGE_BYTES ? (
                    <>
                      <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
                      Exceeds 9.0 GB limit
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" strokeWidth={1.5} />
                      {selectedFiles.length > 1
                        ? `Upload ${selectedFiles.length} files`
                        : "Upload document"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 2: Edit Metadata (Officers Only)
         ══════════════════════════════════════════════════════════════════════════ */}
      {editModalOpen && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px] overflow-hidden">
          <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/10 shadow-[0_16px_48px_rgba(0,0,0,0.45)]" : "bg-[#ffffff] border-[#171717]/10 shadow-[0_16px_48px_rgba(0,0,0,0.12)]"} border rounded-[16px] w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden`}>
            <div className={`px-6 py-4 border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-between flex-shrink-0`}>
              <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                Edit document details
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                aria-label="Close modal"
                className={`h-8 w-8 rounded-[8px] flex items-center justify-center transition-colors duration-150 ${isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-[#232325]" : "text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5]"} ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-6 space-y-5 overflow-y-auto flex-1 overscroll-contain">
                <div>
                  <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                    Document title
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                      isDark
                        ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                        : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                    }`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Category
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      {ALLOWED_CATEGORIES.map(c => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Access level
                    </label>
                    <select
                      value={form.visibility}
                      onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="public_to_members">Authorized members</option>
                      <option value="officers_only">Officers only</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Linked event
                    </label>
                    <select
                      value={form.eventId}
                      onChange={(e) => setForm({ ...form, eventId: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="">None</option>
                      {eventsList.map(ev => (
                        <option key={ev.event_id} value={ev.event_id}>
                          {ev.name} ({ev.date})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                      Linked member
                    </label>
                    <select
                      value={form.stId}
                      onChange={(e) => setForm({ ...form, stId: e.target.value })}
                      className={`w-full h-9 px-3 text-[13px] rounded-[8px] border focus:outline-none ${
                        isDark
                          ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                          : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                      }`}
                    >
                      <option value="">None</option>
                      {membersList.map(m => (
                        <option key={m.st_id} value={m.st_id}>
                          {m.name} ({m.st_id})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className={`block text-[13px] font-medium ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-2`}>
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className={`w-full p-3 text-[13px] rounded-[8px] border resize-none focus:outline-none ${
                      isDark
                        ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] focus:border-[#5b8def]"
                        : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] focus:border-[#2557c7]"
                    }`}
                  />
                </div>
              </div>

              <div className={`px-6 py-4 border-t ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-end gap-2 flex-shrink-0`}>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className={`h-9 px-4 rounded-[8px] text-[13px] font-medium transition-colors ${isDark ? "text-[#a1a1a6] hover:text-[#ededed]" : "text-[#525252] hover:text-[#171717]"} ${focusRing}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`h-9 px-4 text-[13px] font-medium rounded-[8px] ${primaryBtn} ${btnMotion} ${focusRing}`}
                >
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 3: Delete Confirmation (Officers Only)
         ══════════════════════════════════════════════════════════════════════════ */}
      {deleteModalOpen && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px] overflow-hidden">
          <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/10 shadow-[0_16px_48px_rgba(0,0,0,0.45)]" : "bg-[#ffffff] border-[#171717]/10 shadow-[0_16px_48px_rgba(0,0,0,0.12)]"} border rounded-[16px] w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden`}>
            <div className={`px-6 py-4 border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-between flex-shrink-0`}>
              <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                Delete document
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Close modal"
                className={`h-8 w-8 rounded-[8px] flex items-center justify-center transition-colors duration-150 ${isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-[#232325]" : "text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5]"} ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="p-6 text-[13px] space-y-4 overflow-y-auto flex-1 overscroll-contain">
              <p className={isDark ? "text-[#a1a1a6]" : "text-[#525252]"}>
                Permanently delete <span className={`font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>"{activeDoc.name}"</span>?
              </p>
              <div className={`p-3 rounded-[8px] border text-[12px] ${monoFont} space-y-1 ${
                isDark ? "bg-[#232325] border-[#ededed]/[0.08] text-[#a1a1a6]" : "bg-[#f4f4f5] border-[#171717]/[0.08] text-[#525252]"
              }`}>
                <div className="truncate">File: {activeDoc.file_name}</div>
                <div>Size: {formatBytes(activeDoc.file_size, 1)}</div>
              </div>
              <p className={`text-[12px] ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"}`}>
                This removes the file from storage and cannot be undone.
              </p>
            </div>
            <div className={`px-6 py-4 border-t flex items-center justify-end gap-2 flex-shrink-0 ${
              isDark ? "bg-[#141415] border-[#ededed]/[0.08]" : "bg-[#fafafa] border-[#171717]/[0.08]"
            }`}>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setDeleteModalOpen(false)}
                className={`h-9 px-4 rounded-[8px] text-[13px] font-medium transition-colors ${isDark ? "text-[#a1a1a6] hover:text-[#ededed]" : "text-[#525252] hover:text-[#171717]"} ${focusRing}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleDeleteConfirm}
                className={`h-9 px-4 text-[13px] font-medium rounded-[8px] flex items-center gap-2 ${
                  isDark ? "bg-[#e5484d] hover:bg-[#d13b40] text-[#ffffff]" : "bg-[#dc2626] hover:bg-[#b91c1c] text-[#ffffff]"
                } ${btnMotion} ${focusRing}`}
              >
                {isSubmitting ? "Deleting" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 4: Secure File Preview
         ══════════════════════════════════════════════════════════════════════════ */}
      {previewModalOpen && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-black/75 backdrop-blur-[2px]">
          <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/10 shadow-[0_16px_48px_rgba(0,0,0,0.45)]" : "bg-[#ffffff] border-[#171717]/10 shadow-[0_16px_48px_rgba(0,0,0,0.12)]"} border rounded-[16px] w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden`}>
            {/* Preview Header */}
            <div className={`px-6 py-4 border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-between gap-4`}>
              <div className="min-w-0">
                <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"} truncate`} title={activeDoc.name}>
                  {activeDoc.name}
                </h3>
                <p className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} truncate mt-0.5`}>
                  {activeDoc.file_name} · {formatBytes(activeDoc.file_size, 1)} · 1-hour link
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {previewUrl && (
                  <>
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`h-9 px-3 rounded-[8px] border text-[13px] font-medium flex items-center gap-2 ${secondaryBtn} ${btnMotion} ${focusRing}`}
                      title="Open in new tab"
                    >
                      <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                      Open in tab
                    </a>
                    {renderDownloadButton(activeDoc, { variant: "header", label: "Download" })}
                  </>
                )}
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  aria-label="Close preview"
                  className={`h-9 w-9 rounded-[8px] flex items-center justify-center transition-colors duration-150 ${
                    isDark ? "hover:bg-[#232325] text-[#85858b] hover:text-[#ededed]" : "hover:bg-[#f4f4f5] text-[#737373] hover:text-[#171717]"
                  } ${focusRing}`}
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Preview Body */}
            <div className={`flex-1 ${isDark ? "bg-[#141415]" : "bg-[#f4f4f5]"} p-6 flex items-center justify-center overflow-auto`}>
              {previewLoading ? (
                <div className="text-center">
                  <Loader2 className={`w-5 h-5 animate-spin mx-auto mb-3 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`} strokeWidth={1.5} />
                  <p className={`text-[13px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>Preparing preview</p>
                </div>
              ) : !previewUrl ? (
                <div className={`text-center ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} text-[13px]`}>
                  <AlertCircle className={`w-5 h-5 ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"} mx-auto mb-2`} strokeWidth={1.5} />
                  <p>Unable to load preview</p>
                </div>
              ) : activeDoc.file_type === "Image" ? (
                <img
                  src={previewUrl}
                  alt={activeDoc.name}
                  className="max-h-full max-w-full object-contain rounded-[8px]"
                />
              ) : activeDoc.file_type === "PDF" ? (
                <iframe
                  src={previewUrl}
                  title={activeDoc.name}
                  className={`w-full h-full rounded-[8px] border ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/10"}`}
                />
              ) : (activeDoc.file_type === "Archive" || activeDoc.file_name?.toLowerCase().endsWith(".zip") || activeDoc.file_name?.toLowerCase().endsWith(".7z")) ? (
                <div className={`text-center max-w-md p-6 ${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.06)]"} border rounded-[12px]`}>
                  <FileArchive className={`w-5 h-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mx-auto mb-3`} strokeWidth={1.5} />
                  <h4 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"} mb-2`}>
                    Archive preview unavailable
                  </h4>
                  <p className={`text-[13px] leading-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-5`}>
                    Download and extract this archive on your device to inspect its contents.
                  </p>
                  {renderDownloadButton(activeDoc, {
                    variant: "cta",
                    label: `Download archive (${formatBytes(activeDoc.file_size, 1)})`
                  })}
                </div>
              ) : (
                <div className={`text-center max-w-md p-6 ${isDark ? "bg-[#19191b] border-[#ededed]/[0.08]" : "bg-[#ffffff] border-[#171717]/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.06)]"} border rounded-[12px]`}>
                  <FileText className={`w-5 h-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mx-auto mb-3`} strokeWidth={1.5} />
                  <h4 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"} mb-2`}>
                    Preview unavailable for {activeDoc.file_type} files
                  </h4>
                  <p className={`text-[13px] leading-5 ${isDark ? "text-[#a1a1a6]" : "text-[#525252]"} mb-5`}>
                    Download the file to open it in Microsoft Word or Google Docs.
                  </p>
                  {renderDownloadButton(activeDoc, {
                    variant: "cta",
                    label: `Download file (${formatBytes(activeDoc.file_size, 1)})`
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          MODAL 5: Manage Member Document Access (Admins / Officers)
         ══════════════════════════════════════════════════════════════════════════ */}
      {accessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]">
          <div className={`${isDark ? "bg-[#19191b] border-[#ededed]/10 shadow-[0_16px_48px_rgba(0,0,0,0.45)]" : "bg-[#ffffff] border-[#171717]/10 shadow-[0_16px_48px_rgba(0,0,0,0.12)]"} border rounded-[16px] w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden`}>
            {/* Modal Header */}
            <div className={`px-6 py-4 border-b ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"} flex items-center justify-between gap-4`}>
              <div>
                <h3 className={`text-[15px] font-medium ${isDark ? "text-[#ededed]" : "text-[#171717]"}`}>
                  Member document access
                </h3>
                <p className={`text-[13px] ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-0.5`}>
                  Choose which members can access each document category
                </p>
              </div>
              <button
                onClick={() => setAccessModalOpen(false)}
                aria-label="Close modal"
                className={`h-8 w-8 rounded-[8px] flex items-center justify-center transition-colors duration-150 ${isDark ? "text-[#85858b] hover:text-[#ededed] hover:bg-[#232325]" : "text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5]"} ${focusRing}`}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Modal Controls */}
            <div className={`px-6 py-4 border-b space-y-3 ${isDark ? "border-[#ededed]/[0.08] bg-[#19191b]" : "border-[#171717]/[0.08] bg-[#ffffff]"}`}>
              <div className="relative">
                <Search
                  className={`w-4 h-4 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={accessSearch}
                  onChange={(e) => setAccessSearch(e.target.value)}
                  placeholder="Search members"
                  className={`doc-repo-search w-full h-9 text-[13px] rounded-[8px] border focus:outline-none ${
                    isDark
                      ? "bg-[#232325] border-[#ededed]/10 text-[#ededed] placeholder-[#85858b] focus:border-[#5b8def]"
                      : "bg-[#f4f4f5] border-[#171717]/10 text-[#171717] placeholder-[#737373] focus:bg-[#ffffff] focus:border-[#2557c7]"
                  }`}
                />
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                  <span className={isDark ? "text-[#ededed]" : "text-[#171717]"}>{Object.keys(tempAccessMap).length}</span> of {allMembersList.length} authorized
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"} mr-1`}>
                    Apply to shown
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilteredMembersCategories(ALL_CATEGORY_IDS)}
                    className={`h-7 px-2.5 rounded-[6px] text-[12px] border ${secondaryBtn} ${btnMotion} ${focusRing}`}
                  >
                    All categories
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilteredMembersCategories(["Guidance"])}
                    className={`h-7 px-2.5 rounded-[6px] text-[12px] border ${secondaryBtn} ${btnMotion} ${focusRing}`}
                  >
                    Guidance
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilteredMembersCategories(["Permissions"])}
                    className={`h-7 px-2.5 rounded-[6px] text-[12px] border ${secondaryBtn} ${btnMotion} ${focusRing}`}
                  >
                    Permissions
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilteredMembersCategories(["Guidance", "Permissions"])}
                    className={`h-7 px-2.5 rounded-[6px] text-[12px] border ${secondaryBtn} ${btnMotion} ${focusRing}`}
                  >
                    Both
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className={`h-7 px-2 rounded-[6px] text-[12px] transition-colors ${isDark ? "text-[#e5484d] hover:bg-[#e5484d]/10" : "text-[#dc2626] hover:bg-[#dc2626]/10"} ${focusRing}`}
                  >
                    Clear all
                  </button>
                </div>
              </div>
            </div>

            {/* Member Checklist */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {filteredAccessMembers.length === 0 ? (
                <div className={`py-12 text-center ${isDark ? "text-[#85858b]" : "text-[#737373]"} text-[13px]`}>
                  No members matching "{accessSearch}"
                </div>
              ) : (
                filteredAccessMembers.map((member) => {
                  const memberIdKey = (member.idKey || member.st_id || member.email || "").trim();
                  const memberCategories = getMemberCategoriesFromMap(tempAccessMap, member);
                  const hasAll = ALL_CATEGORY_IDS.every(c => memberCategories.includes(c));
                  const hasAny = memberCategories.length > 0;

                  return (
                    <div
                      key={memberIdKey || member.name}
                      className={`p-4 rounded-[12px] transition-colors duration-150 border ${
                        hasAny
                          ? isDark
                            ? "bg-[#232325] border-[#5b8def]/[0.35]"
                            : "bg-[#f4f4f5]/80 border-[#2557c7]/30"
                          : isDark
                          ? "bg-[#19191b] border-[#ededed]/[0.08] hover:border-[#ededed]/[0.14]"
                          : "bg-[#ffffff] border-[#171717]/[0.08] hover:border-[#171717]/[0.14]"
                      }`}
                    >
                      {/* Top Row */}
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="min-w-0 flex-1">
                          <div className={`font-medium text-[14px] ${isDark ? "text-[#ededed]" : "text-[#171717]"} truncate flex items-center gap-2`}>
                            <span className="truncate">{member.name}</span>
                            {member.level && (
                              <span className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} flex-shrink-0`}>
                                L{member.level}
                              </span>
                            )}
                          </div>
                          <div className={`text-[12px] ${monoFont} ${isDark ? "text-[#85858b]" : "text-[#737373]"} mt-0.5 truncate`}>
                            {member.st_id || ""}{member.email ? `${member.st_id ? " · " : ""}${member.email}` : ""}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className={`text-[12px] ${monoFont} ${
                            hasAll
                              ? isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                              : hasAny
                              ? isDark ? "text-[#5b8def]" : "text-[#2557c7]"
                              : isDark ? "text-[#85858b]" : "text-[#737373]"
                          }`}>
                            {hasAll ? "All 4" : hasAny ? `${memberCategories.length} of 4` : "No access"}
                          </span>

                          <button
                            type="button"
                            onClick={() => toggleMemberAllCategories(member)}
                            className={`h-8 px-3 rounded-[8px] text-[12px] font-medium border ${secondaryBtn} ${btnMotion} ${focusRing}`}
                          >
                            {hasAny ? "Revoke" : "Grant all"}
                          </button>
                        </div>
                      </div>

                      {/* Category Toggles */}
                      <div className={`flex items-center gap-2 flex-wrap pt-3 border-t ${isDark ? "border-[#ededed]/[0.08]" : "border-[#171717]/[0.08]"}`}>
                        <span className={`text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"} mr-1`}>
                          Categories
                        </span>
                        {ALLOWED_CATEGORIES.map(cat => {
                          const isActive = memberCategories.includes(cat.id);

                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => toggleMemberCategory(member, cat.id)}
                              className={`h-8 px-3 rounded-[8px] text-[12px] font-medium border flex items-center gap-2 ${btnMotion} ${focusRing} ${
                                isActive
                                  ? isDark
                                    ? "bg-[#19191b] text-[#ededed] border-[#5b8def]/60"
                                    : "bg-[#ffffff] text-[#171717] border-[#2557c7]/60 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                                  : isDark
                                  ? "bg-[#141415] text-[#85858b] border-[#ededed]/[0.08] hover:text-[#ededed] hover:border-[#ededed]/[0.16]"
                                  : "bg-[#ffffff] text-[#737373] border-[#171717]/10 hover:text-[#171717] hover:border-[#171717]/20"
                              }`}
                              title={`${isActive ? "Remove" : "Grant"} access to ${cat.label}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${getCategoryDotColor(cat.id, isDark)} ${isActive ? "opacity-100" : "opacity-40"}`} />
                              <span>{cat.label}</span>
                              {isActive && <Check className="w-3.5 h-3.5" strokeWidth={1.5} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className={`px-6 py-4 border-t flex items-center justify-between gap-4 ${isDark ? "border-[#ededed]/[0.08] bg-[#141415]" : "border-[#171717]/[0.08] bg-[#fafafa]"}`}>
              <span className={`text-[12px] ${isDark ? "text-[#85858b]" : "text-[#737373]"}`}>
                Changes apply immediately after saving
              </span>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setAccessModalOpen(false)}
                  className={`h-9 px-4 rounded-[8px] text-[13px] font-medium transition-colors ${isDark ? "text-[#a1a1a6] hover:text-[#ededed]" : "text-[#525252] hover:text-[#171717]"} ${focusRing}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingAccess}
                  onClick={saveMemberAccess}
                  className={`h-9 px-4 text-[13px] font-medium rounded-[8px] flex items-center gap-2 ${primaryBtn} ${btnMotion} ${focusRing}`}
                >
                  {savingAccess ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                      Saving
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" strokeWidth={1.5} />
                      Save permissions
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Download Toast */}
      {downloadToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[60] max-w-sm flex items-center gap-3 px-4 py-3 rounded-[12px] border text-[13px] ${
            downloadToast.type === "error"
              ? isDark
                ? "bg-[#19191b] border-[#e5484d]/[0.35] text-[#e5484d] shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
                : "bg-[#ffffff] border-[#dc2626]/30 text-[#dc2626] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
              : downloadToast.type === "success"
              ? isDark
                ? "bg-[#19191b] border-[#4cc38a]/[0.35] text-[#ededed] shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
                : "bg-[#ffffff] border-[#16a34a]/30 text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
              : isDark
              ? "bg-[#19191b] border-[#ededed]/[0.12] text-[#ededed] shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
              : "bg-[#ffffff] border-[#171717]/[0.12] text-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          }`}
        >
          {downloadToast.type === "loading" ? (
            <Loader2 className={`w-4 h-4 animate-spin flex-shrink-0 ${isDark ? "text-[#5b8def]" : "text-[#2557c7]"}`} strokeWidth={1.5} />
          ) : downloadToast.type === "success" ? (
            <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#4cc38a]" : "text-[#16a34a]"}`} strokeWidth={1.5} />
          ) : (
            <AlertCircle className={`w-4 h-4 flex-shrink-0 ${isDark ? "text-[#e5484d]" : "text-[#dc2626]"}`} strokeWidth={1.5} />
          )}
          <span className="font-medium leading-snug">{downloadToast.text}</span>
          <button
            type="button"
            onClick={() => showDownloadToast(null)}
            className={`ml-1 p-1 rounded-[6px] opacity-70 hover:opacity-100 transition-opacity flex-shrink-0 ${focusRing}`}
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
