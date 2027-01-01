import React, { useEffect, useState } from "react";
import { SettingsLayout } from "./SettingsLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, LayoutGrid, Loader2, Palette, RotateCcw } from "lucide-react";
import { formatRegionalDateTime, isValidTimezone } from "@/lib/dateFormat";
import {
  applyClientUxPreferences,
  DashboardPreferencesState,
  fetchDashboardPreferences,
  fetchUserUxPreferences,
  resetDashboardPreferences,
  updateDashboardPreferences,
  updateUserUxPreferences,
  UserUxPreferencesState,
} from "@/hooks/usePhase9Ux";

const WIDGET_LABELS: Record<string, string> = {
  onboardingPrompt: "Onboarding & Profile Completion Prompt",
  statsOverview: "Core Activity KPI Cards",
  scheduleCalendar: "Weekly Schedule & Upcoming Events",
  learningSummary: "Learning Workspace Progress",
  careerSummary: "Career & Placement Tracker",
  peopleSuggestions: "People & Connection Suggestions",
  recentActivity: "Recent Campus Activity Feed",
  aiQuickWidget: "AI Assistant Quick Launch",
  supportUpdates: "Support Tickets & Lifecycle Alerts",
};

const SHORTCUT_OPTIONS = [
  { id: "learning", label: "Learning Workspace" },
  { id: "communities", label: "Communities" },
  { id: "classrooms", label: "Virtual Classrooms" },
  { id: "events", label: "Events & Calendar" },
  { id: "opportunities", label: "Opportunities" },
  { id: "ai", label: "AI Assistant" },
  { id: "people", label: "People & Messages" },
  { id: "support", label: "Help & Support" },
];

export default function PreferencesSettings() {
  const [loading, setLoading] = useState(true);
  const [savingUx, setSavingUx] = useState(false);
  const [savingDash, setSavingDash] = useState(false);

  const [ux, setUx] = useState<UserUxPreferencesState>({
    theme: "system",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    dateFormat: "MMM d, yyyy",
    timeFormat: "12h",
    reducedMotion: "system",
    fontSize: "default",
    highContrast: false,
  });
  const [locale, setLocale] = useState("en");

  const [dash, setDash] = useState<DashboardPreferencesState>({
    layout: "balanced",
    widgetVisibility: {
      onboardingPrompt: true,
      statsOverview: true,
      peopleSuggestions: true,
      scheduleCalendar: true,
      recentActivity: true,
      learningSummary: true,
      careerSummary: true,
      aiQuickWidget: true,
      supportUpdates: true,
    },
    widgetOrder: [
      "statsOverview",
      "scheduleCalendar",
      "learningSummary",
      "careerSummary",
      "peopleSuggestions",
      "recentActivity",
    ],
    quickShortcuts: ["learning", "communities", "classrooms", "events", "opportunities", "ai"],
    preferredSubjects: [],
    opportunityInterests: [],
    communityInterests: [],
  });
  const [subjectsCsv, setSubjectsCsv] = useState("");
  const [oppsCsv, setOppsCsv] = useState("");
  const [commsCsv, setCommsCsv] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetchUserUxPreferences()
        .then((res) => {
          setUx(res.userPreferences);
          setLocale(res.locale || "en");
        })
        .catch(() => {}),
      fetchDashboardPreferences()
        .then((res) => {
          setDash(res.dashboardPreferences);
          setSubjectsCsv((res.dashboardPreferences.preferredSubjects || []).join(", "));
          setOppsCsv((res.dashboardPreferences.opportunityInterests || []).join(", "));
          setCommsCsv((res.dashboardPreferences.communityInterests || []).join(", "));
        })
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const [tzError, setTzError] = useState("");

  const handleSaveUx = async () => {
    if (!isValidTimezone(ux.timezone)) {
      setTzError("Enter a valid IANA time zone (e.g., UTC, Asia/Kolkata, America/New_York).");
      toast.error("Please enter a valid IANA time zone.");
      return;
    }
    setTzError("");
    setSavingUx(true);
    try {
      const res = await updateUserUxPreferences({ ...ux, locale: "en" });
      applyClientUxPreferences(res.userPreferences);
      toast.success("Appearance, localization, and accessibility preferences saved.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save preferences.");
    } finally {
      setSavingUx(false);
    }
  };

  const handleSaveDashboard = async () => {
    setSavingDash(true);
    try {
      const payload: Partial<DashboardPreferencesState> = {
        ...dash,
        preferredSubjects: subjectsCsv.split(",").map((s) => s.trim()).filter(Boolean),
        opportunityInterests: oppsCsv.split(",").map((s) => s.trim()).filter(Boolean),
        communityInterests: commsCsv.split(",").map((s) => s.trim()).filter(Boolean),
      };
      const res = await updateDashboardPreferences(payload);
      setDash(res.dashboardPreferences);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sh:prefs-updated", { detail: { dashboardPreferences: res.dashboardPreferences } })
        );
      }
      toast.success("Dashboard customization saved.");
    } catch {
      toast.error("Failed to update dashboard preferences.");
    } finally {
      setSavingDash(false);
    }
  };

  const handleResetDashboard = async () => {
    setSavingDash(true);
    try {
      const res = await resetDashboardPreferences();
      setDash(res.dashboardPreferences);
      setSubjectsCsv("");
      setOppsCsv("");
      setCommsCsv("");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sh:prefs-updated", { detail: { dashboardPreferences: res.dashboardPreferences } })
        );
      }
      toast.success("Dashboard preferences restored to defaults.");
    } catch {
      toast.error("Failed to restore defaults.");
    } finally {
      setSavingDash(false);
    }
  };

  const moveWidget = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= dash.widgetOrder.length) return;
    const copy = [...dash.widgetOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setDash((d) => ({ ...d, widgetOrder: copy }));
  };

  const toggleShortcut = (id: string) => {
    setDash((d) => ({
      ...d,
      quickShortcuts: d.quickShortcuts.includes(id)
        ? d.quickShortcuts.filter((s) => s !== id)
        : [...d.quickShortcuts, id],
    }));
  };

  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            Preferences, Appearance &amp; Dashboard Personalization
          </h3>
          <p className="text-sm text-muted-foreground">
            Customize theme, accessibility, time zone, formats, and dashboard widget layout across StudentHub.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Appearance, Language &amp; Accessibility</CardTitle>
            <CardDescription>Persist display preferences across sessions and devices.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading preferences...
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-theme">Theme Mode</Label>
                    <Select
                      value={ux.theme}
                      onValueChange={(v) => {
                        const next = { ...ux, theme: v as any };
                        setUx(next);
                        applyClientUxPreferences({ theme: v as any });
                      }}
                    >
                      <SelectTrigger id="pref-theme"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="system">System Preference</SelectItem>
                        <SelectItem value="light">Light Mode</SelectItem>
                        <SelectItem value="dark">Dark Mode</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-lang">Interface Language</Label>
                    <Select value={locale} onValueChange={setLocale}>
                      <SelectTrigger id="pref-lang"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English (Primary)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">Additional UI translations are not yet active; regional formats apply immediately.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-tz">Time Zone (IANA)</Label>
                    <Input
                      id="pref-tz"
                      aria-invalid={Boolean(tzError) || undefined}
                      aria-describedby={tzError ? "pref-tz-error" : "pref-tz-preview"}
                      value={ux.timezone}
                      onChange={(e) => {
                        setUx((p) => ({ ...p, timezone: e.target.value }));
                        if (tzError) setTzError("");
                      }}
                      placeholder="Asia/Kolkata"
                    />
                    {tzError ? (
                      <p id="pref-tz-error" role="alert" className="text-xs text-destructive">
                        {tzError}
                      </p>
                    ) : (
                      <p id="pref-tz-preview" className="text-[11px] text-muted-foreground">
                        Preview: {formatRegionalDateTime(new Date(), ux)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-datefmt">Date Format</Label>
                    <Select value={ux.dateFormat} onValueChange={(v) => setUx((p) => ({ ...p, dateFormat: v as any }))}>
                      <SelectTrigger id="pref-datefmt"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MMM d, yyyy">Jan 1, 2027</SelectItem>
                        <SelectItem value="dd/MM/yyyy">01/01/2027</SelectItem>
                        <SelectItem value="yyyy-MM-dd">2027-01-01</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-timefmt">Time Format</Label>
                    <Select value={ux.timeFormat} onValueChange={(v) => setUx((p) => ({ ...p, timeFormat: v as any }))}>
                      <SelectTrigger id="pref-timefmt"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="12h">12-hour (2:30 PM)</SelectItem>
                        <SelectItem value="24h">24-hour (14:30)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pref-motion">Reduced Motion</Label>
                    <Select
                      value={ux.reducedMotion}
                      onValueChange={(v) => {
                        setUx((p) => ({ ...p, reducedMotion: v as any }));
                        applyClientUxPreferences({ reducedMotion: v as any });
                      }}
                    >
                      <SelectTrigger id="pref-motion"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="system">Follow System</SelectItem>
                        <SelectItem value="reduce">Reduce Motion</SelectItem>
                        <SelectItem value="no-preference">Standard Animations</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="pref-fontsize">Large Readable Text</Label>
                      <p className="text-xs text-muted-foreground">Increase base text scale across workspaces.</p>
                    </div>
                    <Switch
                      id="pref-fontsize"
                      checked={ux.fontSize === "large"}
                      onCheckedChange={(v) => {
                        const nextSize = v ? "large" : "default";
                        setUx((p) => ({ ...p, fontSize: nextSize }));
                        applyClientUxPreferences({ fontSize: nextSize });
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label htmlFor="pref-contrast">Enhanced Focus Indicators</Label>
                      <p className="text-xs text-muted-foreground">High-contrast keyboard navigation rings.</p>
                    </div>
                    <Switch
                      id="pref-contrast"
                      checked={ux.highContrast}
                      onCheckedChange={(v) => {
                        setUx((p) => ({ ...p, highContrast: v }));
                        applyClientUxPreferences({ highContrast: v });
                      }}
                    />
                  </div>
                </div>

                <Button type="button" onClick={handleSaveUx} disabled={savingUx}>
                  {savingUx && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Save Appearance &amp; Format Preferences
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-primary" />
                Dashboard Personalization
              </CardTitle>
              <CardDescription>Choose visible widgets, reorder sections, and set learning/career focus.</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleResetDashboard} disabled={savingDash}>
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Restore Defaults
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5 max-w-xs">
              <Label htmlFor="dash-layout">Preferred Layout</Label>
              <Select value={dash.layout} onValueChange={(v) => setDash((d) => ({ ...d, layout: v as any }))}>
                <SelectTrigger id="dash-layout"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="balanced">Balanced (Default)</SelectItem>
                  <SelectItem value="compact">Compact Overview</SelectItem>
                  <SelectItem value="focus">Study Focus Mode</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2.5 pt-2 border-t">
              <Label className="text-sm font-medium">Quick-Access Shortcuts</Label>
              <div className="flex flex-wrap gap-2">
                {SHORTCUT_OPTIONS.map((opt) => {
                  const active = dash.quickShortcuts.includes(opt.id);
                  return (
                    <Badge
                      key={opt.id}
                      variant={active ? "default" : "outline"}
                      className="cursor-pointer py-1 px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => toggleShortcut(opt.id)}
                      role="checkbox"
                      aria-checked={active}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleShortcut(opt.id);
                        }
                      }}
                    >
                      {opt.label}
                    </Badge>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t">
              <Label className="text-sm font-medium">Widget Visibility &amp; Ordering</Label>
              <div className="space-y-2">
                {dash.widgetOrder.map((key, idx) => (
                  <div key={key} className="flex items-center justify-between rounded-md border p-2.5 text-sm">
                    <span className="font-medium">{WIDGET_LABELS[key] || key}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Move ${WIDGET_LABELS[key] || key} up`}
                        disabled={idx === 0}
                        onClick={() => moveWidget(idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Move ${WIDGET_LABELS[key] || key} down`}
                        disabled={idx === dash.widgetOrder.length - 1}
                        onClick={() => moveWidget(idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Switch
                        aria-label={`Toggle ${WIDGET_LABELS[key] || key}`}
                        checked={Boolean((dash.widgetVisibility as any)[key])}
                        onCheckedChange={(v) =>
                          setDash((d) => ({
                            ...d,
                            widgetVisibility: { ...d.widgetVisibility, [key]: v },
                          }))
                        }
                      />
                    </div>
                  </div>
                ))}
                {["onboardingPrompt", "aiQuickWidget", "supportUpdates"].map((key) => (
                  <div key={key} className="flex items-center justify-between rounded-md border p-2.5 text-sm">
                    <span className="font-medium">{WIDGET_LABELS[key]}</span>
                    <Switch
                      aria-label={`Toggle ${WIDGET_LABELS[key]}`}
                      checked={Boolean((dash.widgetVisibility as any)[key])}
                      onCheckedChange={(v) =>
                        setDash((d) => ({
                          ...d,
                          widgetVisibility: { ...d.widgetVisibility, [key]: v },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t">
              <div className="space-y-1.5">
                <Label htmlFor="pref-subjects">Preferred Subjects</Label>
                <Input id="pref-subjects" value={subjectsCsv} onChange={(e) => setSubjectsCsv(e.target.value)} placeholder="DSA, OS, DBMS" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pref-opps">Opportunity Interests</Label>
                <Input id="pref-opps" value={oppsCsv} onChange={(e) => setOppsCsv(e.target.value)} placeholder="Backend Intern, ML" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pref-comms">Community Interests</Label>
                <Input id="pref-comms" value={commsCsv} onChange={(e) => setCommsCsv(e.target.value)} placeholder="Web Dev, Open Source" />
              </div>
            </div>

            <Button type="button" onClick={handleSaveDashboard} disabled={savingDash}>
              {savingDash && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Dashboard Layout
            </Button>
          </CardContent>
        </Card>
      </div>
    </SettingsLayout>
  );
}
