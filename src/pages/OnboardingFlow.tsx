import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { fetchPublicInstitutionalConfig, InstitutionalStructure } from "@/hooks/useAdminGovernance";
import {
  applyClientUxPreferences,
  fetchOnboardingState,
  fetchUserUxPreferences,
  saveOnboardingState,
  updateUserUxPreferences,
} from "@/hooks/usePhase9Ux";
import { TagChipInput } from "@/components/profile/TagChipInput";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  Compass,
  GraduationCap,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  User as UserIcon,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";

const TOTAL_STAGES = 7;

const STAGE_META = [
  { step: 1, key: "welcome", label: "Welcome", optional: false, icon: Sparkles },
  { step: 2, key: "basic_profile", label: "Basic Profile", optional: true, icon: UserIcon },
  { step: 3, key: "academic_info", label: "Academic Info", optional: true, icon: GraduationCap },
  { step: 4, key: "skills_interests", label: "Skills & Interests", optional: true, icon: BookOpen },
  { step: 5, key: "learning_prefs", label: "Learning Preferences", optional: true, icon: Sliders },
  { step: 6, key: "career_interests", label: "Career Interests", optional: true, icon: Briefcase },
  { step: 7, key: "platform_intro", label: "Platform Tour", optional: true, icon: Compass },
];

const TECH_SKILL_SUGGESTIONS = [
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Java",
  "C++",
  "SQL",
  "Data Structures",
  "Machine Learning",
];

const SOFT_SKILL_SUGGESTIONS = [
  "Communication",
  "Team Collaboration",
  "Technical Writing",
  "Problem Solving",
  "Leadership",
  "Public Speaking",
  "Time Management",
];

const TECH_STACK_SUGGESTIONS = [
  "Next.js",
  "Docker",
  "MongoDB",
  "PostgreSQL",
  "Git & GitHub",
  "AWS",
  "PyTorch",
  "Tailwind CSS",
];

const LEARNING_INTEREST_SUGGESTIONS = [
  "Web Development",
  "AI & Data Science",
  "System Design",
  "Competitive Programming",
  "Cloud & DevOps",
  "Open Source",
  "UI/UX Design",
  "Research",
];

const CAREER_INTEREST_SUGGESTIONS = [
  "Software Engineering",
  "Full-Stack Development",
  "Data Science / ML",
  "Product Management",
  "Cloud / DevOps Engineering",
  "Cybersecurity",
  "Research & Higher Studies",
];

const DOMAIN_SUGGESTIONS = [
  "FinTech",
  "EdTech",
  "HealthTech",
  "Developer Tools",
  "Cloud Infrastructure",
  "SaaS & Enterprise",
  "E-Commerce",
];

const STUDY_FORMAT_OPTIONS = [
  "Hands-on Projects",
  "Live Interactive Classrooms",
  "Peer Study Groups",
  "Structured Notes & Roadmaps",
  "Practice Quizzes & Mock Interviews",
];

const SIX_MONTH_GOALS = [
  "Crack Placements",
  "Build a Strong Resume",
  "Learn New Skills",
  "Find an Internship",
  "Connect with Mentors",
  "Improve Interview Confidence",
];

const PLATFORM_MODULES = [
  {
    title: "Learning Workspace",
    desc: "Organize semester subjects, structured personal notes, study plans, and tasks.",
    href: "/learning",
    icon: BookOpen,
  },
  {
    title: "Communities",
    desc: "Join subject spaces, share threads, and ask or answer peer Q&A questions.",
    href: "/communities",
    icon: Users,
  },
  {
    title: "People & Connections",
    desc: "Discover peers by department and skills, connect, and collaborate in study groups.",
    href: "/people",
    icon: UserIcon,
  },
  {
    title: "Virtual Classrooms",
    desc: "Attend live classrooms or spin up instant peer study rooms with whiteboards.",
    href: "/classrooms",
    icon: Video,
  },
  {
    title: "Events & Calendar",
    desc: "Discover workshops, register for campus events, and manage your unified schedule.",
    href: "/events",
    icon: Calendar,
  },
  {
    title: "Opportunities",
    desc: "Explore internships, placement drives, eligibility, and application tracking.",
    href: "/opportunities",
    icon: Briefcase,
  },
  {
    title: "AI Assistant",
    desc: "Contextual study explanations, document Q&A, quiz help, and career preparation.",
    href: "/ai-assistant",
    icon: Sparkles,
  },
];

export const OnboardingFlow = () => {
  const { user, fetchUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldReduceMotion = useReducedMotion();
  const didInitRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [step, setStep] = useState(1);
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [skippedSteps, setSkippedSteps] = useState<string[]>([]);
  const [instConfig, setInstConfig] = useState<InstitutionalStructure | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Stage 2: Basic Profile Information
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");

  // Stage 3: Academic Information
  const [university, setUniversity] = useState("");
  const [department, setDepartment] = useState("");
  const [degree, setDegree] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [semester, setSemester] = useState("");
  const [section, setSection] = useState("");
  const [batch, setBatch] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [institutionVerified, setInstitutionVerified] = useState(false);

  // Stage 4: Skills & Interests
  const [technicalSkills, setTechnicalSkills] = useState<string[]>([]);
  const [nonTechnicalSkills, setNonTechnicalSkills] = useState<string[]>([]);
  const [learningInterests, setLearningInterests] = useState<string[]>([]);
  const [preferredTechnologies, setPreferredTechnologies] = useState<string[]>([]);

  // Stage 5: Learning Preferences
  const [primaryGoal, setPrimaryGoal] = useState("Placement & Career Prep");
  const [learningStyle, setLearningStyle] = useState("Mix of Both");
  const [timeAvailability, setTimeAvailability] = useState("5-10 hrs");
  const [preferredFormats, setPreferredFormats] = useState<string[]>(["Hands-on Projects"]);
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [layout, setLayout] = useState<"balanced" | "compact" | "focus">("balanced");
  const [reduceMotionPref, setReduceMotionPref] = useState(false);
  const [fontSize, setFontSize] = useState<"default" | "large">("default");

  // Stage 6: Career Interests
  const [targetRole, setTargetRole] = useState("");
  const [careerInterests, setCareerInterests] = useState<string[]>([]);
  const [domainsOfInterest, setDomainsOfInterest] = useState<string[]>([]);
  const [sixMonthGoals, setSixMonthGoals] = useState<string[]>([]);

  useEffect(() => {
    if (didInitRef.current) return;
    let active = true;
    Promise.all([
      fetchPublicInstitutionalConfig().catch(() => null),
      fetchOnboardingState().catch(() => null),
      fetchUserUxPreferences().catch(() => null),
    ]).then(([inst, state, uxRes]) => {
      if (!active) return;
      didInitRef.current = true;
      if (inst) setInstConfig(inst);
      if (state) {
        const u = state.profile || {};
        setAlreadyCompleted(Boolean(state.hasCompletedOnboarding));
        setFullName(u.full_name || user?.full_name || "");
        setUsername(u.username || user?.username || "");
        setAvatarUrl(u.avatar_url || user?.avatar_url || "");
        setBio(u.bio || user?.bio || "");
        setLocation(u.location || user?.location || "");
        setUniversity(u.university || inst?.collegeInfo?.name || "");
        setDepartment(u.department || "");
        setDegree(u.degree || "");
        setAcademicYear(u.academicYear || "");
        setSemester(u.semester || "");
        setSection(u.section || "");
        setBatch(u.batch || "");
        setGraduationYear(u.graduation_year ? String(u.graduation_year) : "");
        setInstitutionVerified(Boolean(u.institutionVerified));

        const sk = Array.isArray(u.skills)
          ? u.skills.map((s: any) => (typeof s === "string" ? s : s?.skillName)).filter(Boolean)
          : [];
        setTechnicalSkills(sk);
        setNonTechnicalSkills(Array.isArray(u.nonTechnicalSkills) ? u.nonTechnicalSkills : []);
        setLearningInterests(Array.isArray(u.interestTags) ? u.interestTags : []);
        setPreferredTechnologies(Array.isArray(u.preferredTechnologies) ? u.preferredTechnologies : []);
        setCareerInterests(Array.isArray(u.careerInterests) ? u.careerInterests : []);
        setDomainsOfInterest(Array.isArray(u.domainsOfInterest) ? u.domainsOfInterest : []);
        setTargetRole(u.careerGoal?.targetRole || "");

        if (state.onboardingPreferences) {
          setPrimaryGoal(state.onboardingPreferences.primary_goal || "Placement & Career Prep");
          setLearningStyle(state.onboardingPreferences.learning_style || "Mix of Both");
          setTimeAvailability(state.onboardingPreferences.time_availability || "5-10 hrs");
          if (Array.isArray(state.onboardingPreferences.preferred_formats)) {
            setPreferredFormats(state.onboardingPreferences.preferred_formats);
          }
          if (Array.isArray(state.onboardingPreferences.six_month_goals)) {
            setSixMonthGoals(state.onboardingPreferences.six_month_goals);
          }
        }
        const prog = state.onboardingProgress;
        const requestedStep = Number(searchParams.get("step") || "0");
        if (requestedStep >= 1 && requestedStep <= TOTAL_STAGES) {
          setStep(requestedStep);
        } else if (prog) {
          setCompletedSteps(Array.isArray(prog.completedSteps) ? prog.completedSteps : []);
          setSkippedSteps(Array.isArray(prog.skippedSteps) ? prog.skippedSteps : []);
          const resumeAt = Math.min(Math.max(1, Number(prog.currentStep || 1)), TOTAL_STAGES);
          setStep(resumeAt);
        }
      } else if (user) {
        setFullName(user.full_name || "");
        setUsername(user.username || "");
        setAvatarUrl(user.avatar_url || "");
      }
      if (uxRes?.userPreferences) {
        setTheme(uxRes.userPreferences.theme || "system");
        setReduceMotionPref(uxRes.userPreferences.reducedMotion === "reduce");
        setFontSize(uxRes.userPreferences.fontSize === "large" ? "large" : "default");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user, searchParams]);

  const departmentOptions = useMemo(() => {
    if (instConfig?.departments?.length) {
      return instConfig.departments.map((d) => `${d.name} (${d.code})`);
    }
    return [
      "Computer Science",
      "Electronics & Communication",
      "Mechanical Engineering",
      "Information Technology",
      "Business Administration",
    ];
  }, [instConfig]);

  const academicYearOptions = useMemo(
    () => (instConfig?.academicYears?.length ? instConfig.academicYears : ["1st Year", "2nd Year", "3rd Year", "Final Year"]),
    [instConfig]
  );

  const semesterOptions = useMemo(
    () => (instConfig?.semesters?.length ? instConfig.semesters : ["Sem 1", "Sem 2", "Sem 3", "Sem 4", "Sem 5", "Sem 6", "Sem 7", "Sem 8"]),
    [instConfig]
  );

  const sectionOptions = useMemo(
    () => (instConfig?.sections?.length ? instConfig.sections : ["A", "B", "C", "D"]),
    [instConfig]
  );

  const batchOptions = useMemo(() => {
    if (instConfig?.batches?.length) {
      const normalized = instConfig.batches
        .map((b: any) => (typeof b === "string" ? b : b?.label || b?.name || ""))
        .filter(Boolean);
      if (normalized.length > 0) return Array.from(new Set(normalized));
    }
    return ["2023-2027", "2024-2028", "2025-2029", "2026-2030"];
  }, [instConfig]);

  const currentMeta = STAGE_META[step - 1] || STAGE_META[0];

  const validateCurrentStage = (): boolean => {
    const errs: Record<string, string> = {};
    if (step === 2) {
      if (fullName.trim() && fullName.trim().length < 2) {
        errs.fullName = "Full name must be at least 2 characters.";
      }
      if (username.trim() && !/^[a-zA-Z0-9_.-]{3,30}$/.test(username.trim())) {
        errs.username = "Username must be 3-30 characters (letters, numbers, dots, hyphens, underscores).";
      }
    }
    if (step === 3 && graduationYear.trim()) {
      const yr = Number(graduationYear);
      if (!Number.isInteger(yr) || yr < 1980 || yr > 2050) {
        errs.graduationYear = "Enter a valid graduation year between 1980 and 2050.";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|gif|webp)$/i.test(file.type)) {
      toast.error("Only JPEG, PNG, GIF, or WEBP images are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Profile photo must be 2MB or smaller.");
      return;
    }
    setUploadingAvatar(true);
    const payload = new FormData();
    payload.append("file", file);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const res = await fetch(`${API_URL}/api/uploads`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: payload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Upload failed");
      setAvatarUrl(data.url);
      toast.success("Profile photo uploaded.");
    } catch (err: any) {
      toast.error(err?.message || "Could not upload profile photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const persistStage = async (
    nextStep: number,
    options: { complete?: boolean; skipCurrent?: boolean; dismissed?: boolean } = {}
  ) => {
    if (!options.skipCurrent && !options.dismissed && !validateCurrentStage()) {
      return;
    }
    setSaving(true);
    try {
      const stageKey = currentMeta.key;
      const nextCompleted = options.skipCurrent
        ? completedSteps.filter((s) => s !== stageKey)
        : Array.from(new Set([...completedSteps, stageKey]));
      const nextSkipped = options.skipCurrent
        ? Array.from(new Set([...skippedSteps, stageKey]))
        : skippedSteps.filter((s) => s !== stageKey);

      const uxPayload = {
        theme,
        reducedMotion: (reduceMotionPref ? "reduce" : "system") as "reduce" | "system",
        fontSize,
      };
      applyClientUxPreferences(uxPayload);

      await saveOnboardingState({
        hasCompletedOnboarding: options.complete ? true : alreadyCompleted ? true : false,
        onboardingProgress: {
          currentStep: nextStep,
          completedSteps: nextCompleted,
          skippedSteps: nextSkipped,
          dismissedBanner: Boolean(options.dismissed),
        },
        onboardingPreferences: {
          primary_goal: primaryGoal,
          learning_style: learningStyle,
          time_availability: timeAvailability,
          preferred_formats: preferredFormats,
          six_month_goals: sixMonthGoals,
          preferred_topics: learningInterests,
        },
        profileUpdates: {
          full_name: fullName.trim() || undefined,
          ...(step === 2 && username.trim() ? { username: username.trim() } : {}),
          avatar_url: avatarUrl || undefined,
          bio: bio.trim(),
          location: location.trim(),
          university: university.trim(),
          department: department.trim(),
          degree: degree.trim(),
          academicYear: academicYear.trim(),
          semester: semester.trim(),
          section: section.trim(),
          batch: batch.trim(),
          graduation_year: graduationYear.trim() ? Number(graduationYear) : null,
          interestTags: learningInterests,
          nonTechnicalSkills,
          preferredTechnologies,
          careerInterests,
          domainsOfInterest,
          careerGoal: {
            targetRole: targetRole.trim(),
            targetSkills: preferredTechnologies,
          },
          skills: technicalSkills.map((skillName) => ({ skillName })),
        },
        dashboardPreferences: {
          layout,
          preferredSubjects: learningInterests,
        },
      });
      if (step === 5 || options.complete) {
        await updateUserUxPreferences(uxPayload).catch(() => null);
      }

      setCompletedSteps(nextCompleted);
      setSkippedSteps(nextSkipped);

      if (options.complete) {
        setAlreadyCompleted(true);
        await fetchUser();
        toast.success("Onboarding completed! Your workspace is personalized.");
        navigate("/dashboard");
      } else if (options.dismissed) {
        await fetchUser();
        navigate("/dashboard");
      } else {
        setStep(nextStep);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save onboarding progress");
    } finally {
      setSaving(false);
    }
  };

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const progressPct = Math.round((step / TOTAL_STAGES) * 100);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b bg-card/70 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            {step > 1 ? (
              <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={saving}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            ) : (
              <Badge variant="outline">StudentHub Setup</Badge>
            )}
            <span className="text-xs font-medium text-muted-foreground truncate">
              Stage {step} of {TOTAL_STAGES}: {currentMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {currentMeta.optional && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  step === TOTAL_STAGES
                    ? persistStage(TOTAL_STAGES, { complete: true, skipCurrent: true })
                    : persistStage(Math.min(step + 1, TOTAL_STAGES), { skipCurrent: true })
                }
                disabled={saving}
              >
                {step === TOTAL_STAGES ? "Skip Introduction" : "Skip this step"}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => persistStage(step, { dismissed: true })}
              disabled={saving}
            >
              {alreadyCompleted ? "Back to Dashboard" : "Finish Later"}
            </Button>
          </div>
        </div>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-3 space-y-2">
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STAGE_META.map((m) => {
              const done = completedSteps.includes(m.key);
              const active = m.step === step;
              return (
                <button
                  key={m.step}
                  type="button"
                  onClick={() => setStep(m.step)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap border transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : done
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {done && !active && <CheckCircle2 className="h-3 w-3" />}
                  <span>
                    {m.step}. {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-3xl space-y-4">
          {alreadyCompleted && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                Onboarding is already complete — any updates here refine your saved profile.
              </span>
              <Link to="/settings" className="text-primary font-medium underline underline-offset-2">
                Edit in Profile Settings
              </Link>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <Card>
                <CardContent className="p-6 sm:p-8 space-y-6">
                  {step === 1 && (
                    <div className="space-y-5 text-center sm:text-left">
                      <Badge className="bg-primary/10 text-primary border-primary/20" variant="outline">
                        Welcome to StudentHub
                      </Badge>
                      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
                        Hey {fullName?.split(" ")[0] || user?.username || "there"}, let&apos;s tailor your workspace
                      </h1>
                      <p className="text-muted-foreground">
                        In 7 quick stages you can set up your profile, academic details, technical &amp; soft skills, learning preferences, and career interests. All steps after Welcome are optional, saved automatically as you progress, and editable anytime in Settings.
                      </p>
                      <div className="grid sm:grid-cols-3 gap-3 text-left pt-2">
                        <div className="p-3.5 rounded-xl border bg-muted/30">
                          <p className="text-sm font-semibold">Learn &amp; Practice</p>
                          <p className="text-xs text-muted-foreground mt-1">Study workspaces, quizzes, and live virtual classrooms.</p>
                        </div>
                        <div className="p-3.5 rounded-xl border bg-muted/30">
                          <p className="text-sm font-semibold">Communities &amp; Events</p>
                          <p className="text-xs text-muted-foreground mt-1">Connect with peers, mentors, and campus organizations.</p>
                        </div>
                        <div className="p-3.5 rounded-xl border bg-muted/30">
                          <p className="text-sm font-semibold">Career Readiness</p>
                          <p className="text-xs text-muted-foreground mt-1">ATS resumes, interview prep, and placement drives.</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-2xl font-bold">Basic Profile Information</h2>
                        <p className="text-sm text-muted-foreground">Help classmates recognize you in discussions and study rooms.</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl border bg-muted/20">
                        <Avatar className="h-16 w-16 border">
                          <AvatarImage src={avatarUrl || ""} />
                          <AvatarFallback className="text-lg font-semibold">
                            {(fullName || username || "S").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-avatar" className="cursor-pointer">
                            <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors">
                              {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                              Upload Profile Photo (Optional)
                            </span>
                          </Label>
                          <input
                            id="onb-avatar"
                            type="file"
                            accept="image/jpeg,image/png,image/gif,image/webp"
                            className="hidden"
                            onChange={handleAvatarUpload}
                            disabled={uploadingAvatar}
                          />
                          <p className="text-[11px] text-muted-foreground">JPEG, PNG, GIF, or WEBP up to 2MB.</p>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-fullname">Full Name</Label>
                          <Input id="onb-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Alex Johnson" />
                          {fieldErrors.fullName && <p className="text-xs text-destructive">{fieldErrors.fullName}</p>}
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-username">Username</Label>
                          <Input id="onb-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="alex_j" />
                          {fieldErrors.username && <p className="text-xs text-destructive">{fieldErrors.username}</p>}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="onb-location">City / Campus Location</Label>
                        <Input id="onb-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Bengaluru, IN" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="onb-bio">Short Bio</Label>
                        <Textarea id="onb-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="CS undergrad interested in distributed systems and AI." />
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-2xl font-bold">Academic Information</h2>
                          <p className="text-sm text-muted-foreground">
                            Saved to your student profile and editable anytime.
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            institutionVerified
                              ? "gap-1 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                              : "gap-1 text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10"
                          }
                        >
                          {institutionVerified ? (
                            <>
                              <ShieldCheck className="h-3.5 w-3.5" /> Verified Official Record
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="h-3.5 w-3.5" /> Self-Reported (Unverified)
                            </>
                          )}
                        </Badge>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-university">College / University</Label>
                          <Input id="onb-university" value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="Your College or University" />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-department">Department</Label>
                          <Input
                            id="onb-department"
                            list="onb-dept-list"
                            value={department}
                            onChange={(e) => setDepartment(e.target.value)}
                            placeholder="Computer Science"
                          />
                          <datalist id="onb-dept-list">
                            {departmentOptions.map((d) => (
                              <option key={d} value={d} />
                            ))}
                          </datalist>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-degree">Degree / Program</Label>
                          <Input id="onb-degree" value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="B.Tech / B.S." />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-year">Academic Year</Label>
                          <select
                            id="onb-year"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={academicYear}
                            onChange={(e) => setAcademicYear(e.target.value)}
                          >
                            <option value="">Select year</option>
                            {academicYearOptions.map((y) => (
                              <option key={y} value={y}>{y}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-semester">Semester</Label>
                          <select
                            id="onb-semester"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={semester}
                            onChange={(e) => setSemester(e.target.value)}
                          >
                            <option value="">Select semester</option>
                            {semesterOptions.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-section">Section</Label>
                          <select
                            id="onb-section"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={section}
                            onChange={(e) => setSection(e.target.value)}
                          >
                            <option value="">Select section</option>
                            {sectionOptions.map((sec) => (
                              <option key={sec} value={sec}>{sec}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-batch">Batch (Where Applicable)</Label>
                          <Input
                            id="onb-batch"
                            list="onb-batch-list"
                            value={batch}
                            onChange={(e) => setBatch(e.target.value)}
                            placeholder="e.g., 2023-2027"
                          />
                          <datalist id="onb-batch-list">
                            {batchOptions.map((b) => (
                              <option key={b} value={b} />
                            ))}
                          </datalist>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-grad">Graduation Year</Label>
                          <Input id="onb-grad" type="number" value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)} placeholder="2027" />
                          {fieldErrors.graduationYear && <p className="text-xs text-destructive">{fieldErrors.graduationYear}</p>}
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Skills &amp; Interests</h2>
                        <p className="text-sm text-muted-foreground">
                          Add skills, technologies, and learning interests. Duplicate values are automatically filtered, and entries power peer discovery and recommendations.
                        </p>
                      </div>

                      <TagChipInput
                        id="onb-tech-skills"
                        label="Technical Skills"
                        value={technicalSkills}
                        onChange={setTechnicalSkills}
                        placeholder="Add technical skill (e.g., TypeScript) and press Enter"
                        suggestions={TECH_SKILL_SUGGESTIONS}
                      />

                      <TagChipInput
                        id="onb-soft-skills"
                        label="Non-Technical Skills"
                        value={nonTechnicalSkills}
                        onChange={setNonTechnicalSkills}
                        placeholder="Add soft skill (e.g., Communication) and press Enter"
                        suggestions={SOFT_SKILL_SUGGESTIONS}
                      />

                      <TagChipInput
                        id="onb-preferred-tech"
                        label="Preferred Technologies & Tools"
                        value={preferredTechnologies}
                        onChange={setPreferredTechnologies}
                        placeholder="Add framework or tool (e.g., Docker) and press Enter"
                        suggestions={TECH_STACK_SUGGESTIONS}
                      />

                      <TagChipInput
                        id="onb-learning-interests"
                        label="Learning Interests"
                        value={learningInterests}
                        onChange={setLearningInterests}
                        placeholder="Add topic you want to learn and press Enter"
                        suggestions={LEARNING_INTEREST_SUGGESTIONS}
                      />
                    </div>
                  )}

                  {step === 5 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Learning Preferences</h2>
                        <p className="text-sm text-muted-foreground">
                          Tell StudentHub how you prefer to study and configure workspace comfort options.
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-primary-goal">Primary Learning Goal</Label>
                          <select
                            id="onb-primary-goal"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={primaryGoal}
                            onChange={(e) => setPrimaryGoal(e.target.value)}
                          >
                            <option value="Placement & Career Prep">Placement &amp; Career Prep</option>
                            <option value="Study Resources & Notes">Study Resources &amp; Notes</option>
                            <option value="Networking & Community">Networking &amp; Community</option>
                            <option value="Internships & Opportunities">Internships &amp; Opportunities</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-style">Preferred Learning Style</Label>
                          <select
                            id="onb-style"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={learningStyle}
                            onChange={(e) => setLearningStyle(e.target.value)}
                          >
                            <option value="Solo, Focused Study">Solo, Focused Study</option>
                            <option value="Group Study & Discussion">Group Study &amp; Discussion</option>
                            <option value="Mix of Both">Mix of Both</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-time">Weekly Study Availability</Label>
                          <select
                            id="onb-time"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={timeAvailability}
                            onChange={(e) => setTimeAvailability(e.target.value)}
                          >
                            <option value="Less than 5 hrs">Less than 5 hrs</option>
                            <option value="5-10 hrs">5-10 hrs</option>
                            <option value="10-20 hrs">10-20 hrs</option>
                            <option value="20+ hrs">20+ hrs</option>
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-theme">Theme Mode</Label>
                          <select
                            id="onb-theme"
                            className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                            value={theme}
                            onChange={(e) => setTheme(e.target.value as any)}
                          >
                            <option value="system">System Default</option>
                            <option value="light">Light</option>
                            <option value="dark">Dark</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Preferred Study Formats</Label>
                        <div className="flex flex-wrap gap-2">
                          {STUDY_FORMAT_OPTIONS.map((fmt) => {
                            const selected = preferredFormats.includes(fmt);
                            return (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => toggleItem(preferredFormats, fmt, setPreferredFormats)}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                                  selected
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-muted/40 text-foreground border-border hover:border-primary/50"
                                }`}
                              >
                                {fmt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t">
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <Label htmlFor="onb-layout">Dashboard Layout Density</Label>
                            <select
                              id="onb-layout"
                              className="w-full h-10 px-3 rounded-md border bg-background text-sm"
                              value={layout}
                              onChange={(e) => setLayout(e.target.value as any)}
                            >
                              <option value="balanced">Balanced (All Modules)</option>
                              <option value="compact">Compact (Higher Density)</option>
                              <option value="focus">Focus Mode (Minimal Distraction)</option>
                            </select>
                          </div>
                          <div className="flex items-center justify-between pt-4 sm:pt-6">
                            <div>
                              <Label htmlFor="onb-reduce-motion" className="cursor-pointer">Reduce Motion</Label>
                              <p className="text-[11px] text-muted-foreground">Minimize animations</p>
                            </div>
                            <Switch id="onb-reduce-motion" checked={reduceMotionPref} onCheckedChange={setReduceMotionPref} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <Label htmlFor="onb-large-font" className="cursor-pointer">Larger Readable Font</Label>
                            <p className="text-xs text-muted-foreground">Increase reading typography size</p>
                          </div>
                          <Switch
                            id="onb-large-font"
                            checked={fontSize === "large"}
                            onCheckedChange={(v) => setFontSize(v ? "large" : "default")}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 6 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Career Interests &amp; Domains</h2>
                        <p className="text-sm text-muted-foreground">
                          Tailors internship/job opportunities, placement drives, and AI career readiness roadmaps.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="onb-role">Target Role / Career Track</Label>
                        <Input
                          id="onb-role"
                          value={targetRole}
                          onChange={(e) => setTargetRole(e.target.value)}
                          placeholder="e.g., Full-Stack Engineer, ML Engineer, Product Analyst"
                        />
                      </div>

                      <TagChipInput
                        id="onb-career-interests"
                        label="Career Interests"
                        value={careerInterests}
                        onChange={setCareerInterests}
                        placeholder="Add career track (e.g., Backend Engineering)"
                        suggestions={CAREER_INTEREST_SUGGESTIONS}
                      />

                      <TagChipInput
                        id="onb-domains"
                        label="Domains of Interest"
                        value={domainsOfInterest}
                        onChange={setDomainsOfInterest}
                        placeholder="Add domain (e.g., FinTech, EdTech)"
                        suggestions={DOMAIN_SUGGESTIONS}
                      />

                      <div className="space-y-2">
                        <Label>6-Month Priorities</Label>
                        <div className="flex flex-wrap gap-2">
                          {SIX_MONTH_GOALS.map((goal) => {
                            const selected = sixMonthGoals.includes(goal);
                            return (
                              <button
                                key={goal}
                                type="button"
                                onClick={() => toggleItem(sixMonthGoals, goal, setSixMonthGoals)}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                                  selected
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-muted/40 text-foreground border-border hover:border-primary/50"
                                }`}
                              >
                                {goal}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 7 && (
                    <div className="space-y-5">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                          <h2 className="text-2xl font-bold">Explore Your StudentHub Modules</h2>
                          <p className="text-sm text-muted-foreground">
                            Quick tour of where to continue after setup — click any module to jump straight in or head to your Dashboard.
                          </p>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        {PLATFORM_MODULES.map((mod) => (
                          <Link
                            key={mod.title}
                            to={mod.href}
                            onClick={() => {
                              saveOnboardingState({
                                hasCompletedOnboarding: true,
                                onboardingProgress: {
                                  currentStep: TOTAL_STAGES,
                                  completedSteps: Array.from(new Set([...completedSteps, "platform_intro"])),
                                },
                              }).catch(() => {});
                            }}
                            className="group p-3.5 rounded-xl border bg-muted/20 hover:border-primary/50 hover:bg-primary/[0.04] transition-colors flex items-start gap-3"
                          >
                            <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <mod.icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold group-hover:text-primary transition-colors">
                                {mod.title}
                              </p>
                              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{mod.desc}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-4 border-t">
                    <div className="text-xs text-muted-foreground">
                      {skippedSteps.length > 0 && `${skippedSteps.length} skipped · `}
                      {completedSteps.length} saved
                    </div>
                    {step < TOTAL_STAGES ? (
                      <Button onClick={() => persistStage(step + 1)} disabled={saving}>
                        {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        {step === 1 ? "Start Setup" : "Save & Continue"}
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    ) : (
                      <Button onClick={() => persistStage(TOTAL_STAGES, { complete: true })} disabled={saving}>
                        {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        Go to Dashboard
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};

export default OnboardingFlow;
