import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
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
} from "lucide-react";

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

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 560);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const primaryHref = user ? "/dashboard" : "/auth?mode=signup";
  const primaryLabel = user ? "Open Command Center" : "Get Started";

  return (
    <div id="main-content" className="min-h-screen flex flex-col bg-background text-foreground">
      <Header />

      {/* Centered Editorial Hero */}
      <section className="relative overflow-hidden border-b border-border/60 bg-background">
        {/* Atmospheric horizon artwork — calm sky contrast on top, visual anchor along bottom */}
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src="/hero_bg_v2.jpg"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-bottom opacity-35 dark:opacity-25"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-background via-background/85 to-background/25"
          />
        </div>

        <div className="container relative z-10 max-w-4xl mx-auto px-4 pt-20 pb-24 sm:pt-28 sm:pb-32 md:pt-32 md:pb-36 text-center">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            <DisplayHeading className="mx-auto max-w-3xl text-foreground">
              Everything you need for your student journey
            </DisplayHeading>

            <p className="mx-auto max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed font-normal">
              Access peer study notes, track campus hackathons, prepare for placements, and connect with mentors and study groups in one unified workspace.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Button
                size="lg"
                asChild
                className="rounded-full px-7 h-11 text-sm font-medium shadow-sm"
              >
                <Link to={primaryHref}>
                  {primaryLabel}
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>

              <Button
                size="lg"
                variant="outline"
                asChild
                className="rounded-full px-6 h-11 text-sm font-medium bg-surface/80 backdrop-blur-sm"
              >
                <Link to="/learning-resources">Explore Modules</Link>
              </Button>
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
