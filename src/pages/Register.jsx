import { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import { resizeImage } from "../utils/imageOptimizer";
import { useCycle } from "../context/CycleContext";
import {
  OFFICIAL_FUNCTIONAL_TEAMS,
  EXECUTIVE_FUNCTION_MANAGERS,
  EXECUTIVE_FUNCTION_VICE_PRESIDENTS,
  EXECUTIVE_COMMITTEE_ROLE,
  getValidExecutivePositions,
  FUNCTION_INFO_CARDS,
  DEFAULT_FUNCTION_AVAILABILITY,
  normalizeFunctionName,
} from "../components/PlacementQuestionnaire";
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  Camera,
  Check,
  AlertCircle,
  ShieldAlert,
  Info,
  CheckCircle2,
  Trash2,
  UploadCloud,
} from "lucide-react";

export default function Register({
  regEnabled = true,
  onNavigate,
  onRegisterSuccess,
  theme,
}) {
  const isDark = theme ? theme === "dark" : (typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : true);
  const { activeCycle } = useCycle();

  // Form fields
  const [name, setName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [stId, setStId] = useState("");
  const [level, setLevel] = useState("1");
  const [phone, setPhone] = useState("");
  const [memberFunction, setMemberFunction] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);

  // Executive vs Member & Dependent Function/Manager + Appeal State
  const [memberType, setMemberType] = useState(null); // null | "executive" | "member"
  const [executiveTier, setExecutiveTier] = useState("manager"); // "manager" | "vice_president" | "committee"
  const [executiveFunction, setExecutiveFunction] = useState("");
  const [executiveManager, setExecutiveManager] = useState("");
  const [functionAvailability, setFunctionAvailability] = useState(DEFAULT_FUNCTION_AVAILABILITY);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [memberRegEnabled, setMemberRegEnabled] = useState(regEnabled);
  const [executiveRegEnabled, setExecutiveRegEnabled] = useState(regEnabled);
  const [memberAutoApprove, setMemberAutoApprove] = useState(false);
  const [executiveAutoApprove, setExecutiveAutoApprove] = useState(false);
  const [wantsAppeal, setWantsAppeal] = useState(null); // null | "yes" | "no"
  const [appealFunction, setAppealFunction] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [validationErrors, setValidationErrors] = useState({});

  // Multi-step Wizard State
  const [currentStep, setCurrentStep] = useState(1);
  const baseSteps = memberType === "member" ? 3 : 2;
  const contactStep = baseSteps;          // Photo & Mobile
  const totalSteps = baseSteps + 1;       // + final Sign Up step (Email & password)

  // Clamp currentStep if totalSteps changes
  useEffect(() => {
    if (currentStep > totalSteps) {
      setCurrentStep(totalSteps);
    }
  }, [totalSteps, currentStep]);

  // Load Function Availability settings & live member counts
  useEffect(() => {
    let alive = true;
    const loadAvailability = async () => {
      try {
        const [settingsRes, countsRes] = await Promise.all([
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
          (async () => { try { return await supabase.rpc("get_function_member_counts"); } catch { return { data: null }; } })(),
        ]);

        const settingsMap = {};
        if (Array.isArray(settingsRes?.data)) {
          settingsRes.data.forEach((row) => {
            settingsMap[row.key] = row.value;
          });
        }

        const fallbackReg =
          settingsMap.registration_enabled !== undefined
            ? settingsMap.registration_enabled === "true"
            : regEnabled;
        const mRegOpen =
          settingsMap.registration_enabled_member !== undefined
            ? settingsMap.registration_enabled_member === "true"
            : fallbackReg;
        const eRegOpen =
          settingsMap.registration_enabled_executive !== undefined
            ? settingsMap.registration_enabled_executive === "true"
            : fallbackReg;

        const fallbackAuto = settingsMap.registration_auto_approve === "true";
        const mAuto =
          settingsMap.registration_auto_approve_member !== undefined
            ? settingsMap.registration_auto_approve_member === "true"
            : fallbackAuto;
        const eAuto =
          settingsMap.registration_auto_approve_executive !== undefined
            ? settingsMap.registration_auto_approve_executive === "true"
            : fallbackAuto;

        let parsedSettings = {};
        if (settingsMap.function_availability) {
          try {
            parsedSettings = JSON.parse(settingsMap.function_availability) || {};
          } catch (_) {
            parsedSettings = {};
          }
        }

        const liveCounts = {};
        if (Array.isArray(countsRes?.data)) {
          countsRes.data.forEach((row) => {
            const norm = normalizeFunctionName(row.function_name);
            if (norm) {
              liveCounts[norm] = (liveCounts[norm] || 0) + Number(row.member_count || 0);
            }
          });
        }

        const nextAvailability = {};
        FUNCTION_INFO_CARDS.forEach((card) => {
          const fn = card.functionName;
          const saved = parsedSettings[fn] || {};
          const capacity = Number.isFinite(Number(saved.capacity)) && Number(saved.capacity) >= 0
            ? Number(saved.capacity)
            : card.defaultCapacity || 30;
          const filled = liveCounts[fn] !== undefined
            ? liveCounts[fn]
            : (Number.isFinite(Number(saved.filled)) ? Number(saved.filled) : 0);
          const isFull = Boolean(saved.isFull) || (capacity >= 0 && filled >= capacity);
          nextAvailability[fn] = { filled, capacity, isFull };
        });

        if (alive) {
          setFunctionAvailability(nextAvailability);
          setMemberRegEnabled(mRegOpen);
          setExecutiveRegEnabled(eRegOpen);
          setMemberAutoApprove(mAuto);
          setExecutiveAutoApprove(eAuto);
        }
      } catch (err) {
        console.warn("Could not load function availability:", err);
      } finally {
        if (alive) setAvailabilityLoading(false);
      }
    };

    loadAvailability();
    return () => {
      alive = false;
    };
  }, []);

  const stepLabels = baseSteps === 3
    ? [
        { num: 1, title: "Identity & team", desc: "Academic & team" },
        { num: 2, title: "Appeal", desc: "Optional transfer" },
        { num: 3, title: "Photo & mobile", desc: "Pass photo & contact" },
        { num: 4, title: "Account", desc: "Email & password" },
      ]
    : [
        { num: 1, title: "Identity", desc: "Academic & role" },
        { num: 2, title: "Photo & mobile", desc: "Pass photo & contact" },
        { num: 3, title: "Account", desc: "Email & password" },
      ];

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Photo
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  // State
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successInfo, setSuccessInfo] = useState(null);

  // Clean toggle between Executive and Member: re-initialize dependent state without stale data
  const handleMemberTypeChange = (type) => {
    setMemberType(type);
    setErrorMessage("");
    setValidationErrors({});
    if (type === "executive") {
      setMemberFunction("");
      setExecutiveTier("manager");
      setWantsAppeal(null);
      setAppealFunction("");
      setAppealReason("");
    } else if (type === "member") {
      setExecutiveTier("manager");
      setExecutiveFunction("");
      setExecutiveManager("");
      setWantsAppeal(null);
      setAppealFunction("");
      setAppealReason("");
    }
  };

  // Toggle between Function Manager, Function-wise Vice President, and Committee Member
  const handleExecutiveTierChange = (tier) => {
    setExecutiveTier(tier);
    setErrorMessage("");
    setValidationErrors((prev) => ({
      ...prev,
      executiveManager: null,
    }));
    if (tier === "committee") {
      setExecutiveManager(EXECUTIVE_COMMITTEE_ROLE);
    } else if (tier === "vice_president") {
      setExecutiveManager(
        executiveFunction ? EXECUTIVE_FUNCTION_VICE_PRESIDENTS[executiveFunction] || "" : ""
      );
    } else if (
      executiveManager.startsWith("Vice President") ||
      executiveManager === EXECUTIVE_COMMITTEE_ROLE
    ) {
      setExecutiveManager("");
    }
  };

  // Dependent Dropdown Handler: changing Function updates/resets Manager or Vice President role
  const handleExecutiveFunctionChange = (fn) => {
    setExecutiveFunction(fn);
    if (executiveTier === "committee") {
      setExecutiveManager(EXECUTIVE_COMMITTEE_ROLE);
    } else if (fn && executiveTier === "vice_president") {
      setExecutiveManager(EXECUTIVE_FUNCTION_VICE_PRESIDENTS[fn] || "");
    } else {
      setExecutiveManager("");
    }
    setErrorMessage("");
    setValidationErrors((prev) => ({
      ...prev,
      executiveFunction: null,
      executiveManager: null,
    }));
  };

  const handleSelectMemberFunction = (fn) => {
    const info = functionAvailability[fn] || { filled: 0, capacity: 30, isFull: false };
    if (info.isFull || info.filled >= info.capacity) {
      return;
    }
    setMemberFunction(fn);
    if (appealFunction === fn) {
      setAppealFunction("");
    }
    setErrorMessage("");
    setValidationErrors((prev) => ({ ...prev, memberFunction: null }));
  };

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleNavigateHome = () => {
    if (onNavigate) {
      onNavigate("home");
    } else {
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new Event("popstate"));
    }
  };

  const handleNavigateLogin = () => {
    if (onNavigate) {
      onNavigate("login");
    } else {
      window.history.pushState({}, "", "/login");
      window.dispatchEvent(new Event("popstate"));
    }
  };

  const handleFileChange = async (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || "");
    if (file.type ? !file.type.startsWith("image/") : !hasImageExt) {
      setErrorMessage("Please select a valid image file (JPG, PNG, WEBP).");
      inputEl.value = "";
      return;
    }

    setPhotoProcessing(true);
    setErrorMessage("");
    try {
      // Optimize immediately on selection so mobile/Android temporary file handles
      // cannot expire before the user reaches Step 3 and submits the form.
      const optimized = await resizeImage(file, 500, 600, 0.85);
      setProfileImageFile(optimized);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setPreviewUrl(URL.createObjectURL(optimized));
    } catch (err) {
      setProfileImageFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      setErrorMessage(
        err?.message ||
          "Could not read the selected photo. Please choose an image saved locally on your device or continue without a photo."
      );
    } finally {
      setPhotoProcessing(false);
      inputEl.value = "";
    }
  };

  const handleRemovePhoto = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setProfileImageFile(null);
    setPreviewUrl(null);
  };

  // Live ST ID validation
  const trimmedStId = stId.trim();
  const isValidStIdFormat = /^(?:SC\/)?\d{4}\/\d{5}$/i.test(trimmedStId);

  // Smooth scroll helper to focus on the first invalid field
  const scrollToFirstError = (errs) => {
    setTimeout(() => {
      const keys = Object.keys(errs);
      if (keys.length > 0) {
        const firstKey = keys[0];
        const el = document.getElementById(`field-${firstKey}`) || document.getElementById(`field-${firstKey}-input`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          const input = el.querySelector("input, textarea, select") || el;
          if (input && typeof input.focus === "function") {
            try { input.focus(); } catch (_) {}
          }
        }
      }
    }, 60);
  };

  const validateCurrentStep = () => {
    setErrorMessage("");
    const errs = {};

    if (currentStep === 1) {
      if (!name.trim()) {
        errs.name = "Full Name is required.";
      }
      if (!trimmedStId) {
        errs.stId = "Student ID is required.";
      } else if (!isValidStIdFormat) {
        errs.stId = "Invalid Student ID format. Expected format: SC/2022/12984";
      }
      if (memberType === null) {
        errs.memberType = "Please select whether you are an executive or a member.";
      } else if (memberType === "executive" && !executiveRegEnabled) {
        errs.memberType = "Executive registration is currently closed by administrator.";
      } else if (memberType === "member" && !memberRegEnabled) {
        errs.memberType = "Member registration is currently closed by administrator.";
      } else if (memberType === "executive") {
        const validPositions = getValidExecutivePositions(executiveFunction);
        if (!executiveFunction) {
          errs.executiveFunction = "Please select your Executive Board Function.";
        }
        if (executiveTier === "committee") {
          if (executiveManager !== EXECUTIVE_COMMITTEE_ROLE) {
            errs.executiveManager = "Please select the Committee Member role.";
          }
        } else if (!executiveManager) {
          errs.executiveManager =
            executiveTier === "vice_president"
              ? "Please select your Vice President role."
              : "Please select your Manager or Vice President role.";
        } else if (!validPositions.includes(executiveManager)) {
          errs.executiveManager = "Selected role does not belong to the chosen function.";
        }
      } else if (memberType === "member") {
        if (!memberFunction) {
          errs.memberFunction = "Please register for an available function below.";
        } else {
          const avail = functionAvailability[memberFunction];
          if (avail && (avail.isFull || avail.filled >= avail.capacity)) {
            errs.memberFunction = "Selected function is currently full. Please choose an available function.";
          }
        }
      }

      if (Object.keys(errs).length > 0) {
        setValidationErrors(errs);
        setErrorMessage(Object.values(errs)[0]);
        scrollToFirstError(errs);
        return false;
      }
      setValidationErrors({});
      return true;
    }

    if (baseSteps === 3 && currentStep === 2) {
      if (wantsAppeal === null) {
        errs.wantsAppeal = "Please select Yes or No to indicate whether you want to make an appeal.";
      } else if (wantsAppeal === "yes") {
        if (!appealFunction) {
          errs.appealFunction = "Please select the function you want to appeal for.";
        } else if (appealFunction === memberFunction) {
          errs.appealFunction = "Appeal function must be different from your currently selected function.";
        }
        if (!appealReason || appealReason.trim().length < 5) {
          errs.appealReason = "Please explain your skills and reason for appeal (minimum 5 characters).";
        }
      }

      if (Object.keys(errs).length > 0) {
        setValidationErrors(errs);
        setErrorMessage(Object.values(errs)[0]);
        scrollToFirstError(errs);
        return false;
      }
      setValidationErrors({});
      return true;
    }

    if (currentStep === contactStep) {
      if (!phone.trim()) {
        errs.phone = "Mobile / WhatsApp number is required.";
        setValidationErrors(errs);
        setErrorMessage(errs.phone);
        scrollToFirstError(errs);
        return false;
      }
      setValidationErrors({});
      return true;
    }

    return true;
  };

  const validateFinalStep = () => {
    setErrorMessage("");
    const errs = {};

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      errs.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errs.email = "Please enter a valid email address.";
    }

    if (!phone.trim()) {
      errs.phone = "Mobile / WhatsApp number is required.";
    }

    if (!password) {
      errs.password = "Password is required.";
    } else if (password.length < 6) {
      errs.password = "Password must be at least 6 characters long.";
    }

    if (!confirmPassword) {
      errs.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match. Please re-check both fields.";
    }

    if (!agreedTerms) {
      errs.agreedTerms = "You must agree to the Terms of Service & Privacy Policy.";
    }

    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      setErrorMessage(Object.values(errs)[0] || "Please fill all required credentials.");
      scrollToFirstError(errs);
      return false;
    }
    setValidationErrors({});
    return true;
  };

  const handleNextStep = (e) => {
    if (e) e.preventDefault();
    if (photoProcessing) return;
    if (validateCurrentStep()) {
      setErrorMessage("");
      setCurrentStep((prev) => Math.min(totalSteps, prev + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrevStep = () => {
    setErrorMessage("");
    setCurrentStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleJumpToStep = (targetStep) => {
    if (targetStep < currentStep) {
      setErrorMessage("");
      setCurrentStep(targetStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (targetStep > currentStep) {
      if (validateCurrentStep()) {
        setErrorMessage("");
        setCurrentStep(targetStep);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (currentStep < totalSteps) {
      handleNextStep(e);
    } else {
      handleSubmit(e);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setErrorMessage("");

    if (!validateFinalStep()) {
      return;
    }

    const targetRole = "member";
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPreferredName = preferredName.trim() || null;

    if (!cleanEmail || !password || !cleanName) {
      setErrorMessage("Full Name, Email, and Password are required.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-check both fields.");
      return;
    }

    if (!agreedTerms) {
      setErrorMessage("You must accept the Terms of Service and Privacy Policy to create an account.");
      return;
    }

    if (memberType === null) {
      setErrorMessage("Please answer the required question: Are you an executive or a member?");
      return;
    }

    if (memberType === "executive") {
      const validPositions = getValidExecutivePositions(executiveFunction);
      const isCommitteeRole = executiveTier === "committee" && executiveManager === EXECUTIVE_COMMITTEE_ROLE;
      if (!executiveFunction || (!isCommitteeRole && (!executiveManager || !validPositions.includes(executiveManager)))) {
        setErrorMessage("Please select a valid Executive Board Function and corresponding Manager, Vice President, or Committee Member role.");
        return;
      }
    } else {
      if (!memberFunction) {
        setErrorMessage("Please select an available function under Function-wise information.");
        return;
      }
      const avail = functionAvailability[memberFunction];
      if (avail && (avail.isFull || avail.filled >= avail.capacity)) {
        setErrorMessage("The selected function is full. Please choose an available function.");
        return;
      }
      if (wantsAppeal === null) {
        setErrorMessage("Please indicate whether you want to make an appeal.");
        return;
      }
      if (wantsAppeal === "yes") {
        if (!appealFunction || appealFunction === memberFunction) {
          setErrorMessage("Please select a valid target function for your appeal.");
          return;
        }
        if (!appealReason || appealReason.trim().length < 5) {
          setErrorMessage("Please explain your skills and reason for appeal (minimum 5 characters).");
          return;
        }
      }
    }

    setLoading(true);

    try {
      let v_st_id = null;
      let v_name = cleanName;
      let v_preferred_name = cleanPreferredName;

      // 1. Check if email exists in members table (pre-registered directory)
      const { data: memberRows, error: memberErr } = await supabase
        .rpc("get_member_by_email", { p_email: cleanEmail });

      if (memberErr) {
        setErrorMessage("Database directory check failed: " + memberErr.message);
        setLoading(false);
        return;
      }

      const isPreRegistered = memberRows && memberRows.length > 0;
      if (isPreRegistered) {
        const memberData = memberRows[0];
        v_st_id = memberData.st_id;
        if (!v_name) {
          v_name = memberData.name;
        }
        if (!v_preferred_name && memberData.preferred_name) {
          v_preferred_name = memberData.preferred_name;
        }
      }

      // 2. Check if staff invite exists for editor or admin
      const { data: canRegisterStaff } = await supabase
        .rpc("can_register_staff", { p_email: cleanEmail, p_role: targetRole });

      // 3. Check if registration is closed for the selected track (or globally)
      const selectedTrackOpen =
        memberType === "executive"
          ? executiveRegEnabled
          : memberRegEnabled;
      if ((!regEnabled || !selectedTrackOpen) && !isPreRegistered && !canRegisterStaff) {
        setErrorMessage(
          memberType === "executive"
            ? "Executive registration is currently closed by administrator."
            : memberType === "member"
            ? "Member registration is currently closed by administrator."
            : "General membership registration is currently closed."
        );
        setLoading(false);
        return;
      }

      // 4. Validate Student ID and Phone for new members
      if (!isPreRegistered && !canRegisterStaff && targetRole === "member") {
        if (!trimmedStId || !phone.trim()) {
          setErrorMessage("Student ID and Phone Number are required for member registration.");
          setLoading(false);
          return;
        }
      }

      // Format Student ID: auto-prefix SC/ if formatted as YYYY/NNNNN
      let finalStId = isPreRegistered ? v_st_id : "";
      if (!isPreRegistered) {
        if (targetRole === "member" || trimmedStId) {
          if (!trimmedStId) {
            setErrorMessage("Student ID is required.");
            setLoading(false);
            return;
          }
          if (/^\d{4}\/\d{5}$/.test(trimmedStId)) {
            finalStId = "SC/" + trimmedStId;
          } else if (/^sc\/\d{4}\/\d{5}$/i.test(trimmedStId)) {
            finalStId = "SC/" + trimmedStId.substring(3);
          } else {
            setErrorMessage("Invalid Student ID format. Expected format: SC/2022/12984");
            setLoading(false);
            return;
          }

          // Ensure this Student ID is not already claimed by another registered member
          try {
            const { data: stIdAvailable, error: stIdCheckErr } = await supabase
              .rpc("check_st_id_available", { p_st_id: finalStId });
            if (!stIdCheckErr && stIdAvailable === false) {
              setErrorMessage(`Student ID ${finalStId} is already registered to another member. Please check your Student ID or sign in to your existing account.`);
              setLoading(false);
              return;
            }
          } catch (_) {
            // Ignore if RPC is not yet deployed; handle_new_user trigger still enforces uniqueness
          }
        }
      }

      // 5. Upload profile picture if chosen
      let profileImageUrl = null;
      let optimizedFile = null;
      let photoUploadDeferred = false;

      if (profileImageFile) {
        try {
          // Photo is already optimized to an in-memory JPEG File during handleFileChange
          optimizedFile = profileImageFile;
          const cleanStId = (finalStId || "user").replace(/\//g, "-");
          const fileName = `${cleanStId}_${Date.now()}.jpg`;

          // Attempt upload before signup (works when bucket has public insert policy)
          const { error: uploadError } = await supabase.storage
            .from("profile_images")
            .upload(fileName, optimizedFile, {
              cacheControl: "3600",
              upsert: false,
            });

          if (uploadError) {
            // Check if error is due to RLS policy or unauthenticated anon upload restriction
            const isRlsOrAuthError =
              uploadError.message?.toLowerCase().includes("row-level security") ||
              uploadError.message?.toLowerCase().includes("violates") ||
              uploadError.statusCode === "42501" ||
              uploadError.statusCode === 403 ||
              uploadError.error === "Unauthorized";

            if (isRlsOrAuthError) {
              console.warn("Storage RLS prevented pre-signup upload. Photo upload will be retried after session is established.");
              photoUploadDeferred = true;
            } else {
              throw new Error("Failed to upload profile image: " + uploadError.message);
            }
          } else {
            const { data: urlData } = supabase.storage
              .from("profile_images")
              .getPublicUrl(fileName);

            profileImageUrl = urlData?.publicUrl || null;
          }
        } catch (imgErr) {
          // Photo is optional — never block member registration if photo upload fails;
          // defer so the user can still create their account and upload later in My Info.
          console.warn("Profile photo upload skipped during registration:", imgErr?.message || imgErr);
          photoUploadDeferred = true;
          optimizedFile = null;
        }
      }

      const finalLevel = level || "1";
      const isExecutive = memberType === "executive";
      const isMemberAppeal = memberType === "member" && wantsAppeal === "yes";

      const applicantStatus = isExecutive
        ? (executiveAutoApprove ? "approved" : "pending")
        : isMemberAppeal
        ? "pending_editor_review"
        : (memberAutoApprove ? "approved" : "pending");
      const finalMemberFunction = isPreRegistered
        ? null
        : targetRole === "member"
        ? isExecutive
          ? executiveFunction
          : memberFunction
        : null;
      const finalStPosition = isPreRegistered
        ? null
        : targetRole === "member"
        ? isExecutive
          ? executiveManager
          : "Member"
        : null;
      const membershipStatusValue = isExecutive ? "executive" : "member";
      const assessmentPayload = isExecutive
        ? {
            type: "executive_board",
            executiveTier:
              executiveTier === "committee" || executiveManager === EXECUTIVE_COMMITTEE_ROLE
                ? "committee"
                : executiveManager.startsWith("Vice President")
                ? "vice_president"
                : "manager",
            executiveFunction,
            executiveManager: executiveTier === "committee" ? EXECUTIVE_COMMITTEE_ROLE : executiveManager,
            academicStanding: `Level ${finalLevel === "4" ? "IV" : finalLevel === "3" ? "III" : finalLevel === "2" ? "II" : "I"}`,
          }
        : isMemberAppeal
        ? {
            type: "function_appeal",
            isAppeal: true,
            assignedFunction: memberFunction,
            appealFunction,
            appealReason: appealReason.trim(),
            firstChoiceFunction: appealFunction,
            secondChoiceFunction: memberFunction,
            contributionNote: appealReason.trim(),
            academicStanding: `Level ${finalLevel === "4" ? "IV" : finalLevel === "3" ? "III" : finalLevel === "2" ? "II" : "I"}`,
          }
        : null;

      // 6. Sign up user via Supabase
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: password,
        options: {
          data: {
            full_name: v_name,
            preferred_name: v_preferred_name,
            role: targetRole,
            st_id: finalStId,
            level: finalLevel,
            mobile_number: isPreRegistered ? null : phone.trim(),
            member_function: finalMemberFunction,
            st_position: finalStPosition,
            executive_function: isExecutive ? executiveFunction : null,
            executive_manager: isExecutive ? executiveManager : null,
            profile_image_url: profileImageUrl,
            is_existing_member: true,
            membership_status: membershipStatusValue,
            applicant_status: applicantStatus,
            skills_assessment: assessmentPayload,
            portfolio_url: null,
            contribution_note: isMemberAppeal ? appealReason.trim() : null,
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setLoading(false);
        return;
      }

      // 7. Check if session was returned immediately or requires email confirmation
      if (data?.session) {
        // If photo upload was deferred due to RLS, retry now with the authenticated user session
        if (photoUploadDeferred && optimizedFile) {
          try {
            const cleanStId = (finalStId || "user").replace(/\//g, "-");
            const fileName = `${cleanStId}_${Date.now()}.jpg`;
            const { error: authUploadErr } = await supabase.storage
              .from("profile_images")
              .upload(fileName, optimizedFile, {
                cacheControl: "3600",
                upsert: false,
              });

            if (!authUploadErr) {
              const { data: urlData } = supabase.storage
                .from("profile_images")
                .getPublicUrl(fileName);
              profileImageUrl = urlData?.publicUrl || null;

              if (profileImageUrl) {
                const targetStId = isPreRegistered ? v_st_id : finalStId;
                if (targetStId) {
                  await supabase
                    .from("members")
                    .update({ profile_image_url: profileImageUrl })
                    .eq("st_id", targetStId);
                }
                try {
                  await supabase.auth.updateUser({
                    data: { profile_image_url: profileImageUrl }
                  });
                } catch (_) {}
              }
            } else {
              console.warn("Authenticated photo upload failed:", authUploadErr.message);
            }
          } catch (postUploadErr) {
            console.warn("Deferred photo upload error:", postUploadErr);
          }
        }

        // Persist non-sensitive Appeal metadata cleanly if session is active
        // (status and membership_status are set authoritatively server-side by handle_new_user)
        const profilePatch = {
          skills_assessment: assessmentPayload,
          contribution_note: isMemberAppeal ? appealReason.trim() : null,
        };
        try {
          await supabase
            .from("profiles")
            .update(profilePatch)
            .eq("id", data.user.id);
        } catch (_) {}

        if (finalStId && !isPreRegistered) {
          try {
            await supabase
              .from("members")
              .update({
                member_function: finalMemberFunction,
                st_position: finalStPosition,
                membership_status: membershipStatusValue,
                skills_assessment: assessmentPayload,
              })
              .eq("st_id", finalStId);
          } catch (_) {}
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("status, role, st_id, full_name, preferred_name, email")
          .eq("id", data.user.id)
          .maybeSingle();

        const userStatus = isMemberAppeal
          ? "pending_editor_review"
          : (profile?.status || "approved");

        const userRole = profile?.role || targetRole;

        const profileData = {
          role: userRole,
          stId: profile?.st_id || (isPreRegistered ? v_st_id : finalStId),
          name: v_preferred_name || v_name,
          fullName: v_name,
          preferredName: v_preferred_name || "",
          email: cleanEmail,
          userId: data.user.id,
          status: userStatus,
        };

        if (onRegisterSuccess) {
          onRegisterSuccess(
            profileData,
            userStatus === "pending" || userStatus === "pending_editor_review"
          );
        } else {
          try {
            localStorage.setItem("adss-profile-cache", JSON.stringify(profileData));
          } catch { }
          window.history.pushState({}, "", "/");
          window.dispatchEvent(new Event("popstate"));
        }
      } else {
        // Confirmation email required
        setSuccessInfo({
          email: cleanEmail,
          name: v_name,
          photoDeferred: photoUploadDeferred,
          pendingEditorReview: isMemberAppeal,
          autoApproved: !isMemberAppeal && (isPreRegistered || (isExecutive ? executiveAutoApprove : memberAutoApprove)),
          memberType,
          appealFunction: isMemberAppeal ? appealFunction : null,
          assignedFunction: memberType === "member" ? memberFunction : executiveFunction,
          executiveManager: isExecutive ? executiveManager : null,
        });
      }
    } catch (err) {
      console.error("Registration exception:", err);
      setErrorMessage(err.message || "An unexpected error occurred during registration.");
    } finally {
      setLoading(false);
    }
  };

  // Ink + Cobalt design tokens (aligned with Landing.jsx & Login.jsx)
  const pageBg = isDark
    ? "bg-[#0b0d14] text-[#eef0f5]"
    : "bg-[#f5f7fa] text-[#111827]";
  const cardBg = isDark
    ? "bg-[#11141c] border-[rgba(238,240,245,0.08)]"
    : "bg-white border-[rgba(17,24,39,0.08)] shadow-[0_1px_2px_rgba(17,24,39,0.05)]";
  const raisedBg = isDark
    ? "bg-[#1a1e28] border-[rgba(238,240,245,0.08)]"
    : "bg-[#eceff4] border-[rgba(17,24,39,0.08)]";
  const subtleBg = isDark
    ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)]"
    : "bg-[#f5f7fa] border-[rgba(17,24,39,0.08)]";
  const hairline = isDark
    ? "border-[rgba(238,240,245,0.08)]"
    : "border-[rgba(17,24,39,0.08)]";
  const primaryText = isDark ? "text-[#eef0f5]" : "text-[#111827]";
  const secondaryText = isDark ? "text-[#a3a9b8]" : "text-[#4b5565]";
  const mutedText = isDark ? "text-[#7a8296]" : "text-[#6b7487]";
  const accentText = isDark ? "text-[#60a5fa]" : "text-[#2563eb]";
  const positiveText = isDark ? "text-[#4cc38a]" : "text-[#16a34a]";
  const negativeText = isDark ? "text-[#e5484d]" : "text-[#dc2626]";

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#0b0d14]"
      : "focus-visible:ring-offset-[#f5f7fa]");

  const getInputClass = (hasError = false, extra = "") =>
    `w-full h-11 px-3 rounded-[8px] border text-[14px] transition-colors duration-150 focus:outline-none ${
      hasError
        ? isDark
          ? "border-[#e5484d] bg-[#e5484d]/5 text-[#eef0f5] placeholder:text-[#7a8296]"
          : "border-[#dc2626] bg-[#fef2f2] text-[#111827] placeholder:text-[#6b7487]"
        : isDark
        ? "bg-[#0b0d14] border-[rgba(238,240,245,0.1)] hover:border-[rgba(238,240,245,0.18)] focus:border-[#3b82f6] text-[#eef0f5] placeholder:text-[#7a8296]"
        : "bg-[#f5f7fa] border-[rgba(17,24,39,0.12)] hover:border-[rgba(17,24,39,0.22)] focus:border-[#2563eb] focus:bg-white text-[#111827] placeholder:text-[#6b7487]"
    } ${extra}`;

  const primaryBtn = isDark
    ? `bg-[#eef0f5] text-[#0b0d14] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-[#111827] text-white hover:bg-[#1f2937] shadow-[0_1px_2px_rgba(17,24,39,0.08)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#1a1e28] text-[#eef0f5] border border-[rgba(238,240,245,0.1)] hover:border-[rgba(238,240,245,0.2)] hover:bg-[#222736] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-white text-[#111827] border border-[rgba(17,24,39,0.12)] hover:border-[rgba(17,24,39,0.24)] hover:bg-[#f9fafb] shadow-[0_1px_2px_rgba(17,24,39,0.04)] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const selectedCardClass = isDark
    ? "bg-[#3b82f6]/10 border-[#3b82f6] text-[#eef0f5]"
    : "bg-[#eff6ff] border-[#2563eb] text-[#111827]";

  const unselectedCardClass = isDark
    ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)] text-[#a3a9b8] hover:border-[rgba(238,240,245,0.18)] hover:text-[#eef0f5]"
    : "bg-white border-[rgba(17,24,39,0.1)] text-[#4b5565] hover:border-[rgba(17,24,39,0.22)] hover:text-[#111827]";

  const disabledCardClass = isDark
    ? "bg-[#0b0d14] border-[rgba(238,240,245,0.06)] text-[#7a8296] opacity-50 cursor-not-allowed"
    : "bg-[#eceff4] border-[rgba(17,24,39,0.08)] text-[#6b7487] opacity-60 cursor-not-allowed";

  const errorBannerClass = isDark
    ? "p-4 rounded-[12px] border bg-[#e5484d]/10 border-[#e5484d]/30 text-[#f28b8e] text-[13px] flex items-start gap-3"
    : "p-4 rounded-[12px] border bg-[#fef2f2] border-[#fecaca] text-[#b91c1c] text-[13px] flex items-start gap-3";

  const progressPct = Math.round((currentStep / totalSteps) * 100);

  return (
    <div
      className={`adss-landing min-h-screen flex flex-col justify-between overflow-x-hidden selection:bg-[#2563eb] selection:text-white ${pageBg}`}
    >
      {/* Top Header */}
      <header className={`w-full border-b ${hairline}`}>
        <div className="max-w-[1120px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleNavigateHome}
            className={`inline-flex items-center gap-3 cursor-pointer rounded-[8px] ${focusRing}`}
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
            <span className={`text-[16px] font-semibold leading-none ${primaryText}`}>
              ADSS Ruhuna
            </span>
          </button>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleNavigateLogin}
              className={`text-[14px] cursor-pointer rounded-[6px] px-2 py-1 transition-colors duration-150 ${secondaryText} hover:${primaryText} ${focusRing}`}
            >
              Already registered?{" "}
              <span className={`font-medium ${accentText}`}>Sign in</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-start sm:items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-[680px] adss-enter">
          <div className={`rounded-[16px] border p-6 sm:p-8 ${cardBg}`}>
            {successInfo ? (
              <div className="py-4 text-center space-y-6">
                <div
                  className={`w-12 h-12 rounded-[12px] border flex items-center justify-center mx-auto ${
                    isDark
                      ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#4cc38a]"
                      : "bg-[#f0fdf4] border-[#bbf7d0] text-[#16a34a]"
                  }`}
                >
                  <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
                </div>

                <div className="space-y-2">
                  <h1
                    className={`text-[24px] font-medium leading-tight tracking-[-0.015em] ${primaryText}`}
                  >
                    Account created
                  </h1>
                  <p className={`text-[14px] max-w-[460px] mx-auto leading-relaxed ${secondaryText}`}>
                    We sent a verification link to{" "}
                    <span className={`font-medium adss-mono ${primaryText}`}>
                      {successInfo.email}
                    </span>
                    . Open it to activate your account, then sign in.
                  </p>
                </div>

                {successInfo.pendingEditorReview ? (
                  <div
                    className={`max-w-[500px] mx-auto p-4 rounded-[12px] border text-[13px] text-left flex items-start gap-3 ${
                      isDark
                        ? "bg-[#d9a036]/10 border-[#d9a036]/30 text-[#eef0f5]"
                        : "bg-[#fffbeb] border-[#fde68a] text-[#78350f]"
                    }`}
                  >
                    <ShieldAlert
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isDark ? "text-[#d9a036]" : "text-[#b45309]"
                      }`}
                      strokeWidth={1.5}
                    />
                    <div className="space-y-1">
                      <p className="font-medium">
                        Function appeal submitted for review
                      </p>
                      <p className={`leading-relaxed ${secondaryText}`}>
                        You registered under{" "}
                        <span className={`font-medium ${primaryText}`}>
                          {successInfo.assignedFunction}
                        </span>{" "}
                        and requested a transfer to{" "}
                        <span className={`font-medium ${primaryText}`}>
                          {successInfo.appealFunction}
                        </span>
                        . The executive committee will review your explanation.
                      </p>
                    </div>
                  </div>
                ) : successInfo.autoApproved ? (
                  <div
                    className={`max-w-[500px] mx-auto p-4 rounded-[12px] border text-[13px] text-left flex items-start gap-3 ${
                      isDark
                        ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#eef0f5]"
                        : "bg-[#f0fdf4] border-[#bbf7d0] text-[#14532d]"
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${positiveText}`}
                      strokeWidth={1.5}
                    />
                    <div className="space-y-1">
                      <p className="font-medium">Pre-approved registration</p>
                      <p className={`leading-relaxed ${secondaryText}`}>
                        Once you confirm your email link, you can sign in
                        immediately.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`max-w-[500px] mx-auto p-4 rounded-[12px] border text-[13px] text-left flex items-start gap-3 ${subtleBg}`}
                  >
                    <Info
                      className={`w-4 h-4 shrink-0 mt-0.5 ${accentText}`}
                      strokeWidth={1.5}
                    />
                    <div className="space-y-1">
                      <p className={`font-medium ${primaryText}`}>
                        Pending administrator approval
                      </p>
                      <p className={`leading-relaxed ${secondaryText}`}>
                        After you confirm your email, an administrator will
                        review and approve your registration.
                      </p>
                    </div>
                  </div>
                )}

                {successInfo.photoDeferred && (
                  <div
                    className={`max-w-[500px] mx-auto p-4 rounded-[12px] border text-[13px] text-left flex items-start gap-3 ${subtleBg}`}
                  >
                    <Info
                      className={`w-4 h-4 shrink-0 mt-0.5 ${mutedText}`}
                      strokeWidth={1.5}
                    />
                    <p className={secondaryText}>
                      Your account details are saved. After signing in, you can
                      upload your digital pass photo under{" "}
                      <span className={`font-medium ${primaryText}`}>My Info</span>.
                    </p>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleNavigateLogin}
                    className={`h-11 px-6 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${primaryBtn}`}
                  >
                    <span>Go to sign in</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Page Header */}
                <div className="mb-6 space-y-2">
                  <p className={`text-[12px] adss-mono ${mutedText}`}>
                    Academic cycle {activeCycle?.name || "2024/2025"} · Student registry
                  </p>
                  <h1
                    className={`text-[28px] font-medium leading-[1.15] tracking-[-0.02em] ${primaryText}`}
                  >
                    Create your member account
                  </h1>
                  <p className={`text-[14px] leading-relaxed ${secondaryText}`}>
                    Register with your University of Ruhuna details to receive
                    your digital membership pass and join a functional team.
                  </p>
                </div>

                {/* General Registration Closed Notice */}
                {!regEnabled && (
                  <div className={`mb-6 ${errorBannerClass}`}>
                    <ShieldAlert
                      className={`w-4 h-4 shrink-0 mt-0.5 ${negativeText}`}
                      strokeWidth={1.5}
                    />
                    <div className="space-y-1">
                      <p className="font-medium">Registration is currently closed</p>
                      <p className="leading-relaxed">
                        Undergraduate registration is paused. Check back later
                        or contact society administrators for assistance.
                      </p>
                    </div>
                  </div>
                )}

                {/* Top Error Banner */}
                {errorMessage && (
                  <div role="alert" className={`mb-6 ${errorBannerClass}`}>
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${negativeText}`}
                      strokeWidth={1.5}
                    />
                    <p className="leading-snug">{errorMessage}</p>
                  </div>
                )}

                {/* Multi-Step Form */}
                <form onSubmit={handleFormSubmit} className="space-y-6">
                  {/* Stepper Progress Module */}
                  <div className={`p-4 rounded-[12px] border space-y-3 ${subtleBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`text-[12px] adss-mono shrink-0 ${accentText}`}>
                          Step {currentStep} of {totalSteps}
                        </span>
                        <span className={`text-[14px] font-medium truncate ${primaryText}`}>
                          {stepLabels[currentStep - 1]?.title}
                        </span>
                      </div>
                      <span className={`text-[12px] adss-mono shrink-0 ${mutedText}`}>
                        {progressPct}%
                      </span>
                    </div>

                    {/* Progress Track (solid Cobalt fill) */}
                    <div
                      className={`w-full h-1 rounded-full overflow-hidden ${
                        isDark ? "bg-[#1a1e28]" : "bg-[#e2e8f0]"
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isDark ? "bg-[#3b82f6]" : "bg-[#2563eb]"
                        }`}
                        style={{ width: `${(currentStep / totalSteps) * 100}%` }}
                      />
                    </div>

                    {/* Step Tabs */}
                    <div
                      className={`grid ${
                        totalSteps === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
                      } gap-2`}
                    >
                      {stepLabels.map((s) => {
                        const isPast = s.num < currentStep;
                        const isCurrent = s.num === currentStep;
                        return (
                          <button
                            key={s.num}
                            type="button"
                            onClick={() => handleJumpToStep(s.num)}
                            disabled={!isPast && !isCurrent}
                            className={`text-left h-8 px-2 rounded-[8px] border text-[12px] truncate flex items-center gap-2 transition-colors duration-150 ${
                              isCurrent
                                ? isDark
                                  ? "bg-[#1a1e28] border-[#3b82f6]/60 text-[#eef0f5] font-medium cursor-pointer"
                                  : "bg-white border-[#2563eb] text-[#111827] font-medium cursor-pointer"
                                : isPast
                                ? isDark
                                  ? "bg-[#11141c] border-[rgba(238,240,245,0.08)] text-[#4cc38a] hover:border-[rgba(238,240,245,0.16)] cursor-pointer"
                                  : "bg-white border-[rgba(17,24,39,0.08)] text-[#16a34a] hover:border-[rgba(17,24,39,0.18)] cursor-pointer"
                                : "bg-transparent border-transparent opacity-50 cursor-not-allowed " +
                                  mutedText
                            }`}
                          >
                            {isPast ? (
                              <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                            ) : (
                              <span
                                className={`w-4 h-4 rounded-full text-[11px] adss-mono flex items-center justify-center shrink-0 ${
                                  isCurrent
                                    ? isDark
                                      ? "bg-[#3b82f6] text-white"
                                      : "bg-[#2563eb] text-white"
                                    : isDark
                                    ? "bg-[#1a1e28] text-[#7a8296]"
                                    : "bg-[#e2e8f0] text-[#4b5565]"
                                }`}
                              >
                                {s.num}
                              </span>
                            )}
                            <span className="truncate">{s.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ── STEP 1: Academic Identity & Role ── */}
                  {currentStep === 1 && (
                    <div className="space-y-6">
                      <div className={`pb-2 border-b ${hairline}`}>
                        <h2 className={`text-[14px] font-medium ${primaryText}`}>
                          Academic identity
                        </h2>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Full Name */}
                        <div id="field-name">
                          <label
                            htmlFor="reg-full-name"
                            className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                          >
                            Full name <span className={negativeText}>*</span>
                          </label>
                          <input
                            id="reg-full-name"
                            type="text"
                            required
                            placeholder="A.B. Pathum Nissanka"
                            value={name}
                            onChange={(e) => {
                              setName(e.target.value);
                              if (validationErrors.name) {
                                setValidationErrors((prev) => ({ ...prev, name: null }));
                              }
                            }}
                            className={getInputClass(!!validationErrors.name)}
                          />
                          {validationErrors.name && (
                            <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                              <span>{validationErrors.name}</span>
                            </p>
                          )}
                        </div>

                        {/* Calling Name */}
                        <div>
                          <label
                            htmlFor="reg-calling-name"
                            className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                          >
                            Calling name{" "}
                            <span className={`font-normal ${mutedText}`}>(for pass)</span>
                          </label>
                          <input
                            id="reg-calling-name"
                            type="text"
                            placeholder="Pathum"
                            value={preferredName}
                            onChange={(e) => setPreferredName(e.target.value)}
                            className={getInputClass(false)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Student ID */}
                        <div id="field-stId">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <label
                              htmlFor="reg-st-id"
                              className={`text-[13px] font-medium ${primaryText}`}
                            >
                              Student ID <span className={negativeText}>*</span>
                            </label>
                            {trimmedStId && (
                              <span
                                className={`text-[12px] adss-mono inline-flex items-center gap-1 ${
                                  isValidStIdFormat ? positiveText : negativeText
                                }`}
                              >
                                {isValidStIdFormat ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                                    <span>Valid</span>
                                  </>
                                ) : (
                                  <span>SC/YYYY/NNNNN</span>
                                )}
                              </span>
                            )}
                          </div>
                          <input
                            id="reg-st-id"
                            type="text"
                            required
                            placeholder="SC/2022/12984"
                            value={stId}
                            onChange={(e) => {
                              setStId(e.target.value);
                              if (validationErrors.stId) {
                                setValidationErrors((prev) => ({ ...prev, stId: null }));
                              }
                            }}
                            className={getInputClass(!!validationErrors.stId, "adss-mono")}
                          />
                          {validationErrors.stId && (
                            <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                              <span>{validationErrors.stId}</span>
                            </p>
                          )}
                        </div>

                        {/* Academic Level */}
                        <div>
                          <label
                            htmlFor="reg-level"
                            className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                          >
                            Academic level
                          </label>
                          <select
                            id="reg-level"
                            value={level}
                            onChange={(e) => setLevel(e.target.value)}
                            className={getInputClass(false)}
                          >
                            <option value="1">Year 1 (Level I)</option>
                            <option value="2">Year 2 (Level II)</option>
                            <option value="3">Year 3 (Level III)</option>
                            <option value="4">Year 4 (Level IV)</option>
                          </select>
                        </div>
                      </div>

                      {/* Executive vs Member */}
                      <div
                        id="field-memberType"
                        className={`space-y-3 rounded-[12px] ${
                          validationErrors.memberType
                            ? isDark
                              ? "p-4 border border-[#e5484d] bg-[#e5484d]/5"
                              : "p-4 border border-[#dc2626] bg-[#fef2f2]"
                            : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className={`text-[13px] font-medium ${primaryText}`}>
                            Are you an executive or a member?{" "}
                            <span className={negativeText}>*</span>
                          </label>
                          <span
                            className={`text-[12px] adss-mono ${
                              validationErrors.memberType ? negativeText : mutedText
                            }`}
                          >
                            Required
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Executive Option */}
                          <label
                            className={`p-4 rounded-[12px] border flex items-start gap-3 transition-colors duration-150 ${
                              !executiveRegEnabled
                                ? disabledCardClass
                                : memberType === "executive"
                                ? `${selectedCardClass} cursor-pointer`
                                : `${unselectedCardClass} cursor-pointer`
                            }`}
                          >
                            <input
                              type="radio"
                              name="member_type"
                              disabled={!executiveRegEnabled}
                              checked={memberType === "executive"}
                              onChange={() =>
                                executiveRegEnabled && handleMemberTypeChange("executive")
                              }
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                                memberType === "executive"
                                  ? isDark
                                    ? "border-[#3b82f6] bg-[#3b82f6]"
                                    : "border-[#2563eb] bg-[#2563eb]"
                                  : isDark
                                  ? "border-[rgba(238,240,245,0.2)] bg-[#11141c]"
                                  : "border-[rgba(17,24,39,0.25)] bg-white"
                              }`}
                            >
                              {memberType === "executive" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`text-[14px] font-medium leading-tight ${primaryText}`}>
                                  Executive
                                </span>
                                <span
                                  className={`text-[12px] adss-mono ${
                                    executiveRegEnabled ? positiveText : negativeText
                                  }`}
                                >
                                  {executiveRegEnabled ? "Open" : "Closed"}
                                </span>
                              </div>
                              <p className={`text-[12px] ${mutedText}`}>
                                Elected executive board
                              </p>
                            </div>
                          </label>

                          {/* Member Option */}
                          <label
                            className={`p-4 rounded-[12px] border flex items-start gap-3 transition-colors duration-150 ${
                              !memberRegEnabled
                                ? disabledCardClass
                                : memberType === "member"
                                ? `${selectedCardClass} cursor-pointer`
                                : `${unselectedCardClass} cursor-pointer`
                            }`}
                          >
                            <input
                              type="radio"
                              name="member_type"
                              disabled={!memberRegEnabled}
                              checked={memberType === "member"}
                              onChange={() =>
                                memberRegEnabled && handleMemberTypeChange("member")
                              }
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                                memberType === "member"
                                  ? isDark
                                    ? "border-[#3b82f6] bg-[#3b82f6]"
                                    : "border-[#2563eb] bg-[#2563eb]"
                                  : isDark
                                  ? "border-[rgba(238,240,245,0.2)] bg-[#11141c]"
                                  : "border-[rgba(17,24,39,0.25)] bg-white"
                              }`}
                            >
                              {memberType === "member" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`text-[14px] font-medium leading-tight ${primaryText}`}>
                                  Member
                                </span>
                                <span
                                  className={`text-[12px] adss-mono ${
                                    memberRegEnabled ? positiveText : negativeText
                                  }`}
                                >
                                  {memberRegEnabled ? "Open" : "Closed"}
                                </span>
                              </div>
                              <p className={`text-[12px] ${mutedText}`}>
                                Join a functional team
                              </p>
                            </div>
                          </label>
                        </div>

                        {validationErrors.memberType && (
                          <p className={`text-[12px] flex items-center gap-1.5 ${negativeText}`}>
                            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                            <span>{validationErrors.memberType}</span>
                          </p>
                        )}
                      </div>

                      {/* Executive Flow */}
                      {memberType === "executive" && (
                        <div className={`p-4 sm:p-5 rounded-[12px] border space-y-4 ${subtleBg}`}>
                          <div className="space-y-1">
                            <h3 className={`text-[14px] font-medium ${primaryText}`}>
                              Executive board placement
                            </h3>
                            <p className={`text-[13px] ${secondaryText}`}>
                              Select your tier, then choose your function and role.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {[
                              {
                                id: "manager",
                                title: "Function manager",
                                sub: "Function & manager role",
                              },
                              {
                                id: "vice_president",
                                title: "Vice president",
                                sub: "Function vice president",
                              },
                              {
                                id: "committee",
                                title: "Committee member",
                                sub: "Level I & II committee",
                              },
                            ].map((tier) => (
                              <button
                                key={tier.id}
                                type="button"
                                onClick={() => handleExecutiveTierChange(tier.id)}
                                className={`p-3 rounded-[8px] border text-left cursor-pointer transition-colors duration-150 ${
                                  executiveTier === tier.id
                                    ? selectedCardClass
                                    : unselectedCardClass
                                }`}
                              >
                                <span className={`text-[13px] font-medium block ${primaryText}`}>
                                  {tier.title}
                                </span>
                                <span className={`text-[12px] block mt-0.5 ${mutedText}`}>
                                  {tier.sub}
                                </span>
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div id="field-executiveFunction">
                              <label
                                htmlFor="field-executiveFunction-select"
                                className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                              >
                                Function <span className={negativeText}>*</span>
                              </label>
                              <select
                                id="field-executiveFunction-select"
                                value={executiveFunction}
                                required
                                onChange={(e) => handleExecutiveFunctionChange(e.target.value)}
                                className={getInputClass(!!validationErrors.executiveFunction)}
                              >
                                <option value="">Select a function</option>
                                {OFFICIAL_FUNCTIONAL_TEAMS.map((fn) => (
                                  <option key={fn} value={fn}>
                                    {fn}
                                  </option>
                                ))}
                              </select>
                              {validationErrors.executiveFunction && (
                                <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                  <span>{validationErrors.executiveFunction}</span>
                                </p>
                              )}
                            </div>

                            <div id="field-executiveManager">
                              <label
                                htmlFor="field-executiveManager-select"
                                className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                              >
                                {executiveTier === "committee"
                                  ? "Committee role"
                                  : executiveTier === "vice_president"
                                  ? "Vice president role"
                                  : "Manager role"}{" "}
                                <span className={negativeText}>*</span>
                              </label>
                              {executiveTier === "committee" ? (
                                <select
                                  id="field-executiveManager-select"
                                  value={EXECUTIVE_COMMITTEE_ROLE}
                                  required
                                  onChange={(e) => {
                                    setExecutiveManager(e.target.value);
                                    if (validationErrors.executiveManager) {
                                      setValidationErrors((prev) => ({
                                        ...prev,
                                        executiveManager: null,
                                      }));
                                    }
                                  }}
                                  className={getInputClass(false)}
                                >
                                  <option value={EXECUTIVE_COMMITTEE_ROLE}>
                                    {EXECUTIVE_COMMITTEE_ROLE}
                                  </option>
                                </select>
                              ) : (
                                <select
                                  id="field-executiveManager-select"
                                  value={executiveManager}
                                  disabled={!executiveFunction}
                                  required
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setExecutiveManager(val);
                                    if (val) {
                                      setExecutiveTier(
                                        val.startsWith("Vice President")
                                          ? "vice_president"
                                          : "manager"
                                      );
                                    }
                                    if (validationErrors.executiveManager) {
                                      setValidationErrors((prev) => ({
                                        ...prev,
                                        executiveManager: null,
                                      }));
                                    }
                                  }}
                                  className={getInputClass(
                                    !!validationErrors.executiveManager,
                                    !executiveFunction ? "opacity-50 cursor-not-allowed" : ""
                                  )}
                                >
                                  <option value="">
                                    {!executiveFunction
                                      ? "Select a function first"
                                      : executiveTier === "vice_president"
                                      ? "Select vice president role"
                                      : "Select a manager"}
                                  </option>
                                  {executiveFunction &&
                                    EXECUTIVE_FUNCTION_VICE_PRESIDENTS[executiveFunction] && (
                                      <optgroup label="Function Vice President">
                                        <option
                                          value={
                                            EXECUTIVE_FUNCTION_VICE_PRESIDENTS[executiveFunction]
                                          }
                                        >
                                          {EXECUTIVE_FUNCTION_VICE_PRESIDENTS[executiveFunction]}
                                        </option>
                                      </optgroup>
                                    )}
                                  {executiveFunction &&
                                    (EXECUTIVE_FUNCTION_MANAGERS[executiveFunction] || []).length >
                                      0 && (
                                      <optgroup label="Function Managers">
                                        {(
                                          EXECUTIVE_FUNCTION_MANAGERS[executiveFunction] || []
                                        ).map((mgr) => (
                                          <option key={mgr} value={mgr}>
                                            {mgr}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                </select>
                              )}
                              {validationErrors.executiveManager && (
                                <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                  <span>{validationErrors.executiveManager}</span>
                                </p>
                              )}
                            </div>
                          </div>

                          {executiveTier === "committee" &&
                            (level === "3" || level === "4") && (
                              <p
                                className={`text-[12px] flex items-start gap-2 p-3 rounded-[8px] border ${
                                  isDark
                                    ? "bg-[#d9a036]/10 border-[#d9a036]/30 text-[#e8c26b]"
                                    : "bg-[#fffbeb] border-[#fde68a] text-[#92400e]"
                                }`}
                              >
                                <Info className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                                <span>
                                  General committee seats are normally designated
                                  for Level I and Level II representatives.
                                </span>
                              </p>
                            )}
                        </div>
                      )}

                      {/* Member Flow: Function Capacity Cards */}
                      {memberType === "member" && (
                        <div id="field-memberFunction" className="space-y-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="space-y-1">
                              <h3 className={`text-[15px] font-medium ${primaryText}`}>
                                Choose a functional team{" "}
                                <span className={negativeText}>*</span>
                              </h3>
                              <p className={`text-[13px] ${secondaryText}`}>
                                Review each team&apos;s scope and select an available
                                slot. Full teams cannot be selected.
                              </p>
                            </div>
                            {availabilityLoading && (
                              <span className={`text-[12px] adss-mono shrink-0 ${mutedText}`}>
                                Syncing
                              </span>
                            )}
                          </div>

                          <div
                            className={`space-y-3 rounded-[12px] ${
                              validationErrors.memberFunction
                                ? isDark
                                  ? "p-3 border border-[#e5484d] bg-[#e5484d]/5"
                                  : "p-3 border border-[#dc2626] bg-[#fef2f2]"
                                : ""
                            }`}
                          >
                            {FUNCTION_INFO_CARDS.map((card) => {
                              const Icon = card.icon;
                              const avail = functionAvailability[card.functionName] || {
                                filled: 0,
                                capacity: card.defaultCapacity || 30,
                                isFull: false,
                              };
                              const isFull =
                                Boolean(avail.isFull) || avail.filled >= avail.capacity;
                              const isSelected = memberFunction === card.functionName;

                              return (
                                <div
                                  key={card.id}
                                  className={`rounded-[12px] border p-4 transition-colors duration-150 ${
                                    isFull
                                      ? disabledCardClass
                                      : isSelected
                                      ? selectedCardClass
                                      : unselectedCardClass
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div
                                        className={`w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0 ${raisedBg} ${
                                          isSelected ? accentText : mutedText
                                        }`}
                                      >
                                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                                      </div>
                                      <div className="min-w-0">
                                        <p className={`text-[14px] font-medium leading-tight ${primaryText}`}>
                                          {card.functionName}
                                        </p>
                                        <p className={`text-[12px] ${mutedText}`}>
                                          {card.badge}
                                        </p>
                                      </div>
                                    </div>

                                    <span
                                      className={`text-[12px] adss-mono shrink-0 ${
                                        isFull ? negativeText : secondaryText
                                      }`}
                                    >
                                      {isFull
                                        ? `Full · ${avail.filled}/${avail.capacity}`
                                        : `${avail.filled}/${avail.capacity} seats`}
                                    </span>
                                  </div>

                                  <div className={`space-y-1 text-[13px] leading-relaxed mb-4 ${secondaryText}`}>
                                    {card.descriptionLines.map((line, idx) => (
                                      <p key={idx}>{line}</p>
                                    ))}
                                  </div>

                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      disabled={isFull}
                                      onClick={() =>
                                        handleSelectMemberFunction(card.functionName)
                                      }
                                      className={`h-9 px-4 rounded-[8px] border text-[13px] font-medium inline-flex items-center gap-2 transition-colors duration-150 ${
                                        isFull
                                          ? isDark
                                            ? "bg-[#1a1e28] border-[rgba(238,240,245,0.08)] text-[#7a8296] cursor-not-allowed"
                                            : "bg-[#eceff4] border-[rgba(17,24,39,0.08)] text-[#6b7487] cursor-not-allowed"
                                          : isSelected
                                          ? isDark
                                            ? "bg-[#3b82f6] border-[#3b82f6] text-white cursor-pointer"
                                            : "bg-[#2563eb] border-[#2563eb] text-white cursor-pointer"
                                          : `${secondaryBtn} cursor-pointer`
                                      }`}
                                    >
                                      {isFull ? (
                                        <>
                                          <Lock className="w-4 h-4" strokeWidth={1.5} />
                                          <span>Full</span>
                                        </>
                                      ) : isSelected ? (
                                        <>
                                          <Check className="w-4 h-4" strokeWidth={1.75} />
                                          <span>Selected</span>
                                        </>
                                      ) : (
                                        <span>Select team</span>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {validationErrors.memberFunction && (
                            <p className={`text-[12px] flex items-center gap-1.5 ${negativeText}`}>
                              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                              <span>{validationErrors.memberFunction}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {errorMessage && (
                        <div role="alert" className={errorBannerClass}>
                          <AlertCircle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${negativeText}`}
                            strokeWidth={1.5}
                          />
                          <p className="leading-snug">{errorMessage}</p>
                        </div>
                      )}

                      <div className={`pt-4 border-t flex items-center justify-end ${hairline}`}>
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
                        >
                          <span>
                            {memberType === "member"
                              ? "Continue to appeal"
                              : "Continue to photo & mobile"}
                          </span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── STEP 2 (Member flow): Function Appeal ── */}
                  {baseSteps === 3 && currentStep === 2 && (
                    <div className="space-y-6">
                      <div className={`pb-2 border-b flex items-center justify-between gap-2 ${hairline}`}>
                        <h2 className={`text-[14px] font-medium ${primaryText}`}>
                          Function appeal
                        </h2>
                        <span className={`text-[12px] adss-mono ${accentText}`}>
                          Selected: {memberFunction}
                        </span>
                      </div>

                      <div
                        id="field-wantsAppeal"
                        className={`space-y-3 rounded-[12px] ${
                          validationErrors.wantsAppeal
                            ? isDark
                              ? "p-4 border border-[#e5484d] bg-[#e5484d]/5"
                              : "p-4 border border-[#dc2626] bg-[#fef2f2]"
                            : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className={`text-[14px] font-medium ${primaryText}`}>
                            Do you want to appeal for another functional team?{" "}
                            <span className={negativeText}>*</span>
                          </label>
                          <span
                            className={`text-[12px] adss-mono ${
                              validationErrors.wantsAppeal ? negativeText : mutedText
                            }`}
                          >
                            Required
                          </span>
                        </div>
                        <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
                          If your preferred team was full or matches your
                          background better, select yes to request a transfer.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <label
                            className={`p-4 rounded-[12px] border flex items-start gap-3 cursor-pointer transition-colors duration-150 ${
                              wantsAppeal === "no" ? selectedCardClass : unselectedCardClass
                            }`}
                          >
                            <input
                              type="radio"
                              name="wants_appeal"
                              checked={wantsAppeal === "no"}
                              onChange={() => {
                                setWantsAppeal("no");
                                setAppealFunction("");
                                setAppealReason("");
                                setErrorMessage("");
                                setValidationErrors((prev) => ({
                                  ...prev,
                                  wantsAppeal: null,
                                  appealFunction: null,
                                  appealReason: null,
                                }));
                              }}
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                                wantsAppeal === "no"
                                  ? isDark
                                    ? "border-[#3b82f6] bg-[#3b82f6]"
                                    : "border-[#2563eb] bg-[#2563eb]"
                                  : isDark
                                  ? "border-[rgba(238,240,245,0.2)] bg-[#11141c]"
                                  : "border-[rgba(17,24,39,0.25)] bg-white"
                              }`}
                            >
                              {wantsAppeal === "no" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <div className="min-w-0 space-y-1">
                              <span className={`text-[14px] font-medium block leading-tight ${primaryText}`}>
                                Keep {memberFunction}
                              </span>
                              <span className={`text-[12px] block ${mutedText}`}>
                                Continue without an appeal
                              </span>
                            </div>
                          </label>

                          <label
                            className={`p-4 rounded-[12px] border flex items-start gap-3 cursor-pointer transition-colors duration-150 ${
                              wantsAppeal === "yes" ? selectedCardClass : unselectedCardClass
                            }`}
                          >
                            <input
                              type="radio"
                              name="wants_appeal"
                              checked={wantsAppeal === "yes"}
                              onChange={() => {
                                setWantsAppeal("yes");
                                setErrorMessage("");
                                setValidationErrors((prev) => ({
                                  ...prev,
                                  wantsAppeal: null,
                                }));
                              }}
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center shrink-0 ${
                                wantsAppeal === "yes"
                                  ? isDark
                                    ? "border-[#3b82f6] bg-[#3b82f6]"
                                    : "border-[#2563eb] bg-[#2563eb]"
                                  : isDark
                                  ? "border-[rgba(238,240,245,0.2)] bg-[#11141c]"
                                  : "border-[rgba(17,24,39,0.25)] bg-white"
                              }`}
                            >
                              {wantsAppeal === "yes" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <div className="min-w-0 space-y-1">
                              <span className={`text-[14px] font-medium block leading-tight ${primaryText}`}>
                                Request a transfer
                              </span>
                              <span className={`text-[12px] block ${mutedText}`}>
                                Choose target team and explain skills
                              </span>
                            </div>
                          </label>
                        </div>

                        {validationErrors.wantsAppeal && (
                          <p className={`text-[12px] flex items-center gap-1.5 ${negativeText}`}>
                            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                            <span>{validationErrors.wantsAppeal}</span>
                          </p>
                        )}
                      </div>

                      {wantsAppeal === "yes" && (
                        <div className={`p-4 sm:p-5 rounded-[12px] border space-y-4 ${subtleBg}`}>
                          <div className="space-y-1">
                            <h3 className={`text-[15px] font-medium ${primaryText}`}>
                              Transfer appeal details
                            </h3>
                            <p className={`text-[13px] ${secondaryText}`}>
                              Tell the executive committee which team you want to
                              move to and describe your relevant skills.
                            </p>
                          </div>

                          <div id="field-appealFunction" className="max-w-sm">
                            <label
                              htmlFor="field-appealFunction-select"
                              className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                            >
                              Target team <span className={negativeText}>*</span>
                            </label>
                            <select
                              id="field-appealFunction-select"
                              value={appealFunction}
                              onChange={(e) => {
                                setAppealFunction(e.target.value);
                                if (validationErrors.appealFunction) {
                                  setValidationErrors((prev) => ({
                                    ...prev,
                                    appealFunction: null,
                                  }));
                                }
                              }}
                              className={getInputClass(!!validationErrors.appealFunction)}
                            >
                              <option value="">Select target team</option>
                              {FUNCTION_INFO_CARDS.filter(
                                (c) => c.functionName !== memberFunction
                              ).map((c) => {
                                const avail = functionAvailability[c.functionName];
                                const isFull =
                                  avail && (avail.isFull || avail.filled >= avail.capacity);
                                return (
                                  <option key={c.functionName} value={c.functionName}>
                                    {c.functionName}
                                    {isFull ? " (Full)" : ""}
                                  </option>
                                );
                              })}
                            </select>
                            {validationErrors.appealFunction && (
                              <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                <span>{validationErrors.appealFunction}</span>
                              </p>
                            )}
                          </div>

                          <div id="field-appealReason">
                            <label
                              htmlFor="field-appealReason-input"
                              className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                            >
                              Skills and reason for appeal{" "}
                              <span className={negativeText}>*</span>
                            </label>
                            <textarea
                              id="field-appealReason-input"
                              rows={4}
                              placeholder="Describe your relevant skills, experience, and why you want to join this team"
                              value={appealReason}
                              onChange={(e) => {
                                setAppealReason(e.target.value);
                                if (validationErrors.appealReason) {
                                  setValidationErrors((prev) => ({
                                    ...prev,
                                    appealReason: null,
                                  }));
                                }
                              }}
                              className={`w-full p-3 rounded-[8px] border text-[14px] transition-colors duration-150 focus:outline-none resize-y ${
                                validationErrors.appealReason
                                  ? isDark
                                    ? "border-[#e5484d] bg-[#e5484d]/5 text-[#eef0f5] placeholder:text-[#7a8296]"
                                    : "border-[#dc2626] bg-[#fef2f2] text-[#111827] placeholder:text-[#6b7487]"
                                  : isDark
                                  ? "bg-[#11141c] border-[rgba(238,240,245,0.1)] hover:border-[rgba(238,240,245,0.18)] focus:border-[#3b82f6] text-[#eef0f5] placeholder:text-[#7a8296]"
                                  : "bg-white border-[rgba(17,24,39,0.12)] hover:border-[rgba(17,24,39,0.22)] focus:border-[#2563eb] text-[#111827] placeholder:text-[#6b7487]"
                              }`}
                            />
                            {validationErrors.appealReason && (
                              <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                <span>{validationErrors.appealReason}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {errorMessage && (
                        <div role="alert" className={errorBannerClass}>
                          <AlertCircle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${negativeText}`}
                            strokeWidth={1.5}
                          />
                          <p className="leading-snug">{errorMessage}</p>
                        </div>
                      )}

                      <div className={`pt-4 border-t flex items-center justify-between gap-3 ${hairline}`}>
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className={`h-11 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                        >
                          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                          <span>Back</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleNextStep}
                          className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
                        >
                          <span>Continue to photo &amp; mobile</span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── CONTACT STEP: Pass Photo & Mobile ── */}
                  {currentStep === contactStep && (
                    <div className="space-y-6">
                      {/* Photo Section */}
                      <div className="space-y-4">
                        <div className={`pb-2 border-b flex items-center justify-between gap-2 ${hairline}`}>
                          <h2 className={`text-[14px] font-medium ${primaryText}`}>
                            Digital pass photo
                          </h2>
                          <span className={`text-[12px] adss-mono ${mutedText}`}>
                            Optional
                          </span>
                        </div>

                        <div className={`p-4 rounded-[12px] border flex items-center gap-4 ${subtleBg}`}>
                          <div className="shrink-0">
                            {previewUrl ? (
                              <img
                                src={previewUrl}
                                alt="Selected pass photo preview"
                                className={`w-14 h-14 rounded-full object-cover border-2 ${
                                  isDark ? "border-[#3b82f6]" : "border-[#2563eb]"
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-14 h-14 rounded-full border flex items-center justify-center ${raisedBg} ${mutedText}`}
                              >
                                <Camera className="w-5 h-5" strokeWidth={1.5} />
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-3">
                              <label
                                htmlFor="register-photo-upload"
                                className={`h-9 px-3 rounded-[8px] text-[13px] font-medium inline-flex items-center gap-2 ${
                                  photoProcessing
                                    ? "opacity-50 pointer-events-none"
                                    : "cursor-pointer"
                                } ${secondaryBtn}`}
                              >
                                <UploadCloud className="w-4 h-4" strokeWidth={1.5} />
                                <span>{photoProcessing ? "Optimizing" : "Choose photo"}</span>
                              </label>
                              {previewUrl && (
                                <button
                                  type="button"
                                  onClick={handleRemovePhoto}
                                  className={`text-[13px] inline-flex items-center gap-1.5 cursor-pointer hover:underline ${negativeText}`}
                                >
                                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Remove</span>
                                </button>
                              )}
                            </div>
                            <input
                              id="register-photo-upload"
                              type="file"
                              accept="image/*"
                              onChange={handleFileChange}
                              className="hidden"
                            />
                            <p className={`text-[12px] truncate ${mutedText}`}>
                              {profileImageFile
                                ? profileImageFile.name
                                : "Resized automatically to 500x600 px for your gate pass"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Contact Section */}
                      <div className="space-y-4">
                        <div className={`pb-2 border-b ${hairline}`}>
                          <h2 className={`text-[14px] font-medium ${primaryText}`}>
                            Contact
                          </h2>
                        </div>

                        <div id="field-phone">
                          <label
                            htmlFor="reg-phone"
                            className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                          >
                            Mobile or WhatsApp number{" "}
                            <span className={negativeText}>*</span>
                          </label>
                          <input
                            id="reg-phone"
                            type="tel"
                            required
                            placeholder="+94 77 123 4567"
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              if (validationErrors.phone) {
                                setValidationErrors((prev) => ({ ...prev, phone: null }));
                              }
                            }}
                            className={getInputClass(!!validationErrors.phone, "adss-mono")}
                          />
                          {validationErrors.phone && (
                            <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                              <span>{validationErrors.phone}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className={`pt-4 border-t flex items-center justify-between gap-3 ${hairline}`}>
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className={`h-11 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                        >
                          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                          <span>Back</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className={`h-11 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${primaryBtn}`}
                        >
                          <span>Continue to account</span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── FINAL STEP: Account Credentials & Consent ── */}
                  {currentStep === totalSteps && (
                    <div className="space-y-6">
                      <div className="space-y-4">
                        <div className={`pb-2 border-b ${hairline}`}>
                          <h2 className={`text-[14px] font-medium ${primaryText}`}>
                            Account credentials
                          </h2>
                        </div>

                        {/* Email */}
                        <div id="field-email">
                          <label
                            htmlFor="reg-email"
                            className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                          >
                            Email address <span className={negativeText}>*</span>
                          </label>
                          <input
                            id="reg-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="student@sci.ruh.ac.lk"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (validationErrors.email) {
                                setValidationErrors((prev) => ({ ...prev, email: null }));
                              }
                            }}
                            className={getInputClass(!!validationErrors.email)}
                          />
                          {validationErrors.email && (
                            <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                              <span>{validationErrors.email}</span>
                            </p>
                          )}
                        </div>

                        {/* Password & Confirm Password */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div id="field-password">
                            <label
                              htmlFor="reg-password"
                              className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                            >
                              Password <span className={negativeText}>*</span>
                            </label>
                            <div className="relative">
                              <input
                                id="reg-password"
                                type={showPassword ? "text" : "password"}
                                required
                                autoComplete="new-password"
                                placeholder="At least 6 characters"
                                value={password}
                                onChange={(e) => {
                                  setPassword(e.target.value);
                                  if (validationErrors.password) {
                                    setValidationErrors((prev) => ({
                                      ...prev,
                                      password: null,
                                    }));
                                  }
                                }}
                                className={getInputClass(!!validationErrors.password, "pr-10")}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-[4px] cursor-pointer transition-colors duration-150 ${mutedText} hover:${primaryText}`}
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                                ) : (
                                  <Eye className="w-4 h-4" strokeWidth={1.5} />
                                )}
                              </button>
                            </div>
                            {validationErrors.password && (
                              <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                <span>{validationErrors.password}</span>
                              </p>
                            )}
                          </div>

                          <div id="field-confirmPassword">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <label
                                htmlFor="reg-confirm-password"
                                className={`text-[13px] font-medium ${primaryText}`}
                              >
                                Confirm password <span className={negativeText}>*</span>
                              </label>
                              {confirmPassword && (
                                <span
                                  className={`text-[12px] adss-mono ${
                                    password === confirmPassword
                                      ? positiveText
                                      : negativeText
                                  }`}
                                >
                                  {password === confirmPassword ? "Match" : "Mismatch"}
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <input
                                id="reg-confirm-password"
                                type={showConfirmPassword ? "text" : "password"}
                                required
                                autoComplete="new-password"
                                placeholder="Re-enter password"
                                value={confirmPassword}
                                onChange={(e) => {
                                  setConfirmPassword(e.target.value);
                                  if (validationErrors.confirmPassword) {
                                    setValidationErrors((prev) => ({
                                      ...prev,
                                      confirmPassword: null,
                                    }));
                                  }
                                }}
                                className={getInputClass(
                                  !!validationErrors.confirmPassword,
                                  "pr-10"
                                )}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setShowConfirmPassword(!showConfirmPassword)
                                }
                                aria-label={
                                  showConfirmPassword ? "Hide password" : "Show password"
                                }
                                className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-[4px] cursor-pointer transition-colors duration-150 ${mutedText} hover:${primaryText}`}
                              >
                                {showConfirmPassword ? (
                                  <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                                ) : (
                                  <Eye className="w-4 h-4" strokeWidth={1.5} />
                                )}
                              </button>
                            </div>
                            {validationErrors.confirmPassword && (
                              <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                                <span>{validationErrors.confirmPassword}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Terms & Consent */}
                      <div id="field-agreedTerms">
                        <label
                          className={`p-4 rounded-[12px] border transition-colors duration-150 cursor-pointer select-none flex items-start gap-3 ${
                            validationErrors.agreedTerms
                              ? isDark
                                ? "border-[#e5484d] bg-[#e5484d]/5"
                                : "border-[#dc2626] bg-[#fef2f2]"
                              : agreedTerms
                              ? selectedCardClass
                              : unselectedCardClass
                          }`}
                        >
                          <input
                            type="checkbox"
                            required
                            checked={agreedTerms}
                            onChange={(e) => {
                              setAgreedTerms(e.target.checked);
                              if (validationErrors.agreedTerms) {
                                setValidationErrors((prev) => ({
                                  ...prev,
                                  agreedTerms: null,
                                }));
                              }
                            }}
                            className="sr-only"
                          />

                          <span
                            className={`w-5 h-5 rounded-[4px] border mt-0.5 flex items-center justify-center shrink-0 transition-colors duration-150 ${
                              validationErrors.agreedTerms
                                ? "border-[#e5484d]"
                                : agreedTerms
                                ? isDark
                                  ? "bg-[#3b82f6] border-[#3b82f6] text-white"
                                  : "bg-[#2563eb] border-[#2563eb] text-white"
                                : isDark
                                ? "border-[rgba(238,240,245,0.24)] bg-[#11141c]"
                                : "border-[rgba(17,24,39,0.28)] bg-white"
                            }`}
                          >
                            {agreedTerms && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
                          </span>

                          <div className="flex-1 min-w-0 space-y-1">
                            <span className={`text-[14px] font-medium block ${primaryText}`}>
                              Terms and academic consent{" "}
                              <span className={negativeText}>*</span>
                            </span>
                            <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
                              I agree to the{" "}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.history.pushState({}, "", "/terms");
                                  window.dispatchEvent(new Event("popstate"));
                                }}
                                className={`underline font-medium cursor-pointer ${accentText}`}
                              >
                                Terms of Service
                              </button>{" "}
                              and{" "}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.history.pushState({}, "", "/privacy");
                                  window.dispatchEvent(new Event("popstate"));
                                }}
                                className={`underline font-medium cursor-pointer ${accentText}`}
                              >
                                Privacy Policy
                              </button>
                              . My details will be stored for academic verification.
                            </p>
                          </div>
                        </label>
                        {validationErrors.agreedTerms && (
                          <p className={`text-[12px] mt-2 flex items-center gap-1.5 ${negativeText}`}>
                            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                            <span>{validationErrors.agreedTerms}</span>
                          </p>
                        )}
                      </div>

                      {/* Appeal Summary Notice */}
                      {memberType === "member" && wantsAppeal === "yes" && (
                        <div
                          className={`p-4 rounded-[12px] border text-[13px] flex items-start gap-3 ${
                            isDark
                              ? "bg-[#d9a036]/10 border-[#d9a036]/30 text-[#eef0f5]"
                              : "bg-[#fffbeb] border-[#fde68a] text-[#78350f]"
                          }`}
                        >
                          <ShieldAlert
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isDark ? "text-[#d9a036]" : "text-[#b45309]"
                            }`}
                            strokeWidth={1.5}
                          />
                          <div className="space-y-1">
                            <p className="font-medium">
                              Transfer appeal included ({memberFunction} to{" "}
                              {appealFunction})
                            </p>
                            <p className={`leading-relaxed ${secondaryText}`}>
                              Your initial team selection and transfer request
                              will be reviewed by the executive committee.
                            </p>
                          </div>
                        </div>
                      )}

                      {errorMessage && (
                        <div role="alert" className={errorBannerClass}>
                          <AlertCircle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${negativeText}`}
                            strokeWidth={1.5}
                          />
                          <p className="leading-snug">{errorMessage}</p>
                        </div>
                      )}

                      {/* Submit Actions */}
                      <div className={`pt-4 border-t flex items-center justify-between gap-3 ${hairline}`}>
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className={`h-11 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer ${secondaryBtn}`}
                        >
                          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                          <span>Back</span>
                        </button>

                        <button
                          type="submit"
                          disabled={
                            loading ||
                            !regEnabled ||
                            (memberType === "executive" && !executiveRegEnabled) ||
                            (memberType === "member" && !memberRegEnabled)
                          }
                          className={`h-11 flex-1 px-5 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${primaryBtn}`}
                        >
                          {loading ? (
                            <>
                              <span
                                className={`w-4 h-4 border-2 ${
                                  isDark ? "border-[#0b0d14]" : "border-white"
                                } border-t-transparent rounded-full animate-spin`}
                              />
                              <span>Creating account</span>
                            </>
                          ) : (
                            <>
                              <span>
                                {memberType === "member" && wantsAppeal === "yes"
                                  ? "Submit registration & appeal"
                                  : "Complete registration"}
                              </span>
                              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </form>

                {/* Switch to Sign In */}
                <div className={`border-t mt-6 pt-6 text-center ${hairline}`}>
                  <p className={`text-[14px] ${secondaryText}`}>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={handleNavigateLogin}
                      className={`font-medium hover:underline cursor-pointer rounded-[4px] ${accentText} ${focusRing}`}
                    >
                      Sign in
                    </button>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={`w-full border-t ${hairline}`}>
        <div
          className={`max-w-[1120px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] ${mutedText}`}
        >
          <div>Actuarial &amp; Data Science Society · University of Ruhuna</div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, "", "/privacy");
                window.dispatchEvent(new Event("popstate"));
              }}
              className={`cursor-pointer transition-colors duration-150 hover:${primaryText}`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, "", "/terms");
                window.dispatchEvent(new Event("popstate"));
              }}
              className={`cursor-pointer transition-colors duration-150 hover:${primaryText}`}
            >
              Terms
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
