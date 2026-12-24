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
import { ScrollReveal } from "@/components/animations/ScrollReveal";
import { ParallaxLayer } from "@/components/animations/ParallaxLayer";
import { useScrollReveal } from "@/hooks/useScrollReveal";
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
  Play,
  Pause,
  Volume2,
  VolumeX,
  X,
  Compass,
} from "lucide-react";

const DEMO_DRIVE_FILE_ID = "1rh9bJc_0B0PZlbPQ5n2F_Z53QiSLvm02";
const DEMO_VIDEO_EMBED_URL = `https://drive.google.com/file/d/${DEMO_DRIVE_FILE_ID}/preview?autoplay=1&mute=1`;
const DEMO_DIRECT_VIDEO_URL = import.meta.env.VITE_DEMO_VIDEO_URL || "";

const HERO_JOURNEY_PHRASES = [
  "your student journey",
  "placement readiness",
  "academic clarity",
  "campus collaboration",
  "career momentum",
];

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
    title: "Create Your Profile",
    description:
      "Sign up and set your university, academic track, interests, and career goals so your workspace adapts to you.",
    image: "/image1.png",
  },
  {
    step: "02",
    title: "Connect & Learn",
    description:
      "Join peer study groups, share structured notes, book mentor sessions, and collaborate across forums.",
    image: "/image2.png",
  },
  {
    step: "03",
    title: "Achieve Success",
    description:
      "Build ATS-ready resumes, practice technical interviews, track applications, and land top opportunities.",
    image: "/image3.png",
  },
];

interface WorkflowCardProps {
  step: string;
  title: string;
  description: string;
  image: string;
  index: number;
  shouldReduceMotion: boolean | null;
}

const HowItWorksCard = ({
  step,
  title,
  description,
  image,
  index,
  shouldReduceMotion,
}: WorkflowCardProps) => {
  const [isActive, setIsActive] = useState(false);
  const { ref: revealRef, style: revealStyle } = useScrollReveal<HTMLDivElement>({
    delay: index * 0.12,
    distance: 96,
    duration: 0.84,
  });

  const cardParallaxTravel = index === 1 ? -95 : 85;

  return (
    <motion.div
      layout={!shouldReduceMotion}
      transition={
        shouldReduceMotion
          ? { duration: 0.05 }
          : { layout: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } }
      }
      onMouseEnter={() => setIsActive(true)}
      onMouseLeave={() => setIsActive(false)}
      onFocus={() => setIsActive(true)}
      onBlur={() => setIsActive(false)}
      style={{ flex: isActive ? 1.35 : 1 }}
      className="flex min-h-[320px] md:min-h-[350px]"
    >
      <ParallaxLayer
        mode="viewport"
        travelY={cardParallaxTravel}
        yFrom={index === 1 ? 150 : 75}
        yTo={0}
        arrivalSpan={0.46}
        scaleFrom={0.85}
        scaleTo={1}
        rotateXFrom={12}
        rotateXTo={0}
        opacityFrom={0.2}
        opacityTo={1}
        minWidth={768}
        stiffness={9.2}
        className="w-full h-full"
        innerClassName="w-full h-full"
      >
        <div
          ref={revealRef}
          style={revealStyle}
          tabIndex={0}
          className="group relative w-full h-full overflow-hidden rounded-2xl border border-[#C6E0FA] dark:border-[#1E3D75] bg-white/95 dark:bg-[#0B1E42]/95 shadow-xs cursor-pointer transition-[border-color,box-shadow] duration-300 hover:border-[#2C569F] dark:hover:border-[#60A5FA] hover:shadow-[0_22px_52px_-16px_rgba(8,25,61,0.55)] flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
        {/* Midnight-navy radial hover wash matching Hero cards */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-400 bg-gradient-to-br from-[#0F2F6B] via-[#0D2657] to-[#08193D]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-400 bg-[radial-gradient(circle_at_85%_88%,rgba(96,165,250,0.34)_0%,transparent_65%)]"
        />

        {/* Top copy */}
        <div className="relative z-20 p-5 sm:p-6 space-y-2">
          <span className="inline-flex items-center justify-center rounded-lg px-2.5 py-0.5 font-mono text-xs font-semibold bg-[#E1F0FE] dark:bg-[#143366] text-[#1D4ED8] dark:text-[#60A5FA] group-hover:bg-white/15 group-hover:text-[#93C5FD] transition-colors duration-300">
            {step}
          </span>
          <h3 className="text-base sm:text-lg font-semibold tracking-[-0.015em] text-[#0A1628] dark:text-white group-hover:text-white transition-colors duration-300">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#425A78] dark:text-[#AFC8E8] group-hover:text-[#DCEBFF] transition-colors duration-300 leading-relaxed">
            {description}
          </p>
        </div>

        {/* Scroll-revealed step visual (/image1.png, /image2.png, /image3.png) with ultra-smooth inside-frame parallax */}
        <div className="relative z-20 mx-4 mb-4 overflow-hidden rounded-xl border border-[#DCEBFC] dark:border-[#1E3D75] bg-white h-[195px] sm:h-[215px] md:h-[225px]">
          <ParallaxLayer
            mode="viewport"
            travelY={-32}
            baseScale={1.22}
            stiffness={9.0}
            className="w-full h-full"
            innerClassName="w-full h-full origin-center"
          >
            <img
              src={image}
              alt={title}
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105 group-focus-visible:scale-105"
            />
          </ParallaxLayer>
        </div>
        </div>
      </ParallaxLayer>
    </motion.div>
  );
};

const COMMUNITY_LINKS = [
  { label: "Community & Forum", href: "/community", icon: MessageSquare, bg: "bg-[#2563EB] text-white" },
  { label: "Study Groups", href: "/study-groups", icon: Users, bg: "bg-[#0EA5E9] text-white" },
  { label: "Events & Hackathons", href: "/events", icon: Calendar, bg: "bg-[#FF4438] text-white" },
  { label: "Mentors & AMAs", href: "/mentors", icon: GraduationCap, bg: "bg-[#0F2F6B] text-white" },
  { label: "Innovation Hub", href: "/innovation-hub", icon: Lightbulb, bg: "bg-[#F59E0B] text-white" },
  { label: "Creators Zone", href: "/creators", icon: Compass, bg: "bg-[#4F46E5] text-white" },
];

const TESTIMONIAL_CARDS = [
  {
    id: "t1",
    quote:
      "StudentHub keeps my lecture notes, study group discussions, and upcoming hackathon deadlines organized in one calm space. Before exams I can jump straight into peer-reviewed notes and shared revision sessions in seconds.",
    name: "Ananya R.",
    role: "Computer Science Track",
    initials: "AR",
    avatarTone: "bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#1E3A8A] dark:text-[#93C5FD]",
    tag: "Notes Hub",
  },
  {
    id: "t2",
    quote:
      "Having ATS resume drafting, topic-wise DSA sets, and mock interview practice connected directly to the placement dashboard saves hours every week. Everything stays focused and clutter-free while tracking deadlines.",
    name: "Rohan V.",
    role: "Final-Year Placement Prep",
    initials: "RV",
    avatarTone: "bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0C4A6E] dark:text-[#7DD3FC]",
    tag: "Placement",
  },
  {
    id: "t3",
    quote:
      "Finding reliable teammates for weekend hackathons and booking 1:1 mentor sessions used to take days of cold messaging. Having Team Hunt, Events, and alumni guidance side by side makes collaborating effortless.",
    name: "Meera K.",
    role: "Product & UI Design Lead",
    initials: "MK",
    avatarTone: "bg-[#FFEDD5] text-[#C2410C] dark:bg-[#7C2D12] dark:text-[#FDBA74]",
    tag: "Team Hunt",
  },
  {
    id: "t4",
    quote:
      "Virtual classrooms keep live session notes, recordings, and attendance follow-ups in one clean flow. Joining a catch-up session between labs takes a single click without digging through email threads.",
    name: "Karthik N.",
    role: "Information Technology",
    initials: "KN",
    avatarTone: "bg-[#E0E7FF] text-[#4338CA] dark:bg-[#312E81] dark:text-[#A5B4FC]",
    tag: "Classrooms",
  },
  {
    id: "t5",
    quote:
      "Our study group runs weekly algorithm sprints inside dedicated rooms with shared sheets and timed quiz challenges. Everyone stays accountable without switching across five different chat apps.",
    name: "Divya S.",
    role: "Data Structures Mentor",
    initials: "DS",
    avatarTone: "bg-[#DCFCE7] text-[#15803D] dark:bg-[#14532D] dark:text-[#86EFAC]",
    tag: "Study Groups",
  },
  {
    id: "t6",
    quote:
      "Exploring company-specific interview topics alongside curated aptitude drills helped me identify weak areas early in the semester instead of cramming two nights before campus drives.",
    name: "Siddharth M.",
    role: "Software Engineering Prep",
    initials: "SM",
    avatarTone: "bg-[#DBEAFE] text-[#1E40AF] dark:bg-[#1E3A8A] dark:text-[#BFDBFE]",
    tag: "DSA Practice",
  },
  {
    id: "t7",
    quote:
      "Booking a 20-minute portfolio walkthrough with a graduate mentor gave me concrete edits I applied immediately in the Resume Builder. Having alumni insights integrated right next to career tools is super practical.",
    name: "Pooja T.",
    role: "Frontend Developer Track",
    initials: "PT",
    avatarTone: "bg-[#FCE7F3] text-[#BE185D] dark:bg-[#831843] dark:text-[#F9A8D4]",
    tag: "Mentors",
  },
  {
    id: "t8",
    quote:
      "Discovering regional workshops and inter-college hackathons in one calendar stopped us from missing registration cutoffs. Event pages surface schedule details, team links, and passes cleanly.",
    name: "Arjun P.",
    role: "Robotics & IoT Club",
    initials: "AP",
    avatarTone: "bg-[#FEF3C7] text-[#B45309] dark:bg-[#78350F] dark:text-[#FCD34D]",
    tag: "Events",
  },
  {
    id: "t9",
    quote:
      "Moving near a new campus was stressful until I compared verified hostel listings and filtered compatible roommates by study schedule and budget directly inside Housing Services.",
    name: "Neha G.",
    role: "First-Year Graduate Student",
    initials: "NG",
    avatarTone: "bg-[#CCFBF1] text-[#0F766E] dark:bg-[#134E4A] dark:text-[#5EEAD4]",
    tag: "Hostels",
  },
  {
    id: "t10",
    quote:
      "Swapping Figma UI reviews for Python debugging help through Skill Swap turned solo weekend projects into collaborative builds. The peer credit system keeps exchanges fair and responsive.",
    name: "Vikram B.",
    role: "Full-Stack Student Builder",
    initials: "VB",
    avatarTone: "bg-[#E0F2FE] text-[#0284C7] dark:bg-[#075985] dark:text-[#7DD3FC]",
    tag: "Skill Swap",
  },
  {
    id: "t11",
    quote:
      "Pitching early startup concepts in the Innovation Hub brought structured feedback from engineering and design peers within days, helping us shape a clean prototype before demo day.",
    name: "Ishita L.",
    role: "Campus Startup Founder",
    initials: "IL",
    avatarTone: "bg-[#F3E8FF] text-[#7E22CE] dark:bg-[#581C87] dark:text-[#D8B4FE]",
    tag: "Innovation Hub",
  },
  {
    id: "t12",
    quote:
      "When my laptop hinge gave out mid-semester, Campus Repair connected me to an authorized technician with transparent quote estimates so I could get back to coursework the next day.",
    name: "Harsha D.",
    role: "Electronics Engineering",
    initials: "HD",
    avatarTone: "bg-[#FFEDD5] text-[#C2410C] dark:bg-[#7C2D12] dark:text-[#FDBA74]",
    tag: "Campus Repair",
  },
  {
    id: "t13",
    quote:
      "Comparing colleges side by side with real student insights and scholarship timelines saved our family weeks of scattered spreadsheets during admissions season.",
    name: "Shreya C.",
    role: "Undergraduate Applicant",
    initials: "SC",
    avatarTone: "bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#1E3A8A] dark:text-[#93C5FD]",
    tag: "College Insights",
  },
  {
    id: "t14",
    quote:
      "Posting tricky OS and DBMS questions on the Q&A Board gets thoughtful peer explanations within minutes, and saving threads to my revision list keeps exam week calm.",
    name: "Manish K.",
    role: "Systems & Cloud Track",
    initials: "MK",
    avatarTone: "bg-[#DCFCE7] text-[#15803D] dark:bg-[#14532D] dark:text-[#86EFAC]",
    tag: "Q&A Board",
  },
  {
    id: "t15",
    quote:
      "Exporting clean ATS-formatted resumes right after updating project bullets and syncing application statuses from one hub keeps placement season organized from first shortlist to final offer.",
    name: "Tanvi J.",
    role: "B.Tech Final Year",
    initials: "TJ",
    avatarTone: "bg-[#E0E7FF] text-[#4338CA] dark:bg-[#312E81] dark:text-[#A5B4FC]",
    tag: "Resume Builder",
  },
];

const Index = () => {
  const { user } = useAuth();
  const shouldReduceMotion = useReducedMotion();
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isDemoVisible, setIsDemoVisible] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const timer = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % HERO_JOURNEY_PHRASES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [shouldReduceMotion]);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 560);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const primaryHref = user ? "/dashboard" : "/auth?mode=signup";
  const primaryLabel = user ? "Open Command Center" : "Get Started";

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  return (
    <div
      id="main-content"
      className="min-h-screen flex flex-col bg-gradient-to-b from-[#F4FAFF] via-[#DCEEFF] via-25% via-[#EAF4FF] via-60% to-[#D6EAFE] dark:from-[#061126] dark:via-[#0B2046] dark:via-30% dark:to-[#07142C] text-[#0A1628] dark:text-[#F8FAFC]"
    >
      <Header />

      {/* Luminous Sky-Azure Hero + Embedded Demo Video Showcase (Reload Fade-In -> Multi-Beat Motion Choreography) */}
      <motion.section
        initial={shouldReduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={shouldReduceMotion ? { duration: 0.01 } : { duration: 0.38, ease: "easeOut" }}
        className="relative overflow-hidden border-b border-[#BBD9F8]/60 dark:border-[#1B3A70]"
      >
        {/* Ambient Radial Sky Blooms with Reload Scale-In + Deep Inertial Multi-Plane Parallax */}
        <ParallaxLayer
          mode="scroll"
          travelY={150}
          scaleFrom={1}
          scaleTo={1.12}
          rangePx={720}
          stiffness={4.8}
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-[480px] w-[900px]"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.05, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(220,238,255,0.35)_55%,transparent_75%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.18)_0%,rgba(37,99,235,0.10)_50%,transparent_75%)] blur-2xl"
          />
        </ParallaxLayer>
        <ParallaxLayer
          mode="scroll"
          travelY={-110}
          travelX={32}
          rangePx={760}
          stiffness={4.8}
          aria-hidden="true"
          className="pointer-events-none absolute top-24 -left-24 h-[340px] w-[500px]"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.75, x: -48 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{ duration: 1.15, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(191,219,254,0.46)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(37,99,235,0.20)_0%,transparent_70%)] blur-3xl"
          />
        </ParallaxLayer>
        <ParallaxLayer
          mode="scroll"
          travelY={-130}
          travelX={-36}
          rangePx={760}
          stiffness={4.8}
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-[-10%] h-[400px] w-[620px]"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.75, x: 48 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{ duration: 1.15, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.48)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(96,165,250,0.22)_0%,transparent_70%)] blur-3xl"
          />
        </ParallaxLayer>

        {/* Crisp Geometric Translucent Depth Rings: Reload Kinetic Burst + Continuous Floating Orbit + Scroll Parallax */}
        <ParallaxLayer
          mode="scroll"
          travelY={-310}
          travelX={-115}
          rotateFrom={-18}
          rotateTo={44}
          rangePx={720}
          stiffness={8.5}
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute top-28 left-[5%] h-44 w-44"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.38, rotate: -34, y: 40 }}
            animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
            transition={{ duration: 1.1, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full"
          >
            <motion.div
              animate={shouldReduceMotion ? undefined : { y: [-8, 10, -8], rotate: [-3, 4, -3] }}
              transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
              className="w-full h-full rounded-[34px] border border-[#93C5FD]/50 dark:border-[#60A5FA]/25 bg-white/30 dark:bg-white/[0.025] shadow-[0_14px_44px_-16px_rgba(37,99,235,0.28)]"
            />
          </motion.div>
        </ParallaxLayer>
        <ParallaxLayer
          mode="scroll"
          travelY={260}
          travelX={120}
          rotateFrom={22}
          rotateTo={-40}
          rangePx={720}
          stiffness={8.5}
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute top-44 right-[4%] h-52 w-52"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.38, rotate: 34, y: -36 }}
            animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
            transition={{ duration: 1.15, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full"
          >
            <motion.div
              animate={shouldReduceMotion ? undefined : { y: [10, -10, 10], rotate: [4, -4, 4] }}
              transition={{ duration: 8.5, repeat: Infinity, ease: "easeInOut" }}
              className="w-full h-full rounded-full border border-[#60A5FA]/45 dark:border-[#38BDF8]/25 bg-white/25 dark:bg-white/[0.025] shadow-[0_14px_44px_-16px_rgba(37,99,235,0.24)]"
            />
          </motion.div>
        </ParallaxLayer>
        <ParallaxLayer
          mode="scroll"
          travelY={-240}
          travelX={95}
          rotateFrom={24}
          rotateTo={-36}
          rangePx={760}
          stiffness={8.5}
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute bottom-20 left-[3.5%] h-32 w-32"
          innerClassName="w-full h-full"
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.35, rotate: -45, x: -32 }}
            animate={{ opacity: 1, scale: 1, rotate: 0, x: 0 }}
            transition={{ duration: 1.15, delay: 0.62, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full"
          >
            <motion.div
              animate={shouldReduceMotion ? undefined : { y: [-7, 9, -7], rotate: [6, -6, 6] }}
              transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
              className="w-full h-full rounded-[26px] border border-[#93C5FD]/40 dark:border-[#60A5FA]/20 bg-white/20 dark:bg-white/[0.02] shadow-[0_12px_36px_-14px_rgba(37,99,235,0.22)]"
            />
          </motion.div>
        </ParallaxLayer>

        <div className="container relative z-10 w-full mx-auto pt-7 pb-10 sm:pt-10 sm:pb-12 md:pt-11 md:pb-14 text-center">
          <ParallaxLayer
            mode="scroll"
            travelY={130}
            scaleFrom={1}
            scaleTo={0.82}
            opacityFrom={1}
            opacityTo={0.08}
            rotateXFrom={0}
            rotateXTo={-8}
            rangePx={480}
            stiffness={9.5}
          >
            <div className="mx-auto max-w-5xl text-center space-y-4">
              <DisplayHeading className="mx-auto text-[28px] sm:text-[38px] lg:text-[44px] font-sans font-semibold tracking-[-0.03em] leading-[1.15] text-[#0A1628] dark:text-white">
                <span className="hero-line-mask inline-block align-bottom">
                  <span className="hero-line">Everything you need for&nbsp;</span>
                </span>
                <span className="hero-line-mask inline-block align-bottom">
                  <span className="hero-line hero-line--delay">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={HERO_JOURNEY_PHRASES[phraseIndex]}
                        initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
                        }}
                        exit={
                          shouldReduceMotion
                            ? undefined
                            : {
                                opacity: 0,
                                y: -12,
                                transition: { duration: 0.15, ease: "easeIn" },
                              }
                        }
                        className="inline-block text-[#1D4ED8] dark:text-[#60A5FA]"
                      >
                        {HERO_JOURNEY_PHRASES[phraseIndex]}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </span>
              </DisplayHeading>

              <motion.p
                initial={shouldReduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0.01 }
                    : { duration: 0.85, delay: 0.28, ease: [0.16, 1, 0.3, 1] }
                }
                className="mx-auto max-w-2xl text-sm sm:text-base text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed font-normal"
              >
                Access peer study notes, track campus hackathons, prepare for placements, and connect with mentors and study groups in one unified workspace.
              </motion.p>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 30, scale: 0.88 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0.01 }
                    : { duration: 0.85, delay: 0.42, ease: [0.16, 1, 0.3, 1] }
                }
                className="pt-1 flex flex-wrap items-center justify-center gap-3"
              >
                {!isDemoVisible && (
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={() => setIsDemoVisible(true)}
                    className="rounded-full px-5 h-10 text-[13.5px] font-medium bg-white/80 dark:bg-[#0D234A]/85 border-[#BBD9F8] dark:border-[#244A88]"
                  >
                    <Play className="mr-2 h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    Show Demo
                  </Button>
                )}

                <Button
                  size="lg"
                  asChild
                  className="group relative overflow-hidden rounded-full px-6 h-10 text-[13.5px] font-medium bg-[#0B162B] hover:bg-[#17284A] text-white dark:bg-white dark:text-[#0B162B] dark:hover:bg-slate-100 shadow-sm transition-all"
                >
                  <Link to={primaryHref}>
                    {!shouldReduceMotion && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: "-130%" }}
                        animate={{ x: "180%" }}
                        transition={{ duration: 0.95, delay: 0.95, ease: [0.22, 1, 0.36, 1] }}
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 dark:via-[#2563EB]/25 to-transparent"
                      />
                    )}
                    <span className="relative z-10">{primaryLabel}</span>
                    <ArrowRight className="relative z-10 ml-2 h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </Button>
              </motion.div>
            </div>
          </ParallaxLayer>

          {/* Smooth Borderless Autoplay Video Frame with 3D Keynote Perspective Sweep + Specular Sheen */}
          {isDemoVisible && (
            <ParallaxLayer
              mode="scroll"
              travelY={-125}
              scaleFrom={0.97}
              scaleTo={1.08}
              rotateXFrom={0}
              rotateXTo={7}
              rangePx={520}
              stiffness={9.2}
              className="mt-7 sm:mt-9 w-full relative z-20"
            >
              <motion.div
                initial={
                  shouldReduceMotion
                    ? false
                    : { opacity: 0, y: 84, scale: 0.89, rotateX: 11 }
                }
                animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0.01 }
                    : { duration: 1.15, delay: 0.46, ease: [0.16, 1, 0.3, 1] }
                }
                style={{ transformPerspective: 1400, transformOrigin: "50% 85%" }}
              >
                <div
                  ref={showcaseRef}
                  className="relative w-full h-[42vh] sm:h-[48vh] lg:h-[490px] min-h-[300px] max-h-[520px] rounded-[22px] overflow-hidden bg-gradient-to-br from-[#0A1B3D] via-[#07142E] to-[#050E22] border border-[#BBD9F8]/60 dark:border-[#1E3D75]/80 shadow-[0_24px_64px_-16px_rgba(13,38,84,0.35)] dark:shadow-[0_24px_70px_-18px_rgba(0,0,0,0.78)]"
                >
                  {!shouldReduceMotion && (
                    <motion.div
                      aria-hidden="true"
                      initial={{ x: "-120%", opacity: 0.9 }}
                      animate={{ x: "145%", opacity: 0 }}
                      transition={{ duration: 1.15, delay: 1.05, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-y-0 left-0 z-30 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    />
                  )}
                  {DEMO_DIRECT_VIDEO_URL ? (
                    <>
                      <video
                        ref={videoRef}
                        src={DEMO_DIRECT_VIDEO_URL}
                        autoPlay
                        muted={isMuted}
                        loop
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          aria-label={isPaused ? "Play demo video" : "Pause demo video"}
                          className="h-9 px-3.5 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          {isPaused ? (
                            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{isPaused ? "Play" : "Pause"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={toggleMute}
                          aria-label={isMuted ? "Unmute demo video" : "Mute demo video"}
                          className="h-9 w-9 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-md inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                          {isMuted ? (
                            <VolumeX className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </>
                  ) : (
                    <iframe
                      src={DEMO_VIDEO_EMBED_URL}
                      title="StudentHub Platform Demo Video"
                      allow="autoplay; fullscreen; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => setIsDemoVisible(false)}
                    aria-label="Close demo video"
                    title="Close video"
                    className="absolute top-3.5 left-3.5 z-20 h-9 px-3 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-md border border-white/15 inline-flex items-center gap-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Close</span>
                  </button>
                </div>
              </motion.div>
            </ParallaxLayer>
          )}
        </div>
      </motion.section>

      {/* Core Modules Grid — Seamless Sky-Azure Palette + Filmora Scroll Fade-Up + Column Parallax */}
      <section className="relative overflow-hidden pt-14 pb-20 md:pt-16 md:pb-24 bg-transparent">
        <ParallaxLayer
          mode="viewport"
          travelY={-175}
          travelX={48}
          stiffness={8.2}
          aria-hidden="true"
          className="pointer-events-none absolute top-12 -left-28 h-[420px] w-[580px]"
          innerClassName="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.40)_0%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(37,99,235,0.18)_0%,transparent_72%)] blur-3xl"
        />
        <ParallaxLayer
          mode="viewport"
          travelY={165}
          travelX={-48}
          stiffness={8.2}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 -right-24 h-[440px] w-[600px]"
          innerClassName="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(186,230,253,0.48)_0%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.15)_0%,transparent_72%)] blur-3xl"
        />
        <ParallaxLayer
          mode="viewport"
          travelY={-240}
          travelX={75}
          rotateFrom={-8}
          rotateTo={42}
          stiffness={7.8}
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute top-24 right-[6%] h-56 w-56"
          innerClassName="w-full h-full rounded-[44px] border border-[#93C5FD]/35 dark:border-[#60A5FA]/15 bg-white/15 dark:bg-white/[0.015]"
        />
        <div className="container relative z-10 w-full mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-12">
            <ParallaxLayer
              mode="viewport"
              xFrom={-110}
              xTo={0}
              yFrom={64}
              yTo={0}
              arrivalSpan={0.44}
              scaleFrom={0.9}
              scaleTo={1}
              opacityFrom={0.18}
              opacityTo={1}
              minWidth={1024}
              stiffness={9.2}
              className="max-w-2xl"
              innerClassName="space-y-2.5"
            >
              <ScrollReveal direction="right" distance={84} duration={0.84} masked>
                <SectionHeading as="h2" className="font-sans font-semibold tracking-[-0.025em] text-[#0A1628] dark:text-white">
                  One coherent workspace across campus life
                </SectionHeading>
              </ScrollReveal>
              <ScrollReveal distance={64} duration={0.84} delay={0.1}>
                <p className="text-sm sm:text-base text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed">
                  Navigate directly between academics, interview prep, mentorship, events, and student services without juggling disconnected tools.
                </p>
              </ScrollReveal>
            </ParallaxLayer>
            <ParallaxLayer
              mode="viewport"
              xFrom={110}
              xTo={0}
              yFrom={54}
              yTo={0}
              arrivalSpan={0.44}
              opacityFrom={0.18}
              opacityTo={1}
              minWidth={1024}
              stiffness={9.2}
              className="shrink-0"
            >
              <ScrollReveal direction="left" distance={72} duration={0.84} delay={0.16}>
                <Link
                  to="/learning-resources"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline shrink-0"
                >
                  <span>Browse all workspace modules</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </ScrollReveal>
            </ParallaxLayer>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 xl:gap-7 items-start">
            {[0, 1, 2].map((colIdx) => {
              const colModules = WORKSPACE_MODULES.filter((_, idx) => idx % 3 === colIdx);
              const colTravel = [125, -135, 115][colIdx];
              const colYFrom = [95, 165, 95][colIdx];
              const colRotateFrom = [-2.5, 0, 2.5][colIdx];
              return (
                <ParallaxLayer
                  key={colIdx}
                  mode="viewport"
                  travelY={colTravel}
                  yFrom={colYFrom}
                  yTo={0}
                  arrivalSpan={0.44}
                  rotateFrom={colRotateFrom}
                  rotateTo={0}
                  rotateXFrom={10}
                  rotateXTo={0}
                  scaleFrom={0.88}
                  scaleTo={1}
                  opacityFrom={0.22}
                  opacityTo={1}
                  stiffness={9.2}
                  minWidth={1024}
                  className="h-full"
                  innerClassName="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-6 xl:gap-7"
                >
                  {colModules.map((mod, rowIdx) => (
                    <ScrollReveal
                      key={mod.id}
                      distance={84}
                      duration={0.82}
                      delay={colIdx * 0.1 + rowIdx * 0.08}
                      className="h-full"
                    >
                      <Link
                        to={mod.href}
                        className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                      >
                        <Card
                          variant="interactive"
                          className="relative overflow-hidden h-full min-h-[196px] rounded-2xl border border-[#C6E0FA]/90 dark:border-[#1E3D75] bg-white/95 dark:bg-[#0B1E42]/95 shadow-[0_8px_28px_-14px_rgba(15,53,112,0.16)] transition-all duration-300 group-hover:border-[#2C569F] dark:group-hover:border-[#60A5FA] group-hover:shadow-[0_20px_48px_-16px_rgba(8,25,61,0.55)]"
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gradient-to-br from-[#0F2F6B] via-[#0D2657] to-[#08193D]"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_85%_88%,rgba(96,165,250,0.34)_0%,transparent_65%)]"
                          />
                          <CardContent className="relative z-10 p-6 flex flex-col h-full gap-4">
                            <div className="h-10 w-10 rounded-xl bg-[#E1F0FE] dark:bg-[#143366] text-[#1D4ED8] dark:text-[#60A5FA] flex items-center justify-center shrink-0 transition-colors duration-300 group-hover:bg-white/15 group-hover:text-white">
                              <mod.icon className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="space-y-1.5 flex-1">
                              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#0A1628] dark:text-white group-hover:text-white transition-colors duration-300">
                                {mod.title}
                              </h3>
                              <p className="text-sm text-[#425A78] dark:text-[#AFC8E8] group-hover:text-[#BFDBFE] transition-colors duration-300 leading-relaxed">
                                {mod.description}
                              </p>
                            </div>
                            <div className="pt-2 flex items-center text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] group-hover:text-[#93C5FD] transition-colors duration-300">
                              <span>Open module</span>
                              <ArrowRight
                                className="ml-1.5 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                                aria-hidden="true"
                              />
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    </ScrollReveal>
                  ))}
                </ParallaxLayer>
              );
            })}
          </div>
        </div>
      </section>

      {/* Calm 3-Step Workflow — Interactive Scroll-Reveal Illustrations & Inside-Frame Parallax */}
      <section className="relative overflow-hidden py-20 md:py-28 bg-white/60 dark:bg-[#081734]/75 border-y border-[#BBD9F8]/70 dark:border-[#1B3A70]">
        <ParallaxLayer
          mode="viewport"
          travelY={-160}
          stiffness={8.2}
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 right-[-8%] h-[380px] w-[540px]"
          innerClassName="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(191,219,254,0.48)_0%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(37,99,235,0.18)_0%,transparent_72%)] blur-3xl"
        />
        <div className="container relative z-10 w-full mx-auto">
          <ParallaxLayer
            mode="viewport"
            xFrom={-110}
            xTo={0}
            yFrom={64}
            yTo={0}
            arrivalSpan={0.44}
            scaleFrom={0.9}
            scaleTo={1}
            opacityFrom={0.18}
            opacityTo={1}
            minWidth={1024}
            stiffness={9.2}
            className="max-w-2xl mb-16 md:mb-20"
            innerClassName="space-y-2.5"
          >
            <ScrollReveal direction="right" distance={82} duration={0.84} masked>
              <SectionHeading as="h2" className="font-sans font-semibold tracking-[-0.025em] text-[#0A1628] dark:text-white">
                How StudentHub works
              </SectionHeading>
            </ScrollReveal>
            <ScrollReveal distance={62} duration={0.84} delay={0.1}>
              <p className="text-sm sm:text-base text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed">
                Structured around daily academic momentum rather than cluttered dashboards.
              </p>
            </ScrollReveal>
          </ParallaxLayer>

          <div className="flex flex-col md:flex-row gap-6 xl:gap-7 items-stretch">
            {WORKFLOW_STEPS.map((item, idx) => (
              <HowItWorksCard
                key={item.step}
                index={idx}
                step={item.step}
                title={item.title}
                description={item.description}
                image={item.image}
                shouldReduceMotion={shouldReduceMotion}
              />
            ))}
          </div>
        </div>
      </section>

      {/* FAQ — Cohesive Sky Surface + Opposing Split Parallax */}
      <section className="relative overflow-hidden py-20 md:py-24 bg-transparent">
        <ParallaxLayer
          mode="viewport"
          travelY={-145}
          stiffness={8.2}
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-[360px] w-[640px]"
          innerClassName="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(219,234,254,0.70)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(37,99,235,0.16)_0%,transparent_70%)] blur-3xl"
        />
        <div className="container relative z-10 w-full mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <ParallaxLayer
              mode="viewport"
              travelY={95}
              xFrom={-120}
              xTo={0}
              yFrom={80}
              yTo={0}
              arrivalSpan={0.44}
              scaleFrom={0.9}
              scaleTo={1}
              opacityFrom={0.18}
              opacityTo={1}
              minWidth={1024}
              stiffness={9.2}
              className="lg:col-span-5"
              innerClassName="space-y-3"
            >
              <ScrollReveal direction="right" distance={84} duration={0.84} masked>
                <SectionHeading as="h2" className="font-sans font-semibold tracking-[-0.025em] text-[#0A1628] dark:text-white">
                  Frequently asked questions
                </SectionHeading>
              </ScrollReveal>
              <ScrollReveal distance={64} duration={0.84} delay={0.1}>
                <p className="text-sm sm:text-base text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed max-w-md">
                  Key details about access, accounts, and workspace modules across StudentHub.
                </p>
              </ScrollReveal>
              <ScrollReveal distance={52} duration={0.84} delay={0.16}>
                <div className="pt-2">
                  <Link
                    to="/qa-board"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
                  >
                    <span>Ask a question on the Q&amp;A Board</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </ScrollReveal>
            </ParallaxLayer>

            <ParallaxLayer
              mode="viewport"
              travelY={-95}
              xFrom={120}
              xTo={0}
              yFrom={120}
              yTo={0}
              arrivalSpan={0.44}
              rotateXFrom={10}
              rotateXTo={0}
              scaleFrom={0.88}
              scaleTo={1}
              opacityFrom={0.18}
              opacityTo={1}
              minWidth={1024}
              stiffness={9.2}
              className="lg:col-span-7"
            >
              <ScrollReveal
                direction="left"
                distance={92}
                duration={0.85}
                delay={0.12}
                className="rounded-2xl bg-white/95 dark:bg-[#0B1E42]/95 border border-[#C6E0FA] dark:border-[#1E3D75] px-6 sm:px-8 py-2 shadow-xs"
              >
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                  <AccordionTrigger className="text-left text-[15px] font-medium text-[#0A1628] dark:text-white">
                    Is StudentHub free for students?
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-[#425A78] dark:text-[#AFC8E8] leading-relaxed">
                    Yes. Core student features including Notes Hub, Study Groups, Events, Quiz Hub, Resume Builder, and Placement Prep are free to use.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-2">
                  <AccordionTrigger className="text-left text-[15px] font-medium text-[#0A1628] dark:text-white">
                    Do I need a university email to start?
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-[#425A78] dark:text-[#AFC8E8] leading-relaxed">
                    You can browse public events and resources right away and register with any valid email address. Institutional verification unlocks campus-specific community trust badges.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-3" className="border-b-0">
                  <AccordionTrigger className="text-left text-[15px] font-medium text-[#0A1628] dark:text-white">
                    What can I manage from the Command Center?
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-[#425A78] dark:text-[#AFC8E8] leading-relaxed">
                    Once signed in, your dashboard aggregates recent modules, registered events, scheduled virtual classrooms, mentor bookings, placement readiness, and real-time notifications in one view.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
              </ScrollReveal>
            </ParallaxLayer>
          </div>
        </div>
      </section>

      {/* Student Stories & Walkthrough — Filmora Card Design in Sky-Azure / Cobalt UI */}
      <section className="relative overflow-hidden py-20 md:py-24 bg-white/50 dark:bg-[#081734]/70 border-t border-[#BBD9F8]/70 dark:border-[#1B3A70]">
        <ParallaxLayer
          mode="viewport"
          travelY={-160}
          travelX={-48}
          stiffness={8.2}
          aria-hidden="true"
          className="pointer-events-none absolute top-10 -right-24 h-[400px] w-[560px]"
          innerClassName="w-full h-full rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.42)_0%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(56,189,248,0.16)_0%,transparent_72%)] blur-3xl"
        />
        <div className="container relative z-10 w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <ParallaxLayer
              mode="viewport"
              xFrom={-100}
              xTo={0}
              yFrom={50}
              yTo={0}
              arrivalSpan={0.44}
              opacityFrom={0.2}
              opacityTo={1}
              minWidth={1024}
              stiffness={9.2}
              className="max-w-xl"
              innerClassName="space-y-2"
            >
              <ScrollReveal direction="right" distance={82} duration={0.84} masked>
                <SectionHeading as="h2" className="font-sans font-semibold tracking-[-0.025em] text-[#0A1628] dark:text-white">
                  Built for real campus workflows
                </SectionHeading>
              </ScrollReveal>
              <ScrollReveal distance={60} duration={0.84} delay={0.1}>
                <p className="text-sm sm:text-base text-[#3B5270] dark:text-[#B8D1EE] leading-relaxed">
                  How students use notes, placement prep, and campus tools across daily academic life.
                </p>
              </ScrollReveal>
            </ParallaxLayer>

            <ScrollReveal distance={52} duration={0.84} delay={0.16}>
              <span className="text-xs font-medium text-[#5B728E] dark:text-[#9FC2EA]">
                Hover any card to pause
              </span>
            </ScrollReveal>
          </div>
        </div>

        {/* Continuous Slow & Steady Right-to-Left Marquee aligned to site container */}
        <ParallaxLayer
          mode="viewport"
          travelY={72}
          yFrom={110}
          yTo={0}
          arrivalSpan={0.45}
          scaleFrom={0.86}
          scaleTo={1}
          rotateXFrom={10}
          rotateXTo={0}
          opacityFrom={0.2}
          opacityTo={1}
          minWidth={768}
          stiffness={9.2}
        >
          <ScrollReveal distance={86} duration={0.86} className="container relative z-10 w-full mx-auto">
          <div className="marquee-shell marquee-fade-mask w-full overflow-hidden py-2">
            <div className="animate-marquee-rtl">
              {[0, 1].map((copyIndex) => (
                <div
                  key={copyIndex}
                  aria-hidden={copyIndex === 1 ? "true" : undefined}
                  className={`flex shrink-0 gap-5 xl:gap-6 pr-5 xl:pr-6 ${
                    copyIndex === 1 ? "motion-reduce:hidden" : ""
                  }`}
                >
                  {TESTIMONIAL_CARDS.map((card) => (
                    <div
                      key={`${copyIndex}-${card.id}`}
                      tabIndex={copyIndex === 0 ? 0 : -1}
                      className="group relative w-[320px] sm:w-[360px] lg:w-[380px] min-h-[240px] shrink-0 overflow-hidden rounded-[22px] p-5 sm:p-6 bg-white/95 dark:bg-[#0B1E42]/95 border border-[#C6E0FA]/90 dark:border-[#1E3D75] shadow-[0_12px_36px_-16px_rgba(15,53,112,0.16)] flex flex-col justify-between transition-all duration-300 hover:border-[#2C569F] dark:hover:border-[#60A5FA] hover:shadow-[0_20px_48px_-16px_rgba(8,25,61,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 bg-gradient-to-br from-[#0F2F6B] via-[#0D2657] to-[#08193D]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_85%_88%,rgba(96,165,250,0.34)_0%,transparent_65%)]"
                      />

                      <div className="relative z-10 flex-1">
                        <p className="text-[13.5px] leading-[1.68] text-[#3B5270] dark:text-[#AFC8E8] group-hover:text-[#E2EEFF] group-focus-visible:text-[#E2EEFF] transition-colors duration-300">
                          {card.quote}
                        </p>
                      </div>

                      <div className="relative z-10 mt-4 pt-3.5 border-t border-[#E2EFFF] dark:border-[#1E3D75] group-hover:border-white/15 group-focus-visible:border-white/15 flex items-center justify-between gap-3 transition-colors duration-300">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`h-9 w-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold ${card.avatarTone}`}
                          >
                            {card.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold tracking-tight text-[#0A1628] dark:text-white group-hover:text-white group-focus-visible:text-white truncate transition-colors duration-300">
                              {card.name}
                            </p>
                            <p className="text-[11.5px] text-[#5B728E] dark:text-[#9FC2EA] group-hover:text-[#BFDBFE] group-focus-visible:text-[#BFDBFE] truncate transition-colors duration-300">
                              {card.role}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-[#E8F2FF] dark:bg-[#143366] text-[#1D4ED8] dark:text-[#93C5FD] group-hover:bg-white/15 group-hover:text-white group-focus-visible:bg-white/15 group-focus-visible:text-white transition-colors duration-300">
                          {card.tag}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>
        </ParallaxLayer>

        <div className="container relative z-10 w-full mx-auto">
          {/* Join the StudentHub Community Bar (exact Filmora bottom strip in Sky-Azure UI) */}
          <ParallaxLayer
            mode="viewport"
            yFrom={85}
            yTo={0}
            arrivalSpan={0.38}
            scaleFrom={0.9}
            scaleTo={1}
            opacityFrom={0.2}
            opacityTo={1}
            minWidth={768}
            stiffness={9.2}
          >
            <ScrollReveal
              distance={78}
              duration={0.82}
              delay={0.08}
              className="mt-10 pt-8 border-t border-[#BBD9F8]/70 dark:border-[#1B3A70]"
            >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1">
                <h3 className="font-sans font-semibold text-xl sm:text-2xl tracking-[-0.025em] text-[#0A1628] dark:text-white">
                  Join the StudentHub Community
                </h3>
                <p className="text-sm text-[#3B5270] dark:text-[#B8D1EE]">
                  Connect with students, discover new ideas, and stay active across campus groups.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {COMMUNITY_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    aria-label={item.label}
                    title={item.label}
                    className={`h-10 w-10 rounded-full flex items-center justify-center shadow-sm transition-transform hover:-translate-y-0.5 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${item.bg}`}
                  >
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
            </ScrollReveal>
          </ParallaxLayer>
        </div>
      </section>

      {/* Clean Honest Footer — Full-Viewport Sky / Navy Surface */}
      <footer className="border-t border-[#BBD9F8]/70 dark:border-[#1B3A70] bg-[#EAF4FF]/85 dark:bg-[#061126] py-14 overflow-hidden">
        <ParallaxLayer
          mode="viewport"
          yFrom={75}
          yTo={0}
          arrivalSpan={0.35}
          scaleFrom={0.92}
          scaleTo={1}
          opacityFrom={0.25}
          opacityTo={1}
          minWidth={768}
          stiffness={9.2}
        >
          <ScrollReveal distance={80} duration={0.84} className="container w-full mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
            <div className="col-span-2 md:col-span-1 space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-[#E1F0FE] dark:bg-[#143366] text-[#1D4ED8] dark:text-[#60A5FA] flex items-center justify-center">
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="font-sans font-semibold text-base tracking-[-0.02em] text-[#0A1628] dark:text-white">
                  StudentHub
                </span>
              </div>
              <p className="text-xs text-[#425A78] dark:text-[#9FC2EA] leading-relaxed max-w-xs">
                Unified student workspace for collaborative learning, placement preparation, mentorship, and campus life.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#3B5270] dark:text-[#93C5FD] mb-4">
                Learning
              </h4>
              <ul className="space-y-2.5 text-sm text-[#425A78] dark:text-[#B8D1EE]">
                <li><Link to="/classrooms" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Virtual Classrooms</Link></li>
                <li><Link to="/study-groups" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Study Groups</Link></li>
                <li><Link to="/notes" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Notes Hub</Link></li>
                <li><Link to="/learning-resources" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Resources & Paths</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#3B5270] dark:text-[#93C5FD] mb-4">
                Career & Growth
              </h4>
              <ul className="space-y-2.5 text-sm text-[#425A78] dark:text-[#B8D1EE]">
                <li><Link to="/placement" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Placement Hub</Link></li>
                <li><Link to="/resume-builder" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Resume Builder</Link></li>
                <li><Link to="/events" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Events & Hackathons</Link></li>
                <li><Link to="/mentors" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Mentors</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#3B5270] dark:text-[#93C5FD] mb-4">
                Services & Legal
              </h4>
              <ul className="space-y-2.5 text-sm text-[#425A78] dark:text-[#B8D1EE]">
                <li><Link to="/college-insights" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">College Insights</Link></li>
                <li><Link to="/hostels" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Hostels & Housing</Link></li>
                <li><Link to="/privacy" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Privacy Policy</Link></li>
                <li><Link to="/terms" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Terms of Service</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-[#C6E0FA]/70 dark:border-[#1B3A70] flex flex-col sm:flex-row items-center justify-between gap-4 sm:pr-14 text-xs text-[#425A78] dark:text-[#9FC2EA]">
            <p>© 2026 StudentHub. All rights reserved.</p>
            <div className="flex items-center gap-5">
              <Link to="/privacy" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Privacy</Link>
              <Link to="/terms" className="hover:text-[#0A1628] dark:hover:text-white transition-colors">Terms</Link>
            </div>
          </div>
          </ScrollReveal>
        </ParallaxLayer>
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
