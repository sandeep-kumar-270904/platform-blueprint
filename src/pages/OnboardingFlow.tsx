import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { fetchPublicInstitutionalConfig, InstitutionalStructure } from "@/hooks/useAdminGovernance";
import {
  applyClientUxPreferences,
  fetchOnboardingState,
  fetchUserUxPreferences,
  saveOnboardingState,
  updateUserUxPreferences,
} from "@/hooks/usePhase9Ux";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  Compass,
  GraduationCap,
  LayoutGrid,
  Loader2,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

const TOTAL_STAGES = 7;

const STAGE_META = [
  { step: 1, key: "welcome", label: "Welcome", optional: false, icon: Sparkles },
  { step: 2, key: "basic_profile", label: "Basic Profile", optional: true, icon: UserIcon },
  { step: 3, key: "academic_info", label: "Academic Info", optional: true, icon: GraduationCap },
  { step: 4, key: "interests", label: "Interests", optional: true, icon: BookOpen },
  { step: 5, key: "career_skills", label: "Career & Skills", optional: true, icon: Briefcase },
  { step: 6, key: "preferences", label: "Preferences", optional: true, icon: LayoutGrid },
  { step: 7, key: "dashboard_intro", label: "Dashboard Intro", optional: false, icon: Compass },
];

const SUGGESTED_INTERESTS = [
  "Web Development",
  "Data Science & AI",
  "System Design",
  "Competitive Programming",
  "Cloud & DevOps",
  "Product Design",
  "Open Source",
  "Research",
  "Interview Prep",
];

const SIX_MONTH_GOALS = [
  "Crack Placements",
  "Build a Strong Resume",
  "Learn New Skills",
  "Find an Internship",
  "Connect with Mentors",
  "Improve Interview Confidence",
];

export const OnboardingFlow = () => {
  const { user, fetchUser } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [skippedSteps, setSkippedSteps] = useState<string[]>([]);
  const [instConfig, setInstConfig] = useState<InstitutionalStructure | null>(null);

  // Stage 2: Basic Profile
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");

  // Stage 3: Academic Info
  const [university, setUniversity] = useState("");
  const [department, setDepartment] = useState("");
  const [degree, setDegree] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [semester, setSemester] = useState("");
  const [section, setSection] = useState("");
  const [graduationYear, setGraduationYear] = useState("");

  // Stage 4: Learning & Interests
  const [primaryGoal, setPrimaryGoal] = useState("Placement & Career Prep");
  const [learningStyle, setLearningStyle] = useState("Mix of Both");
  const [timeAvailability, setTimeAvailability] = useState("5-10 hrs");
  const [interestTags, setInterestTags] = useState<string[]>([]);

  // Stage 5: Career & Skills
  const [targetRole, setTargetRole] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [sixMonthGoals, setSixMonthGoals] = useState<string[]>([]);

  // Stage 6: Preferences & Accessibility
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [layout, setLayout] = useState<"balanced" | "compact" | "focus">("balanced");
  const [reduceMotionPref, setReduceMotionPref] = useState(false);
  const [fontSize, setFontSize] = useState<"default" | "large">("default");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPublicInstitutionalConfig().catch(() => null),
      fetchOnboardingState().catch(() => null),
      fetchUserUxPreferences().catch(() => null),
    ]).then(([inst, state, uxRes]) => {
      if (!active) return;
      if (inst) setInstConfig(inst);
      if (state) {
        const u = state.profile || {};
        setFullName(u.full_name || user?.full_name || "");
        setUsername(u.username || user?.username || "");
        setBio(u.bio || user?.bio || "");
        setLocation(u.location || user?.location || "");
        setUniversity(u.university || inst?.collegeInfo?.name || "");
        setDepartment(u.department || "");
        setDegree(u.degree || "");
        setAcademicYear(u.academicYear || "");
        setSemester(u.semester || "");
        setSection(u.section || "");
        setGraduationYear(u.graduation_year ? String(u.graduation_year) : "");
        setInterestTags(Array.isArray(u.interestTags) ? u.interestTags : []);
        setTargetRole(u.careerGoal?.targetRole || "");
        const sk = Array.isArray(u.skills)
          ? u.skills.map((s: any) => (typeof s === "string" ? s : s?.skillName)).filter(Boolean)
          : [];
        setSkillsText(sk.join(", "));
        if (state.onboardingPreferences) {
          setPrimaryGoal(state.onboardingPreferences.primary_goal || "Placement & Career Prep");
          setLearningStyle(state.onboardingPreferences.learning_style || "Mix of Both");
          setTimeAvailability(state.onboardingPreferences.time_availability || "5-10 hrs");
          if (Array.isArray(state.onboardingPreferences.six_month_goals)) {
            setSixMonthGoals(state.onboardingPreferences.six_month_goals);
          }
        }
        const prog = state.onboardingProgress;
        if (prog) {
          setCompletedSteps(Array.isArray(prog.completedSteps) ? prog.completedSteps : []);
          setSkippedSteps(Array.isArray(prog.skippedSteps) ? prog.skippedSteps : []);
          const resumeAt = Math.min(Math.max(1, Number(prog.currentStep || 1)), TOTAL_STAGES);
          setStep(resumeAt);
        }
      } else if (user) {
        setFullName(user.full_name || "");
        setUsername(user.username || "");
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
  }, [user]);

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

  const currentMeta = STAGE_META[step - 1] || STAGE_META[0];

  const persistStage = async (
    nextStep: number,
    options: { complete?: boolean; skipCurrent?: boolean; dismissed?: boolean } = {}
  ) => {
    setSaving(true);
    try {
      const stageKey = currentMeta.key;
      const nextCompleted = options.skipCurrent
        ? completedSteps.filter((s) => s !== stageKey)
        : Array.from(new Set([...completedSteps, stageKey]));
      const nextSkipped = options.skipCurrent
        ? Array.from(new Set([...skippedSteps, stageKey]))
        : skippedSteps.filter((s) => s !== stageKey);

      const skills = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const uxPayload = {
        theme,
        reducedMotion: (reduceMotionPref ? "reduce" : "system") as "reduce" | "system",
        fontSize,
      };
      applyClientUxPreferences(uxPayload);

      await Promise.all([
        saveOnboardingState({
          hasCompletedOnboarding: Boolean(options.complete),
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
            six_month_goals: sixMonthGoals,
            preferred_topics: interestTags,
          },
          profileUpdates: {
            full_name: fullName.trim() || undefined,
            username: username.trim() || undefined,
            bio: bio.trim(),
            location: location.trim(),
            university: university.trim(),
            department: department.trim(),
            degree: degree.trim(),
            academicYear: academicYear.trim(),
            semester: semester.trim(),
            section: section.trim(),
            graduation_year: graduationYear ? Number(graduationYear) : undefined,
            interestTags,
            careerGoal: { targetRole: targetRole.trim() },
            skills: skills.map((skillName) => ({ skillName })),
          },
          dashboardPreferences: {
            layout,
            preferredSubjects: interestTags,
          },
        }),
        updateUserUxPreferences(uxPayload).catch(() => null),
      ]);

      setCompletedSteps(nextCompleted);
      setSkippedSteps(nextSkipped);

      if (options.complete) {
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
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {step > 1 ? (
              <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={saving}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            ) : (
              <Badge variant="outline">StudentHub Setup</Badge>
            )}
            <span className="text-xs font-medium text-muted-foreground">
              Stage {step} of {TOTAL_STAGES}: {currentMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {currentMeta.optional && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => persistStage(Math.min(step + 1, TOTAL_STAGES), { skipCurrent: true })}
                disabled={saving}
              >
                Skip this step
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => persistStage(step, { dismissed: true })}
              disabled={saving}
            >
              Finish Later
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
                  <span>{m.step}. {m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-2xl">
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
                        Personalize your academic profile, study interests, career targets, and accessibility preferences. Every step after welcome is optional and editable later in Settings.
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
                        <h2 className="text-2xl font-bold">Basic Profile</h2>
                        <p className="text-sm text-muted-foreground">Help classmates recognize you in discussions and study rooms.</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-fullname">Full Name</Label>
                          <Input id="onb-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Alex Johnson" />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="onb-username">Username</Label>
                          <Input id="onb-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="alex_j" />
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
                      <div>
                        <h2 className="text-2xl font-bold">Academic Information</h2>
                        <p className="text-sm text-muted-foreground">
                          Saved directly to your Student Profile (institutional verification stays admin-reviewed).
                        </p>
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
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="onb-grad">Graduation Year</Label>
                        <Input id="onb-grad" type="number" value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)} placeholder="2027" />
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Learning &amp; Interests</h2>
                        <p className="text-sm text-muted-foreground">Pick topics and study style to shape dashboard recommendations.</p>
                      </div>
                      <div className="space-y-2">
                        <Label>Topics &amp; Communities You Care About</Label>
                        <div className="flex flex-wrap gap-2">
                          {SUGGESTED_INTERESTS.map((topic) => {
                            const selected = interestTags.includes(topic);
                            return (
                              <button
                                key={topic}
                                type="button"
                                onClick={() => toggleItem(interestTags, topic, setInterestTags)}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                                  selected
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-muted/40 text-foreground border-border hover:border-primary/50"
                                }`}
                              >
                                {topic}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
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
                      </div>
                    </div>
                  )}

                  {step === 5 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Career Goals &amp; Skills</h2>
                        <p className="text-sm text-muted-foreground">Used for opportunities matching, study roadmaps, and AI study guidance.</p>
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
                      <div className="space-y-1.5">
                        <Label htmlFor="onb-skills">Current Skills (comma-separated)</Label>
                        <Input
                          id="onb-skills"
                          value={skillsText}
                          onChange={(e) => setSkillsText(e.target.value)}
                          placeholder="TypeScript, React, Python, SQL"
                        />
                      </div>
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

                  {step === 6 && (
                    <div className="space-y-5">
                      <div>
                        <h2 className="text-2xl font-bold">Appearance &amp; Workspace Preferences</h2>
                        <p className="text-sm text-muted-foreground">Refine your dashboard widgets and accessibility options anytime in Settings.</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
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
                      </div>
                      <div className="space-y-3 pt-2 border-t">
                        <div className="flex items-center justify-between">
                          <div>
                            <Label htmlFor="onb-reduce-motion" className="cursor-pointer">Reduce Motion</Label>
                            <p className="text-xs text-muted-foreground">Minimize animations and page transitions</p>
                          </div>
                          <Switch id="onb-reduce-motion" checked={reduceMotionPref} onCheckedChange={setReduceMotionPref} />
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <Label htmlFor="onb-large-font" className="cursor-pointer">Larger Readable Font</Label>
                            <p className="text-xs text-muted-foreground">Increase base reading typography size across pages</p>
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

                  {step === 7 && (
                    <div className="space-y-5">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                          <h2 className="text-2xl font-bold">Ready for Your StudentHub Dashboard</h2>
                          <p className="text-sm text-muted-foreground">
                            Review your setup summary before entering your personalized workspace.
                          </p>
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3 text-sm">
                        <div className="p-3.5 rounded-xl border bg-muted/20 space-y-1">
                          <p className="text-xs text-muted-foreground">Student &amp; Academics</p>
                          <p className="font-medium">{fullName || username || "Student"}</p>
                          <p className="text-xs text-muted-foreground">
                            {[university, department, academicYear, semester].filter(Boolean).join(" · ") || "Not added yet (optional)"}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-xl border bg-muted/20 space-y-1">
                          <p className="text-xs text-muted-foreground">Career &amp; Workspace</p>
                          <p className="font-medium">{targetRole || "Exploring Roles"}</p>
                          <p className="text-xs text-muted-foreground">
                            Layout: {layout} · Theme: {theme}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Inside your dashboard you can launch Classrooms, Workspace Notes, Opportunities, Events, or update these preferences anytime under Settings.
                      </p>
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
