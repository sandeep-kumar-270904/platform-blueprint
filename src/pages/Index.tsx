import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { DisplayHeading, SectionHeading } from "@/components/ui/typography";
import { useAuth } from "@/hooks/useAuth";
import {
  BookOpen,
  Calendar,
  Users,
  MessageSquare,
  Briefcase,
  GraduationCap,
  Lightbulb,
  ArrowRight,
  ArrowUp,
  Building2,
  Home,
  CheckCircle2,
  Lock,
  Play,
  ExternalLink,
  X,
  Sparkles,
} from "lucide-react";

const DEMO_DRIVE_FILE_ID = "1rh9bJc_0B0PZlbPQ5n2F_Z53QiSLvm02";
const DEMO_VIDEO_EMBED_URL = `https://drive.google.com/file/d/${DEMO_DRIVE_FILE_ID}/preview`;
const DEMO_VIDEO_VIEW_URL = `https://drive.google.com/file/d/${DEMO_DRIVE_FILE_ID}/view?usp=drivesdk`;

const WORKSPACE_MODULES = [
  {
    id: "notes",
    href: "/notes",
    icon: BookOpen,
    title: "Notes Hub",
    description: "Upload, preview, and download peer-reviewed course notes across subjects.",
  },
  {
    id: "placement",
    href: "/placement",
    icon: Briefcase,
    title: "Placement & Interview Prep",
    description: "Practice DSA problem sets, aptitude tests, mock interviews, and company guides.",
  },
  {
    id: "events",
    href: "/events",
    icon: Calendar,
    title: "Events & Hackathons",
    description: "Discover campus workshops and hackathons with unified registration and calendars.",
  },
  {
    id: "study-groups",
    href: "/study-groups",
    icon: Users,
    title: "Study Groups",
    description: "Collaborate in focused peer rooms with shared resources and scheduled sessions.",
  },
  {
    id: "mentors",
    href: "/mentors",
    icon: GraduationCap,
    title: "Mentors & Alumni",
    description: "Book 1:1 mentorship sessions, explore AMA threads, and connect with graduates.",
  },
  {
    id: "community",
    href: "/community",
    icon: MessageSquare,
    title: "Community & Q&A",
    description: "Ask technical questions, share updates, and collaborate across student forums.",
  },
  {
    id: "innovation-hub",
    href: "/innovation-hub",
    icon: Lightbulb,
    title: "Innovation Hub & Team Hunt",
    description: "Pitch startup ideas, assemble project teams, and exchange skills with peers.",
  },
  {
    id: "college-insights",
    href: "/college-insights",
    icon: Building2,
    title: "Colleges & Scholarships",
    description: "Compare institutions, browse student reviews, and track scholarship opportunities.",
  },
  {
    id: "hostels",
    href: "/hostels",
    icon: Home,
    title: "Housing & Campus Services",
    description: "Browse nearby hostels, room rentals, compatible roommates, and campus repair services.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Set up your workspace",
    description:
      "Sign in and add your university, degree, and preparation track so your Command Center reflects your real goals.",
  },
  {
    step: "02",
    title: "Learn & prepare together",
    description:
      "Join study groups, share structured notes, book mentor sessions, and work through targeted interview prep.",
  },
  {
    step: "03",
    title: "Track real progress",
    description:
      "Keep upcoming events, scheduled classrooms, resumes, and team milestones organized from one unified top bar.",
  },
];

const Index = () => {
  const { user } = useAuth();
  const shouldReduceMotion = useReducedMotion();
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isDemoPlaying, setIsDemoPlaying] = useState(false);
  const showcaseRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 560);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const primaryHref = user ? "/dashboard" : "/auth?mode=signup";
  const primaryLabel = user ? "Open Command Center" : "Get Started";

  const handleWatchDemo = () => {
    setIsDemoPlaying(true);
    showcaseRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div id="main-content" className="min-h-screen flex flex-col bg-background text-foreground">
      <Header />

      {/* Luminous Sky-Azure Hero + Embedded Demo Video Showcase (PayConnect Palette + Canopy Focus) */}
      <section className="relative overflow-hidden border-b border-[#BBD9F8]/70 dark:border-[#1B3A70] bg-gradient-to-b from-[#F4FAFF] via-[#DCEEFF] via-45% to-[#7CB9F6] dark:from-[#061126] dark:via-[#0B2046] dark:via-50% dark:to-[#133873]">
        {/* Ambient Radial Sky Blooms (subtle depth instead of plain flat blue) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[540px] w-[920px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(220,238,255,0.35)_55%,transparent_75%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.16)_0%,rgba(37,99,235,0.08)_50%,transparent_75%)] blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-[-10%] h-[420px] w-[640px] rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.45)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(96,165,250,0.20)_0%,transparent_70%)] blur-3xl"
        />

        <div className="container relative z-10 max-w-5xl mx-auto px-4 pt-16 pb-16 sm:pt-22 sm:pb-20 md:pt-24 md:pb-24 text-center">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5"
          >
            <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 bg-white/80 dark:bg-[#0D234A]/85 backdrop-blur-md border border-[#C6E1FA] dark:border-[#244A88] shadow-xs text-xs font-medium text-[#0F3570] dark:text-[#93C5FD]">
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Welcome to StudentHub</span>
            </div>

            <DisplayHeading className="mx-auto max-w-3xl text-[#0A1628] dark:text-white tracking-tight">
              Everything you need for your student journey
            </DisplayHeading>

            <p className="mx-auto max-w-xl text-base sm:text-lg text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed font-normal">
              Access peer study notes, track campus hackathons, prepare for placements, and connect with mentors and study groups in one unified workspace.
            </p>

            {/* Canopy-Inspired High-Contrast Demo CTA + Get Started */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                size="lg"
                onClick={handleWatchDemo}
                className="rounded-full px-7 h-11 text-sm font-medium bg-[#FF4438] hover:bg-[#E6362A] text-white shadow-[0_12px_30px_-8px_rgba(255,68,56,0.55)] transition-all hover:-translate-y-0.5"
              >
                <Play className="mr-2 h-4 w-4 fill-current" aria-hidden="true" />
                {isDemoPlaying ? "Playing Demo" : "Watch Demo"}
              </Button>

              <Button
                size="lg"
                asChild
                className="rounded-full px-7 h-11 text-sm font-medium bg-[#0B162B] hover:bg-[#17284A] text-white dark:bg-white dark:text-[#0B162B] dark:hover:bg-slate-100 shadow-sm transition-all"
              >
                <Link to={primaryHref}>
                  {primaryLabel}
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </motion.div>

          {/* Elevated Rounded Showcase Stage (PayConnect Cobalt-on-Sky Aesthetic + Live Demo Video) */}
          <motion.div
            ref={showcaseRef}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 sm:mt-14 mx-auto max-w-4xl"
          >
            <div className="rounded-[26px] p-2 sm:p-3 bg-white/60 dark:bg-[#0D2144]/75 backdrop-blur-xl border border-white/85 dark:border-[#294D8B]/80 shadow-[0_32px_90px_-20px_rgba(13,38,84,0.38)] dark:shadow-[0_32px_90px_-18px_rgba(0,0,0,0.75)]">
              <div className="rounded-[20px] overflow-hidden bg-white dark:bg-[#081732] border border-[#CFE5FC] dark:border-[#1E3D75]">
                {/* Crisp App Window Bar */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-[#F4F9FF] dark:bg-[#0B1D3D] border-b border-[#DCEBFC] dark:border-[#1B376B]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
                    <span className="ml-2 text-xs font-medium text-[#3B5578] dark:text-[#9FC2EA]">
                      StudentHub Workspace • Platform Demo
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isDemoPlaying && (
                      <button
                        type="button"
                        onClick={() => setIsDemoPlaying(false)}
                        aria-label="Close demo video"
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium bg-[#E2EFFF] dark:bg-[#163161] text-[#0F3570] dark:text-[#BFDBFE] hover:bg-[#CFE4FC] dark:hover:bg-[#1D3E7A] transition-colors"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>Overview</span>
                      </button>
                    )}
                    <a
                      href={DEMO_VIDEO_VIEW_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#3B5578] dark:text-[#9FC2EA] hover:text-[#0F3570] dark:hover:text-white transition-colors"
                    >
                      <span>Open Video</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Stage Content: Interactive Cobalt Showcase Preview OR Live Embedded Drive Video */}
                <div
                  className={`relative w-full bg-[#0A1F47] ${
                    isDemoPlaying ? "aspect-video" : "min-h-[310px] sm:min-h-0 sm:aspect-video"
                  }`}
                >
                  <AnimatePresence mode="wait">
                    {isDemoPlaying ? (
                      <motion.div
                        key="demo-video-player"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: shouldReduceMotion ? 0.05 : 0.3 }}
                        className="absolute inset-0 w-full h-full bg-black"
                      >
                        <iframe
                          src={DEMO_VIDEO_EMBED_URL}
                          title="StudentHub Platform Demo Video"
                          allow="autoplay; fullscreen; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="demo-preview-stage"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: shouldReduceMotion ? 0.05 : 0.3 }}
                        className="absolute inset-0 p-4 sm:p-6 md:p-8 flex flex-col justify-between text-left bg-gradient-to-br from-[#F7FBFF] via-[#E9F3FE] to-[#D4E9FC] dark:from-[#0A1935] dark:via-[#0D234A] dark:to-[#123167]"
                      >
                        {/* Top Showcase Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 bg-white/85 dark:bg-[#08152E]/85 border border-[#CFE4FB] dark:border-[#22447E] shadow-xs">
                          <span className="text-xs font-medium text-[#1E3A5F] dark:text-[#CBE0F9]">
                            Interactive walkthrough of classrooms, notes, placement prep, and events
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#0E326D] text-white dark:bg-[#3B82F6]">
                            Click Watch Demo
                          </span>
                        </div>

                        {/* Deep Cobalt Focal Panel (PayConnect Card Palette) + Center Play Trigger */}
                        <div className="my-auto py-3 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 items-stretch">
                          <div className="md:col-span-2 rounded-2xl p-5 sm:p-6 bg-gradient-to-br from-[#0F2F6B] via-[#0D2657] to-[#08193D] text-white border border-[#2C569F]/60 shadow-[0_18px_40px_-14px_rgba(8,25,61,0.55)] flex flex-col justify-between relative overflow-hidden">
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -right-10 -bottom-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.28)_0%,transparent_70%)]"
                            />
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="text-[11px] uppercase tracking-wider text-[#93C5FD] font-semibold">
                                  Platform Walkthrough
                                </p>
                                <h2 className="mt-1 font-display text-xl sm:text-2xl font-medium tracking-tight text-white">
                                  See StudentHub in action
                                </h2>
                              </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={handleWatchDemo}
                                aria-label="Play platform demo video"
                                className="inline-flex items-center gap-2.5 rounded-full px-5 py-2.5 bg-[#FF4438] hover:bg-[#E6362A] text-white text-sm font-medium shadow-[0_10px_25px_-6px_rgba(255,68,56,0.65)] transition-all hover:scale-[1.02] active:scale-[0.98]"
                              >
                                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                                <span>Play Demo Video</span>
                              </button>
                              <span className="text-xs text-[#BFDBFE]">
                                Full product tour • Hosted video
                              </span>
                            </div>
                          </div>

                          <div className="hidden md:flex flex-col justify-between rounded-2xl p-4 bg-white/90 dark:bg-[#08152E]/90 border border-[#CFE4FB] dark:border-[#22447E] shadow-xs">
                            <p className="text-xs font-semibold text-[#0F3570] dark:text-[#93C5FD]">
                              Inside the Workspace
                            </p>
                            <ul className="space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                                <span>Notes Hub & Study Groups</span>
                              </li>
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                                <span>DSA, Mock Interviews & Resumes</span>
                              </li>
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                                <span>Events, Hackathons & Mentors</span>
                              </li>
                            </ul>
                            <Link
                              to="/learning-resources"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
                            >
                              <span>Explore modules</span>
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>

                        {/* Bottom Quick Module Pills */}
                        <div className="hidden sm:grid grid-cols-3 gap-3">
                          {[
                            { title: "Academic Workspace", sub: "Notes, classrooms & quizzes" },
                            { title: "Career & Placement", sub: "DSA practice & ATS resumes" },
                            { title: "Campus Network", sub: "Mentors, hackathons & teams" },
                          ].map((pill) => (
                            <div
                              key={pill.title}
                              className="rounded-xl px-3.5 py-2.5 bg-white/85 dark:bg-[#08152E]/85 border border-[#CFE4FB] dark:border-[#22447E]"
                            >
                              <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                                {pill.title}
                              </p>
                              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                                {pill.sub}
                              </p>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Core Modules Grid */}
      <section className="py-20 md:py-24 bg-background">
        <div className="container max-w-6xl mx-auto px-4">
          <div className="max-w-2xl mb-12 space-y-3">
            <SectionHeading as="h2">
              One coherent workspace across campus life
            </SectionHeading>
            <p className="text-base text-muted-foreground leading-relaxed">
              Navigate directly between academics, interview prep, mentorship, events, and student services without juggling disconnected tools.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {WORKSPACE_MODULES.map((mod) => (
              <Link
                key={mod.id}
                to={mod.href}
                className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Card
                  variant="interactive"
                  className="h-full border-border bg-surface transition-all duration-200 group-hover:border-primary/40"
                >
                  <CardContent className="p-6 flex flex-col h-full gap-4">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <mod.icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        {mod.title}
                      </h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                    <div className="pt-2 flex items-center text-xs font-medium text-primary">
                      <span>Open module</span>
                      <ArrowRight
                        className="ml-1.5 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Calm 3-Step Workflow */}
      <section className="py-20 md:py-24 bg-surface-muted/40 border-y border-border">
        <div className="container max-w-6xl mx-auto px-4">
          <div className="max-w-2xl mb-12 space-y-3">
            <SectionHeading as="h2">How StudentHub works</SectionHeading>
            <p className="text-base text-muted-foreground leading-relaxed">
              Structured around daily academic momentum rather than cluttered dashboards.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-border bg-surface p-6 space-y-3"
              >
                <span className="inline-block font-mono text-xs font-medium text-primary">
                  {item.step}
                </span>
                <h3 className="text-lg font-semibold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 md:py-24 bg-background">
        <div className="container max-w-2xl mx-auto px-4">
          <div className="text-center mb-10 space-y-2">
            <SectionHeading as="h2">Frequently asked questions</SectionHeading>
            <p className="text-sm sm:text-base text-muted-foreground">
              Key details about access, accounts, and workspace modules.
            </p>
          </div>

          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="item-1">
              <AccordionTrigger className="text-left text-base font-medium">
                Is StudentHub free for students?
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                Yes. Core student features including Notes Hub, Study Groups, Events, Quiz Hub, Resume Builder, and Placement Prep are free to use.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-2">
              <AccordionTrigger className="text-left text-base font-medium">
                Do I need a university email to start?
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                You can browse public events and resources right away and register with any valid email address. Institutional verification unlocks campus-specific community trust badges.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-3">
              <AccordionTrigger className="text-left text-base font-medium">
                What can I manage from the Command Center?
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                Once signed in, your dashboard aggregates recent modules, registered events, scheduled virtual classrooms, mentor bookings, placement readiness, and real-time notifications in one view.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </section>

      {/* Focused Bottom CTA Band */}
      <section className="py-20 bg-[#0B0F17] text-white border-t border-border">
        <div className="container max-w-5xl mx-auto px-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <h2 className="font-display font-medium text-3xl sm:text-4xl tracking-tight leading-tight text-white">
              Ready to organize your academic and career workflow?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Create your account to access collaborative study rooms, interview prep tools, mentors, and campus events.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Protected student accounts
              </span>
              <span aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Real-time notifications & workspace sync
              </span>
            </div>
          </div>

          <Button
            size="lg"
            asChild
            className="rounded-full px-7 h-11 bg-white text-slate-950 hover:bg-slate-200 font-medium shrink-0"
          >
            <Link to={primaryHref}>
              {user ? "Go to Command Center" : "Create Account"}
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Clean Honest Footer */}
      <footer className="border-t border-border bg-surface py-14">
        <div className="container max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="font-display font-medium text-lg tracking-tight text-foreground">
                  StudentHub
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-xs">
                Unified student workspace for collaborative learning, placement preparation, mentorship, and campus life.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
                Learning
              </h4>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li><Link to="/classrooms" className="hover:text-foreground transition-colors">Virtual Classrooms</Link></li>
                <li><Link to="/study-groups" className="hover:text-foreground transition-colors">Study Groups</Link></li>
                <li><Link to="/notes" className="hover:text-foreground transition-colors">Notes Hub</Link></li>
                <li><Link to="/learning-resources" className="hover:text-foreground transition-colors">Resources & Paths</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
                Career & Growth
              </h4>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li><Link to="/placement" className="hover:text-foreground transition-colors">Placement Hub</Link></li>
                <li><Link to="/resume-builder" className="hover:text-foreground transition-colors">Resume Builder</Link></li>
                <li><Link to="/events" className="hover:text-foreground transition-colors">Events & Hackathons</Link></li>
                <li><Link to="/mentors" className="hover:text-foreground transition-colors">Mentors</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">
                Services & Legal
              </h4>
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                <li><Link to="/college-insights" className="hover:text-foreground transition-colors">College Insights</Link></li>
                <li><Link to="/hostels" className="hover:text-foreground transition-colors">Hostels & Housing</Link></li>
                <li><Link to="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link></li>
                <li><Link to="/terms" className="hover:text-foreground transition-colors">Terms of Service</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <p>© 2026 StudentHub. All rights reserved.</p>
            <div className="flex items-center gap-5">
              <Link to="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
              <Link to="/terms" className="hover:text-foreground transition-colors">Terms</Link>
            </div>
          </div>
        </div>
      </footer>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="fixed bottom-6 right-6 z-40 h-10 w-10 rounded-full bg-surface border border-border text-foreground shadow-md hover:bg-muted transition-colors flex items-center justify-center"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default Index;
