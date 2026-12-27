import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Calendar, MapPin, Users, Heart, Code, Trophy, Presentation, Target, CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveMediaUrl } from "@/lib/api";

const BookmarkButton = ({ eventId, bookmarked, toggleBookmark }: any) => {
  if (!toggleBookmark) return null;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={bookmarked ? "Remove bookmark" : "Save event"}
      className={`h-8 w-8 rounded-full bg-background/95 hover:bg-background shadow-sm transition-all duration-300 ${
        bookmarked ? "text-rose-500" : "text-muted-foreground"
      }`}
      onClick={(e) => {
        e.stopPropagation();
        toggleBookmark(eventId);
      }}
    >
      <Heart className={`h-4 w-4 transition-transform ${bookmarked ? "fill-current scale-110" : ""}`} />
    </Button>
  );
};

const isValidDate = (d: any) => {
  if (!d) return false;
  const date = new Date(d);
  return date.getTime() > 0 && date.getFullYear() > 1971;
};

const fmtDate = (d: any) => {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const formatEventType = (type: string) => {
  if (!type) return "Event";
  if (type === "community_content") return "Community";
  return type
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const getCategoryVisuals = (type: string) => {
  switch (type) {
    case "hackathon":
    case "coding_contest":
      return { Icon: Code, colorClass: "from-blue-500/20 to-blue-600/10 text-blue-500" };
    case "competition":
      return { Icon: Trophy, colorClass: "from-orange-500/20 to-orange-600/10 text-orange-500" };
    case "workshop":
    case "seminar":
    case "webinar":
    case "conference":
    case "tech_talk":
    case "bootcamp":
      return { Icon: Presentation, colorClass: "from-purple-500/20 to-purple-600/10 text-purple-500" };
    case "career_event":
    case "career_fair":
      return { Icon: Target, colorClass: "from-emerald-500/20 to-emerald-600/10 text-emerald-500" };
    default:
      return { Icon: CalendarRange, colorClass: "from-muted-foreground/10 to-muted text-muted-foreground" };
  }
};

export const EventCard = ({
  event,
  registered,
  registrationStatus,
  bookmarked,
  toggleBookmark,
  onClick,
}: any) => {
  const isFull = event.capacity && event.registrationCount >= event.capacity;
  const isPast = isValidDate(event.startDate) && new Date(event.startDate) < new Date();
  const isCancelled = event.lifecycleStatus === "cancelled" || event.status === "cancelled";
  const isPostponed = event.lifecycleStatus === "postponed" || event.lifecycleStatus === "rescheduled";
  const modeLabel =
    event.eventMode === "hybrid"
      ? "Hybrid"
      : event.eventMode === "online" || event.isVirtual
      ? "Online"
      : "In-Person";

  const { Icon: FallbackIcon, colorClass } = getCategoryVisuals(event.eventType);
  const regLabel =
    registrationStatus === "waitlisted"
      ? "Waitlisted"
      : registrationStatus === "pending"
      ? "Pending Approval"
      : registrationStatus === "attended"
      ? "Attended"
      : registered
      ? "Registered"
      : null;

  return (
    <Card
      className="group relative flex flex-col cursor-pointer border border-border/40 shadow-sm hover:shadow-md transition-all duration-300 rounded-xl bg-card hover:border-primary/30 overflow-hidden"
      onClick={onClick}
    >
      {/* IMAGE SECTION */}
      <div className="h-[160px] w-full relative overflow-hidden bg-muted">
        {event.bannerImage ? (
          <img
            src={resolveMediaUrl(event.bannerImage)}
            alt={event.title}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${colorClass}`}>
            <FallbackIcon className="h-10 w-10 opacity-50 group-hover:scale-110 transition-transform duration-500" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-80" />
        <div className="absolute top-3 right-3 z-10">
          <BookmarkButton eventId={event.id || event._id} bookmarked={bookmarked} toggleBookmark={toggleBookmark} />
        </div>
        <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-1.5 max-w-[78%]">
          <Badge
            variant="secondary"
            className="bg-background/95 hover:bg-background/95 text-[10px] font-semibold text-foreground border-none px-2 shadow-sm"
          >
            {modeLabel}
          </Badge>
          {isCancelled && (
            <Badge variant="destructive" className="text-[10px] font-bold shadow-sm">
              Cancelled
            </Badge>
          )}
          {!isCancelled && isPostponed && (
            <Badge className="bg-amber-500 text-white border-none text-[10px] font-bold shadow-sm">
              {event.lifecycleStatus === "postponed" ? "Postponed" : "Rescheduled"}
            </Badge>
          )}
          {event.prizes && event.prizes.length > 0 && (
            <Badge
              variant="secondary"
              className="bg-amber-500/90 hover:bg-amber-500/90 text-white border-none text-[10px] font-bold shadow-sm"
            >
              <Trophy className="h-3 w-3 mr-1" /> Prizes
            </Badge>
          )}
        </div>
      </div>

      {/* CONTENT SECTION */}
      <div className="flex flex-col flex-grow p-5 pb-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-primary uppercase tracking-wider truncate">
            {formatEventType(event.eventType)}
          </span>
          {event.communityId?.name ? (
            <span className="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded-full font-medium truncate max-w-[140px]">
              {event.communityId.name}
            </span>
          ) : event.source && event.source.provider !== "INTERNAL" ? (
            <span className="text-[10px] text-muted-foreground uppercase font-medium bg-muted px-1.5 py-0.5 rounded">
              External
            </span>
          ) : null}
        </div>

        <h3 className="font-semibold text-base leading-tight line-clamp-2 mb-1 group-hover:text-primary transition-colors">
          {event.title}
        </h3>

        <p className="text-xs text-muted-foreground font-medium truncate mb-4">
          By {event.hostName || "Unknown Host"}
          {event.department ? ` • ${event.department}` : ""}
        </p>

        <div className="mt-auto space-y-2.5">
          <div className="flex items-center text-sm text-muted-foreground">
            <Calendar className="h-4 w-4 mr-2.5 shrink-0 text-muted-foreground/70" />
            <span className="truncate">
              {isValidDate(event.startDate) ? (
                <span className="font-medium text-foreground">{fmtDate(event.startDate)}</span>
              ) : (
                <span>Date TBA</span>
              )}
              {event.startTime && <span> • {event.startTime}</span>}
            </span>
          </div>

          <div className="flex items-center text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 mr-2.5 shrink-0 text-muted-foreground/70" />
            <span className="truncate">
              {event.eventMode === "hybrid"
                ? `${event.venue || "Campus"} + Live Online`
                : event.isVirtual || event.eventMode === "online"
                ? "Virtual Event"
                : event.venue || "Location TBA"}
            </span>
          </div>

          <div className="flex items-center justify-between pt-4 mt-2 border-t border-border/50">
            <div className="flex items-center text-xs text-muted-foreground">
              {event.registrationRequired ? (
                <>
                  <Users className="h-3.5 w-3.5 mr-1.5 text-muted-foreground/70" />
                  {event.capacity ? (
                    <span className={isFull ? "text-destructive font-medium" : "text-foreground font-medium"}>
                      {event.registrationCount || 0} / {event.capacity} seats
                    </span>
                  ) : (
                    <span className="text-foreground font-medium">
                      {event.registrationCount || 0} registered
                    </span>
                  )}
                </>
              ) : (
                <span className="text-xs text-muted-foreground">Open Entry</span>
              )}
            </div>

            <span
              className={`text-xs font-semibold transition-transform group-hover:translate-x-0.5 ${
                regLabel
                  ? "text-emerald-600 dark:text-emerald-400"
                  : isPast
                  ? "text-muted-foreground"
                  : "text-primary"
              }`}
            >
              {regLabel || (isPast ? "View Details" : "View")} &rarr;
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
};
