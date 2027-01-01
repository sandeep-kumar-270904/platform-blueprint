export interface RegionalFormattingPrefs {
  timezone?: string;
  dateFormat?: "MMM d, yyyy" | "dd/MM/yyyy" | "yyyy-MM-dd";
  timeFormat?: "12h" | "24h";
}

export function getSavedRegionalPrefs(): RegionalFormattingPrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem("sh_ux_prefs") || "{}");
    return {
      timezone: typeof raw.timezone === "string" && raw.timezone ? raw.timezone : undefined,
      dateFormat: raw.dateFormat || "MMM d, yyyy",
      timeFormat: raw.timeFormat || "12h",
    };
  } catch {
    return {};
  }
}

export function isValidTimezone(tz: string): boolean {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function formatRegionalDate(
  input: Date | string | number,
  override?: RegionalFormattingPrefs
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  const prefs = { ...getSavedRegionalPrefs(), ...(override || {}) };
  const timeZone = prefs.timezone && isValidTimezone(prefs.timezone) ? prefs.timezone : undefined;

  try {
    if (prefs.dateFormat === "yyyy-MM-dd") {
      const parts = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone,
      }).formatToParts(date);
      const y = parts.find((p) => p.type === "year")?.value;
      const m = parts.find((p) => p.type === "month")?.value;
      const d = parts.find((p) => p.type === "day")?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    }
    if (prefs.dateFormat === "dd/MM/yyyy") {
      return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone,
      }).format(date);
    }
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone,
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function formatRegionalTime(
  input: Date | string | number,
  override?: RegionalFormattingPrefs
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  const prefs = { ...getSavedRegionalPrefs(), ...(override || {}) };
  const timeZone = prefs.timezone && isValidTimezone(prefs.timezone) ? prefs.timezone : undefined;
  const hour12 = prefs.timeFormat !== "24h";

  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: hour12 ? "numeric" : "2-digit",
      minute: "2-digit",
      hour12,
      timeZone,
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function formatRegionalDateTime(
  input: Date | string | number,
  override?: RegionalFormattingPrefs
): string {
  const d = formatRegionalDate(input, override);
  const t = formatRegionalTime(input, override);
  if (d === "—" || t === "—") return "—";
  return `${d} · ${t}`;
}
