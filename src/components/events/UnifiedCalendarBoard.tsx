import React from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
  addDays,
} from "date-fns";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Video,
  Users,
  CheckCircle2,
  Plus,
  ExternalLink,
  BellRing,
  Sparkles,
} from "lucide-react";
import type { CalendarSourceType, UnifiedCalendarEntry } from "@/hooks/useCalendarAndReminders";
import { formatRegionalTime } from "@/lib/dateFormat";
import { safeHref } from "@/lib/safeUrl";

export type CalendarBoardView = "month" | "week" | "day" | "agenda";

export const SOURCE_META: Record<
  CalendarSourceType,
  { label: string; badgeClass: string; dotClass: string; borderClass: string }
> = {
  event: {
    label: "Campus Event",
    badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    dotClass: "bg-blue-500",
    borderClass: "border-l-blue-500",
  },
  community: {
    label: "Community",
    badgeClass: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
    dotClass: "bg-purple-500",
    borderClass: "border-l-purple-500",
  },
  classroom: {
    label: "Classroom",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    dotClass: "bg-emerald-500",
    borderClass: "border-l-emerald-500",
  },
  study_room: {
    label: "Study Room",
    badgeClass: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20",
    dotClass: "bg-cyan-500",
    borderClass: "border-l-cyan-500",
  },
  study_group: {
    label: "Study Group",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    dotClass: "bg-amber-500",
    borderClass: "border-l-amber-500",
  },
  team: {
    label: "Team Meeting",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    dotClass: "bg-indigo-500",
    borderClass: "border-l-indigo-500",
  },
  reminder: {
    label: "Reminder",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    dotClass: "bg-rose-500",
    borderClass: "border-l-rose-500",
  },
};

interface UnifiedCalendarBoardProps {
  view: CalendarBoardView;
  anchorDate: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  entries: UnifiedCalendarEntry[];
  loading?: boolean;
  onQuickAddReminder?: (date: Date) => void;
  onQuickCreateEvent?: (date: Date) => void;
  onToggleReminder?: (reminderId: string, nextCompleted: boolean) => void;
}

function groupEntriesByDay(entries: UnifiedCalendarEntry[]): Map<string, UnifiedCalendarEntry[]> {
  const map = new Map<string, UnifiedCalendarEntry[]>();
  for (const entry of entries) {
    const dt = new Date(entry.startAt);
    if (Number.isNaN(dt.getTime())) continue;
    const key = format(dt, "yyyy-MM-dd");
    const bucket = map.get(key) || [];
    bucket.push(entry);
    map.set(key, bucket);
  }
  return map;
}

function EntryDetailRow({
  entry,
  onToggleReminder,
}: {
  entry: UnifiedCalendarEntry;
  onToggleReminder?: (reminderId: string, nextCompleted: boolean) => void;
}) {
  const meta = SOURCE_META[entry.sourceType] || SOURCE_META.event;
  const startDt = new Date(entry.startAt);
  const timeStr = Number.isNaN(startDt.getTime()) ? "" : formatRegionalTime(startDt);
  const isCancelled = entry.status === "cancelled";
  const targetHref = entry.href ? safeHref(entry.href, { allowRelative: true }) : null;

  return (
    <div
      className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border bg-card hover:bg-muted/30 transition-colors border-l-4 ${meta.borderClass} ${
        entry.isCompleted ? "opacity-65" : ""
      }`}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={`text-[11px] font-medium ${meta.badgeClass}`}>
            {meta.label}
          </Badge>
          {entry.parentLabel && (
            <span className="text-xs text-muted-foreground truncate max-w-[180px]">
              • {entry.parentLabel}
            </span>
          )}
          {isCancelled && (
            <Badge variant="destructive" className="text-[10px]">
              Cancelled
            </Badge>
          )}
          {entry.registrationStatus && !isCancelled && entry.sourceType !== "reminder" && (
            <Badge variant="secondary" className="text-[10px] capitalize">
              {entry.registrationStatus}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {entry.sourceType === "reminder" && onToggleReminder && (
            <button
              type="button"
              onClick={() => onToggleReminder(entry.sourceId, !entry.isCompleted)}
              className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                entry.isCompleted
                  ? "bg-primary border-primary text-primary-foreground"
                  : "border-muted-foreground/40 hover:border-primary"
              }`}
              aria-label={entry.isCompleted ? "Reopen reminder" : "Complete reminder"}
            >
              {entry.isCompleted && <CheckCircle2 className="w-3 h-3" />}
            </button>
          )}
          <p
            className={`font-semibold text-sm text-foreground truncate ${
              entry.isCompleted || isCancelled ? "line-through" : ""
            }`}
          >
            {entry.title}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {timeStr && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {timeStr}
            </span>
          )}
          {entry.location && (
            <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
              {entry.eventMode === "online" ? (
                <Video className="w-3.5 h-3.5 text-primary" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              {entry.location}
            </span>
          )}
        </div>
      </div>

      {targetHref && targetHref !== "#" && (
        <Button asChild size="sm" variant="outline" className="shrink-0 h-8 text-xs">
          <Link to={targetHref}>
            Open <ExternalLink className="w-3 h-3 ml-1.5" />
          </Link>
        </Button>
      )}
    </div>
  );
}

export const UnifiedCalendarBoard: React.FC<UnifiedCalendarBoardProps> = ({
  view,
  anchorDate,
  selectedDate,
  onSelectDate,
  entries,
  loading,
  onQuickAddReminder,
  onQuickCreateEvent,
  onToggleReminder,
}) => {
  const dayBuckets = React.useMemo(() => groupEntriesByDay(entries), [entries]);

  if (loading) {
    return (
      <Card className="p-6 space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
        ))}
      </Card>
    );
  }

  // AGENDA VIEW
  if (view === "agenda") {
    const sortedKeys = Array.from(dayBuckets.keys()).sort();
    if (sortedKeys.length === 0) {
      return (
        <Card className="p-10 text-center border-dashed">
          <CalendarIcon className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
          <h3 className="font-semibold text-base mb-1">No scheduled items in this range</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Try switching filters, or create a personal reminder or campus event.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {onQuickAddReminder && (
              <Button size="sm" variant="outline" onClick={() => onQuickAddReminder(selectedDate)}>
                <BellRing className="w-3.5 h-3.5 mr-1.5" /> Add Reminder
              </Button>
            )}
            {onQuickCreateEvent && (
              <Button size="sm" onClick={() => onQuickCreateEvent(selectedDate)}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Create Event
              </Button>
            )}
          </div>
        </Card>
      );
    }

    return (
      <div className="space-y-6">
        {sortedKeys.map((key) => {
          const dayDate = new Date(`${key}T00:00:00`);
          const dayItems = dayBuckets.get(key) || [];
          return (
            <div key={key} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {format(dayDate, "EEEE, MMM d")}
                  </span>
                  {isToday(dayDate) && (
                    <Badge className="text-[10px] px-2 py-0">Today</Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {dayItems.length} {dayItems.length === 1 ? "item" : "items"}
                </span>
              </div>
              <div className="space-y-2">
                {dayItems.map((entry) => (
                  <EntryDetailRow
                    key={entry.id}
                    entry={entry}
                    onToggleReminder={onToggleReminder}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // DAY VIEW
  if (view === "day") {
    const dayKey = format(anchorDate, "yyyy-MM-dd");
    const dayItems = dayBuckets.get(dayKey) || [];
    return (
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
          <div>
            <h3 className="font-bold text-lg">{format(anchorDate, "EEEE, MMMM d, yyyy")}</h3>
            <p className="text-xs text-muted-foreground">
              {dayItems.length} scheduled {dayItems.length === 1 ? "activity" : "activities"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onQuickAddReminder && (
              <Button size="sm" variant="outline" onClick={() => onQuickAddReminder(anchorDate)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Reminder
              </Button>
            )}
            {onQuickCreateEvent && (
              <Button size="sm" onClick={() => onQuickCreateEvent(anchorDate)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Event
              </Button>
            )}
          </div>
        </div>
        {dayItems.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Clear schedule on {format(anchorDate, "MMM d")}. Add a study reminder or browse campus events.
          </div>
        ) : (
          <div className="space-y-2.5">
            {dayItems.map((entry) => (
              <EntryDetailRow
                key={entry.id}
                entry={entry}
                onToggleReminder={onToggleReminder}
              />
            ))}
          </div>
        )}
      </Card>
    );
  }

  // WEEK VIEW (responsive cards on mobile, 7-column schedule on desktop)
  if (view === "week") {
    const weekStart = startOfWeek(anchorDate);
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const dayItems = dayBuckets.get(key) || [];
            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            return (
              <Card
                key={key}
                onClick={() => onSelectDate(day)}
                className={`p-3 flex flex-col min-h-[150px] md:min-h-[280px] cursor-pointer transition-colors ${
                  selected ? "ring-2 ring-primary border-primary" : "hover:bg-muted/20"
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b">
                  <div>
                    <p className="text-[11px] uppercase font-semibold text-muted-foreground">
                      {format(day, "EEE")}
                    </p>
                    <p
                      className={`text-sm font-bold ${
                        today ? "text-primary" : "text-foreground"
                      }`}
                    >
                      {format(day, "MMM d")}
                    </p>
                  </div>
                  {dayItems.length > 0 && (
                    <Badge variant="secondary" className="text-[10px]">
                      {dayItems.length}
                    </Badge>
                  )}
                </div>
                <div className="space-y-1.5 flex-1">
                  {dayItems.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground/60 italic pt-2">
                      No items
                    </p>
                  ) : (
                    dayItems.slice(0, 5).map((entry) => {
                      const meta = SOURCE_META[entry.sourceType] || SOURCE_META.event;
                      const targetHref = entry.href ? safeHref(entry.href, { allowRelative: true }) : null;
                      const pill = (
                        <div
                          className={`text-[11px] px-2 py-1.5 rounded-md border ${meta.badgeClass} truncate`}
                          title={`${entry.title} (${formatRegionalTime(entry.startAt)})`}
                        >
                          <div className="font-semibold truncate">{entry.title}</div>
                          <div className="text-[10px] opacity-80">
                            {formatRegionalTime(entry.startAt)}
                          </div>
                        </div>
                      );
                      return targetHref && targetHref !== "#" ? (
                        <Link
                          key={entry.id}
                          to={targetHref}
                          onClick={(e) => e.stopPropagation()}
                          className="block"
                        >
                          {pill}
                        </Link>
                      ) : (
                        <div key={entry.id}>{pill}</div>
                      );
                    })
                  )}
                  {dayItems.length > 5 && (
                    <p className="text-[11px] text-muted-foreground font-medium pl-1">
                      +{dayItems.length - 5} more
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  // MONTH VIEW (7-column calendar on md+, compact agenda on mobile so columns never squish)
  const monthStart = startOfMonth(anchorDate);
  const monthEnd = endOfMonth(anchorDate);
  const calStart = startOfWeek(monthStart);
  const calEnd = endOfWeek(monthEnd);
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });
  const selectedKey = format(selectedDate, "yyyy-MM-dd");
  const selectedItems = dayBuckets.get(selectedKey) || [];

  return (
    <div className="space-y-4">
      <Card className="hidden md:block overflow-hidden border bg-card">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-semibold text-muted-foreground py-2.5">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y">
          {calDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const dayItems = dayBuckets.get(key) || [];
            const inMonth = isSameMonth(day, anchorDate);
            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            return (
              <div
                key={key}
                onClick={() => onSelectDate(day)}
                className={`min-h-[115px] p-2 cursor-pointer transition-colors flex flex-col ${
                  !inMonth ? "bg-muted/20 text-muted-foreground/50" : "bg-card"
                } ${selected ? "bg-primary/5 ring-1 ring-inset ring-primary/50" : "hover:bg-muted/20"}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`text-xs font-semibold h-6 w-6 rounded-full flex items-center justify-center ${
                      today ? "bg-primary text-primary-foreground" : ""
                    }`}
                  >
                    {format(day, "d")}
                  </span>
                  {dayItems.length > 0 && (
                    <span className="text-[10px] text-muted-foreground font-medium">
                      {dayItems.length}
                    </span>
                  )}
                </div>
                <div className="space-y-1 flex-1 overflow-hidden">
                  {dayItems.slice(0, 3).map((entry) => {
                    const meta = SOURCE_META[entry.sourceType] || SOURCE_META.event;
                    return (
                      <div
                        key={entry.id}
                        className={`text-[11px] px-1.5 py-0.5 rounded border truncate flex items-center gap-1 ${meta.badgeClass}`}
                        title={entry.title}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                        <span className="truncate">{entry.title}</span>
                      </div>
                    );
                  })}
                  {dayItems.length > 3 && (
                    <div className="text-[10px] text-muted-foreground pl-1 font-medium">
                      +{dayItems.length - 3} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Mobile Month Strip + Selected Day Schedule */}
      <Card className="md:hidden p-3">
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted-foreground pb-2">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
            <div key={idx}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {calDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const hasItems = (dayBuckets.get(key) || []).length > 0;
            const inMonth = isSameMonth(day, anchorDate);
            const selected = isSameDay(day, selectedDate);
            const today = isToday(day);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(day)}
                className={`h-10 rounded-lg flex flex-col items-center justify-center text-xs transition-colors ${
                  selected
                    ? "bg-primary text-primary-foreground font-bold"
                    : today
                    ? "border border-primary text-primary font-semibold"
                    : inMonth
                    ? "hover:bg-muted"
                    : "text-muted-foreground/40"
                }`}
              >
                <span>{format(day, "d")}</span>
                {hasItems && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                      selected ? "bg-primary-foreground" : "bg-primary"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Selected Day Drawer Card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm sm:text-base">
              Schedule for {format(selectedDate, "EEEE, MMM d, yyyy")}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {onQuickAddReminder && (
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onQuickAddReminder(selectedDate)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Reminder
              </Button>
            )}
            {onQuickCreateEvent && (
              <Button size="sm" className="h-8 text-xs" onClick={() => onQuickCreateEvent(selectedDate)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Event
              </Button>
            )}
          </div>
        </div>
        {selectedItems.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No scheduled events, sessions, or reminders on this date.
          </p>
        ) : (
          <div className="space-y-2">
            {selectedItems.map((entry) => (
              <EntryDetailRow
                key={entry.id}
                entry={entry}
                onToggleReminder={onToggleReminder}
              />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default UnifiedCalendarBoard;
