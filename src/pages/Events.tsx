import { useState, useEffect } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { FilterGroup } from "@/components/ui/filter-controls";
import { SectionHeader } from "@/components/ui/section-header";
import { SkeletonCard } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SimplePagination } from "@/components/ui/pagination";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  Plus,
  LayoutList,
  CalendarDays,
  Calendar,
  Filter,
  ChevronDown,
  Check,
  RefreshCw,
  Bookmark,
  Sparkles,
  UserCheck,
  FolderKanban,
} from "lucide-react";
import { useEvents } from "@/hooks/useEvents";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { CalendarView } from "@/components/events/CalendarView";
import { EventCard } from "@/components/events/EventCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const FALLBACK_CATEGORIES = [
  { id: "all", label: "All Opportunities" },
  { id: "hackathon", label: "Hackathons" },
  { id: "competition", label: "Competitions" },
  { id: "coding_contest", label: "Coding Contests" },
  { id: "workshop", label: "Workshops" },
  { id: "seminar", label: "Seminars" },
  { id: "tech_talk", label: "Tech Talks" },
  { id: "career_fair", label: "Career Fairs" },
  { id: "campus_meetup", label: "Campus Meetups" },
  { id: "club_activity", label: "Club Activities" },
  { id: "conference", label: "Conferences" },
  { id: "webinar", label: "Webinars" },
];

type EventsTab = "discover" | "registered" | "created" | "saved" | "past";

export default function Events() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = (searchParams.get("tab") as EventsTab) || "discover";
  const selectedType = searchParams.get("type") || "all";
  const timeFilter = searchParams.get("time") || "upcoming";
  const searchQuery = searchParams.get("search") || "";
  const viewMode = (searchParams.get("view") as "list" | "calendar") || "list";
  const page = parseInt(searchParams.get("page") || "1", 10);
  const modeFilter = searchParams.get("mode") || "all"; // all, online, in_person, hybrid
  const scopeFilter = searchParams.get("scope") || "all"; // all, mine, campus
  const sortOrder = searchParams.get("sort") || "upcoming";

  const updateParam = (key: string, value: string, defaultValue: string) => {
    setSearchParams(
      (prev) => {
        if (value === defaultValue || !value) prev.delete(key);
        else prev.set(key, value);
        if (key !== "page") prev.delete("page");
        return prev;
      },
      { replace: true }
    );
  };

  const setActiveTab = (v: EventsTab) => updateParam("tab", v, "discover");
  const setSelectedType = (v: string) => updateParam("type", v, "all");
  const setTimeFilter = (v: string) => updateParam("time", v, "upcoming");
  const setViewMode = (v: "list" | "calendar") => updateParam("view", v, "list");
  const setModeFilter = (v: string) => updateParam("mode", v, "all");
  const setScopeFilter = (v: string) => updateParam("scope", v, "all");
  const setSortOrder = (v: string) => updateParam("sort", v, "upcoming");

  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncOuterSpace = async () => {
    try {
      setIsSyncing(true);
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_URL}/api/events/sync`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: "Synced", description: data.message || "Synchronized external events." });
        refetch();
      } else {
        toast({ title: "Error", description: data.message || "Failed to sync", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== searchQuery) {
        updateParam("search", localSearch, "");
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [localSearch]);

  const hookResult = useEvents({
    search: searchQuery,
    eventType: selectedType,
    eventMode: modeFilter,
    isVirtual: modeFilter === "online" ? "true" : modeFilter === "in_person" ? "false" : "all",
    timeFilter: viewMode === "list" && activeTab === "discover" ? timeFilter : "all",
    sort: sortOrder,
    page,
    limit: 12,
    scope: scopeFilter === "all" ? "" : scopeFilter,
  });

  const {
    events = [],
    thisWeekEvents = [],
    categories: hookCategories,
    myEvents: hookMyEvents,
    myRegistrations = new Set<string>(),
    myRegistrationStatusMap = {},
    myBookmarks = new Set<string>(),
    pagination = { total: 0, page: 1, pages: 1 },
    toggleBookmark,
    loading,
    error,
    refetch,
  } = hookResult as any;

  const categories =
    Array.isArray(hookCategories) && hookCategories.length > 0 ? hookCategories : FALLBACK_CATEGORIES;
  const safeMyEvents = hookMyEvents || { created: [], registered: [], saved: [], past: [] };

  const typeColorClass = (t: string) => {
    if (["hackathon", "coding_contest"].includes(t)) return "bg-blue-600 text-white";
    if (["competition"].includes(t)) return "bg-orange-600 text-white";
    if (["workshop", "seminar", "webinar", "tech_talk"].includes(t)) return "bg-purple-600 text-white";
    if (["career_event", "career_fair"].includes(t)) return "bg-emerald-600 text-white";
    return "bg-green-600 text-white";
  };

  const getSortLabel = () => {
    if (sortOrder === "newest") return "Recently Added";
    if (sortOrder === "deadline") return "Closing Soon";
    return "Upcoming First";
  };

  const tabItems: Array<{ id: EventsTab; label: string; count?: number; icon: any; authOnly?: boolean }> = [
    { id: "discover", label: "Discover", icon: Sparkles },
    { id: "registered", label: "Registered", count: safeMyEvents.registered.length, icon: UserCheck, authOnly: true },
    { id: "created", label: "Created by Me", count: safeMyEvents.created.length, icon: FolderKanban, authOnly: true },
    { id: "saved", label: "Saved", count: safeMyEvents.saved.length, icon: Bookmark, authOnly: true },
    { id: "past", label: "Past Attended", count: safeMyEvents.past.length, icon: Clock, authOnly: true },
  ];

  const displayedList =
    activeTab === "discover"
      ? events
      : activeTab === "registered"
      ? safeMyEvents.registered
      : activeTab === "created"
      ? safeMyEvents.created
      : activeTab === "saved"
      ? safeMyEvents.saved
      : safeMyEvents.past;

  const FilterPanel = () => (
    <div className="space-y-6">
      <FilterGroup title="Category" options={categories} value={selectedType} onChange={setSelectedType} />
      <FilterGroup
        title="Event Mode"
        options={[
          { id: "all", label: "Any Mode" },
          { id: "online", label: "Online / Virtual" },
          { id: "in_person", label: "In-Person" },
          { id: "hybrid", label: "Hybrid" },
        ]}
        value={modeFilter}
        onChange={setModeFilter}
      />
      <FilterGroup
        title="Timeframe"
        options={[
          { id: "upcoming", label: "Upcoming" },
          { id: "all", label: "All Dates" },
          { id: "past", label: "Past Events" },
        ]}
        value={timeFilter}
        onChange={setTimeFilter}
      />
      {user && (
        <FilterGroup
          title="Relevance"
          options={[
            { id: "all", label: "All Campus" },
            { id: "mine", label: "My Communities & Groups" },
          ]}
          value={scopeFilter}
          onChange={setScopeFilter}
        />
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* COMMAND BAR */}
      <div className="py-5 bg-background relative z-10 border-b border-border">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="w-full md:max-w-xl">
              <SearchInput
                placeholder="Search hackathons, workshops, organizers, topics..."
                value={localSearch}
                onChange={setLocalSearch}
                onClear={() => updateParam("search", "", "")}
                size="lg"
              />
            </div>

            <div className="flex items-center gap-2.5 shrink-0 overflow-x-auto no-scrollbar pb-1 md:pb-0">
              <div className="flex bg-muted p-1 rounded-lg border border-border shrink-0" role="group" aria-label="View mode">
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-sm font-medium rounded-md transition-all ${
                    viewMode === "list"
                      ? "bg-background text-foreground shadow-xs border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => setViewMode("list")}
                >
                  <LayoutList className="h-4 w-4" aria-hidden="true" /> List
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "calendar"}
                  className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-sm font-medium rounded-md transition-all ${
                    viewMode === "calendar"
                      ? "bg-background text-foreground shadow-xs border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => setViewMode("calendar")}
                >
                  <CalendarDays className="h-4 w-4" aria-hidden="true" /> Calendar
                </button>
              </div>

              {user && (
                <>
                  <Button variant="outline" asChild className="shrink-0 rounded-lg h-10 px-3.5">
                    <Link to="/calendar">
                      <Calendar className="h-4 w-4 mr-1.5" /> My Schedule
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleSyncOuterSpace}
                    disabled={isSyncing}
                    className="shrink-0 rounded-lg h-10 px-3.5 border-dashed bg-muted/50 hover:bg-muted"
                  >
                    <RefreshCw className={`h-4 w-4 mr-1.5 ${isSyncing ? "animate-spin" : ""}`} />
                    Sync
                  </Button>
                  <Button
                    onClick={() => navigate("/events/create")}
                    className="shrink-0 rounded-lg font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm h-10 px-4"
                  >
                    <Plus className="h-4 w-4 mr-1.5" /> Host Event
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Hub Tabs (Discover / My Events) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
            {tabItems
              .filter((t) => !t.authOnly || Boolean(user))
              .map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors shrink-0 border ${
                      active
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-card text-muted-foreground hover:text-foreground border-border/60"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                    {typeof tab.count === "number" && (
                      <Badge
                        variant={active ? "secondary" : "outline"}
                        className="text-[10px] px-1.5 py-0 h-4 ml-0.5"
                      >
                        {tab.count}
                      </Badge>
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* DESKTOP SIDEBAR FILTER */}
          {activeTab === "discover" && (
            <aside className="hidden lg:block w-[240px] shrink-0 sticky top-28 h-[calc(100vh-140px)] overflow-y-auto no-scrollbar pb-8 border-r pr-6">
              <FilterPanel />
            </aside>
          )}

          {/* MAIN CONTENT AREA */}
          <main className="flex-1 min-w-0 w-full">
            <div className="flex items-center justify-between mb-6 lg:mb-8">
              {activeTab === "discover" && (
                <div className="lg:hidden">
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button variant="outline" size="sm" className="min-h-10 font-semibold">
                        <Filter className="w-4 h-4 mr-1.5" aria-hidden="true" /> Filters
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="left" className="w-[300px] overflow-y-auto">
                      <SheetHeader className="mb-6">
                        <SheetTitle>Filters</SheetTitle>
                      </SheetHeader>
                      <FilterPanel />
                    </SheetContent>
                  </Sheet>
                </div>
              )}

              <div className={activeTab === "discover" ? "hidden lg:block" : "block"}>
                <SectionHeader
                  title={
                    activeTab === "discover"
                      ? categories.find((c: any) => c.id === selectedType)?.label || "Opportunities"
                      : tabItems.find((t) => t.id === activeTab)?.label || "My Events"
                  }
                  as="h1"
                />
              </div>

              {viewMode === "list" && activeTab === "discover" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-muted-foreground h-9 px-3">
                      Sort: <span className="text-foreground ml-1 font-medium">{getSortLabel()}</span>
                      <ChevronDown className="w-4 h-4 ml-2 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => setSortOrder("upcoming")} className="justify-between">
                      Upcoming First {sortOrder === "upcoming" && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSortOrder("newest")} className="justify-between">
                      Recently Added {sortOrder === "newest" && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSortOrder("deadline")} className="justify-between">
                      Closing Soon {sortOrder === "deadline" && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {(() => {
              const showThisWeek =
                activeTab === "discover" &&
                viewMode === "list" &&
                thisWeekEvents.length > 0 &&
                timeFilter === "upcoming" &&
                !searchQuery &&
                selectedType === "all";
              const filteredGridEvents = showThisWeek
                ? displayedList.filter((e: any) => !thisWeekEvents.some((twe: any) => (twe.id || twe._id) === (e.id || e._id)))
                : displayedList;

              return (
                <>
                  {showThisWeek && (
                    <div className="mb-12">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold flex items-center gap-2">
                          <Clock className="h-5 w-5 text-primary" />
                          Happening This Week
                        </h3>
                      </div>
                      <div className="flex overflow-x-auto gap-6 pb-4 snap-x pt-1 no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
                        {thisWeekEvents.map((event: any) => {
                          const eid = String(event.id || event._id);
                          return (
                            <div key={eid} className="min-w-[320px] sm:min-w-[340px] w-[340px] snap-start">
                              <EventCard
                                event={event}
                                registered={myRegistrations.has(eid)}
                                registrationStatus={myRegistrationStatusMap[eid]}
                                bookmarked={myBookmarks.has(eid)}
                                toggleBookmark={toggleBookmark}
                                typeColorClass={typeColorClass}
                                onClick={() => navigate(`/events/${eid}`)}
                                compact
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="h-px bg-border/40 w-full mt-6" />
                    </div>
                  )}

                  {viewMode === "calendar" ? (
                    <div className="bg-card border rounded-xl overflow-hidden shadow-sm animate-in fade-in">
                      <CalendarView
                        events={displayedList}
                        currentMonth={currentMonth}
                        onMonthChange={setCurrentMonth}
                      />
                    </div>
                  ) : loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                      {[1, 2, 3, 4, 5, 6].map((i) => (
                        <SkeletonCard key={i} />
                      ))}
                    </div>
                  ) : error ? (
                    <ErrorState title="Unable to load events" description={error} onRetry={refetch} />
                  ) : filteredGridEvents.length > 0 ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 animate-in fade-in">
                        {filteredGridEvents.map((event: any) => {
                          const eid = String(event.id || event._id);
                          return (
                            <EventCard
                              key={eid}
                              event={event}
                              registered={myRegistrations.has(eid)}
                              registrationStatus={event.registrationStatus || myRegistrationStatusMap[eid]}
                              bookmarked={myBookmarks.has(eid)}
                              toggleBookmark={toggleBookmark}
                              typeColorClass={typeColorClass}
                              onClick={() => navigate(`/events/${eid}`)}
                              compact={false}
                            />
                          );
                        })}
                      </div>
                      {activeTab === "discover" && (
                        <SimplePagination
                          currentPage={pagination.page || page}
                          totalPages={pagination.pages || 1}
                          onPageChange={(nextPage) => updateParam("page", String(nextPage), "1")}
                        />
                      )}
                    </div>
                  ) : (
                    <EmptyState
                      title={
                        activeTab === "created"
                          ? "You haven't hosted an event yet"
                          : activeTab === "registered"
                          ? "No upcoming registered events"
                          : activeTab === "saved"
                          ? "No saved events"
                          : "No opportunities found"
                      }
                      description={
                        activeTab === "discover"
                          ? "We couldn't find any events matching your current filters. Try adjusting your search or removing some filters."
                          : "Explore campus events and RSVP or host your own activity."
                      }
                      actionLabel={activeTab === "created" ? "Host an Event" : "Clear all filters"}
                      onAction={() => navigate(activeTab === "created" ? "/events/create" : "/events")}
                    />
                  )}
                </>
              );
            })()}
          </main>
        </div>
      </div>
    </div>
  );
}
