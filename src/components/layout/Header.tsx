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
  LayoutDashboard,
  ShieldCheck,
  Radio,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { useAppShell } from "@/components/layout/AppShell";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import {
  isAdminUser,
  isHostUser,
  isRecruiterUser,
} from "@/config/navigation";

interface TopNavItem {
  title: string;
  href: string;
  desc: string;
  requiresAuth?: boolean;
  requiresAdmin?: boolean;
}

interface TopNavGroup {
  title: string;
  items: TopNavItem[];
}

const TOP_NAV_GROUPS: TopNavGroup[] = [
  {
    title: "Learning",
    items: [
      { title: "Virtual Classrooms", href: "/classrooms", desc: "Live learning sessions & recaps" },
      { title: "Study Groups", href: "/study-groups", desc: "Peer study rooms & group sessions" },
      { title: "Notes Hub", href: "/notes", desc: "Share and access study materials" },
      { title: "Learning Resources", href: "/learning-resources", desc: "Curated tutorials, tracks & paths" },
      { title: "Career Roadmaps", href: "/roadmaps", desc: "Structured skill progression guides" },
      { title: "Quiz Hub & Arena", href: "/quizzes", desc: "Practice tests, challenges & live arena" },
      { title: "Study Analytics", href: "/analytics", desc: "Your personal progress metrics", requiresAuth: true },
    ],
  },
  {
    title: "Career",
    items: [
      { title: "Placement Hub", href: "/placement", desc: "Company prep & readiness dashboard" },
      { title: "DSA Practice", href: "/placement/dsa", desc: "Topic-wise coding & interview sets" },
      { title: "Mock Interviews", href: "/placement/mock-interviews", desc: "Interview & GD practice" },
      { title: "Resume & Portfolios", href: "/resume-builder", desc: "ATS-friendly resumes & portfolios" },
      { title: "Application Tracker", href: "/tracker", desc: "Track applications & deadlines", requiresAuth: true },
      { title: "AI Career Mentor", href: "/ai-mentor", desc: "Personalized career guidance" },
      { title: "Career Paths", href: "/career-path", desc: "Explore career tracks & roles" },
    ],
  },
  {
    title: "Community",
    items: [
      { title: "Events & Hackathons", href: "/events", desc: "Competitions, workshops & calendars" },
      { title: "Team Hunt", href: "/team-hunt", desc: "Find hackathon & project teammates" },
      { title: "Mentors & AMAs", href: "/mentors", desc: "1:1 guidance sessions & AMAs" },
      { title: "Alumni Network", href: "/alumni/connections", desc: "Connect with verified graduates", requiresAuth: true },
      { title: "Innovation Hub", href: "/innovation-hub", desc: "Startup ideas, pitches & brainstorms" },
      { title: "Skill Swap", href: "/skill-swap", desc: "Exchange skills in peer circles" },
      { title: "Community & Forum", href: "/community", desc: "Posts, discussions & threads" },
      { title: "Q&A Board", href: "/qa-board", desc: "Technical questions & peer answers" },
      { title: "Creators Zone", href: "/creators", desc: "Student creators & video content" },
      { title: "Tech News", href: "/news", desc: "Curated tech and AI updates" },
    ],
  },
  {
    title: "Services",
    items: [
      { title: "College Insights", href: "/college-insights", desc: "Reviews, ratings & admissions" },
      { title: "Compare Colleges", href: "/compare", desc: "Side-by-side college comparisons" },
      { title: "Hostels & Housing", href: "/hostels", desc: "Campus hostels & saved lists" },
      { title: "Room Rentals", href: "/room-rentals", desc: "Local rental listings for students" },
      { title: "Roommate Finder", href: "/roommate-finder", desc: "Match with compatible roommates" },
      { title: "Campus Repair", href: "/repair", desc: "Device repair services & requests" },
      { title: "Wellness Tracker", href: "/wellness", desc: "Mental health & balance support" },
      { title: "Daily Hacks", href: "/daily-hacks", desc: "Tips, shortcuts & student showcases" },
    ],
  },
];

export const Header = () => {
  const { openCommandPalette } = useAppShell();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeToggle();
  const { ref: navRevealRef, style: navRevealStyle } = useScrollReveal<HTMLDivElement>({
    triggerOnMount: location.pathname === "/",
    distance: 12,
    duration: 0.62,
    delay: 0,
  });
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
        <div
          ref={navRevealRef}
          style={navRevealStyle}
          className="container mx-auto px-4 flex h-16 items-center justify-between gap-4"
        >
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
            className="hidden lg:flex items-center justify-center gap-4 xl:gap-6 min-w-0"
          >
            {user && (
              <Link
                to="/dashboard"
                aria-current={location.pathname === "/dashboard" ? "page" : undefined}
                className={cn(
                  "text-sm font-medium shrink-0 px-2 py-1.5 rounded-md transition-colors hover:text-foreground",
                  location.pathname === "/dashboard"
                    ? "text-primary font-semibold bg-primary/10"
                    : "text-muted-foreground hover:bg-muted/60"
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
                          "text-[13.5px] font-medium tracking-[-0.01em] h-9 bg-transparent px-2 transition-colors",
                          isActiveGroup
                            ? "text-primary font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {group.title}
                      </NavigationMenuTrigger>
                      <NavigationMenuContent>
                        <ul
                          className={cn(
                            "grid gap-1.5 p-4",
                            group.items.length <= 7
                              ? "w-[440px] grid-cols-2"
                              : "w-[560px] grid-cols-2"
                          )}
                        >
                          {group.items.map((item) => {
                            const active = location.pathname === item.href;
                            return (
                              <li key={item.href}>
                                <NavigationMenuLink asChild>
                                  <Link
                                    to={item.href}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                      "block select-none rounded-md px-3 py-2.5 leading-snug no-underline outline-none transition-colors hover:bg-muted focus:bg-muted",
                                      active && "bg-primary/10 text-primary"
                                    )}
                                  >
                                    <div className="text-sm font-medium text-foreground">
                                      {item.title}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                                      {item.desc}
                                    </p>
                                  </Link>
                                </NavigationMenuLink>
                              </li>
                            );
                          })}
                        </ul>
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
              className="hidden sm:inline-flex w-9 xl:w-44 h-9 justify-center xl:justify-between text-muted-foreground px-0 xl:px-3 bg-surface border-border hover:bg-accent hover:text-accent-foreground"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline text-xs font-normal truncate">
                  Search...
                </span>
              </span>
              <kbd className="hidden xl:inline-flex items-center rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-mono">
                Ctrl K
              </kbd>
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
              className="w-full justify-start gap-2 text-muted-foreground"
              onClick={() => {
                setMobileMenuOpen(false);
                openCommandPalette();
              }}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Search modules & resources...</span>
            </Button>

            {user && (
              <div>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={location.pathname === "/dashboard" ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 min-h-11 rounded-lg px-3 py-2 text-sm font-semibold border border-primary/20 bg-primary/5 text-primary",
                    location.pathname === "/dashboard" && "bg-primary text-primary-foreground"
                  )}
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Command Center</span>
                </Link>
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
