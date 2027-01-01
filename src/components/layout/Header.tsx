import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Search,
  Sun,
  Moon,
  GraduationCap,
  Menu,
  X,
  LogOut,
  Settings,
  User,
  UsersRound,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  Radio,
  Video,
  TrendingUp,
  BookOpen,
  Users,
  Briefcase,
  Code2,
  FileText,
  Calendar,
  Compass,
  Building2,
  Home,
  Wrench,
  Lightbulb,
  MessageSquare,
  ArrowRight,
  Sparkles,
  HelpCircle,
  LifeBuoy,
  GraduationCap as LearningIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import { useAppShell } from "@/components/layout/AppShell";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { fetchUnreadMessageCount } from "@/hooks/usePhase1Social";
import { useSocket } from "@/hooks/useSocket";
import {
  isAdminUser,
  isHostUser,
  isRecruiterUser,
} from "@/config/navigation";

interface TopNavItem {
  title: string;
  href: string;
  desc: string;
  icon?: LucideIcon;
  featured?: boolean;
  requiresAuth?: boolean;
  requiresAdmin?: boolean;
}

interface TopNavGroup {
  title: string;
  variant?: "compact" | "rich";
  footerLink?: { label: string; href: string; icon: LucideIcon };
  items: TopNavItem[];
}

const TOP_NAV_GROUPS: TopNavGroup[] = [
  {
    title: "Learning",
    variant: "compact",
    items: [
      { title: "Learning Workspace", href: "/learning", desc: "Courses, personal notes, planner & tasks", icon: LearningIcon, featured: true, requiresAuth: true },
      { title: "Virtual Classrooms", href: "/classrooms", desc: "Live learning sessions & recaps", icon: Radio, featured: true },
      { title: "Live Study Rooms", href: "/study-rooms", desc: "Peer focus rooms, timer & whiteboard", icon: Video, featured: true },
      { title: "Study Groups", href: "/study-groups", desc: "Peer study rooms & group sessions", icon: Users, featured: true },
      { title: "Notes Hub", href: "/notes", desc: "Share and access study materials", icon: BookOpen, featured: true },
      { title: "Learning Resources", href: "/learning-resources", desc: "Curated tutorials, tracks & paths" },
      { title: "Career Roadmaps", href: "/roadmaps", desc: "Structured skill progression guides" },
      { title: "Quiz Hub & Arena", href: "/quizzes", desc: "Practice tests, challenges & live arena" },
      { title: "Study Analytics", href: "/analytics", desc: "Your personal progress metrics", requiresAuth: true },
      { title: "StudentHub AI", href: "/ai", desc: "Context-aware study assistant & tools", icon: Sparkles, requiresAuth: true },
    ],
  },
  {
    title: "Career",
    variant: "rich",
    footerLink: { label: "Explore structured Career Roadmaps", href: "/roadmaps", icon: BookOpen },
    items: [
      { title: "Opportunities Hub", href: "/opportunities", desc: "Internships, jobs & eligibility tracking", icon: Briefcase, featured: true },
      { title: "Placement Hub", href: "/placement", desc: "Company prep & readiness dashboard", icon: Briefcase, featured: true },
      { title: "DSA Practice", href: "/placement/dsa", desc: "Topic-wise coding & interview sets", icon: Code2, featured: true },
      { title: "Mock Interviews", href: "/placement/mock-interviews", desc: "Technical & group discussion practice", icon: MessageSquare, featured: true },
      { title: "Resume & Portfolios", href: "/resume-builder", desc: "ATS-friendly resumes & portfolios", icon: FileText, featured: true },
      { title: "Career Paths", href: "/career-path", desc: "Explore career tracks & roles" },
      { title: "AI Career Mentor", href: "/ai-mentor", desc: "Personalized career guidance" },
      { title: "Application Tracker", href: "/tracker", desc: "Track applications & deadlines", requiresAuth: true },
    ],
  },
  {
    title: "Community",
    variant: "rich",
    footerLink: { label: "Ask or answer on the Q&A Board", href: "/qa-board", icon: BookOpen },
    items: [
      { title: "Communities & Spaces", href: "/communities", desc: "Subject hubs, spaces, Q&A & resources", icon: Layers, featured: true },
      { title: "Events & Hackathons", href: "/events", desc: "Competitions, workshops & registration", icon: Calendar, featured: true },
      { title: "Campus Calendar", href: "/calendar", desc: "Unified schedule & personal reminders", icon: Calendar, featured: true, requiresAuth: true },
      { title: "People & Connections", href: "/people", desc: "Discover peers, requests & friend invites", icon: Users, featured: true, requiresAuth: true },
      { title: "Direct Messages", href: "/messages", desc: "1:1 real-time student conversations", icon: MessageSquare, featured: true, requiresAuth: true },
      { title: "Team Hunt", href: "/team-hunt", desc: "Find hackathon & project teammates", icon: UsersRound, featured: true },
      { title: "Mentors & AMAs", href: "/mentors", desc: "1:1 guidance sessions & AMAs", icon: Compass, featured: true },
      { title: "Innovation Hub", href: "/innovation-hub", desc: "Startup ideas, pitches & brainstorms", icon: Lightbulb, featured: true },
      { title: "Study Groups", href: "/study-groups", desc: "Subject rooms, resources & sessions" },
      { title: "Community & Forum", href: "/community", desc: "Posts, discussions & threads" },
      { title: "Skill Swap", href: "/skill-swap", desc: "Exchange skills in peer circles" },
      { title: "Creators Zone", href: "/creators", desc: "Student creators & video content" },
      { title: "Tech News", href: "/news", desc: "Curated tech and AI updates" },
      { title: "Q&A Board", href: "/qa-board", desc: "Technical questions & peer answers" },
      { title: "Alumni Network", href: "/alumni/connections", desc: "Connect with verified graduates", requiresAuth: true },
    ],
  },
  {
    title: "Services",
    variant: "compact",
    items: [
      { title: "College Insights", href: "/college-insights", desc: "Reviews, ratings & admissions", icon: Building2, featured: true },
      { title: "Hostels & Housing", href: "/hostels", desc: "Campus hostels & saved lists", icon: Home, featured: true },
      { title: "Campus Repair", href: "/repair", desc: "Device repair services & requests", icon: Wrench, featured: true },
      { title: "Compare Colleges", href: "/compare", desc: "Side-by-side college comparisons" },
      { title: "Room Rentals", href: "/room-rentals", desc: "Local rental listings for students" },
      { title: "Roommate Finder", href: "/roommate-finder", desc: "Match with compatible roommates" },
      { title: "Wellness Tracker", href: "/wellness", desc: "Mental health & balance support" },
      { title: "Daily Hacks", href: "/daily-hacks", desc: "Tips, shortcuts & student showcases" },
    ],
  },
];

export const Header = () => {
  const { openCommandPalette, openAssistant } = useAppShell();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const socket = useSocket();
  const [unreadMessages, setUnreadMessages] = useState(0);
  const { isDarkMode, toggleTheme } = useThemeToggle();

  useEffect(() => {
    if (!user) {
      setUnreadMessages(0);
      return;
    }
    fetchUnreadMessageCount().then(setUnreadMessages).catch(() => {});
  }, [user?.id, location.pathname]);

  useEffect(() => {
    if (!socket || !user) return;
    const syncUnread = () => {
      fetchUnreadMessageCount().then(setUnreadMessages).catch(() => {});
    };
    socket.on("new_direct_message", syncUnread);
    socket.on("message:received", syncUnread);
    socket.on("message:read", syncUnread);
    return () => {
      socket.off("new_direct_message", syncUnread);
      socket.off("message:received", syncUnread);
      socket.off("message:read", syncUnread);
    };
  }, [socket, user?.id]);
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    return sessionStorage.getItem("email_banner_dismissed") === "true";
  });

  useEffect(() => {
    if (user && user.isEmailVerified === false && !bannerDismissed) {
      const timer = setTimeout(() => {
        setBannerDismissed(true);
        sessionStorage.setItem("email_banner_dismissed", "true");
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [user, bannerDismissed]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const dismissBanner = () => {
    setBannerDismissed(true);
    sessionStorage.setItem("email_banner_dismissed", "true");
  };

  const isAdmin = isAdminUser(user);
  const isHost = isHostUser(user);
  const isRecruiter = isRecruiterUser(user);
  const displayName = user?.full_name || user?.name || user?.username || "User";

  const visibleGroups = TOP_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.requiresAdmin && !isAdmin) return false;
      if (item.requiresAuth && !user) return false;
      return true;
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      {user && user.isEmailVerified === false && !bannerDismissed && (
        <div className="bg-[var(--status-warning-bg)] border-b border-[var(--status-warning-border)] py-2 px-4 text-center text-xs sm:text-sm font-medium text-[var(--status-warning-fg)] flex items-center justify-center relative pr-10">
          <span>
            Please verify your email address to unlock all platform features. Check your inbox or Spam/Junk folder.
          </span>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Dismiss email verification notice"
            className="absolute right-3 p-1 hover:bg-black/5 rounded-full transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <header
        className={cn(
          "navbar transition-all duration-200",
          location.pathname === "/" &&
            "bg-[#F4FAFF]/80 dark:bg-[#061126]/80 backdrop-blur-md border-b border-[#C6E0FA]/60 dark:border-[#1B3A70]",
          isScrolled ? "py-0 shadow-sm" : "py-1"
        )}
      >
        <div className="container mx-auto flex h-16 items-center justify-between gap-4">
          {/* Left: Brand Mark */}
          <div className="flex items-center shrink-0">
            <Link
              to={user ? "/dashboard" : "/"}
              className="flex items-center group gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="font-sans font-semibold text-lg tracking-[-0.02em] hidden sm:block text-foreground">
                Student<span className="text-primary">Hub</span>
              </span>
            </Link>
          </div>

          {/* Center: Clean Grouped Top Navigation (>= 1024px) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center justify-center gap-5 xl:gap-7 min-w-0"
          >
            {user && (
              <Link
                to="/dashboard"
                aria-current={location.pathname === "/dashboard" ? "page" : undefined}
                className={cn(
                  "text-[13px] font-medium tracking-[-0.01em] shrink-0 px-1.5 py-1 transition-colors",
                  location.pathname === "/dashboard"
                    ? "text-primary font-semibold"
                    : "text-foreground/80 hover:text-foreground dark:text-slate-300 dark:hover:text-white"
                )}
              >
                Dashboard
              </Link>
            )}

            {visibleGroups.map((group) => {
              const isActiveGroup = group.items.some(
                (item) =>
                  location.pathname === item.href ||
                  location.pathname.startsWith(`${item.href}/`)
              );
              return (
                <NavigationMenu key={group.title} delayDuration={100}>
                  <NavigationMenuList>
                    <NavigationMenuItem>
                      <NavigationMenuTrigger
                        className={cn(
                          "text-[13px] font-medium tracking-[-0.01em] h-8 px-1.5 bg-transparent hover:bg-transparent focus:bg-transparent data-[active]:bg-transparent data-[state=open]:bg-transparent data-[state=open]:text-foreground/55 transition-colors",
                          isActiveGroup
                            ? "text-primary font-semibold"
                            : "text-foreground/85 hover:text-foreground dark:text-slate-300 dark:hover:text-white"
                        )}
                      >
                        {group.title}
                      </NavigationMenuTrigger>
                      <NavigationMenuContent>
                        {(() => {
                          const featuredItems = group.items.filter((i) => i.featured);
                          const secondaryItems = group.items.filter((i) => !i.featured);

                          if (group.variant === "rich") {
                            const primaryAction = secondaryItems[0];
                            const restSecondary = secondaryItems.slice(1);
                            const FooterIcon = group.footerLink?.icon;

                            return (
                              <div className="w-[540px] p-5 bg-popover">
                                <div className="flex items-start justify-between gap-6">
                                  {/* Left Rich Stack: Outline Icon + Bold Title + Soft Subtitle */}
                                  <ul className="flex-1 space-y-2.5 min-w-0">
                                    {featuredItems.map((item) => {
                                      const active = location.pathname === item.href;
                                      const ItemIcon = item.icon;
                                      return (
                                        <li key={item.href}>
                                          <NavigationMenuLink asChild>
                                            <Link
                                              to={item.href}
                                              aria-current={active ? "page" : undefined}
                                              className={cn(
                                                "group/item flex items-start gap-3.5 rounded-xl px-2.5 py-2 no-underline outline-none transition-colors hover:bg-muted/65 focus:bg-muted/65",
                                                active && "bg-primary/8"
                                              )}
                                            >
                                              {ItemIcon && (
                                                <ItemIcon
                                                  className={cn(
                                                    "mt-0.5 h-[18px] w-[18px] shrink-0 stroke-[1.75]",
                                                    active
                                                      ? "text-primary"
                                                      : "text-[#0D0C22]/85 dark:text-slate-200"
                                                  )}
                                                  aria-hidden="true"
                                                />
                                              )}
                                              <div className="min-w-0">
                                                <div
                                                  className={cn(
                                                    "text-[13.5px] font-semibold tracking-[-0.01em] leading-snug",
                                                    active
                                                      ? "text-primary"
                                                      : "text-[#0D0C22] dark:text-white"
                                                  )}
                                                >
                                                  {item.title}
                                                </div>
                                                <p className="text-[12.5px] font-normal text-[#6E6D7A] dark:text-[#94A3B8] mt-0.5 leading-snug line-clamp-1">
                                                  {item.desc}
                                                </p>
                                              </div>
                                            </Link>
                                          </NavigationMenuLink>
                                        </li>
                                      );
                                    })}
                                  </ul>

                                  {/* Right Quick Action Column */}
                                  {(primaryAction || restSecondary.length > 0) && (
                                    <div className="w-[168px] shrink-0 pt-2 space-y-3">
                                      {primaryAction && (
                                        <NavigationMenuLink asChild>
                                          <Link
                                            to={primaryAction.href}
                                            className="inline-flex items-center gap-1.5 text-[13px] font-semibold tracking-[-0.01em] text-[#0D0C22] dark:text-white hover:opacity-75 transition-opacity no-underline"
                                          >
                                            <span>{primaryAction.title}</span>
                                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                          </Link>
                                        </NavigationMenuLink>
                                      )}

                                      {restSecondary.length > 0 && (
                                        <ul className="space-y-1.5 pt-1 border-t border-border/60">
                                          {restSecondary.map((item) => {
                                            const active = location.pathname === item.href;
                                            return (
                                              <li key={item.href}>
                                                <NavigationMenuLink asChild>
                                                  <Link
                                                    to={item.href}
                                                    aria-current={active ? "page" : undefined}
                                                    className={cn(
                                                      "block py-1 text-[12.5px] font-normal no-underline transition-colors hover:text-[#0D0C22] dark:hover:text-white",
                                                      active
                                                        ? "text-primary font-medium"
                                                        : "text-[#6E6D7A] dark:text-[#CBD5E1]"
                                                    )}
                                                  >
                                                    {item.title}
                                                  </Link>
                                                </NavigationMenuLink>
                                              </li>
                                            );
                                          })}
                                        </ul>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Footer Link Bar matching reference */}
                                {group.footerLink && (
                                  <div className="mt-4 pt-3.5 border-t border-border/80">
                                    <NavigationMenuLink asChild>
                                      <Link
                                        to={group.footerLink.href}
                                        className="inline-flex items-center gap-2.5 px-2.5 text-[12.5px] font-normal text-[#6E6D7A] dark:text-[#94A3B8] hover:text-[#0D0C22] dark:hover:text-white transition-colors no-underline"
                                      >
                                        {FooterIcon && (
                                          <FooterIcon className="h-4 w-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
                                        )}
                                        <span>{group.footerLink.label}</span>
                                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                      </Link>
                                    </NavigationMenuLink>
                                  </div>
                                )}
                              </div>
                            );
                          }

                          return (
                            <div className="w-[244px] py-3 px-2.5 bg-popover">
                              {featuredItems.length > 0 && (
                                <ul className="space-y-0.5">
                                  {featuredItems.map((item) => {
                                    const active = location.pathname === item.href;
                                    const ItemIcon = item.icon;
                                    return (
                                      <li key={item.href}>
                                        <NavigationMenuLink asChild>
                                          <Link
                                            to={item.href}
                                            aria-current={active ? "page" : undefined}
                                            className={cn(
                                              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-semibold tracking-[-0.01em] leading-snug no-underline outline-none transition-colors hover:bg-muted/70 focus:bg-muted/70",
                                              active
                                                ? "text-primary bg-primary/8"
                                                : "text-[#0D0C22] dark:text-white"
                                            )}
                                          >
                                            {ItemIcon && (
                                              <ItemIcon
                                                className={cn(
                                                  "h-4 w-4 shrink-0 stroke-[1.75]",
                                                  active
                                                    ? "text-primary"
                                                    : "text-[#0D0C22]/80 dark:text-slate-300"
                                                )}
                                                aria-hidden="true"
                                              />
                                            )}
                                            <span className="truncate">{item.title}</span>
                                          </Link>
                                        </NavigationMenuLink>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}

                              {featuredItems.length > 0 && secondaryItems.length > 0 && (
                                <div className="my-2 mx-2.5 h-px bg-border/80" role="separator" />
                              )}

                              {secondaryItems.length > 0 && (
                                <ul className="space-y-0.5">
                                  {secondaryItems.map((item) => {
                                    const active = location.pathname === item.href;
                                    return (
                                      <li key={item.href}>
                                        <NavigationMenuLink asChild>
                                          <Link
                                            to={item.href}
                                            aria-current={active ? "page" : undefined}
                                            className={cn(
                                              "block rounded-lg px-2.5 py-1.5 text-[13px] font-normal tracking-[-0.005em] leading-snug no-underline outline-none transition-colors hover:bg-muted/70 hover:text-[#0D0C22] dark:hover:text-white focus:bg-muted/70",
                                              active
                                                ? "text-primary font-medium bg-primary/8"
                                                : "text-[#3D3D4E] dark:text-[#CBD5E1]"
                                            )}
                                          >
                                            {item.title}
                                          </Link>
                                        </NavigationMenuLink>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          );
                        })()}
                      </NavigationMenuContent>
                    </NavigationMenuItem>
                  </NavigationMenuList>
                </NavigationMenu>
              );
            })}
          </nav>

          {/* Right: Search Command Palette + Theme + User Menu / Auth + Mobile Drawer */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openCommandPalette}
              aria-label="Search StudentHub"
              className="hidden sm:inline-flex w-9 lg:w-48 xl:w-56 h-9 rounded-full justify-center lg:justify-start gap-2.5 px-0 lg:px-3.5 border-slate-300/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.04] text-slate-500 dark:text-slate-300/75 hover:bg-white dark:hover:bg-white/[0.08] hover:text-slate-800 dark:hover:text-white hover:border-slate-400/80 dark:hover:border-white/25 shadow-none transition-colors"
            >
              <Search className="h-4 w-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
              <span className="hidden lg:inline text-[13.5px] font-normal truncate">
                Search...
              </span>
            </Button>

            <IconButton
              label={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              onClick={toggleTheme}
              className="text-muted-foreground hover:text-foreground"
            >
              {isDarkMode ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </IconButton>

            {user ? (
              <div className="flex items-center gap-1.5 pl-1 border-l border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openAssistant({ contextModule: "general" })}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 h-8 text-xs font-medium"
                  aria-label="Open StudentHub AI Assistant"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Ask AI</span>
                </Button>
                <div className="space-y-1.5 pt-2 border-t border-border">
              <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account &amp; Support
              </h3>
              {user && (
                <Link
                  to="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Settings &amp; Profile</span>
                </Link>
              )}
              <Link
                to="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
              >
                <HelpCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Help Center</span>
              </Link>
              {user && (
                <Link
                  to="/support"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <LifeBuoy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Support &amp; Feedback</span>
                </Link>
              )}
            </div>

            {isAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-full border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 px-3"
                  >
                    <Link to="/admin">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Admin</span>
                    </Link>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  asChild
                  className="relative h-8 w-8"
                  aria-label="Open messages"
                >
                  <Link to="/messages">
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    {unreadMessages > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-[10px] font-bold text-primary-foreground flex items-center justify-center">
                        {unreadMessages > 9 ? "9+" : unreadMessages}
                      </span>
                    )}
                  </Link>
                </Button>
                <NotificationBell />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      aria-label="Open user account menu"
                      className="relative h-9 w-9 rounded-full border border-border/60 hover:bg-accent overflow-hidden p-0"
                    >
                      <Avatar size="md">
                        <AvatarImage
                          src={user?.avatar_url || user?.profilePicture}
                          alt={displayName}
                        />
                        <AvatarFallback>
                          {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal p-3">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{displayName}</p>
                        <p className="text-xs leading-none text-muted-foreground mt-1 truncate">
                          {user?.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/dashboard" className="cursor-pointer flex items-center w-full">
                        <LayoutDashboard className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Command Center</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/profile" className="cursor-pointer flex items-center w-full">
                        <User className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>My Profile</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/alumni/connections" className="cursor-pointer flex items-center w-full">
                        <UsersRound className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>My Connections</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/creator-dashboard" className="cursor-pointer flex items-center w-full">
                        <TrendingUp className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Creator Studio</span>
                      </Link>
                    </DropdownMenuItem>
                    {isHost && (
                      <DropdownMenuItem asChild className="p-2.5">
                        <Link to="/host-dashboard" className="cursor-pointer flex items-center w-full">
                          <Radio className="mr-2 h-4 w-4 text-muted-foreground" />
                          <span>Host Console</span>
                        </Link>
                      </DropdownMenuItem>
                    )}
                    {isRecruiter && (
                      <DropdownMenuItem asChild className="p-2.5">
                        <Link to="/recruiter/verify" className="cursor-pointer flex items-center w-full">
                          <ShieldCheck className="mr-2 h-4 w-4 text-muted-foreground" />
                          <span>Recruiter Portal</span>
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <div className="space-y-1.5 pt-2 border-t border-border">
              <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account &amp; Support
              </h3>
              {user && (
                <Link
                  to="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Settings &amp; Profile</span>
                </Link>
              )}
              <Link
                to="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
              >
                <HelpCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Help Center</span>
              </Link>
              {user && (
                <Link
                  to="/support"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <LifeBuoy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Support &amp; Feedback</span>
                </Link>
              )}
            </div>

            {isAdmin && (
                      <DropdownMenuItem asChild className="p-2.5">
                        <Link to="/admin" className="cursor-pointer flex items-center w-full text-primary font-medium">
                          <ShieldCheck className="mr-2 h-4 w-4" />
                          <span>Admin Panel</span>
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/settings" className="cursor-pointer flex items-center w-full">
                        <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Settings</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/help" className="cursor-pointer flex items-center w-full">
                        <HelpCircle className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Help Center</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className="p-2.5">
                      <Link to="/support" className="cursor-pointer flex items-center w-full">
                        <LifeBuoy className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>Support &amp; Feedback</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={async () => {
                        await signOut();
                        navigate("/");
                      }}
                      className="cursor-pointer p-2.5 text-error focus:text-error"
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>Log out</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-border">
                <Button variant="ghost" size="sm" asChild className="whitespace-nowrap rounded-full px-3.5">
                  <Link to="/auth">Sign In</Link>
                </Button>
                <Button size="sm" asChild className="whitespace-nowrap rounded-full px-4">
                  <Link to="/auth?mode=signup">Get Started</Link>
                </Button>
              </div>
            )}

            {/* Mobile & Tablet Navigation Drawer Trigger */}
            <IconButton
              label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              showTooltip={false}
              className="lg:hidden text-muted-foreground hover:text-foreground"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* Accessible Full-Height Mobile/Tablet Sheet Navigation */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="right"
          aria-describedby={undefined}
          className="w-[300px] sm:w-[340px] flex flex-col p-0"
        >
          <SheetHeader className="px-5 py-4 border-b border-border text-left">
            <SheetTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>StudentHub Navigation</span>
            </SheetTitle>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            <Button
              type="button"
              variant="outline"
              className="w-full h-10 rounded-full justify-start gap-2.5 px-4 border-slate-300/80 dark:border-white/15 bg-white/75 dark:bg-white/[0.04] text-slate-500 dark:text-slate-300/80 hover:bg-white dark:hover:bg-white/[0.08] shadow-none"
              onClick={() => {
                setMobileMenuOpen(false);
                openCommandPalette();
              }}
            >
              <Search className="h-4 w-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
              <span className="text-[13.5px] font-normal">Search...</span>
            </Button>

            {user && (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={location.pathname === "/dashboard" ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-center gap-2 min-h-11 rounded-lg px-3 py-2 text-xs font-semibold border border-primary/20 bg-primary/5 text-primary",
                    location.pathname === "/dashboard" && "bg-primary text-primary-foreground"
                  )}
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Dashboard</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAssistant();
                  }}
                  className="flex items-center justify-center gap-2 min-h-11 rounded-lg px-3 py-2 text-xs font-semibold border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Ask AI</span>
                </button>
              </div>
            )}

            {visibleGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </h3>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active = location.pathname === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          to={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "block rounded-lg px-3 py-2.5 min-h-11 transition-colors hover:bg-muted",
                            active && "bg-primary/10 text-primary"
                          )}
                        >
                          <div className="text-sm font-medium text-foreground">{item.title}</div>
                          <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}

            <div className="space-y-1.5 pt-2 border-t border-border">
              <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account &amp; Support
              </h3>
              {user && (
                <Link
                  to="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Settings &amp; Profile</span>
                </Link>
              )}
              <Link
                to="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
              >
                <HelpCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Help Center</span>
              </Link>
              {user && (
                <Link
                  to="/support"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <LifeBuoy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Support &amp; Feedback</span>
                </Link>
              )}
            </div>

            {isAdmin && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Administration
                </h3>
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-11 text-sm font-medium text-primary hover:bg-muted"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Admin Panel</span>
                </Link>
              </div>
            )}
          </div>

          <div className="border-t border-border p-4 space-y-2 bg-surface">
            {!user && (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" asChild onClick={() => setMobileMenuOpen(false)}>
                  <Link to="/auth">Sign In</Link>
                </Button>
                <Button asChild onClick={() => setMobileMenuOpen(false)}>
                  <Link to="/auth?mode=signup">Get Started</Link>
                </Button>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              className="w-full justify-center gap-2"
              onClick={toggleTheme}
            >
              {isDarkMode ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
};

export default Header;
