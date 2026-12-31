import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Briefcase,
  Building2,
  FileSearch,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  cancelAnnouncement,
  fetchAiGovernanceOverview,
  fetchAnnouncements,
  fetchGovernanceAuditLogs,
  fetchInstitutionalConfig,
  fetchOperationalHealth,
  fetchPlacementSummary,
  fetchPublicInstitutionalConfig,
  GovernanceHealthResponse,
  InstitutionalStructure,
  previewAnnouncementAudience,
  publishAnnouncement,
  retryAnnouncement,
  sendSavedAnnouncement,
  updateInstitutionalConfig,
} from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

export const GovernanceInstitutionPanel: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [cfg, setCfg] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptHead, setNewDeptHead] = useState("");
  const [newProgCode, setNewProgCode] = useState("");
  const [newProgName, setNewProgName] = useState("");
  const [newProgLevel, setNewProgLevel] = useState("Undergraduate");
  const [newProgDuration, setNewProgDuration] = useState("4");
  const [newProgDept, setNewProgDept] = useState("");
  const [newBatchLabel, setNewBatchLabel] = useState("");
  const [newBatchDept, setNewBatchDept] = useState("");
  const [newBatchYear, setNewBatchYear] = useState("2027");

  useEffect(() => {
    fetchInstitutionalConfig()
      .then(setCfg)
      .catch(() => toast.error("Failed to load institutional settings."));
  }, []);

  const handleSave = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const updated = await updateInstitutionalConfig(cfg);
      setCfg(updated);
      toast.success("Institutional configuration saved.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update institutional config.");
    } finally {
      setSaving(false);
    }
  };

  if (!cfg) return <div className="p-8 text-sm text-muted-foreground">Loading campus configuration...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Institutional &amp; Department Configuration
          </h2>
          <p className="text-sm text-muted-foreground">
            Adaptable campus structure supporting departments, programs, academic years, sections, semesters, and batches.
          </p>
        </div>
        {canEdit && (
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save Configuration"}
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">General Campus Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label>Institution Name</Label>
            <Input
              value={cfg.institutionName || ""}
              disabled={!canEdit}
              onChange={(e) => setCfg({ ...cfg, institutionName: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Short Code</Label>
            <Input
              value={cfg.shortCode || ""}
              disabled={!canEdit}
              onChange={(e) => setCfg({ ...cfg, shortCode: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Official Domain</Label>
            <Input
              value={cfg.domain || ""}
              disabled={!canEdit}
              placeholder="university.edu"
              onChange={(e) => setCfg({ ...cfg, domain: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Current Academic Year</Label>
            <Input
              value={cfg.currentAcademicYear || ""}
              disabled={!canEdit}
              onChange={(e) => setCfg({ ...cfg, currentAcademicYear: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Current Semester / Term</Label>
            <Input
              value={cfg.currentSemester || ""}
              disabled={!canEdit}
              onChange={(e) => setCfg({ ...cfg, currentSemester: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Academic System</Label>
            <Select
              disabled={!canEdit}
              value={cfg.academicSystem || "semester"}
              onValueChange={(v) => setCfg({ ...cfg, academicSystem: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="semester">Semester System</SelectItem>
                <SelectItem value="trimester">Trimester System</SelectItem>
                <SelectItem value="quarter">Quarter System</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Departments ({cfg.departments?.length || 0})</CardTitle>
            <CardDescription>Used for targeting announcements, filtering students, and eligibility rules.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {(cfg.departments || []).map((dept: any, idx: number) => (
                <div key={dept.code + idx} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold mr-2">{dept.code}</span>
                    <span>{dept.name}</span>
                    {dept.headName && <span className="text-xs text-muted-foreground ml-2">• Head: {dept.headName}</span>}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Switch
                        checked={dept.active !== false}
                        onCheckedChange={(v) =>
                          setCfg({
                            ...cfg,
                            departments: cfg.departments.map((d: any, i: number) =>
                              i === idx ? { ...d, active: v } : d
                            ),
                          })
                        }
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() =>
                          setCfg({ ...cfg, departments: cfg.departments.filter((_: any, i: number) => i !== idx) })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t">
                <Input placeholder="Code (CSE)" value={newDeptCode} onChange={(e) => setNewDeptCode(e.target.value)} />
                <Input placeholder="Department Name" value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} />
                <Input placeholder="Dept Head (Optional)" value={newDeptHead} onChange={(e) => setNewDeptHead(e.target.value)} />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!newDeptCode.trim() || !newDeptName.trim()) return;
                    setCfg({
                      ...cfg,
                      departments: [
                        ...(cfg.departments || []),
                        {
                          code: newDeptCode.trim().toUpperCase(),
                          name: newDeptName.trim(),
                          headName: newDeptHead.trim(),
                          active: true,
                        },
                      ],
                    });
                    setNewDeptCode("");
                    setNewDeptName("");
                    setNewDeptHead("");
                  }}
                >
                  <Plus className="h-4 w-4 mr-1" /> Add
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Batches &amp; Governance Policies</CardTitle>
            <CardDescription>Configure cohorts and institutional verification requirements.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {(cfg.batches || []).map((b: any, idx: number) => (
                <div key={b.label + idx} className="flex items-center justify-between text-sm rounded border p-2">
                  <span>
                    {b.label} (Class of {b.graduationYear})
                    {b.departmentCode ? ` • ${b.departmentCode}` : ""}
                  </span>
                  {canEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setCfg({ ...cfg, batches: cfg.batches.filter((_: any, i: number) => i !== idx) })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Input placeholder="Batch label" className="sm:col-span-2" value={newBatchLabel} onChange={(e) => setNewBatchLabel(e.target.value)} />
                <Input placeholder="Dept (Optional)" value={newBatchDept} onChange={(e) => setNewBatchDept(e.target.value)} />
                <div className="flex gap-1">
                  <Input type="number" className="w-20" value={newBatchYear} onChange={(e) => setNewBatchYear(e.target.value)} />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (!newBatchLabel.trim()) return;
                      setCfg({
                        ...cfg,
                        batches: [
                          ...(cfg.batches || []),
                          {
                            label: newBatchLabel.trim(),
                            departmentCode: newBatchDept.trim().toUpperCase(),
                            graduationYear: Number(newBatchYear) || 2027,
                            active: true,
                          },
                        ],
                      });
                      setNewBatchLabel("");
                      setNewBatchDept("");
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t text-sm">
              {[
                { key: "requireInstitutionVerification", label: "Require institution account verification" },
                { key: "requireEventApproval", label: "Require admin approval before publishing events" },
                { key: "requireContentApproval", label: "Require pre-approval for community/resource uploads" },
              ].map((flag) => (
                <div key={flag.key} className="flex items-center justify-between">
                  <span>{flag.label}</span>
                  <Switch
                    disabled={!canEdit}
                    checked={Boolean(cfg.featureFlags?.[flag.key])}
                    onCheckedChange={(v) =>
                      setCfg({ ...cfg, featureFlags: { ...(cfg.featureFlags || {}), [flag.key]: v } })
                    }
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Academic Programs, Years, Sections & Semesters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Academic Programs ({cfg.programs?.length || 0})</CardTitle>
            <CardDescription>Degree programs mapped to departments.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(cfg.programs || []).map((p: any, idx: number) => (
                <div key={p.code + idx} className="flex items-center justify-between gap-2 rounded border p-2 text-sm">
                  <div>
                    <span className="font-mono font-semibold mr-2">{p.code}</span>
                    <span>{p.name}</span>
                    <span className="text-xs text-muted-foreground ml-2">
                      ({p.degreeLevel || "Undergraduate"} • {p.durationYears || 4}y • {p.departmentCode || "All"})
                    </span>
                  </div>
                  {canEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setCfg({ ...cfg, programs: cfg.programs.filter((_: any, i: number) => i !== idx) })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {canEdit && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t">
                <Input placeholder="Code (BTECH)" value={newProgCode} onChange={(e) => setNewProgCode(e.target.value)} />
                <Input placeholder="Program Name" value={newProgName} onChange={(e) => setNewProgName(e.target.value)} />
                <Input placeholder="Level (UG/PG)" value={newProgLevel} onChange={(e) => setNewProgLevel(e.target.value)} />
                <Input type="number" min={1} max={8} placeholder="Years" value={newProgDuration} onChange={(e) => setNewProgDuration(e.target.value)} />
                <div className="flex gap-1">
                  <Input placeholder="Dept" value={newProgDept} onChange={(e) => setNewProgDept(e.target.value)} />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (!newProgCode.trim() || !newProgName.trim()) return;
                      setCfg({
                        ...cfg,
                        programs: [
                          ...(cfg.programs || []),
                          {
                            code: newProgCode.trim().toUpperCase(),
                            name: newProgName.trim(),
                            degreeLevel: newProgLevel.trim() || "Undergraduate",
                            durationYears: Math.min(8, Math.max(1, Number(newProgDuration) || 4)),
                            departmentCode: newProgDept.trim().toUpperCase(),
                            active: true,
                          },
                        ],
                      });
                      setNewProgCode("");
                      setNewProgName("");
                      setNewProgDept("");
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Academic Years, Sections &amp; Semesters</CardTitle>
            <CardDescription>Comma-separated values used across campus workflows.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label>Academic Years</Label>
              <Input
                disabled={!canEdit}
                value={(cfg.academicYears || []).join(", ")}
                onChange={(e) =>
                  setCfg({ ...cfg, academicYears: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Sections</Label>
              <Input
                disabled={!canEdit}
                value={(cfg.sections || []).join(", ")}
                onChange={(e) =>
                  setCfg({ ...cfg, sections: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Semesters</Label>
              <Input
                disabled={!canEdit}
                value={(cfg.semesters || []).join(", ")}
                onChange={(e) =>
                  setCfg({ ...cfg, semesters: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })
                }
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export const GovernanceAnnouncementsPanel: React.FC = () => {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [institution, setInstitution] = useState<InstitutionalStructure | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<
    "general" | "department" | "academic" | "placement" | "event" | "platform_notice"
  >("general");
  const [priority, setPriority] = useState<"info" | "important" | "urgent">("info");
  const [targetRole, setTargetRole] = useState("all");
  const [targetDepartment, setTargetDepartment] = useState("");
  const [targetYear, setTargetYear] = useState("");
  const [targetBatch, setTargetBatch] = useState("");
  const [eligibleGroup, setEligibleGroup] = useState("all");
  const [scheduledFor, setScheduledFor] = useState("");
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState(false);

  const localTimezone =
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : "UTC";

  const load = () => {
    fetchAnnouncements()
      .then((res) => setAnnouncements(res.announcements || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    fetchPublicInstitutionalConfig().then(setInstitution).catch(() => {});
  }, []);

  const buildAudience = () => ({
    roles: targetRole === "all" ? [] : [targetRole],
    departments: targetDepartment.trim() && targetDepartment !== "all" ? [targetDepartment.trim()] : [],
    academicYears: targetYear.trim() && targetYear !== "all" ? [targetYear.trim()] : [],
    batches: targetBatch.trim() && targetBatch !== "all" ? [targetBatch.trim()] : [],
    eligibleGroup,
  });

  const handlePreview = async () => {
    try {
      const res = await previewAnnouncementAudience(buildAudience());
      setPreviewCount(res.matchingRecipientsCount);
    } catch {
      toast.error("Failed to calculate audience size.");
    }
  };

  const handlePublish = async (mode: "draft" | "schedule" | "send_now") => {
    if (!title.trim() || !message.trim()) {
      toast.error("Title and announcement message are required.");
      return;
    }
    if (mode === "send_now" && !confirmed) {
      toast.error("Please confirm the broadcast safeguard before sending.");
      return;
    }
    if (mode === "schedule" && !scheduledFor) {
      toast.error("Please select a scheduled date/time.");
      return;
    }
    setSending(true);
    try {
      const scheduledIso = mode === "schedule" && scheduledFor ? new Date(scheduledFor).toISOString() : null;
      const res = await publishAnnouncement({
        title: title.trim(),
        message: message.trim(),
        category,
        priority,
        timezone: localTimezone,
        targetAudience: buildAudience(),
        mode,
        scheduledFor: scheduledIso,
        confirmed,
      });
      toast.success(
        mode === "send_now"
          ? `Delivered to ${res.announcement?.deliveredCount ?? 0} accounts (${res.announcement?.skippedPreferenceCount ?? 0} opted out).`
          : mode === "schedule"
          ? "Announcement scheduled cleanly."
          : "Announcement saved as draft."
      );
      setTitle("");
      setMessage("");
      setScheduledFor("");
      setConfirmed(false);
      setPreviewCount(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Announcement dispatch failed.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-primary" />
          Platform Announcements &amp; Targeted Communications
        </h2>
        <p className="text-sm text-muted-foreground">
          Target specific roles, departments, batches, or eligible groups through StudentHub's unified notification pipeline. Audience previews return aggregate counts only.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compose Announcement</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 space-y-1.5">
              <Label>Announcement Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Semester Registration & Placement Orientation" />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General</SelectItem>
                  <SelectItem value="department">Department</SelectItem>
                  <SelectItem value="academic">Academic</SelectItem>
                  <SelectItem value="placement">Placement</SelectItem>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="platform_notice">Platform Notice</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="important">Important</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Message</Label>
            <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write clear operational details for the selected campus audience..." />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <Label>Target Role</Label>
              <Select value={targetRole} onValueChange={setTargetRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Active Accounts</SelectItem>
                  <SelectItem value="student">Students</SelectItem>
                  <SelectItem value="user">Standard Users</SelectItem>
                  <SelectItem value="recruiter">Recruiters</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Department (Optional)</Label>
              <Input
                value={targetDepartment}
                onChange={(e) => setTargetDepartment(e.target.value)}
                list="gov-dept-options"
                placeholder="e.g. CSE"
              />
              <datalist id="gov-dept-options">
                {(institution?.departments || []).filter((d) => d.active !== false).map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label>Academic Year</Label>
              <Input
                value={targetYear}
                onChange={(e) => setTargetYear(e.target.value)}
                list="gov-year-options"
                placeholder="e.g. 3rd Year"
              />
              <datalist id="gov-year-options">
                {(institution?.academicYears || []).map((y) => (
                  <option key={y} value={y} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label>Batch (Optional)</Label>
              <Input
                value={targetBatch}
                onChange={(e) => setTargetBatch(e.target.value)}
                list="gov-batch-options"
                placeholder="e.g. Class of 2027"
              />
              <datalist id="gov-batch-options">
                {(institution?.batches || []).map((b) => (
                  <option key={b.label} value={b.label} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label>Eligible Group</Label>
              <Select value={eligibleGroup} onValueChange={setEligibleGroup}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Matching</SelectItem>
                  <SelectItem value="verified_students">Institution Verified</SelectItem>
                  <SelectItem value="host_verified">Verified Hosts</SelectItem>
                  <SelectItem value="active_last_30d">Active Last 30d</SelectItem>
                  <SelectItem value="placement_registered">Placement Registrants</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" size="sm" onClick={handlePreview}>
                Preview Audience Count
              </Button>
              {previewCount !== null && (
                <Badge variant={previewCount > 50 ? "default" : "secondary"}>
                  Estimated recipients: {previewCount}
                </Badge>
              )}
              <span className="text-[11px] text-muted-foreground">Timezone: {localTimezone}</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(Boolean(v))} />
                <span>I confirm sending this notification to the targeted audience</span>
              </label>
              <Button type="button" variant="outline" disabled={sending} onClick={() => handlePublish("draft")}>
                Save Draft
              </Button>
              <Input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="w-auto h-9 text-xs"
                aria-label="Schedule date and time"
              />
              <Button type="button" variant="outline" disabled={sending || !scheduledFor} onClick={() => handlePublish("schedule")}>
                Schedule
              </Button>
              <Button type="button" disabled={sending || !confirmed} onClick={() => handlePublish("send_now")}>
                Broadcast Now
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Announcement Delivery History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements created yet.</p>
          ) : (
            announcements.map((a) => (
              <div key={a._id} className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={a.priority === "urgent" ? "destructive" : "secondary"}>{a.priority}</Badge>
                    <Badge variant="outline" className="capitalize">{(a.category || "general").replace("_", " ")}</Badge>
                    <Badge variant="outline">{a.status}</Badge>
                    <span className="font-medium">{a.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{a.message}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground shrink-0">
                  <span>
                    {a.status === "scheduled" && a.scheduledFor
                      ? `Scheduled (${a.timezone || "UTC"}): ${new Date(a.scheduledFor).toLocaleString()}`
                      : `Delivered ${a.deliveredCount}/${a.recipientCount}${a.skippedPreferenceCount ? ` · Opt-out ${a.skippedPreferenceCount}` : ""}${a.failedCount ? ` · Failed ${a.failedCount}` : ""} • ${new Date(a.createdAt).toLocaleString()}`}
                  </span>
                  {(a.status === "failed" || a.status === "partial_failure") && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await retryAnnouncement(a._id);
                          toast.success("Retry dispatch completed.");
                          load();
                        } catch (err: any) {
                          toast.error(err?.response?.data?.message || "Retry failed");
                        }
                      }}
                    >
                      Retry Failed
                    </Button>
                  )}
                  {(a.status === "draft" || a.status === "scheduled") && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await sendSavedAnnouncement(a._id);
                            toast.success("Announcement dispatched.");
                            load();
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || "Dispatch failed");
                          }
                        }}
                      >
                        Send Now
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={async () => {
                          try {
                            await cancelAnnouncement(a._id);
                            toast.success("Announcement cancelled.");
                            load();
                          } catch {
                            toast.error("Cancel failed");
                          }
                        }}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export const GovernanceOperationsPanel: React.FC<{
  hasPermission: (perm: string) => boolean;
}> = ({ hasPermission }) => {
  const [health, setHealth] = useState<GovernanceHealthResponse | null>(null);
  const [aiOverview, setAiOverview] = useState<any>(null);
  const [placement, setPlacement] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const jobs: Promise<void>[] = [
      fetchOperationalHealth().then(setHealth).catch(() => {}),
    ];
    if (hasPermission("view_ai_admin")) {
      jobs.push(fetchAiGovernanceOverview().then(setAiOverview).catch(() => {}));
    }
    if (hasPermission("manage_placement_drives") || hasPermission("view_placement_applications")) {
      jobs.push(fetchPlacementSummary().then(setPlacement).catch(() => {}));
    }
    await Promise.all(jobs);
    setLoading(false);
  }, [hasPermission]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Server className="h-5 w-5 text-primary" />
            Platform Health, AI Oversight &amp; Placement Governance
          </h2>
          <p className="text-sm text-muted-foreground">
            Live infrastructure diagnostics clearly distinguished from unconfigured integrations.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Re-check Health
        </Button>
      </div>

      {/* Live Health Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && !health ? (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">Checking live infrastructure...</CardContent></Card>
        ) : (
          health?.checks.map((chk) => (
            <Card key={chk.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-medium">{chk.name}</CardTitle>
                  <Badge
                    variant={
                      chk.status === "healthy"
                        ? "secondary"
                        : chk.status === "not_configured"
                        ? "outline"
                        : "destructive"
                    }
                  >
                    {chk.status.replace("_", " ")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="text-xs text-muted-foreground">{chk.detail}</p>
                <div className="text-[10px] font-mono uppercase text-muted-foreground">
                  Source: {chk.mode.replace("_", " ")}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* AI Oversight */}
      {hasPermission("view_ai_admin") && aiOverview && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                AI Governance &amp; Usage Telemetry
              </CardTitle>
              <CardDescription>{aiOverview.costNote}</CardDescription>
            </div>
            {aiOverview.canManageConfig && (
              <Button size="sm" variant="outline" asChild>
                <Link to="/ai?tab=settings">Manage Key Vault</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Provider &amp; Model</div>
              <div className="font-semibold mt-1">
                {aiOverview.platformConfig?.provider} / {aiOverview.platformConfig?.model}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Key: {aiOverview.platformConfig?.maskedKey || "Not configured"}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Total Requests (7d / All)</div>
              <div className="font-semibold text-lg mt-1">
                {aiOverview.telemetry?.totalRequests ?? 0}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Failed / Rate-Limited</div>
              <div className="font-semibold text-lg mt-1">
                {aiOverview.telemetry?.failedRequests ?? 0} / {aiOverview.telemetry?.rateLimitedRequests ?? 0}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">Active Daily Cap / User</div>
              <div className="font-semibold text-lg mt-1">
                {aiOverview.platformConfig?.dailyLimitPerUser ?? "—"}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Placement Governance (Confidentially Scoped) */}
      {(hasPermission("manage_placement_drives") || hasPermission("view_placement_applications")) ? (
        placement && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-emerald-600" />
                  Placement Administration Summary (Authorized Scope)
                </CardTitle>
                <CardDescription>
                  Confidential recruitment drive and application totals visible only to Placement &amp; Super Admins.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/placement/admin/drives">Open Drives Console</Link>
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Active Drives</div>
                <div className="font-bold text-lg">{placement.activeDrives}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Drive Registrations</div>
                <div className="font-bold text-lg">{placement.registrationsCount}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Opportunity Applications</div>
                <div className="font-bold text-lg">{placement.totalApplications}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Pending Employers</div>
                <div className="font-bold text-lg">{placement.pendingEmployerVerifications}</div>
              </div>
            </CardContent>
          </Card>
        )
      ) : (
        <Card className="border-dashed">
          <CardContent className="p-4 flex items-center gap-3 text-xs text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" />
            Confidential placement drive records require explicit Placement Admin or Super Admin permissions.
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export const GovernanceAuditLogsPanel: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [category, setCategory] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await fetchGovernanceAuditLogs({ category, outcome, q, page: targetPage, limit: 20 });
      setLogs(res.logs || []);
      setTotal(res.total || 0);
      setPage(res.page || 1);
      setPages(res.pages || 1);
    } catch {
      toast.error("Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [category, outcome, q]);

  useEffect(() => {
    load(1);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-primary" />
            Immutable Audit Logs ({total})
          </h2>
          <p className="text-sm text-muted-foreground">
            Searchable record of user verifications, suspensions, RBAC changes, content moderation, announcements, and denied access attempts.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => load(1)}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search action, target, actor email..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load(1)}
          />
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              <SelectItem value="user">User Governance</SelectItem>
              <SelectItem value="rbac">RBAC &amp; Roles</SelectItem>
              <SelectItem value="content">Content Moderation</SelectItem>
              <SelectItem value="report">Reports</SelectItem>
              <SelectItem value="institution">Institution</SelectItem>
              <SelectItem value="announcement">Announcements</SelectItem>
              <SelectItem value="ai">AI Config</SelectItem>
              <SelectItem value="community">Communities</SelectItem>
            </SelectContent>
          </Select>
          <Select value={outcome} onValueChange={setOutcome}>
            <SelectTrigger><SelectValue placeholder="Outcome" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Outcomes</SelectItem>
              <SelectItem value="success">Success</SelectItem>
              <SelectItem value="denied">Denied</SelectItem>
              <SelectItem value="error">Error</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className="p-3 text-left font-medium">Timestamp</th>
                <th className="p-3 text-left font-medium">Actor</th>
                <th className="p-3 text-left font-medium">Category &amp; Action</th>
                <th className="p-3 text-left font-medium">Target</th>
                <th className="p-3 text-left font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Loading audit records...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No matching audit entries found.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l._id}>
                    <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{l.actorEmail || l.actorId?.email || "Admin"}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">{l.actorRole}</div>
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className="mr-1.5 text-[10px] uppercase">{l.category}</Badge>
                      <span className="font-medium">{l.action}</span>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {l.targetLabel || l.targetType} ({l.targetId})
                    </td>
                    <td className="p-3">
                      <Badge variant={l.outcome === "denied" || l.outcome === "error" ? "destructive" : "secondary"}>
                        {l.outcome}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Page {page} of {pages} ({total} events)</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => load(page - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => load(page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
};
