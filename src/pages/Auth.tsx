import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { Turnstile } from "@marsidev/react-turnstile";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Check,
  XCircle,
  LogIn,
  UserPlus,
  KeyRound,
  GraduationCap,
  Sun,
  Moon,
  ArrowLeft,
  X,
} from "lucide-react";
import { SiGoogle, SiGithub } from "react-icons/si";
import { FaLinkedin } from "react-icons/fa";

const Auth = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/dashboard";

  const searchParams = new URLSearchParams(location.search);
  const urlError = searchParams.get("error");
  const urlMethod = searchParams.get("method");
  const urlMode = searchParams.get("mode");

  const hasInitialMode =
    urlMode === "signup" || urlMode === "signin" || urlError === "linking_required";

  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(hasInitialMode);
  const [activeTab, setActiveTab] = useState<"signin" | "signup" | "forgot">(
    urlMode === "signup" ? "signup" : "signin"
  );
  const [formLoading, setFormLoading] = useState(false);
  const [authErrorMsg, setAuthErrorMsg] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState(false);

  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>("");

  const [linkingState, setLinkingState] = useState<{
    required: boolean;
    method: string | null;
  }>({
    required: urlError === "linking_required",
    method: urlMethod,
  });

  const { signIn, signUp, loading, user } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeToggle();
  const shouldReduceMotion = useReducedMotion() || false;

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  // Sync mode query param if navigated between /auth and /auth?mode=signup
  useEffect(() => {
    if (urlMode === "signup") {
      setActiveTab("signup");
      setIsPanelOpen(true);
    } else if (urlMode === "signin") {
      setActiveTab("signin");
      setIsPanelOpen(true);
    }
  }, [urlMode]);

  const closePanel = useCallback(() => {
    if (formLoading) return;
    setIsPanelOpen(false);
    setAuthErrorMsg("");
    setEmailError(false);
    setConsentError(false);
  }, [formLoading]);

  const openPanel = (mode: "signin" | "signup") => {
    setAuthErrorMsg("");
    setEmailError(false);
    setConsentError(false);
    setActiveTab(mode);
    setIsPanelOpen(true);
  };

  useEffect(() => {
    if (!isPanelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closePanel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPanelOpen, closePanel]);

  useEffect(() => {
    if (user) {
      navigate(from, { replace: true });
    }
  }, [user, navigate, from]);

  useEffect(() => {
    if (urlError === "oauth_failed") toast.error("Social login failed. Please try again.");
    if (urlError === "account_banned") toast.error("This account has been suspended or banned.");
    if (urlError === "account_deleted") toast.error("This account has been scheduled for deletion.");
  }, [urlError]);

  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY || "").trim();

  // Password strength calculation for Sign Up
  const pwHasLength = password.length >= 8;
  const pwHasUpperLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const pwHasNumber = /[0-9]/.test(password);
  const pwHasSpecial = /[^A-Za-z0-9]/.test(password);
  const pwScore = [pwHasLength, pwHasUpperLower, pwHasNumber, pwHasSpecial].filter(Boolean).length;

  let pwStrengthText = "Weak";
  let pwColor = "var(--status-error-fg)";
  let missingRequirement = "Use 8 or more characters";

  if (password.length > 0) {
    if (!pwHasLength) missingRequirement = "Use 8 or more characters";
    else if (!pwHasUpperLower) missingRequirement = "Add uppercase and lowercase letters";
    else if (!pwHasNumber) missingRequirement = "Add a number";
    else if (!pwHasSpecial) missingRequirement = "Add a symbol";
    else missingRequirement = "Strong password";

    if (pwScore === 4) {
      pwStrengthText = "Strong";
      pwColor = "var(--status-success-fg)";
    } else if (pwScore === 3) {
      pwStrengthText = "Good";
      pwColor = "var(--status-info-fg)";
    } else if (pwScore === 2) {
      pwStrengthText = "Fair";
      pwColor = "var(--status-warning-fg)";
    }
  }

  const switchMode = (next: "signin" | "signup" | "forgot") => {
    setAuthErrorMsg("");
    setEmailError(false);
    setConsentError(false);
    setActiveTab(next);
  };

  const handleEmailBlur = () => {
    setEmailError(email.length > 0 && !isEmailValid);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErrorMsg("");

    if (!isEmailValid) {
      setEmailError(true);
      return;
    }

    if (activeTab === "signup" && !consent) {
      setConsentError(true);
      return;
    }
    setConsentError(false);
    setFormLoading(true);

    if (activeTab === "forgot") {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
        const res = await fetch(`${apiUrl}/api/auth/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        if (!res.ok) throw new Error("Failed to send reset link");
        toast.success(
          "If an account exists, a reset link was sent. Please check your inbox or Spam folder."
        );
        setActiveTab("signin");
      } catch (err: any) {
        setAuthErrorMsg(err?.message || "Could not send reset link.");
      } finally {
        setFormLoading(false);
      }
      return;
    }

    try {
      if (activeTab === "signup") {
        await signUp({
          email,
          password,
          username: fullName,
          full_name: fullName,
          consent,
          captchaToken,
        });
        toast.success("Account created! Welcome to StudentHub.");
        navigate(from, { replace: true });
      } else {
        await signIn({ email, password });
        navigate(from, { replace: true });
      }
    } catch (error: any) {
      setAuthErrorMsg(
        error?.message || `Failed to sign ${activeTab === "signin" ? "in" : "up"}`
      );
      setFormLoading(false);
    }
  };

  const handleSocialLogin = (provider: string) => {
    const rawApiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
    const apiUrl = rawApiUrl.replace(/\/+$/, "");
    window.location.href = `${apiUrl}/api/auth/${provider}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Spinner size="lg" label="Checking session..." />
      </div>
    );
  }

  const isSignIn = activeTab === "signin";
  const isSignUp = activeTab === "signup";
  const isForgot = activeTab === "forgot";

  const BadgeIcon = isForgot ? KeyRound : isSignUp ? UserPlus : LogIn;
  const headingText = isForgot
    ? "Reset your password"
    : isSignUp
    ? "Create your account"
    : "Sign in with email";
  const subtitleText = isForgot
    ? "Enter your email address and we will send you a link to reset your password."
    : isSignUp
    ? "Bring your notes, projects, interview prep, and campus community into one workspace."
    : "Access your classes, notes, events, and career workspace in one calm place.";

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col bg-[#FBF0E2] dark:bg-[#130E0A] text-[#1F1814] dark:text-[#FAF4EC]">
      {/* Desktop Full-Bleed Background Illustration (sharp & clear edge-to-edge across left & right) */}
      <div
        aria-hidden="true"
        className="hidden lg:block fixed inset-0 pointer-events-none select-none overflow-hidden"
      >
        <img
          src="/auth-campus-hero.jpg"
          alt="Welcome to StudentHub — Learn, Connect, Grow campus illustration"
          className="h-full w-full object-cover object-left dark:opacity-85 transition-opacity"
        />
        {/* Keep full crisp clarity in Light mode; only subtle dark-mode vignette for comfortable contrast */}
        <div className="hidden dark:block absolute inset-0 bg-gradient-to-b from-[#130E0A]/20 via-transparent to-[#130E0A]/45" />
      </div>

      {/* Mobile Top Full-Bleed Illustration seamlessly fading into page */}
      <div className="lg:hidden relative w-full overflow-hidden">
        <img
          src="/auth-campus-hero.jpg"
          alt="StudentHub campus community"
          className="w-full h-56 sm:h-72 object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent via-60% to-[#FBF0E2] dark:to-[#130E0A]" />
      </div>

      {/* Minimal Floating Top-Right Controls */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 flex items-center gap-2.5">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 bg-[#FFFDF9]/85 dark:bg-[#1E1611]/85 backdrop-blur-md border border-[#EEDCC8]/80 dark:border-[#3A2B22] shadow-xs text-xs font-medium text-[#1F1814] dark:text-[#FAF4EC] hover:bg-[#FFFDF9] dark:hover:bg-[#281E17] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
        >
          <GraduationCap className="h-3.5 w-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
          <span>Home</span>
        </Link>
        <IconButton
          label={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          onClick={toggleTheme}
          className="bg-[#FFFDF9]/85 dark:bg-[#1E1611]/85 backdrop-blur-md border border-[#EEDCC8]/80 dark:border-[#3A2B22] shadow-xs text-[#6E5A4C] dark:text-[#C9B7A8] hover:text-[#1F1814] dark:hover:text-[#FAF4EC]"
        >
          {isDarkMode ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </IconButton>
      </div>

      {isPanelOpen && (
        <div
          onClick={closePanel}
          aria-hidden="true"
          className="fixed inset-0 z-10 bg-[#1F1814]/15 dark:bg-black/45 backdrop-blur-[3px]"
        />
      )}

      {/* Pill sits under "Welcome to StudentHub"; Form unfolds smoothly at Dead Center (left-to-right & top-to-bottom) */}
      <main
        className={`z-20 w-full flex flex-col items-center justify-center ${
          isPanelOpen
            ? "fixed inset-0 p-4 sm:p-6 overflow-y-auto pointer-events-none"
            : "relative px-4 sm:px-6 pt-2 pb-10 lg:p-0 lg:fixed lg:w-auto lg:bottom-8 lg:left-[62%] lg:-translate-x-1/2"
        }`}
      >
        {!isPanelOpen && (
          <div className="lg:hidden text-center mb-4 max-w-xs">
            <h1 className="font-display font-medium text-2xl tracking-tight text-[#1F1814] dark:text-[#FAF4EC]">
              Welcome to StudentHub
            </h1>
            <p className="mt-1.5 text-sm text-[#6E5A4C] dark:text-[#BFA999]">
              Learn, connect, and grow in your calm campus workspace.
            </p>
          </div>
        )}

        <motion.div
          layout={!shouldReduceMotion}
          transition={
            shouldReduceMotion
              ? { duration: 0.05 }
              : { layout: { duration: 0.58, ease: [0.16, 1, 0.3, 1] } }
          }
          className={`pointer-events-auto my-auto bg-[#FFFDF9]/95 dark:bg-[#181310]/95 backdrop-blur-2xl border border-[#EEDCC8]/90 dark:border-[#3A2B22]/90 shadow-[0_24px_60px_-16px_rgba(124,45,18,0.25)] dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.85)] transition-[box-shadow,padding,border-radius] duration-500 ${
            isPanelOpen
              ? "w-full max-w-[420px] rounded-[28px] p-6 sm:p-7"
              : "w-fit rounded-full p-1"
          }`}
        >
          {/* Unified Minimal Rounded Pill Header: Clean compact Sign In / Sign Up */}
          {!linkingState.required && (
            <motion.div
              layout="position"
              className={`flex items-center ${
                isPanelOpen ? "justify-between gap-3" : "justify-center"
              }`}
            >
              {!isForgot ? (
                <div
                  role={isPanelOpen ? "tablist" : undefined}
                  aria-label={isPanelOpen ? "Authentication mode" : undefined}
                  className={
                    isPanelOpen
                      ? "inline-flex items-center rounded-full p-1 bg-[#F3E8DC]/85 dark:bg-[#241C17] border border-[#E7D6C4]/70 dark:border-[#3A2B22]"
                      : "inline-flex items-center gap-0.5"
                  }
                >
                  {(["signin", "signup"] as const).map((tab) => {
                    const selected = isPanelOpen && activeTab === tab;
                    const label = tab === "signin" ? "Sign in" : "Sign up";

                    if (!isPanelOpen) {
                      const isPrimaryCta = tab === "signup";
                      return (
                        <motion.button
                          key={tab}
                          type="button"
                          whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                          whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          onClick={() => openPanel(tab)}
                          className={`inline-flex items-center justify-center rounded-full text-[13px] font-medium leading-none tracking-[-0.01em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                            isPrimaryCta
                              ? "px-4 py-2 bg-[#1F1814] hover:bg-[#332720] text-[#FFFDF9] dark:bg-[#ECEAE6] dark:hover:bg-white dark:text-[#14110F] shadow-xs"
                              : "px-3.5 py-2 text-[#5E4A3E] hover:text-[#1F1814] dark:text-[#A39589] dark:hover:text-[#FAF4EC]"
                          }`}
                        >
                          {label}
                        </motion.button>
                      );
                    }

                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => switchMode(tab)}
                        className={`relative px-3.5 py-1.5 rounded-full text-[13px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                          selected
                            ? "text-[#FFFDF9] dark:text-[#14110F]"
                            : "text-[#6E5A4C] dark:text-[#A39589] hover:text-[#1F1814] dark:hover:text-[#FAF4EC]"
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="auth-active-tab"
                            transition={
                              shouldReduceMotion
                                ? { duration: 0.05 }
                                : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
                            }
                            className="absolute inset-0 rounded-full bg-[#1F1814] dark:bg-[#ECEAE6] shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="text-xs font-semibold uppercase tracking-wider text-[#C2410C] dark:text-[#FB923C]">
                  Password Recovery
                </span>
              )}

              <AnimatePresence>
                {isPanelOpen && (
                  <motion.div
                    key="auth-close-btn"
                    initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                    transition={{ duration: shouldReduceMotion ? 0.05 : 0.3, ease: "easeOut" }}
                  >
                    <IconButton
                      label="Close authentication form"
                      onClick={closePanel}
                      className="h-8 w-8 rounded-full bg-[#FAF3EB] dark:bg-[#241C17] border border-[#E7D6C4] dark:border-[#3A2B22] text-[#6E5A4C] dark:text-[#C9B7A8] hover:text-[#1F1814] dark:hover:text-[#FAF4EC]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </IconButton>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Smooth Top-to-Down Unfolding Form Area Right In Place */}
          <AnimatePresence initial={false}>
            {isPanelOpen && (
              <motion.div
                key="auth-unfold-body"
                role="region"
                aria-label="Authentication form"
                initial={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 0, height: 0, clipPath: "inset(0% 0% 100% 0%)" }
                }
                animate={{ opacity: 1, height: "auto", clipPath: "inset(0% 0% 0% 0%)" }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, height: 0, clipPath: "inset(0% 0% 100% 0%)" }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0.05 }
                    : {
                        height: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
                        clipPath: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
                        opacity: { duration: 0.45, ease: "easeOut" },
                      }
                }
                className="overflow-hidden"
              >
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0.05 }
                      : { duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }
                  }
                  className={linkingState.required ? "" : "pt-5"}
                >

                {linkingState.required ? (
            <div className="text-center space-y-4 py-4">
              <div className="mx-auto h-12 w-12 rounded-xl bg-[#FFF1E2] dark:bg-[#2E1E14] border border-[#FAD7B4] dark:border-[#523422] shadow-xs flex items-center justify-center">
                <LogIn className="h-5 w-5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
              </div>
              <h1
                id="auth-dialog-title"
                className="text-2xl font-semibold tracking-tight text-[#1F1814] dark:text-[#FAF4EC]"
              >
                Account linking required
              </h1>
              <p className="text-sm text-[#6E5A4C] dark:text-[#BFA999]">
                Sign in with your email and password first to link your{" "}
                {linkingState.method || "social"} login.
              </p>
              <Button
                type="button"
                className="w-full rounded-xl h-11 bg-[#EA580C] hover:bg-[#DC4B08] text-white"
                onClick={() => setLinkingState({ required: false, method: null })}
              >
                Continue to Sign in
              </Button>
            </div>
          ) : (
            <>
              <motion.div
                key={activeTab}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0.05 : 0.36, ease: [0.16, 1, 0.3, 1] }}
                className="text-center mb-5"
              >
                <div className="mx-auto mb-3 h-11 w-11 rounded-xl bg-[#FFF1E2] dark:bg-[#2E1E14] border border-[#FAD7B4] dark:border-[#523422] shadow-xs flex items-center justify-center text-[#EA580C] dark:text-[#FB923C]">
                  <BadgeIcon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1
                  id="auth-dialog-title"
                  className="font-display font-medium text-2xl sm:text-[26px] tracking-tight text-[#1F1814] dark:text-[#FAF4EC] leading-tight"
                >
                  {headingText}
                </h1>
                <p className="mt-1.5 text-sm text-[#6E5A4C] dark:text-[#BFA999] leading-relaxed max-w-[320px] mx-auto">
                  {subtitleText}
                </p>
              </motion.div>

              {authErrorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error-fg)] flex items-start gap-2"
                >
                  <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{authErrorMsg}</span>
                </div>
              )}

              <form onSubmit={handleAuth} className="flex flex-col" noValidate>
                <AnimatePresence initial={false}>
                  {isSignUp && (
                    <motion.div
                      key="fullname-field"
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0.05 }
                          : {
                              height: { duration: 0.48, ease: [0.16, 1, 0.3, 1] },
                              opacity: { duration: 0.32, ease: "easeOut" },
                            }
                      }
                      className="overflow-hidden"
                    >
                      <div className="pb-3.5">
                        <label htmlFor="auth-fullname" className="sr-only">
                          Full Name
                        </label>
                        <div className="relative flex items-center rounded-xl bg-[#FAF3EB]/90 dark:bg-[#241B15]/90 border border-[#E7D6C4] dark:border-[#3A2B22] focus-within:bg-[#FFFDF9] dark:focus-within:bg-[#2B2019] focus-within:border-[#EA580C] dark:focus-within:border-[#FB923C] focus-within:ring-2 focus-within:ring-[#EA580C]/20 transition-all">
                          <User
                            className="ml-3.5 h-4 w-4 text-[#8A7566] dark:text-[#9E8B7E] shrink-0"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-fullname"
                            type="text"
                            placeholder="Full name"
                            autoComplete="name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required={isSignUp}
                            className="w-full h-11 bg-transparent px-3 text-sm text-[#1F1814] dark:text-[#FAF4EC] placeholder:text-[#8A7566] dark:placeholder:text-[#9E8B7E] outline-none"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="pb-3.5">
                  <label htmlFor="auth-email" className="sr-only">
                    Email address
                  </label>
                  <div
                    className={`relative flex items-center rounded-xl bg-[#FAF3EB]/90 dark:bg-[#241B15]/90 border transition-all focus-within:bg-[#FFFDF9] dark:focus-within:bg-[#2B2019] focus-within:ring-2 ${
                      emailError
                        ? "border-[var(--status-error-fg)] focus-within:border-[var(--status-error-fg)] focus-within:ring-error/20"
                        : "border-[#E7D6C4] dark:border-[#3A2B22] focus-within:border-[#EA580C] dark:focus-within:border-[#FB923C] focus-within:ring-[#EA580C]/20"
                    }`}
                  >
                    <Mail
                      className="ml-3.5 h-4 w-4 text-[#8A7566] dark:text-[#9E8B7E] shrink-0"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      placeholder="Email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError(false);
                      }}
                      onBlur={handleEmailBlur}
                      aria-invalid={emailError || undefined}
                      required
                      className="w-full h-11 bg-transparent px-3 pr-9 text-sm text-[#1F1814] dark:text-[#FAF4EC] placeholder:text-[#8A7566] dark:placeholder:text-[#9E8B7E] outline-none"
                    />
                    {isEmailValid && email.length > 0 && (
                      <Check
                        className="mr-3.5 h-4 w-4 text-[var(--status-success-fg)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  {emailError && (
                    <p
                      role="alert"
                      className="mt-1.5 text-xs text-[var(--status-error-fg)] flex items-center gap-1"
                    >
                      <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Please enter a valid email address.
                    </p>
                  )}
                </div>

                {!isForgot && (
                  <div>
                    <label htmlFor="auth-password" className="sr-only">
                      Password
                    </label>
                    <div className="relative flex items-center rounded-xl bg-[#FAF3EB]/90 dark:bg-[#241B15]/90 border border-[#E7D6C4] dark:border-[#3A2B22] focus-within:bg-[#FFFDF9] dark:focus-within:bg-[#2B2019] focus-within:border-[#EA580C] dark:focus-within:border-[#FB923C] focus-within:ring-2 focus-within:ring-[#EA580C]/20 transition-all">
                      <Lock
                        className="ml-3.5 h-4 w-4 text-[#8A7566] dark:text-[#9E8B7E] shrink-0"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Password"
                        autoComplete={isSignUp ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full h-11 bg-transparent px-3 pr-10 text-sm text-[#1F1814] dark:text-[#FAF4EC] placeholder:text-[#8A7566] dark:placeholder:text-[#9E8B7E] outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword(!showPassword)}
                        className="mr-2.5 p-1.5 text-[#8A7566] dark:text-[#9E8B7E] hover:text-[#1F1814] dark:hover:text-[#FAF4EC] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isSignIn && (
                        <motion.div
                          key="forgot-row"
                          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          transition={
                            shouldReduceMotion
                              ? { duration: 0.05 }
                              : {
                                  height: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
                                  opacity: { duration: 0.28, ease: "easeOut" },
                                }
                          }
                          className="overflow-hidden"
                        >
                          <div className="flex justify-end pt-2">
                            <button
                              type="button"
                              onClick={() => switchMode("forgot")}
                              className="text-xs font-medium text-[#7C6657] dark:text-[#BFA999] hover:text-[#C2410C] dark:hover:text-[#FB923C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded px-1"
                            >
                              Forgot password?
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {isSignUp && password.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        <div className="flex gap-1 h-1">
                          {[1, 2, 3, 4].map((level) => (
                            <div
                              key={level}
                              className="flex-1 rounded-full transition-colors duration-200"
                              style={{
                                backgroundColor:
                                  level <= pwScore ? pwColor : "var(--border-default)",
                              }}
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span style={{ color: pwColor }}>{missingRequirement}</span>
                          <span className="font-semibold" style={{ color: pwColor }}>
                            {pwStrengthText}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <AnimatePresence initial={false}>
                  {isSignUp && (
                    <motion.div
                      key="consent-field"
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0.05 }
                          : {
                              height: { duration: 0.48, ease: [0.16, 1, 0.3, 1] },
                              opacity: { duration: 0.32, ease: "easeOut" },
                            }
                      }
                      className="overflow-hidden"
                    >
                      <div className="pt-3.5 space-y-2">
                        <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-[#6E5A4C] dark:text-[#BFA999] leading-snug">
                          <input
                            id="consent"
                            type="checkbox"
                            checked={consent}
                            onChange={(e) => {
                              setConsent(e.target.checked);
                              if (e.target.checked) setConsentError(false);
                            }}
                            className="mt-0.5 h-4 w-4 rounded border-[#E7D6C4] accent-[#EA580C] cursor-pointer shrink-0"
                          />
                          <span>
                            I agree to the{" "}
                            <Link
                              to="/terms"
                              className="text-[#1F1814] dark:text-[#FAF4EC] font-medium underline underline-offset-2 hover:text-[#EA580C]"
                            >
                              Terms
                            </Link>{" "}
                            and{" "}
                            <Link
                              to="/privacy"
                              className="text-[#1F1814] dark:text-[#FAF4EC] font-medium underline underline-offset-2 hover:text-[#EA580C]"
                            >
                              Privacy Policy
                            </Link>
                          </span>
                        </label>
                        {consentError && (
                          <p role="alert" className="text-xs text-[var(--status-error-fg)]">
                            Please accept the Terms and Privacy Policy to continue.
                          </p>
                        )}

                        {turnstileSiteKey && (
                          <Turnstile
                            siteKey={turnstileSiteKey}
                            onSuccess={(token) => setCaptchaToken(token)}
                            options={{ size: "invisible" }}
                          />
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="pt-3.5">
                  <Button
                    type="submit"
                    disabled={formLoading}
                    className="w-full h-11 rounded-xl bg-[#EA580C] hover:bg-[#D44A07] text-white dark:bg-[#F97316] dark:hover:bg-[#EA580C] font-medium text-sm shadow-sm transition-all"
                  >
                    {formLoading ? (
                      <span className="inline-flex items-center gap-2">
                        <Spinner size="sm" />
                        <span>
                          {isForgot
                            ? "Sending link..."
                            : isSignUp
                            ? "Creating account..."
                            : "Signing in..."}
                        </span>
                      </span>
                    ) : isForgot ? (
                      "Send reset link"
                    ) : isSignUp ? (
                      "Create Account"
                    ) : (
                      "Get Started"
                    )}
                  </Button>
                </div>

                {isForgot && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C6657] dark:text-[#BFA999] hover:text-[#1F1814] dark:hover:text-[#FAF4EC] transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Back to sign in
                    </button>
                  </div>
                )}
              </form>

              {!isForgot && (
                <>
                  <div className="my-4 flex items-center gap-3">
                    <div className="flex-1 border-t border-dotted border-[#E7D6C4] dark:border-[#3A2B22]" />
                    <span className="text-xs text-[#8A7566] dark:text-[#9E8B7E]">Or sign in with</span>
                    <div className="flex-1 border-t border-dotted border-[#E7D6C4] dark:border-[#3A2B22]" />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      {
                        id: "google",
                        label: "Continue with Google",
                        icon: SiGoogle,
                        colorClass: "text-[#DB4437]",
                      },
                      {
                        id: "github",
                        label: "Continue with GitHub",
                        icon: SiGithub,
                        colorClass: "text-[#1F1814] dark:text-[#FAF4EC]",
                      },
                      {
                        id: "linkedin",
                        label: "Continue with LinkedIn",
                        icon: FaLinkedin,
                        colorClass: "text-[#0A66C2]",
                      },
                    ].map((provider) => (
                      <button
                        key={provider.id}
                        type="button"
                        aria-label={provider.label}
                        onClick={() => handleSocialLogin(provider.id)}
                        className="h-11 rounded-xl bg-[#FAF3EB]/90 dark:bg-[#241B15]/90 border border-[#E7D6C4] dark:border-[#3A2B22] shadow-xs hover:bg-[#F3E6D8] dark:hover:bg-[#2D211A] flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                      >
                        <provider.icon
                          className={`h-[18px] w-[18px] ${provider.colorClass}`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>

                  <p className="mt-4 text-center text-xs text-[#6E5A4C] dark:text-[#BFA999]">
                    {isSignIn ? (
                      <>
                        Don&apos;t have an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchMode("signup")}
                          className="font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline underline-offset-2"
                        >
                          Create one
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchMode("signin")}
                          className="font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline underline-offset-2"
                        >
                          Sign in
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}
            </>
          )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </main>
    </div>
  );
};

export default Auth;
