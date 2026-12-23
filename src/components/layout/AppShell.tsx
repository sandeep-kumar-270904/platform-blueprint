import React, { createContext, useContext, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SimpleBreadcrumbs } from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import { useRecentModules } from "@/hooks/useRecentModules";
import {
  getAuthorizedNavGroups,
  isNavItemActive,
  isStandaloneRoute,
  resolveRouteContext,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import {
  GraduationCap,
  Search,
  Sun,
  Moon,
  Clock,
  User,
  UsersRound,
  Settings,
  LogOut,
  LayoutDashboard,
  Compass,
  Briefcase,
  MoreHorizontal,
  X,
} from "lucide-react";

interface AppShellContextValue {
  insideAppShell: boolean;
  openCommandPalette: () => void;
}

const AppShellContext = createContext<AppShellContextValue>({
  insideAppShell: false,
  openCommandPalette: () => {},
});

export function useAppShell() {
  return useContext(AppShellContext);
}

const SIDEBAR_COLLAPSED_KEY = "studenthub_sidebar_collapsed";

function getInitialSidebarOpen(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) !== "true";
  } catch {
    return true;
  }
}

function AppSidebarInner() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { recentModules } = useRecentModules();
  const { setOpenMobile } = useSidebar();

  const navGroups = getAuthorizedNavGroups(user);
  const displayName = user?.full_name || user?.name || user?.username || "Student";
  const roleLabel =
    user?.adminRole === "super"
      ? "Super Admin"
      : user?.adminRole === "moderator"
      ? "Moderator"
      : user?.role
      ? `${user.role.charAt(0).toUpperCase()}${user.role.slice(1)}`
      : "Student";

  const handleLinkClick = () => {
    setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="h-14 border-b border-sidebar-border px-3 flex flex-row items-center justify-between">
        <Link
          to="/dashboard"
          onClick={handleLinkClick}
          className="flex items-center gap-2.5 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col min-w-0 group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-bold tracking-tight text-foreground leading-none">
              Student<span className="text-primary">Hub</span>
            </span>
            <span className="text-[11px] text-muted-foreground truncate mt-0.5">
              {user?.university || "Workspace"}
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-1 py-2">
        {/* Recently Visited Modules */}
        {recentModules.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Recent
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {recentModules.map((entry) => {
                  const active = location.pathname === entry.href;
                  return (
                    <SidebarMenuItem key={`recent-${entry.href}`}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={entry.label}
                      >
                        <Link
                          to={entry.href}
                          onClick={handleLinkClick}
                          aria-current={active ? "page" : undefined}
                        >
                          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{entry.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Role-Filtered Workspace Groups */}
        {navGroups.map((group) => (
          <SidebarGroup key={group.id}>
            <SidebarGroupLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = isNavItemActive(item, location.pathname);
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className={cn(
                          active &&
                            "bg-primary/10 text-primary font-medium hover:bg-primary/15 hover:text-primary"
                        )}
                      >
                        <Link
                          to={item.href}
                          onClick={handleLinkClick}
                          aria-current={active ? "page" : undefined}
                        >
                          <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  tooltip={`${displayName} (${roleLabel})`}
                  className="hover:bg-sidebar-accent"
                >
                  <Avatar size="sm" className="shrink-0">
                    <AvatarImage
                      src={user?.avatar_url || user?.profilePicture}
                      alt={displayName}
                    />
                    <AvatarFallback>
                      {displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col text-left text-xs leading-tight min-w-0 group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-semibold text-foreground">
                      {displayName}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {roleLabel}
                    </span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{displayName}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {user?.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile" onClick={handleLinkClick} className="cursor-pointer">
                    <User className="mr-2 h-4 w-4 text-muted-foreground" />
                    My Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings" onClick={handleLinkClick} className="cursor-pointer">
                    <Settings className="mr-2 h-4 w-4 text-muted-foreground" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    await signOut();
                    navigate("/");
                  }}
                  className="cursor-pointer text-error focus:text-error"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function MobileBottomUtilityBar() {
  const location = useLocation();
  const { setOpenMobile } = useSidebar();

  const quickTabs = [
    {
      label: "Home",
      href: "/dashboard",
      icon: LayoutDashboard,
      active: location.pathname === "/dashboard",
    },
    {
      label: "Learn",
      href: "/learning-resources",
      icon: Compass,
      active:
        location.pathname.startsWith("/learning-resources") ||
        location.pathname.startsWith("/notes") ||
        location.pathname.startsWith("/classrooms") ||
        location.pathname.startsWith("/study-groups") ||
        location.pathname.startsWith("/quizzes"),
    },
    {
      label: "Career",
      href: "/placement",
      icon: Briefcase,
      active:
        location.pathname.startsWith("/placement") ||
        location.pathname.startsWith("/resume-builder") ||
        location.pathname.startsWith("/tracker"),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md flex items-center justify-around h-14 pb-[env(safe-area-inset-bottom)]"
    >
      {quickTabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "relative flex flex-col items-center justify-center min-w-[64px] min-h-[44px] px-2 text-[11px] font-medium transition-colors rounded-md",
            tab.active ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {tab.active && (
            <span
              aria-hidden="true"
              className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-primary"
            />
          )}
          <tab.icon className="h-4 w-4 mb-0.5" aria-hidden="true" />
          <span>{tab.label}</span>
        </Link>
      ))}
      <button
        type="button"
        onClick={() => setOpenMobile(true)}
        aria-label="Open all StudentHub modules"
        className="flex flex-col items-center justify-center min-w-[64px] min-h-[44px] px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors rounded-md"
      >
        <MoreHorizontal className="h-4 w-4 mb-0.5" aria-hidden="true" />
        <span>More</span>
      </button>
    </nav>
  );
}

function WorkspaceTopBar({
  onOpenPalette,
}: {
  onOpenPalette: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeToggle();
  const context = resolveRouteContext(location.pathname);

  const displayName = user?.full_name || user?.name || user?.username || "User";
  const breadcrumbItems =
    context.href === "/dashboard"
      ? [{ label: "Home", href: "/dashboard" }, { label: "Command Center" }]
      : [
          { label: "Home", href: "/dashboard" },
          { label: context.groupLabel },
          { label: context.pageLabel },
        ];

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border bg-surface/95 backdrop-blur-sm px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Sidebar trigger + Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <SidebarTrigger
          className="h-9 w-9 shrink-0"
          aria-label="Toggle navigation sidebar"
        />
        <div className="hidden lg:flex items-center min-w-0 overflow-hidden">
          <SimpleBreadcrumbs items={breadcrumbItems} className="truncate" />
        </div>
        <span className="lg:hidden text-sm font-semibold text-foreground truncate">
          {context.pageLabel}
        </span>
      </div>

      {/* Right: Search Palette + Theme + Notifications + User Menu */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenPalette}
          aria-label="Open global search and command palette"
          className="h-9 px-2.5 md:w-56 md:justify-between text-muted-foreground bg-surface-muted/40 hover:bg-accent"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline text-xs font-normal truncate">
              Search or jump...
            </span>
          </span>
          <kbd className="hidden md:inline-flex items-center rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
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
              <Link to="/profile" className="cursor-pointer flex items-center w-full">
                <User className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>My Profile</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="p-2.5">
              <Link to="/dashboard" className="cursor-pointer flex items-center w-full">
                <LayoutDashboard className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>Command Center</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="p-2.5">
              <Link to="/alumni/connections" className="cursor-pointer flex items-center w-full">
                <UsersRound className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>My Connections</span>
              </Link>
            </DropdownMenuItem>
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
    </header>
  );
}

/**
 * Router-level shell orchestrator.
 * - Renders persistent AppShell (Sidebar + WorkspaceTopBar + MobileBottomUtilityBar)
 *   for authenticated workspace routes.
 * - Leaves public/marketing/auth/fullscreen-room routes on PublicShell (via Header).
 * - Mounts CommandPalette (Cmd/Ctrl+K) across the whole app.
 */
export function ShellRouterWrapper({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(getInitialSidebarOpen);
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    return sessionStorage.getItem("email_banner_dismissed") === "true";
  });

  const handleSidebarOpenChange = (nextOpen: boolean) => {
    setSidebarOpen(nextOpen);
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_KEY,
        nextOpen ? "false" : "true"
      );
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (user && user.isEmailVerified === false && !bannerDismissed) {
      const timer = setTimeout(() => {
        setBannerDismissed(true);
        sessionStorage.setItem("email_banner_dismissed", "true");
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [user, bannerDismissed]);

  const dismissBanner = () => {
    setBannerDismissed(true);
    sessionStorage.setItem("email_banner_dismissed", "true");
  };

  const shouldRenderAppShell = Boolean(user) && !isStandaloneRoute(location.pathname);

  return (
    <AppShellContext.Provider
      value={{
        insideAppShell: shouldRenderAppShell,
        openCommandPalette: () => setPaletteOpen(true),
      }}
    >
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      {shouldRenderAppShell ? (
        <SidebarProvider open={sidebarOpen} onOpenChange={handleSidebarOpenChange}>
          <AppSidebarInner />
          <SidebarInset className="min-w-0 flex-1 flex flex-col bg-background">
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

            <WorkspaceTopBar onOpenPalette={() => setPaletteOpen(true)} />

            <div
              id="main-content"
              tabIndex={-1}
              className="flex-1 min-w-0 pb-16 md:pb-6 focus:outline-none"
            >
              {children}
            </div>

            <MobileBottomUtilityBar />
          </SidebarInset>
        </SidebarProvider>
      ) : (
        <div id="main-content" tabIndex={-1} className="min-h-screen focus:outline-none">
          {children}
        </div>
      )}
    </AppShellContext.Provider>
  );
}
