import React, { useMemo, useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  BellRing,
  Search,
  CheckCircle2,
  Trash2,
  Edit3,
  Video,
  Sparkles,
  Filter,
} from "lucide-react";
import { Header } from "@/components/layout/Header";
import { useAppShell } from "@/components/layout/AppShell";
import { formatRegionalDateTime } from "@/lib/dateFormat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useUnifiedCalendar,
  usePersonalReminders,
  exportCalendarIcs,
  fetchGoogleCalendarStatus,
  type CalendarSourceType,
  type ReminderCategory,
  type ReminderRecurrence,
  type PersonalReminderItem,
} from "@/hooks/useCalendarAndReminders";
import {
  UnifiedCalendarBoard,
  SOURCE_META,
  type CalendarBoardView,
} from "@/components/events/UnifiedCalendarBoard";

const SOURCE_FILTER_ORDER: CalendarSourceType[] = [
  "event",
  "community",
  "classroom",
  "study_room",
  "study_group",
  "team",
  "reminder",
];

const REMINDER_CATEGORY_LABELS: Record<ReminderCategory, string> = {
  assignment: "Assignment",
  exam: "Exam / Quiz",
  deadline: "Deadline",
  interview: "Interview",
  study_session: "Study Session",
  event_prep: "Event Prep",
  personal: "Personal",
};

export default function CalendarPage() {
  const navigate = useNavigate();
  const { openAssistant } = useAppShell();

  const [view, setView] = useState<CalendarBoardView>("month");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [scope, setScope] = useState<"all" | "mine" | "group">("all");
  const [selectedSources, setSelectedSources] = useState<CalendarSourceType[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [reminderFilter, setReminderFilter] = useState<"pending" | "completed" | "all">("pending");
  const [googleStatus, setGoogleStatus] = useState<{ connected: boolean; configured: boolean }>({
    connected: false,
    configured: false,
  });

  // Reminder create/edit modal state
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<PersonalReminderItem | null>(null);
  const [remTitle, setRemTitle] = useState("");
  const [remDesc, setRemDesc] = useState("");
  const [remCategory, setRemCategory] = useState<ReminderCategory>("study_session");
  const [remDueDate, setRemDueDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [remDueTime, setRemDueTime] = useState("18:00");
  const [remLeadMins, setRemLeadMins] = useState("60");
  const [remRecurrence, setRemRecurrence] = useState<ReminderRecurrence>("none");
  const [savingReminder, setSavingReminder] = useState(false);

  const { rangeStart, rangeEnd } = useMemo(() => {
    if (view === "month") {
      return {
        rangeStart: startOfWeek(startOfMonth(anchorDate)),
        rangeEnd: endOfWeek(endOfMonth(anchorDate)),
      };
    }
    if (view === "week") {
      return {
        rangeStart: startOfWeek(anchorDate),
        rangeEnd: endOfWeek(anchorDate),
      };
    }
    if (view === "day") {
      const s = new Date(anchorDate);
      s.setHours(0, 0, 0, 0);
      const e = new Date(anchorDate);
      e.setHours(23, 59, 59, 999);
      return { rangeStart: s, rangeEnd: e };
    }
    // agenda: show 30 days forward from anchorDate
    const s = new Date(anchorDate);
    s.setHours(0, 0, 0, 0);
    const e = addDays(s, 30);
    e.setHours(23, 59, 59, 999);
    return { rangeStart: s, rangeEnd: e };
  }, [view, anchorDate]);

  const {
    entries,
    counts,
    loading: calLoading,
    refetch: refetchCalendar,
  } = useUnifiedCalendar({
    start: rangeStart,
    end: rangeEnd,
    sources: selectedSources.length > 0 ? selectedSources : undefined,
    scope,
    q: searchQuery,
  });

  const {
    reminders,
    loading: remLoading,
    createReminder,
    updateReminder,
    deleteReminder,
  } = usePersonalReminders(reminderFilter);

  useEffect(() => {
    fetchGoogleCalendarStatus().then(setGoogleStatus).catch(() => {});
  }, []);

  const handleNavigateRange = (direction: -1 | 0 | 1) => {
    if (direction === 0) {
      const today = new Date();
      setAnchorDate(today);
      setSelectedDate(today);
      return;
    }
    if (view === "month") {
      setAnchorDate((d) => (direction > 0 ? addMonths(d, 1) : subMonths(d, 1)));
    } else if (view === "week") {
      setAnchorDate((d) => (direction > 0 ? addWeeks(d, 1) : subWeeks(d, 1)));
    } else {
      setAnchorDate((d) => (direction > 0 ? addDays(d, 1) : subDays(d, 1)));
    }
  };

  const toggleSource = (src: CalendarSourceType) => {
    setSelectedSources((prev) =>
      prev.includes(src) ? prev.filter((item) => item !== src) : [...prev, src]
    );
  };

  const openCreateReminder = (prefillDate?: Date) => {
    setEditingReminder(null);
    setRemTitle("");
    setRemDesc("");
    setRemCategory("study_session");
    setRemDueDate(format(prefillDate || selectedDate, "yyyy-MM-dd"));
    setRemDueTime("18:00");
    setRemLeadMins("60");
    setRemRecurrence("none");
    setReminderModalOpen(true);
  };

  const openEditReminder = (rem: PersonalReminderItem) => {
    setEditingReminder(rem);
    setRemTitle(rem.title);
    setRemDesc(rem.description || "");
    setRemCategory(rem.category);
    const dt = new Date(rem.dueAt);
    setRemDueDate(Number.isNaN(dt.getTime()) ? format(new Date(), "yyyy-MM-dd") : format(dt, "yyyy-MM-dd"));
    setRemDueTime(Number.isNaN(dt.getTime()) ? "18:00" : format(dt, "HH:mm"));
    setRemLeadMins(String(rem.reminderMinutesBefore ?? 60));
    setRemRecurrence(rem.recurrence || "none");
    setReminderModalOpen(true);
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    setSavingReminder(true);
    try {
      const dueIso = new Date(`${remDueDate}T${remDueTime}:00`).toISOString();
      const payload = {
        title: remTitle.trim(),
        description: remDesc.trim(),
        category: remCategory,
        dueAt: dueIso,
        reminderMinutesBefore: Number(remLeadMins) || 0,
        recurrence: remRecurrence,
      };
      const res = editingReminder
        ? await updateReminder(editingReminder._id, payload)
        : await createReminder(payload);
      if (res) {
        setReminderModalOpen(false);
        await refetchCalendar();
      }
    } finally {
      setSavingReminder(false);
    }
  };

  const handleToggleReminder = async (id: string, nextCompleted: boolean) => {
    const res = await updateReminder(id, { isCompleted: nextCompleted });
    if (res) {
      await refetchCalendar();
    }
  };

  const handleDeleteReminder = async (id: string) => {
    const ok = await deleteReminder(id);
    if (ok) {
      await refetchCalendar();
    }
  };

  const rangeLabel =
    view === "month"
      ? format(anchorDate, "MMMM yyyy")
      : view === "week"
      ? `${format(startOfWeek(anchorDate), "MMM d")} – ${format(endOfWeek(anchorDate), "MMM d, yyyy")}`
      : view === "day"
      ? format(anchorDate, "EEEE, MMM d, yyyy")
      : `Next 30 Days from ${format(anchorDate, "MMM d")}`;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Hero & Quick Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card border rounded-2xl p-5 sm:p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              <CalendarIcon className="w-3.5 h-3.5" /> Unified StudentHub Schedule
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Campus Calendar & Reminders</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Events, virtual classrooms, study rooms, group sessions, team meetings, and private reminders in one schedule.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openAssistant({ contextModule: "events", contextLabel: "Calendar & Events" })}
            >
              <Sparkles className="w-4 h-4 mr-1.5 text-primary" /> AI Schedule Check
            </Button>
            <Button variant="outline" size="sm" onClick={() => openCreateReminder(selectedDate)}>
              <BellRing className="w-4 h-4 mr-1.5" /> Add Reminder
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/classrooms">
                <Video className="w-4 h-4 mr-1.5" /> Classrooms
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportCalendarIcs(rangeStart, rangeEnd)}>
              <Download className="w-4 h-4 mr-1.5" /> Export .ics
            </Button>
            <Button size="sm" onClick={() => navigate("/events/create")}>
              <Plus className="w-4 h-4 mr-1.5" /> Create Event
            </Button>
          </div>
        </div>

        {/* Filter & View Controls */}
        <Card className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => handleNavigateRange(-1)} aria-label="Previous range">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleNavigateRange(0)}>
                Today
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleNavigateRange(1)} aria-label="Next range">
                <ChevronRight className="w-4 h-4" />
              </Button>
              <span className="text-base sm:text-lg font-bold ml-1">{rangeLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["month", "week", "day", "agenda"] as CalendarBoardView[]).map((mode) => (
                <Button
                  key={mode}
                  size="sm"
                  variant={view === mode ? "default" : "outline"}
                  className="capitalize h-8"
                  onClick={() => setView(mode)}
                >
                  {mode}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t">
            {/* Source Filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground mr-1 inline-flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Sources:
              </span>
              <button
                type="button"
                onClick={() => setSelectedSources([])}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  selectedSources.length === 0
                    ? "bg-primary text-primary-foreground border-primary font-medium"
                    : "bg-background hover:bg-muted text-muted-foreground"
                }`}
              >
                All ({Object.values(counts).reduce((a, b) => a + b, 0)})
              </button>
              {SOURCE_FILTER_ORDER.map((src) => {
                const active = selectedSources.includes(src);
                const meta = SOURCE_META[src];
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => toggleSource(src)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors inline-flex items-center gap-1.5 ${
                      active
                        ? `${meta.badgeClass} font-semibold ring-1 ring-current`
                        : "bg-background hover:bg-muted text-muted-foreground"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.label}
                    {typeof counts[src] === "number" ? ` (${counts[src]})` : ""}
                  </button>
                );
              })}
            </div>

            {/* Scope + Search */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={scope} onValueChange={(v) => setScope(v as "all" | "mine" | "group")}>
                <SelectTrigger className="w-[175px] h-8 text-xs">
                  <SelectValue placeholder="Schedule scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Visible Schedule</SelectItem>
                  <SelectItem value="mine">Only My Schedule</SelectItem>
                  <SelectItem value="group">Groups &amp; Communities</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter schedule..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
          <UnifiedCalendarBoard
            view={view}
            anchorDate={anchorDate}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            entries={entries}
            loading={calLoading}
            onQuickAddReminder={openCreateReminder}
            onQuickCreateEvent={() => navigate("/events/create")}
            onToggleReminder={handleToggleReminder}
          />

          {/* Right Panel: Personal Reminders + Sync */}
          <div className="space-y-5">
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-rose-500" />
                      Personal Reminders
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Private deadlines, study goals &amp; alerts (only visible to you)
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => openCreateReminder()}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> New
                  </Button>
                </div>
                <div className="flex gap-1.5 pt-2">
                  {(["pending", "completed", "all"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setReminderFilter(tab)}
                      className={`text-xs px-2.5 py-1 rounded-md capitalize transition-colors ${
                        reminderFilter === tab
                          ? "bg-primary text-primary-foreground font-medium"
                          : "bg-muted/60 text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {remLoading ? (
                  <div className="space-y-2">
                    <div className="h-14 rounded-lg bg-muted/50 animate-pulse" />
                    <div className="h-14 rounded-lg bg-muted/50 animate-pulse" />
                  </div>
                ) : reminders.length === 0 ? (
                  <div className="text-center py-6 border rounded-xl border-dashed">
                    <p className="text-xs text-muted-foreground mb-2">
                      No {reminderFilter === "all" ? "" : reminderFilter} personal reminders.
                    </p>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openCreateReminder()}>
                      Add Your First Reminder
                    </Button>
                  </div>
                ) : (
                  reminders.map((rem) => (
                    <div
                      key={rem._id}
                      className={`p-3 rounded-xl border bg-card/80 space-y-1.5 ${
                        rem.isCompleted ? "opacity-65" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleReminder(rem._id, !rem.isCompleted)}
                            className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                              rem.isCompleted
                                ? "bg-primary border-primary text-primary-foreground"
                                : "border-muted-foreground/40 hover:border-primary"
                            }`}
                            aria-label={rem.isCompleted ? "Reopen reminder" : "Complete reminder"}
                          >
                            {rem.isCompleted && <CheckCircle2 className="w-3 h-3" />}
                          </button>
                          <div className="min-w-0">
                            <p className={`text-sm font-medium leading-snug ${rem.isCompleted ? "line-through" : ""}`}>
                              {rem.title}
                            </p>
                            {rem.description && (
                              <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{rem.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => openEditReminder(rem)}
                            aria-label="Edit reminder"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteReminder(rem._id)}
                            aria-label="Delete reminder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] py-0">
                          {REMINDER_CATEGORY_LABELS[rem.category] || rem.category}
                        </Badge>
                        <span>{formatRegionalDateTime(rem.dueAt)}</span>
                        {rem.recurrence !== "none" && (
                          <span className="capitalize text-primary">• {rem.recurrence}</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="bg-muted/20 border-dashed">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  Calendar Sync &amp; Portability
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground">
                <p>
                  Download an RFC 5545 <span className="font-mono">.ics</span> feed of your registered events and
                  upcoming sessions to import into Apple Calendar, Outlook, or Google Calendar.
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span>Google Calendar:</span>
                  <Badge variant={googleStatus.connected ? "default" : "secondary"}>
                    {googleStatus.connected
                      ? "Connected"
                      : googleStatus.configured
                      ? "Available"
                      : "Local .ics Export Ready"}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full h-8 text-xs"
                  onClick={() => exportCalendarIcs(rangeStart, rangeEnd)}
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download .ics Feed
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Create / Edit Personal Reminder Modal */}
      <Dialog open={reminderModalOpen} onOpenChange={setReminderModalOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{editingReminder ? "Edit Personal Reminder" : "New Personal Reminder"}</DialogTitle>
            <DialogDescription>
              Private reminders appear only on your schedule and trigger an alert before the due time.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveReminder} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rem-title">Title</Label>
              <Input
                id="rem-title"
                required
                maxLength={160}
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="e.g. Submit Operating Systems Lab 4"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rem-date">Due Date</Label>
                <Input
                  id="rem-date"
                  type="date"
                  required
                  value={remDueDate}
                  onChange={(e) => setRemDueDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rem-time">Due Time</Label>
                <Input
                  id="rem-time"
                  type="time"
                  required
                  value={remDueTime}
                  onChange={(e) => setRemDueTime(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={remCategory} onValueChange={(v) => setRemCategory(v as ReminderCategory)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(REMINDER_CATEGORY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Remind Me</Label>
                <Select value={remLeadMins} onValueChange={setRemLeadMins}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">At due time</SelectItem>
                    <SelectItem value="15">15 min before</SelectItem>
                    <SelectItem value="60">1 hour before</SelectItem>
                    <SelectItem value="1440">1 day before</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Recurrence</Label>
              <Select value={remRecurrence} onValueChange={(v) => setRemRecurrence(v as ReminderRecurrence)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">One-time</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rem-desc">Notes (Optional)</Label>
              <Textarea
                id="rem-desc"
                rows={3}
                maxLength={1000}
                value={remDesc}
                onChange={(e) => setRemDesc(e.target.value)}
                placeholder="Preparation checklist, links, or notes..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReminderModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingReminder || !remTitle.trim()}>
                {savingReminder ? "Saving..." : editingReminder ? "Update Reminder" : "Add Reminder"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
