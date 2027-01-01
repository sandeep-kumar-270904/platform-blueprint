import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Calendar,
  Building2,
  BookOpen,
  Search,
  Sun,
  Moon,
  Clock,
  ArrowRight,
  LogOut,
  LogIn,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useThemeToggle } from "@/hooks/useThemeToggle";
import {
  getAuthorizedNavGroups,
  QUICK_JUMP_SUBROUTES,
} from "@/config/navigation";
import { useRecentModules } from "@/hooks/useRecentModules";
import { API_ORIGIN } from "@/lib/api";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { isDarkMode, toggleTheme } = useThemeToggle();
  const { recentModules } = useRecentModules();

  const [query, setQuery] = useState("");
  const [liveResults, setLiveResults] = useState<{
    colleges: any[];
    events: any[];
    courses: any[];
  }>({ colleges: [], events: [], courses: [] });
  const [isSearching, setIsSearching] = useState(false);

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  // Reset search text when closed
  useEffect(() => {
    if (!open) {
      setQuery("");
      setLiveResults({ colleges: [], events: [], courses: [] });
    }
  }, [open]);

  // Debounced live API search when user types >= 2 characters
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setLiveResults({ colleges: [], events: [], courses: [] });
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const token = localStorage.getItem("token");
        const res = await fetch(
          `${API_ORIGIN}/api/search?q=${encodeURIComponent(trimmed)}`,
          {
            signal: controller.signal,
            credentials: "include",
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          }
        );
        if (res.ok) {
          const data = await res.json();
          setLiveResults({
            colleges: data.colleges || [],
            events: data.events || [],
            courses: data.courses || [],
          });
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setLiveResults({ colleges: [], events: [], courses: [] });
        }
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const goTo = (href: string) => {
    onOpenChange(false);
    navigate(href);
  };

  const navGroups = getAuthorizedNavGroups(user);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <DialogTitle className="sr-only">StudentHub Command Palette</DialogTitle>
      <DialogDescription className="sr-only">
        Jump to StudentHub modules, run quick actions, or search colleges, events, and resources.
      </DialogDescription>
      <CommandInput
        placeholder="Jump to a module or search colleges, events, resources..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-[380px]">
        <CommandEmpty>
          {isSearching ? (
            <span className="text-muted-foreground">Searching StudentHub...</span>
          ) : (
            <div className="space-y-2 py-2">
              <p className="text-sm text-muted-foreground">No matching shortcuts found.</p>
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => goTo(`/search?q=${encodeURIComponent(query.trim())}`)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Search all StudentHub records for "{query.trim()}"
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </CommandEmpty>

        {/* Full-site search action when query exists */}
        {query.trim().length > 0 && (
          <CommandGroup heading="Search All">
            <CommandItem
              value={`search-all-${query}`}
              onSelect={() => goTo(`/search?q=${encodeURIComponent(query.trim())}`)}
            >
              <Search className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
              <span>Search all results for "{query.trim()}"</span>
              <CommandShortcut>Enter</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        )}

        {/* Recent Modules when signed in & empty search */}
        {!query.trim() && recentModules.length > 0 && (
          <>
            <CommandGroup heading="Recently Visited">
              {recentModules.map((item) => (
                <CommandItem
                  key={`recent-${item.href}`}
                  value={`recent ${item.label} ${item.groupLabel}`}
                  onSelect={() => goTo(item.href)}
                >
                  <Clock className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>{item.label}</span>
                  <CommandShortcut>{item.groupLabel}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Live Search API Hits */}
        {liveResults.events.length > 0 && (
          <CommandGroup heading="Matching Events">
            {liveResults.events.slice(0, 4).map((ev) => (
              <CommandItem
                key={`ev-${ev._id}`}
                value={`event ${ev.title} ${ev.eventType || ""}`}
                onSelect={() => goTo(`/events/${ev._id}`)}
              >
                <Calendar className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
                <span className="truncate">{ev.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {liveResults.colleges.length > 0 && (
          <CommandGroup heading="Matching Colleges">
            {liveResults.colleges.slice(0, 4).map((col) => (
              <CommandItem
                key={`col-${col._id}`}
                value={`college ${col.name}`}
                onSelect={() => goTo(`/colleges/${col._id}`)}
              >
                <Building2 className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
                <span className="truncate">{col.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {liveResults.courses.length > 0 && (
          <CommandGroup heading="Matching Resources & Paths">
            {liveResults.courses.slice(0, 3).map((course) => (
              <CommandItem
                key={`res-${course._id}`}
                value={`resource ${course.title}`}
                onSelect={() =>
                  goTo(
                    course.searchType === "path"
                      ? `/learning-paths/${course._id}`
                      : `/learning-resources/${course._id}`
                  )
                }
              >
                <BookOpen className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
                <span className="truncate">{course.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {/* Navigation Groups */}
        {navGroups.map((group) => (
          <CommandGroup key={group.id} heading={group.label}>
            {group.items.map((item) => (
              <CommandItem
                key={item.id}
                value={`${item.label} ${item.description || ""} ${group.label}`}
                onSelect={() => goTo(item.href)}
              >
                <item.icon className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>{item.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}

        {/* Sub-routes */}
        <CommandGroup heading="Sub-Modules & Tools">
          {QUICK_JUMP_SUBROUTES.map((sub) => (
            <CommandItem
              key={sub.id}
              value={`${sub.label} ${sub.keywords || ""} ${sub.groupLabel}`}
              onSelect={() => goTo(sub.href)}
            >
              <sub.icon className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>{sub.label}</span>
              <CommandShortcut>{sub.groupLabel}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        {/* Quick Actions */}
        <CommandGroup heading="Quick Actions">
          <CommandItem
            value="toggle theme dark light mode"
            onSelect={() => {
              toggleTheme();
              onOpenChange(false);
            }}
          >
            {isDarkMode ? (
              <Sun className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <Moon className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            )}
            <span>{isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
          </CommandItem>
          {user ? (
            <CommandItem
              value="sign out log out"
              onSelect={async () => {
                onOpenChange(false);
                await signOut();
                navigate("/");
              }}
            >
              <LogOut className="mr-2 h-4 w-4 text-error" aria-hidden="true" />
              <span>Log out</span>
            </CommandItem>
          ) : (
            <CommandItem
              value="sign in login"
              onSelect={() => goTo("/auth")}
            >
              <LogIn className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
              <span>Sign In to StudentHub</span>
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
