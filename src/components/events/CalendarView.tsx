import React, { useMemo, useState } from "react";
import { format, addMonths, subMonths } from "date-fns";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnifiedCalendarBoard } from "./UnifiedCalendarBoard";
import type { UnifiedCalendarEntry } from "@/hooks/useCalendarAndReminders";

interface CalendarViewProps {
  events: any[];
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  currentMonth,
  onMonthChange,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());

  const mappedEntries: UnifiedCalendarEntry[] = useMemo(
    () =>
      (events || [])
        .filter((ev) => ev?.startDate)
        .map((ev) => ({
          id: `evt_${ev._id || ev.id}`,
          sourceId: String(ev._id || ev.id),
          sourceType: ev.communityId ? "community" : "event",
          title: ev.title,
          category: ev.eventType || "event",
          startAt: ev.startDate,
          endAt: ev.endDate || ev.startDate,
          location: ev.isVirtual ? "Online" : ev.venue || "Campus",
          eventMode: ev.eventMode || (ev.isVirtual ? "online" : "in_person"),
          status: ev.lifecycleStatus === "cancelled" ? "cancelled" : ev.lifecycleStatus || ev.status,
          href: `/events/${ev._id || ev.id}`,
          parentLabel: ev.communityId?.name || ev.hostName || null,
        })),
    [events]
  );

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-primary" />
            {format(currentMonth, "MMMM yyyy")}
          </h2>
          <Button variant="outline" size="sm" onClick={() => onMonthChange(new Date())}>
            Today
          </Button>
          <div className="flex items-center border rounded-md overflow-hidden bg-background">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none border-r"
              onClick={() => onMonthChange(subMonths(currentMonth, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none"
              onClick={() => onMonthChange(addMonths(currentMonth, 1))}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Button asChild variant="outline" size="sm" className="gap-1.5 self-start sm:self-auto">
          <Link to="/calendar">
            Open Full Unified Calendar &amp; Reminders <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </div>

      <UnifiedCalendarBoard
        view="month"
        anchorDate={currentMonth}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        entries={mappedEntries}
      />
    </div>
  );
};
