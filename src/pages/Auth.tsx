import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { Turnstile } from "@marsidev/react-turnstile";
import { motion, useReducedMotion } from "framer-motion";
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
    } else if (urlMode === "signin") {
      setActiveTab("signin");
    }
  }, [urlMode]);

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
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col bg-gradient-to-b from-[#DCEEFF] via-[#EEF6FF] to-[#F8FAFC] dark:from-[#0E1729] dark:via-[#0B1220] dark:to-[#0B0F17] text-foreground">
      {/* Subtle atmospheric concentric arc behind the centered card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center overflow-hidden"
      >
        <div className="h-[680px] w-[680px] rounded-full border border-white/80 dark:border-white/[0.06] bg-white/15 dark:bg-white/[0.015] blur-[0.5px]" />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary group"
        >
          <div className="h-8 w-8 rounded-lg bg-[#0F172A] dark:bg-primary text-white flex items-center justify-center shadow-xs transition-transform group-hover:scale-105">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display font-medium text-lg tracking-tight text-foreground">
            StudentHub
          </span>
        </Link>

        <IconButton
          label={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          onClick={toggleTheme}
          className="bg-surface/70 backdrop-blur-sm border border-border/60 text-muted-foreground hover:text-foreground"
        >
          {isDarkMode ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </IconButton>
      </header>

      {/* Centered Clean Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <motion.div
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[420px] rounded-3xl border border-white/90 dark:border-white/10 bg-gradient-to-b from-[#EAF5FF]/95 via-white/95 to-white dark:from-[#162033]/95 dark:via-[#111827]/95 dark:to-[#111827] shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] backdrop-blur-xl p-7 sm:p-8"
        >
          {linkingState.required ? (
            <div className="text-center space-y-4 py-4">
              <div className="mx-auto h-12 w-12 rounded-xl bg-surface border border-border shadow-xs flex items-center justify-center">
                <LogIn className="h-5 w-5 text-primary" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Account linking required
              </h1>
              <p className="text-sm text-muted-foreground">
                Sign in with your email and password first to link your{" "}
                {linkingState.method || "social"} login.
              </p>
              <Button
                type="button"
                className="w-full rounded-xl h-11"
                onClick={() => setLinkingState({ required: false, method: null })}
              >
                Continue to Sign in
              </Button>
            </div>
          ) : (
            <>
              {/* Elevated Icon Badge + Title */}
              <div className="text-center mb-7">
                <div className="mx-auto mb-5 h-12 w-12 rounded-xl bg-surface dark:bg-surface-elevated border border-border/80 shadow-sm flex items-center justify-center text-foreground">
                  <BadgeIcon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="font-display font-medium text-2xl sm:text-[26px] tracking-tight text-foreground leading-tight">
                  {headingText}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-[320px] mx-auto">
                  {subtitleText}
                </p>
              </div>

              {/* Clean Error Alert */}
              {authErrorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error-fg)] flex items-start gap-2"
                >
                  <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{authErrorMsg}</span>
                </div>
              )}

              <form onSubmit={handleAuth} className="space-y-3.5" noValidate>
                {/* Full Name (Sign Up only) */}
                {isSignUp && (
                  <div>
                    <label htmlFor="auth-fullname" className="sr-only">
                      Full Name
                    </label>
                    <div className="relative flex items-center rounded-xl bg-surface-muted/80 dark:bg-surface-muted/60 border border-border/70 focus-within:bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                      <User
                        className="ml-3.5 h-4 w-4 text-muted-foreground shrink-0"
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
                        className="w-full h-11 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Email Input */}
                <div>
                  <label htmlFor="auth-email" className="sr-only">
                    Email address
                  </label>
                  <div
                    className={`relative flex items-center rounded-xl bg-surface-muted/80 dark:bg-surface-muted/60 border transition-all focus-within:bg-surface focus-within:ring-2 ${
                      emailError
                        ? "border-[var(--status-error-fg)] focus-within:border-[var(--status-error-fg)] focus-within:ring-error/20"
                        : "border-border/70 focus-within:border-primary focus-within:ring-primary/20"
                    }`}
                  >
                    <Mail
                      className="ml-3.5 h-4 w-4 text-muted-foreground shrink-0"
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
                      className="w-full h-11 bg-transparent px-3 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none"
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

                {/* Password Input (Sign In / Sign Up) */}
                {!isForgot && (
                  <div>
                    <label htmlFor="auth-password" className="sr-only">
                      Password
                    </label>
                    <div className="relative flex items-center rounded-xl bg-surface-muted/80 dark:bg-surface-muted/60 border border-border/70 focus-within:bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                      <Lock
                        className="ml-3.5 h-4 w-4 text-muted-foreground shrink-0"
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
                        className="w-full h-11 bg-transparent px-3 pr-10 text-sm text-foreground placeholder:text-muted-foreground outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword(!showPassword)}
                        className="mr-2.5 p-1.5 text-muted-foreground hover:text-foreground rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {/* Forgot Password Link (Sign In) */}
                    {isSignIn && (
                      <div className="flex justify-end mt-2">
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}

                    {/* Password Strength Bar (Sign Up) */}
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

                {/* Terms Consent & Turnstile (Sign Up) */}
                {isSignUp && (
                  <div className="pt-1 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-muted-foreground leading-snug">
                      <input
                        id="consent"
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => {
                          setConsent(e.target.checked);
                          if (e.target.checked) setConsentError(false);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer shrink-0"
                      />
                      <span>
                        I agree to the{" "}
                        <Link
                          to="/terms"
                          className="text-foreground font-medium underline underline-offset-2 hover:text-primary"
                        >
                          Terms
                        </Link>{" "}
                        and{" "}
                        <Link
                          to="/privacy"
                          className="text-foreground font-medium underline underline-offset-2 hover:text-primary"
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
                )}

                {/* Primary Submit CTA */}
                <div className="pt-1">
                  <Button
                    type="submit"
                    disabled={formLoading}
                    className="w-full h-11 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white dark:bg-primary dark:hover:bg-primary-hover dark:text-primary-foreground font-medium text-sm shadow-sm transition-all"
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
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Back to sign in
                    </button>
                  </div>
                )}
              </form>

              {/* Social OAuth Providers + Mode Switch */}
              {!isForgot && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="flex-1 border-t border-dotted border-border" />
                    <span className="text-xs text-muted-foreground">Or sign in with</span>
                    <div className="flex-1 border-t border-dotted border-border" />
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
                        colorClass: "text-foreground",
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
                        className="h-11 rounded-xl bg-surface dark:bg-surface-muted/70 border border-border/80 shadow-xs hover:bg-muted/60 hover:border-border-strong flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <provider.icon
                          className={`h-[18px] w-[18px] ${provider.colorClass}`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>

                  <p className="mt-6 text-center text-xs text-muted-foreground">
                    {isSignIn ? (
                      <>
                        Don&apos;t have an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchMode("signup")}
                          className="font-semibold text-foreground hover:text-primary hover:underline underline-offset-2"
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
                          className="font-semibold text-foreground hover:text-primary hover:underline underline-offset-2"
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
      </main>
    </div>
  );
};

export default Auth;
