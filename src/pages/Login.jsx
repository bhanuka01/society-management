import { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";

// Deterministic 11x11 QR matrix for the member gate pass preview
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

// Google "G" SVG icon (official colour logo)
function GoogleIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function MemberCredentialPreview({ isDark }) {
  const cardSurface = isDark
    ? "bg-[#11141c] border-[rgba(238,240,245,0.08)]"
    : "bg-white border-[rgba(17,24,39,0.08)] shadow-[0_8px_24px_rgba(17,24,39,0.06)]";
  const insetSurface = isDark
    ? "bg-[#0b0d14] border-[rgba(238,240,245,0.08)]"
    : "bg-[#f5f7fa] border-[rgba(17,24,39,0.08)]";
  const divider = isDark
    ? "border-[rgba(238,240,245,0.08)]"
    : "border-[rgba(17,24,39,0.08)]";
  const primaryText = isDark ? "text-[#eef0f5]" : "text-[#111827]";
  const secondaryText = isDark ? "text-[#a3a9b8]" : "text-[#4b5565]";
  const mutedText = isDark ? "text-[#7a8296]" : "text-[#6b7487]";

  return (
    <div
      className={`rounded-[16px] border p-6 space-y-5 ${cardSurface}`}
      aria-label="Preview of an ADSS Ruhuna digital member pass"
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-4">
        <span className={`text-[12px] adss-mono ${mutedText}`}>
          Digital gate pass
        </span>
        <span
          className={`inline-flex items-center gap-2 text-[12px] adss-mono ${
            isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isDark ? "bg-[#4cc38a]" : "bg-[#16a34a]"
            }`}
          />
          Active member
        </span>
      </div>

      {/* Credential Body */}
      <div className={`rounded-[12px] border p-4 flex items-center gap-4 ${insetSurface}`}>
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

        <div className="min-w-0 space-y-1">
          <p className={`text-[12px] adss-mono ${isDark ? "text-[#60a5fa]" : "text-[#2563eb]"}`}>
            SC/2023/12841
          </p>
          <p className={`text-[15px] font-medium leading-snug truncate ${primaryText}`}>
            Data Science &amp; Analytics
          </p>
          <p className={`text-[13px] ${secondaryText}`}>
            Level III · Faculty of Science
          </p>
        </div>
      </div>

      {/* Metadata Row */}
      <div className={`pt-4 border-t grid grid-cols-3 gap-4 ${divider}`}>
        <div>
          <p className={`text-[12px] ${mutedText}`}>Cycle</p>
          <p className={`text-[13px] adss-mono mt-1 ${primaryText}`}>2026</p>
        </div>
        <div>
          <p className={`text-[12px] ${mutedText}`}>Attendance</p>
          <p className={`text-[13px] adss-mono mt-1 ${primaryText}`}>14 sessions</p>
        </div>
        <div>
          <p className={`text-[12px] ${mutedText}`}>Pass ID</p>
          <p className={`text-[13px] adss-mono mt-1 ${secondaryText}`}>ADSS-0418</p>
        </div>
      </div>
    </div>
  );
}

export default function Login({ onNavigate, onLoginSuccess, theme }) {
  const isDark = theme
    ? theme === "dark"
    : typeof document !== "undefined"
    ? document.documentElement.classList.contains("dark")
    : true;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showRegisterCta, setShowRegisterCta] = useState(false);

  useEffect(() => {
    const consumeLoginError = (detail) => {
      let payload = detail;
      if (!payload) {
        try {
          const raw = sessionStorage.getItem("adss-login-error");
          if (raw) {
            payload = JSON.parse(raw);
            sessionStorage.removeItem("adss-login-error");
          }
        } catch (_) {}
      } else {
        try {
          sessionStorage.removeItem("adss-login-error");
        } catch (_) {}
      }
      if (payload?.message) {
        setErrorMessage(payload.message);
        setShowRegisterCta(!!payload.showRegister);
      }
    };

    consumeLoginError();

    const handleCustomError = (e) => consumeLoginError(e.detail);
    window.addEventListener("adss-login-error", handleCustomError);
    return () => window.removeEventListener("adss-login-error", handleCustomError);
  }, []);

  // Password Reset Modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState("");

  const handleNavigateHome = () => {
    if (onNavigate) {
      onNavigate("home");
    } else {
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new Event("popstate"));
    }
  };

  const handleNavigateRegister = () => {
    if (onNavigate) {
      onNavigate("register");
    } else {
      window.history.pushState({}, "", "/register");
      window.dispatchEvent(new Event("popstate"));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setShowRegisterCta(false);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setErrorMessage("Enter both your email address and password.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password: password,
      });

      if (error) {
        const rawMsg = error.message || "";
        if (/invalid login credentials/i.test(rawMsg)) {
          let resolvedMsg = "";
          let shouldShowRegister = false;

          try {
            const { data: emailStatus, error: statusErr } = await supabase.rpc(
              "check_login_email_status",
              { p_email: trimmedEmail }
            );

            if (!statusErr && emailStatus) {
              if (emailStatus === "not_registered") {
                resolvedMsg =
                  "This email is not registered. Check your address or create an account first.";
                shouldShowRegister = true;
              } else if (emailStatus === "google_only") {
                resolvedMsg =
                  "This email is registered with Google. Use 'Continue with Google' below.";
              } else if (emailStatus === "password_registered") {
                resolvedMsg =
                  "Incorrect password. Try again or use 'Forgot password?'.";
              }
            }
          } catch (_) {}

          if (!resolvedMsg) {
            try {
              const [
                { data: memberRows, error: memberErr },
                { data: isAdminInvite },
                { data: isEditorInvite },
              ] = await Promise.all([
                supabase.rpc("get_member_by_email", { p_email: trimmedEmail }),
                supabase.rpc("can_register_staff", {
                  p_email: trimmedEmail,
                  p_role: "admin",
                }),
                supabase.rpc("can_register_staff", {
                  p_email: trimmedEmail,
                  p_role: "editor",
                }),
              ]);
              if (
                !memberErr &&
                (!memberRows || memberRows.length === 0) &&
                !isAdminInvite &&
                !isEditorInvite
              ) {
                resolvedMsg =
                  "This email is not registered. Check your address or create an account first.";
                shouldShowRegister = true;
              } else if (!memberErr) {
                resolvedMsg =
                  "Incorrect password, or this account has not completed registration yet.";
                shouldShowRegister = true;
              }
            } catch (_) {}
          }

          setErrorMessage(
            resolvedMsg ||
              "Incorrect email or password. Verify your credentials and try again."
          );
          setShowRegisterCta(shouldShowRegister);
        } else if (/email not confirmed/i.test(rawMsg)) {
          setErrorMessage(
            "Your email address is not confirmed yet. Check your inbox for the verification link."
          );
        } else {
          setErrorMessage(
            rawMsg || "Invalid credentials. Verify your email and password."
          );
        }
        setLoading(false);
        return;
      }

      if (data?.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, email, full_name, preferred_name, role, st_id, status")
          .eq("id", data.user.id)
          .maybeSingle();

        const userRole = profile?.role || "member";
        const userStatus = profile?.status || "approved";

        const profileData = {
          role: userRole,
          stId: profile?.st_id || "",
          name:
            profile?.preferred_name ||
            profile?.full_name ||
            data.user.email ||
            "",
          fullName: profile?.full_name || "",
          preferredName: profile?.preferred_name || "",
          email: profile?.email || data.user.email || "",
          userId: data.user.id,
          status: userStatus,
        };

        if (onLoginSuccess) {
          onLoginSuccess(profileData);
        } else {
          try {
            localStorage.setItem(
              "adss-profile-cache",
              JSON.stringify(profileData)
            );
          } catch {}
          window.history.pushState({}, "", "/");
          window.dispatchEvent(new Event("popstate"));
        }
      }
    } catch (err) {
      console.error("Login exception:", err);
      setErrorMessage(
        err.message || "An unexpected error occurred during sign in."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage("");
    setShowRegisterCta(false);
    setGoogleLoading(true);
    try {
      sessionStorage.setItem("adss-google-signin-attempt", "1");
    } catch (_) {}
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + "/",
        },
      });
      if (error) {
        try {
          sessionStorage.removeItem("adss-google-signin-attempt");
        } catch (_) {}
        setErrorMessage(
          error.message || "Google sign-in failed. Please try again."
        );
        setGoogleLoading(false);
      }
    } catch (err) {
      try {
        sessionStorage.removeItem("adss-google-signin-attempt");
      } catch (_) {}
      setErrorMessage(err.message || "An unexpected error occurred.");
      setGoogleLoading(false);
    }
  };

  const handleSendResetPassword = async (e) => {
    e.preventDefault();
    setResetError("");
    setResetSuccess(false);

    const trimmed = (resetEmail || email).trim().toLowerCase();
    if (!trimmed) {
      setResetError("Enter your registered email address.");
      return;
    }

    setResetLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: window.location.origin + "/#reset-password",
      });

      if (error) {
        setResetError(error.message);
      } else {
        setResetSuccess(true);
      }
    } catch (err) {
      setResetError(err.message || "Failed to send reset link.");
    } finally {
      setResetLoading(false);
    }
  };

  // Ink + Cobalt design tokens (aligned with Landing.jsx)
  const pageBg = isDark
    ? "bg-[#0b0d14] text-[#eef0f5]"
    : "bg-[#f5f7fa] text-[#111827]";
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
  const accentText = isDark ? "text-[#60a5fa]" : "text-[#2563eb]";

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]/70 focus-visible:ring-offset-2 " +
    (isDark
      ? "focus-visible:ring-offset-[#0b0d14]"
      : "focus-visible:ring-offset-[#f5f7fa]");

  const inputClass = isDark
    ? "w-full h-11 px-3 rounded-[8px] border border-[rgba(238,240,245,0.1)] bg-[#0b0d14] text-[14px] text-[#eef0f5] placeholder:text-[#7a8296] hover:border-[rgba(238,240,245,0.18)] focus:outline-none focus:border-[#3b82f6] transition-colors duration-150"
    : "w-full h-11 px-3 rounded-[8px] border border-[rgba(17,24,39,0.12)] bg-[#f5f7fa] text-[14px] text-[#111827] placeholder:text-[#6b7487] hover:border-[rgba(17,24,39,0.22)] focus:outline-none focus:border-[#2563eb] focus:bg-white transition-colors duration-150";

  const primaryBtn = isDark
    ? `bg-[#eef0f5] text-[#0b0d14] hover:bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-[#111827] text-white hover:bg-[#1f2937] shadow-[0_1px_2px_rgba(17,24,39,0.08)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

  const secondaryBtn = isDark
    ? `bg-[#1a1e28] text-[#eef0f5] border border-[rgba(238,240,245,0.1)] hover:border-[rgba(238,240,245,0.2)] hover:bg-[#222736] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`
    : `bg-white text-[#111827] border border-[rgba(17,24,39,0.12)] hover:border-[rgba(17,24,39,0.24)] hover:bg-[#f9fafb] shadow-[0_1px_2px_rgba(17,24,39,0.04)] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${focusRing}`;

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
            <span
              className={`text-[16px] font-semibold leading-none ${primaryText}`}
            >
              ADSS Ruhuna
            </span>
          </button>

          <button
            type="button"
            onClick={handleNavigateHome}
            className={`inline-flex items-center gap-2 text-[14px] cursor-pointer rounded-[6px] px-2 py-1 transition-colors duration-150 ${secondaryText} hover:${primaryText} ${focusRing}`}
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            <span>Back to home</span>
          </button>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 gap-12 items-center adss-enter">
          {/* Left Column: Society Context & Digital Gate Pass Moment (Desktop) */}
          <div className="hidden lg:block lg:col-span-6 space-y-8 pr-4">
            <div className="space-y-3">
              <p className={`text-[12px] adss-mono ${mutedText}`}>
                University of Ruhuna · Faculty of Science
              </p>
              <h1
                className={`text-[36px] font-medium leading-[1.12] tracking-[-0.02em] ${primaryText}`}
              >
                Member portal
              </h1>
              <p className={`text-[15px] leading-relaxed max-w-[440px] ${secondaryText}`}>
                Sign in with your registered society account to view your digital
                gate pass, track event attendance, and access shared documents.
              </p>
            </div>

            <MemberCredentialPreview isDark={isDark} />
          </div>

          {/* Right Column: Sign-in Card */}
          <div className="lg:col-span-6 w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0">
            <div className={`rounded-[16px] border p-6 sm:p-8 ${cardBg}`}>
              <div className="mb-6 space-y-2">
                <h2
                  className={`text-[24px] font-medium leading-tight tracking-[-0.015em] ${primaryText}`}
                >
                  Sign in
                </h2>
                <p className={`text-[14px] leading-relaxed ${secondaryText}`}>
                  Enter your registered email and password to continue.
                </p>
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div
                  role="alert"
                  className={`mb-6 p-4 rounded-[12px] border text-[13px] flex items-start gap-3 ${
                    isDark
                      ? "bg-[#e5484d]/10 border-[#e5484d]/30 text-[#f28b8e]"
                      : "bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]"
                  }`}
                >
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isDark ? "text-[#e5484d]" : "text-[#dc2626]"
                    }`}
                    strokeWidth={1.5}
                  />
                  <div className="flex-1 leading-snug space-y-3">
                    <p>{errorMessage}</p>
                    {showRegisterCta && (
                      <button
                        type="button"
                        onClick={handleNavigateRegister}
                        className={`inline-flex items-center gap-2 h-8 px-3 rounded-[6px] text-[13px] font-medium cursor-pointer transition-colors duration-150 ${
                          isDark
                            ? "bg-[#e5484d] text-white hover:bg-[#d13b40]"
                            : "bg-[#dc2626] text-white hover:bg-[#b91c1c]"
                        }`}
                      >
                        <span>Register</span>
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                  >
                    Email address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    placeholder="student@sci.ruh.ac.lk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="login-password"
                      className={`text-[13px] font-medium ${primaryText}`}
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetError("");
                        setResetSuccess(false);
                        setShowResetModal(true);
                      }}
                      className={`text-[13px] cursor-pointer transition-colors duration-150 rounded-[4px] ${secondaryText} hover:${primaryText} ${focusRing}`}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className={`absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-[4px] cursor-pointer transition-colors duration-150 ${mutedText} hover:${primaryText} ${focusRing}`}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className={`w-full h-11 mt-2 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${primaryBtn}`}
                >
                  {loading ? (
                    <>
                      <span
                        className={`w-4 h-4 border-2 ${
                          isDark ? "border-[#0b0d14]" : "border-white"
                        } border-t-transparent rounded-full animate-spin`}
                      />
                      <span>Signing in</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="flex items-center gap-3 my-6">
                <div
                  className={`flex-1 h-px ${
                    isDark ? "bg-[rgba(238,240,245,0.08)]" : "bg-[rgba(17,24,39,0.08)]"
                  }`}
                />
                <span className={`text-[12px] ${mutedText}`}>or</span>
                <div
                  className={`flex-1 h-px ${
                    isDark ? "bg-[rgba(238,240,245,0.08)]" : "bg-[rgba(17,24,39,0.08)]"
                  }`}
                />
              </div>

              {/* Google OAuth Button */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading || googleLoading}
                className={`w-full h-11 px-4 rounded-[8px] text-[14px] font-medium inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${secondaryBtn}`}
              >
                {googleLoading ? (
                  <>
                    <span
                      className={`w-4 h-4 border-2 ${
                        isDark ? "border-[#a3a9b8]" : "border-[#4b5565]"
                      } border-t-transparent rounded-full animate-spin`}
                    />
                    <span>Redirecting to Google</span>
                  </>
                ) : (
                  <>
                    <GoogleIcon className="w-4 h-4 shrink-0" />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              {/* Register Link */}
              <div className={`border-t mt-6 pt-6 text-center ${hairline}`}>
                <p className={`text-[14px] ${secondaryText}`}>
                  New to ADSS Ruhuna?{" "}
                  <button
                    type="button"
                    onClick={handleNavigateRegister}
                    className={`font-medium hover:underline cursor-pointer rounded-[4px] ${accentText} ${focusRing}`}
                  >
                    Create an account
                  </button>
                </p>
              </div>
            </div>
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

      {/* Forgot Password Modal */}
      {showResetModal && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            isDark ? "bg-[#07080d]/80" : "bg-[#111827]/40"
          }`}
          onClick={() => setShowResetModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-modal-title"
            className={`border rounded-[16px] w-full max-w-[420px] p-6 relative adss-enter ${
              isDark
                ? "bg-[#11141c] border-[rgba(238,240,245,0.12)]"
                : "bg-white border-[rgba(17,24,39,0.12)] shadow-[0_8px_24px_rgba(17,24,39,0.12)]"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              aria-label="Close modal"
              className={`absolute top-5 right-5 p-1 rounded-[6px] cursor-pointer transition-colors duration-150 ${mutedText} hover:${primaryText} ${focusRing}`}
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <div className="mb-4 space-y-1">
              <h3
                id="reset-modal-title"
                className={`text-[18px] font-medium ${primaryText}`}
              >
                Password recovery
              </h3>
              <p className={`text-[14px] leading-relaxed ${secondaryText}`}>
                Enter your registered email address and we will send a password
                reset link.
              </p>
            </div>

            {resetSuccess ? (
              <div
                className={`p-4 rounded-[12px] border text-[13px] mb-4 flex items-start gap-3 ${
                  isDark
                    ? "bg-[#4cc38a]/10 border-[#4cc38a]/30 text-[#eef0f5]"
                    : "bg-[#f0fdf4] border-[#bbf7d0] text-[#14532d]"
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isDark ? "text-[#4cc38a]" : "text-[#16a34a]"
                  }`}
                  strokeWidth={1.5}
                />
                <div className="space-y-1">
                  <p className={`font-medium ${primaryText}`}>Reset link sent</p>
                  <p className={`text-[13px] leading-relaxed ${secondaryText}`}>
                    Check your inbox and spam folder for instructions to set a
                    new password.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendResetPassword} className="space-y-4">
                {resetError && (
                  <div
                    role="alert"
                    className={`p-3 rounded-[8px] border text-[13px] ${
                      isDark
                        ? "bg-[#e5484d]/10 border-[#e5484d]/30 text-[#f28b8e]"
                        : "bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]"
                    }`}
                  >
                    {resetError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reset-email"
                    className={`block text-[13px] font-medium mb-2 ${primaryText}`}
                  >
                    Registered email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    placeholder="student@sci.ruh.ac.lk"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer ${secondaryBtn}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className={`h-9 px-4 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-50 ${primaryBtn}`}
                  >
                    {resetLoading ? "Sending" : "Send reset link"}
                  </button>
                </div>
              </form>
            )}

            <div
              className={`mt-5 pt-4 border-t text-[12px] flex items-center justify-between gap-2 ${hairline} ${mutedText}`}
            >
              <span>Need help?</span>
              <span className={`adss-mono ${secondaryText}`}>
                adss@sci.ruh.ac.lk
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
