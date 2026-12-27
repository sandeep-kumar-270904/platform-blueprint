import type { LucideIcon } from "lucide-react";
import {
  Code2,
  Palette,
  Briefcase,
  Calculator,
  FlaskConical,
  Video,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SubjectStyle {
  icon: LucideIcon;
  gradient: string;
  pastelBg: string;
  accentText: string;
  barColor: string;
}

const SUBJECT_STYLES: Record<string, SubjectStyle> = {
  technology: {
    icon: Code2,
    gradient: "from-violet-500 to-indigo-500",
    pastelBg: "bg-indigo-50 dark:bg-indigo-500/15",
    accentText: "text-indigo-600 dark:text-indigo-300",
    barColor: "bg-indigo-500",
  },
  design: {
    icon: Palette,
    gradient: "from-pink-500 to-rose-500",
    pastelBg: "bg-rose-50 dark:bg-rose-500/15",
    accentText: "text-rose-600 dark:text-rose-300",
    barColor: "bg-rose-500",
  },
  business: {
    icon: Briefcase,
    gradient: "from-sky-500 to-blue-600",
    pastelBg: "bg-sky-50 dark:bg-sky-500/15",
    accentText: "text-sky-600 dark:text-sky-300",
    barColor: "bg-sky-500",
  },
  math: {
    icon: Calculator,
    gradient: "from-amber-400 to-orange-500",
    pastelBg: "bg-amber-50 dark:bg-amber-500/15",
    accentText: "text-amber-600 dark:text-amber-300",
    barColor: "bg-amber-500",
  },
  science: {
    icon: FlaskConical,
    gradient: "from-teal-400 to-emerald-500",
    pastelBg: "bg-emerald-50 dark:bg-emerald-500/15",
    accentText: "text-emerald-600 dark:text-emerald-300",
    barColor: "bg-emerald-500",
  },
  default: {
    icon: Video,
    gradient: "from-cyan-500 to-teal-600",
    pastelBg: "bg-teal-50 dark:bg-teal-500/15",
    accentText: "text-teal-600 dark:text-teal-300",
    barColor: "bg-teal-500",
  },
};

export function getSubjectStyle(subject?: string): SubjectStyle {
  const key = (subject || "").trim().toLowerCase();
  if (key.includes("tech") || key.includes("code") || key.includes("algo") || key.includes("ai")) {
    return SUBJECT_STYLES.technology;
  }
  if (key.includes("design") || key.includes("ui") || key.includes("ux") || key.includes("art")) {
    return SUBJECT_STYLES.design;
  }
  if (key.includes("bus") || key.includes("career") || key.includes("fin")) {
    return SUBJECT_STYLES.business;
  }
  if (key.includes("math") || key.includes("calc") || key.includes("stat")) {
    return SUBJECT_STYLES.math;
  }
  if (key.includes("sci") || key.includes("bio") || key.includes("chem") || key.includes("phys")) {
    return SUBJECT_STYLES.science;
  }
  return SUBJECT_STYLES.default;
}

export function SubjectSquircle({
  subject,
  size = "md",
  featured = false,
}: {
  subject?: string;
  size?: "sm" | "md" | "lg";
  featured?: boolean;
}) {
  const style = getSubjectStyle(subject);
  const Icon = featured ? Sparkles : style.icon;
  const dims =
    size === "lg"
      ? "h-14 w-14 rounded-2xl"
      : size === "sm"
      ? "h-9 w-9 rounded-xl"
      : "h-11 w-11 rounded-[14px]";
  const iconDims =
    size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5";

  return (
    <div
      className={cn(
        "relative flex items-center justify-center shrink-0 bg-gradient-to-br text-white shadow-sm",
        style.gradient,
        dims
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0 rounded-[inherit] bg-white/15 [mask-image:linear-gradient(to_bottom,white,transparent)]" />
      <Icon className={cn("relative z-10", iconDims)} />
    </div>
  );
}

export function SeatCapacityBar({
  current = 0,
  max = 50,
  subject,
  compact = false,
}: {
  current?: number;
  max?: number;
  subject?: string;
  compact?: boolean;
}) {
  const safeMax = Math.max(max || 1, 1);
  const pct = Math.min(Math.round(((current || 0) / safeMax) * 100), 100);
  const style = getSubjectStyle(subject);

  return (
    <div className="space-y-1">
      {!compact && (
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span>Seats Filled</span>
          <span className="tabular-nums text-slate-700 dark:text-slate-200">
            {current}/{safeMax} ({pct}%)
          </span>
        </div>
      )}
      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            pct >= 100 ? "bg-rose-500" : style.barColor
          )}
          style={{ width: `${Math.max(pct, current > 0 ? 8 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export function LearnerAvatarStack({
  count = 0,
  seedLabel = "S",
}: {
  count?: number;
  seedLabel?: string;
}) {
  const letters = ["A", "K", "M", seedLabel.charAt(0).toUpperCase() || "S"];
  const visibleCount = Math.min(Math.max(count, 0), 3);
  const overflow = Math.max(count - visibleCount, 0);

  if (count <= 0) {
    return (
      <span className="text-[11px] text-slate-400 dark:text-slate-500">
        Open for first learners
      </span>
    );
  }

  return (
    <div className="flex items-center -space-x-1.5" aria-hidden="true">
      {letters.slice(0, visibleCount).map((ch, idx) => (
        <span
          key={idx}
          className={cn(
            "inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 text-[10px] font-semibold",
            idx === 0
              ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/30 dark:text-indigo-200"
              : idx === 1
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/30 dark:text-emerald-200"
              : "bg-amber-100 text-amber-700 dark:bg-amber-500/30 dark:text-amber-200"
          )}
        >
          {ch}
        </span>
      ))}
      {overflow > 0 && (
        <span className="inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-full border-2 border-white dark:border-slate-900 bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          +{overflow}
        </span>
      )}
    </div>
  );
}

export function StatusIndicatorDot({
  live,
  status,
}: {
  live: boolean;
  status: string;
}) {
  const color = live
    ? "bg-emerald-500"
    : status === "completed"
    ? "bg-slate-400"
    : status === "cancelled"
    ? "bg-rose-500"
    : status === "draft"
    ? "bg-amber-400"
    : "bg-sky-500";

  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
      {live && (
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
      )}
      <span className={cn("relative inline-flex rounded-full h-2.5 w-2.5", color)} />
    </span>
  );
}
