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
import { 
  Clock, Plus, LayoutList, CalendarDays, Filter, ChevronDown, Check, RefreshCw
} from "lucide-react";
import { useEvents } from "@/hooks/useEvents";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CalendarView } from "@/components/events/CalendarView";
import { format } from "date-fns";
import { EventCard } from "@/components/events/EventCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const CATEGORIES = [
  { id: 'all', label: 'All Opportunities' },
  { id: 'hackathon', label: 'Hackathons' },
  { id: 'competition', label: 'Competitions' },
  { id: 'coding_contest', label: 'Coding Contests' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'seminar', label: 'Seminars' },
  { id: 'conference', label: 'Conferences' },
  { id: 'webinar', label: 'Webinars' },
  { id: 'career_event', label: 'Career Events' },
  { id: 'tech_event', label: 'Tech Events' },
  { id: 'other', label: 'Other' }
];

export default function Events() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedType = searchParams.get("type") || "all";
  const timeFilter = searchParams.get("time") || "upcoming";
  const searchQuery = searchParams.get("search") || "";
  const viewMode = (searchParams.get("view") as "list" | "calendar") || "list";
  const page = parseInt(searchParams.get("page") || "1");
  const modeFilter = searchParams.get("mode") || "all"; // all, online, in_person
  const sortOrder = searchParams.get("sort") || "upcoming"; // upcoming, newest, deadline

  const updateParam = (key: string, value: string, defaultValue: string) => {
    setSearchParams(prev => {
      if (value === defaultValue || !value) prev.delete(key);
      else prev.set(key, value);
      if (key !== 'page') prev.delete('page'); 
      return prev;
    }, { replace: true });
  };

  const setSelectedType = (v: string) => updateParam("type", v, "all");
  const setTimeFilter = (v: string) => updateParam("time", v, "upcoming");
  const setViewMode = (v: "list" | "calendar") => updateParam("view", v, "list");
  const setModeFilter = (v: string) => updateParam("mode", v, "all");
  const setSortOrder = (v: string) => updateParam("sort", v, "upcoming");

  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isSyncing, setIsSyncing] = useState(false);
  
  const handleSyncOuterSpace = async () => {
    try {
      setIsSyncing(true);
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) }
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: 'Success', description: 'Fetched live events from outer space!' });
        setTimeout(() => window.location.reload(), 1500);
      } else {
        toast({ title: 'Error', description: data.message || 'Failed to sync', variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== searchQuery) {
        updateParam("search", localSearch, "");
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [localSearch]);

  const { events, thisWeekEvents, myRegistrations, myBookmarks, pagination, toggleBookmark, loading, error, refetch } = useEvents(
    selectedType, 
    viewMode === "list" ? timeFilter : "all", 
    searchQuery,
    viewMode === "calendar" ? format(currentMonth, 'yyyy-MM') : "",
    page,
    modeFilter,
    sortOrder
  );

  const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  
  const typeColorClass = (t: string) => {
    if (['hackathon', 'coding_contest'].includes(t)) return 'bg-blue-600 text-white';
    if (['competition'].includes(t)) return 'bg-orange-600 text-white';
    if (['workshop', 'seminar', 'webinar'].includes(t)) return 'bg-purple-600 text-white';
    if (['career_event'].includes(t)) return 'bg-emerald-600 text-white';
    return 'bg-green-600 text-white';
  };

  const getSortLabel = () => {
    if (sortOrder === 'newest') return 'Recently Added';
    if (sortOrder === 'deadline') return 'Closing Soon';
    return 'Upcoming First';
  };

  const FilterPanel = () => (
    <div className="space-y-6">
      <FilterGroup
        title="Category"
        options={CATEGORIES}
        value={selectedType}
        onChange={setSelectedType}
      />
      <FilterGroup
        title="Event Mode"
        options={[
          { id: 'all', label: 'Any Mode' },
          { id: 'online', label: 'Online / Virtual' },
          { id: 'in_person', label: 'In-Person' }
        ]}
        value={modeFilter}
        onChange={setModeFilter}
      />
      <FilterGroup
        title="Timeframe"
        options={[
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'past', label: 'Past Events' }
        ]}
        value={timeFilter}
        onChange={setTimeFilter}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      
      {/* COMMAND BAR */}
      <div className="py-5 bg-background relative z-10 border-b border-border">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search */}
            <div className="w-full md:max-w-xl">
              <SearchInput
                placeholder="Search opportunities, organizers, tech..."
                value={localSearch}
                onChange={setLocalSearch}
                onClear={() => updateParam("search", "", "")}
                size="lg"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 shrink-0 overflow-x-auto no-scrollbar pb-1 md:pb-0">
              <div className="flex bg-muted p-1 rounded-lg border border-border shrink-0" role="group" aria-label="View mode">
                <button 
                  type="button"
                  aria-pressed={viewMode === 'list'}
                  className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-sm font-medium rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${viewMode === 'list' ? 'bg-surface text-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setViewMode('list')}
                >
                  <LayoutList className="h-4 w-4" aria-hidden="true" /> List
                </button>
                <button 
                  type="button"
                  aria-pressed={viewMode === 'calendar'}
                  className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-sm font-medium rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${viewMode === 'calendar' ? 'bg-surface text-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground'}`}
                  onClick={() => setViewMode('calendar')}
                >
                  <CalendarDays className="h-4 w-4" aria-hidden="true" /> Calendar
                </button>
              </div>

              {user && (
                <>
                  <div className="h-6 w-px bg-border/60 mx-1 hidden md:block" />
                  <Button 
                    variant="outline" 
                    onClick={handleSyncOuterSpace} 
                    disabled={isSyncing}
                    className="shrink-0 rounded-lg h-10 px-4 border-dashed bg-muted/50 hover:bg-muted"
                  >
                    <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} /> 
                    Outer Space Sync
                  </Button>
                  <Button onClick={() => navigate('/events/create')} className="shrink-0 rounded-lg font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm h-10 px-5">
                    <Plus className="h-4 w-4 mr-2" /> Host Event
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          
          {/* DESKTOP SIDEBAR FILTER */}
          <aside className="hidden lg:block w-[240px] shrink-0 sticky top-28 h-[calc(100vh-140px)] overflow-y-auto no-scrollbar pb-8 border-r pr-6">
            <FilterPanel />
          </aside>

          {/* MAIN CONTENT AREA */}
          <main className="flex-1 min-w-0 w-full">
            
            {/* MOBILE FILTER & SORT BAR */}
            <div className="flex items-center justify-between mb-6 lg:mb-8">
              
                  {/* Mobile Filter Drawer */}
              <div className="lg:hidden">
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="sm" className="min-h-10 font-semibold">
                      <Filter className="w-4 h-4" aria-hidden="true" /> Filters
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

              {/* Desktop Title (Only shows on LG+) */}
              <div className="hidden lg:block">
                <SectionHeader
                  title={CATEGORIES.find(c => c.id === selectedType)?.label || "Opportunities"}
                  as="h1"
                />
              </div>

              {/* SORT DROPDOWN */}
              {viewMode === 'list' && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-muted-foreground h-9 px-3">
                      Sort: <span className="text-foreground ml-1 font-medium">{getSortLabel()}</span>
                      <ChevronDown className="w-4 h-4 ml-2 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => setSortOrder('upcoming')} className="justify-between">
                      Upcoming First {sortOrder === 'upcoming' && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSortOrder('newest')} className="justify-between">
                      Recently Added {sortOrder === 'newest' && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSortOrder('deadline')} className="justify-between">
                      Closing Soon {sortOrder === 'deadline' && <Check className="w-4 h-4" />}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {/* HAPPENING THIS WEEK STRIP */}
            {(() => {
              const showThisWeek = viewMode === 'list' && thisWeekEvents.length > 0 && timeFilter === 'upcoming' && !searchQuery && selectedType === 'all';
              const filteredGridEvents = showThisWeek 
                ? events.filter(e => !thisWeekEvents.some(twe => twe.id === e.id)) 
                : events;
                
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
                        {thisWeekEvents.map(event => (
                          <div key={event.id} className="min-w-[340px] w-[340px] snap-start">
                            <EventCard 
                              event={event} 
                              registered={myRegistrations.has(event.id!)} 
                              bookmarked={myBookmarks.has(event.id!)}
                              toggleBookmark={toggleBookmark}
 
                              typeColorClass={typeColorClass}
                              onClick={() => navigate(`/events/${event.id}`)}
                              compact
                            />
                          </div>
                        ))}
                      </div>
                      <div className="h-px bg-border/40 w-full mt-6" />
                    </div>
                  )}

                  {/* MAIN GRID OR CALENDAR */}
                  {viewMode === "calendar" ? (
                     <div className="bg-card border rounded-xl overflow-hidden shadow-sm animate-in fade-in">
                       <CalendarView 
                         events={events} 
                         currentMonth={currentMonth} 
                         onMonthChange={setCurrentMonth} 
                       />
                     </div>
                  ) : loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                      {[1, 2, 3, 4, 5, 6].map(i => (
                        <SkeletonCard key={i} />
                      ))}
                    </div>
                  ) : error ? (
                    <ErrorState
                      title="Unable to load events"
                      description={error}
                      onRetry={refetch}
                    />
                  ) : filteredGridEvents.length > 0 ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 animate-in fade-in">
                        {filteredGridEvents.map(event => (
                          <EventCard 
                            key={event.id}
                            event={event} 
                            registered={myRegistrations.has(event.id!)} 
                            bookmarked={myBookmarks.has(event.id!)}
                            toggleBookmark={toggleBookmark}
   
                            typeColorClass={typeColorClass}
                            onClick={() => navigate(`/events/${event.id}`)}
                            compact={false}
                          />
                        ))}
                      </div>
                      <SimplePagination
                        currentPage={pagination.page || page}
                        totalPages={pagination.pages || 1}
                        onPageChange={(nextPage) => updateParam("page", String(nextPage), "1")}
                      />
                    </div>
                  ) : (
                    <EmptyState
                      title="No opportunities found"
                      description="We couldn't find any events matching your current filters. Try adjusting your search or removing some filters."
                      actionLabel="Clear all filters"
                      onAction={() => navigate('/events')}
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
