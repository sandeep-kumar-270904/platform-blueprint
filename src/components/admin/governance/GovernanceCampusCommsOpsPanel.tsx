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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Briefcase,
  Building2,
  Eye,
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
  createGovernanceInstitution,
  fetchAiGovernanceOverview,
  fetchAnnouncements,
  fetchGovernanceAmbassadors,
  fetchGovernanceAuditLogDetail,
  fetchGovernanceAuditLogs,
  fetchGovernanceInquiries,
  fetchGovernanceInstitutions,
  fetchGovernanceProductAnalytics,
  fetchInstitutionalConfig,
  fetchOperationalHealth,
  fetchPlacementSummary,
  fetchPublicInstitutionalConfig,
  GovernanceHealthResponse,
  InstitutionalStructure,
  previewAnnouncementAudience,
  publishAnnouncement,
  updateGovernanceAmbassador,
  updateGovernanceInquiry,
  retryAnnouncement,
  sendSavedAnnouncement,
  updateAiGovernancePolicy,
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
  const [aiDays, setAiDays] = useState<7 | 30 | 90>(7);
  const [placement, setPlacement] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiDailyLimit, setAiDailyLimit] = useState("40");
  const [aiAllowUserKeys, setAiAllowUserKeys] = useState(true);
  const [aiProvider, setAiProvider] = useState<"gemini" | "openai_compatible">("gemini");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");
  const [savingAiPolicy, setSavingAiPolicy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const jobs: Promise<void>[] = [
      fetchOperationalHealth().then(setHealth).catch(() => {}),
    ];
    if (hasPermission("view_ai_admin")) {
      jobs.push(
        fetchAiGovernanceOverview(aiDays)
          .then((data) => {
            setAiOverview(data);
            if (data?.platformConfig) {
              setAiEnabled(Boolean(data.platformConfig.isEnabled));
              setAiDailyLimit(String(data.platformConfig.dailyLimitPerUser ?? 40));
              setAiAllowUserKeys(data.platformConfig.allowUserProvidedKeys !== false);
              setAiProvider(data.platformConfig.provider === "openai_compatible" ? "openai_compatible" : "gemini");
              setAiModel(data.platformConfig.model || "gemini-2.5-flash");
            }
          })
          .catch(() => {})
      );
    }
    if (hasPermission("manage_placement_drives") || hasPermission("view_placement_applications")) {
      jobs.push(fetchPlacementSummary().then(setPlacement).catch(() => {}));
    }
    await Promise.all(jobs);
    setLoading(false);
  }, [hasPermission, aiDays]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveAiPolicy = async () => {
    setSavingAiPolicy(true);
    try {
      await updateAiGovernancePolicy({
        provider: aiProvider,
        model: aiModel.trim() || "gemini-2.5-flash",
        isEnabled: aiEnabled,
        dailyLimitPerUser: Math.min(500, Math.max(1, Number(aiDailyLimit) || 40)),
        allowUserProvidedKeys: aiAllowUserKeys,
      });
      toast.success("AI governance policy updated and audited.");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update AI policy");
    } finally {
      setSavingAiPolicy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Server className="h-5 w-5 text-primary" />
            Platform Health, AI Oversight &amp; Placement Governance
          </h2>
          <p className="text-sm text-muted-foreground">
            Live infrastructure diagnostics clearly distinguished from unconfigured integrations and estimated usage.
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
                        : chk.status === "not_configured" || chk.status === "unknown"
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

      {health && (
        <Card className="border-dashed">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div className="font-medium">
                24h Error Rates: Notifications {health.errorRates?.notificationErrorRatePct24h ?? 0}% · AI{" "}
                {health.errorRates?.aiErrorRatePct24h ?? 0}% · Admin Action Errors{" "}
                {health.errorRates?.adminActionErrors24h ?? 0}
              </div>
              <div className="text-muted-foreground">
                External APM / Uptime Monitoring:{" "}
                <span className="font-medium">
                  {health.externalMonitoring?.configured ? "Configured" : "Not configured"}
                </span>{" "}
                — {health.externalMonitoring?.requirements}
              </div>
            </div>
            <Badge variant="outline" className="shrink-0">
              Checked {new Date(health.checkedAt).toLocaleTimeString()}
            </Badge>
          </CardContent>
        </Card>
      )}

      {health && health.activeAlerts && health.activeAlerts.length > 0 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-destructive">
              Active Operational Alerts ({health.activeAlerts.length})
            </CardTitle>
            <CardDescription>Threshold alerts evaluated from live database, API, email, AI &amp; background job telemetry.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {health.activeAlerts.map((alert) => (
              <div key={alert.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-1.5 last:border-b-0">
                <div>
                  <span className="font-semibold">{alert.title}</span>
                  <p className="text-muted-foreground">{alert.detail}</p>
                </div>
                <Badge variant="destructive" className="shrink-0 w-fit">{alert.severity}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {health && (health.runtimeMetrics || health.databaseTelemetry || (health.backgroundJobs && health.backgroundJobs.length > 0)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {health.runtimeMetrics && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">API &amp; Client Exception Telemetry (Current Process)</CardTitle>
                <CardDescription>
                  Since {new Date(health.runtimeMetrics.startedAt).toLocaleString()} · {health.runtimeMetrics.totalRequests} requests ·{" "}
                  {health.runtimeMetrics.clientErrors4xx} 4xx · {health.runtimeMetrics.serverErrors5xx} 5xx ·{" "}
                  {health.runtimeMetrics.clientExceptionsTotal ?? 0} browser crashes
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {health.runtimeMetrics.recentServerErrors.length === 0 && (!health.runtimeMetrics.recentClientErrors || health.runtimeMetrics.recentClientErrors.length === 0) ? (
                  <p className="text-muted-foreground">No 5xx server or browser exceptions recorded in the current runtime process.</p>
                ) : (
                  <>
                    {health.runtimeMetrics.recentServerErrors.slice(0, 5).map((err, idx) => (
                      <div key={`srv-${err.requestId || idx}`} className="flex items-center justify-between gap-2 border-b pb-1 last:border-b-0">
                        <span className="truncate font-mono">
                          {err.method} {err.path} — {err.message}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {err.count && err.count > 1 && <Badge variant="outline">x{err.count}</Badge>}
                          <Badge variant="destructive">{err.statusCode}</Badge>
                        </div>
                      </div>
                    ))}
                    {health.runtimeMetrics.recentClientErrors?.slice(0, 3).map((cerr, idx) => (
                      <div key={`cli-${idx}`} className="flex items-center justify-between gap-2 border-b pb-1 last:border-b-0">
                        <span className="truncate font-mono">
                          [UI] {cerr.route} ({cerr.name}) — {cerr.message}
                        </span>
                        <Badge variant="outline" className="shrink-0">x{cerr.count ?? 1}</Badge>
                      </div>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>
          )}
          {health.backgroundJobs && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Background Workers &amp; Queue Diagnostics</CardTitle>
                <CardDescription>
                  {health.databaseTelemetry
                    ? `DB Pool max=${health.databaseTelemetry.maxPoolSize} · Conn errs=${health.databaseTelemetry.connectionErrors} · Slow queries=${health.databaseTelemetry.recentSlowQueries.length}`
                    : "Live execution status & failure counters tracked per worker."}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {health.backgroundJobs.length === 0 ? (
                  <p className="text-muted-foreground">No tracked workers registered in this process.</p>
                ) : (
                  health.backgroundJobs.map((job) => (
                    <div key={job.name} className="flex items-center justify-between gap-2 border-b pb-1 last:border-b-0">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{job.name} <span className="text-muted-foreground font-normal">({job.schedule})</span></div>
                        <div className="text-[11px] text-muted-foreground">
                          Runs: {job.runCount} · Errors: {job.errorCount}
                          {job.lastDurationMs !== null ? ` · ${job.lastDurationMs}ms` : ""}
                        </div>
                      </div>
                      <Badge variant={job.status === "error" || job.isStuck ? "destructive" : job.status === "healthy" ? "secondary" : "outline"}>
                        {job.isStuck ? "stuck" : job.status}
                      </Badge>
                    </div>
                  ))
                )}
                {health.failedEmailBreakdown && health.failedEmailBreakdown.length > 0 && (
                  <div className="pt-2 border-t space-y-1">
                    <div className="font-medium text-muted-foreground">24h Failed Email Reasons (Redacted):</div>
                    {health.failedEmailBreakdown.map((item, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className="truncate">{item.reason}</span>
                        <Badge variant="outline" className="shrink-0">x{item.count}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* AI Oversight */}
      {hasPermission("view_ai_admin") && aiOverview && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                AI Governance &amp; Usage Telemetry
              </CardTitle>
              <CardDescription>{aiOverview.costNote}</CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {([7, 30, 90] as const).map((d) => (
                <Button
                  key={d}
                  size="sm"
                  variant={aiDays === d ? "default" : "outline"}
                  onClick={() => setAiDays(d)}
                >
                  {d}d
                </Button>
              ))}
              {aiOverview.canManageConfig && (
                <Button size="sm" variant="outline" asChild>
                  <Link to="/ai?tab=settings">Manage Key Vault</Link>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Providers status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(aiOverview.providersSummary || []).map((prov: any) => (
                <div key={prov.id} className="rounded-lg border p-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {prov.name}
                      {prov.active && <Badge variant="secondary" className="text-[10px]">Active</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Model: {prov.model} · Key:{" "}
                      {prov.active
                        ? aiOverview.platformConfig?.maskedKey || (prov.configured ? "Configured" : "Not configured")
                        : prov.configured
                          ? "Configured"
                          : "Not configured"}
                    </div>
                  </div>
                  <Badge variant={prov.status === "healthy" ? "secondary" : prov.status === "not_configured" ? "outline" : "destructive"}>
                    {String(prov.status || "unknown").replace("_", " ")}
                  </Badge>
                </div>
              ))}
            </div>

            {/* KPI row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Requests ({aiDays}d / All-time)</div>
                <div className="font-semibold text-lg mt-1">
                  {aiOverview.telemetry?.totalRequests ?? 0}
                  <span className="text-xs font-normal text-muted-foreground ml-1.5">
                    ({aiOverview.telemetry?.totalRequestsAllTime ?? 0} total)
                  </span>
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Failed / Rate-Limited ({aiDays}d)</div>
                <div className="font-semibold text-lg mt-1">
                  {aiOverview.telemetry?.failedRequests ?? 0} / {aiOverview.telemetry?.rateLimitedRequests ?? 0}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Provider-Reported Tokens</div>
                <div className="font-semibold text-lg mt-1">
                  {(aiOverview.telemetry?.tokenSummary?.providerReportedTokens ?? 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-muted-foreground">Actual from API metadata</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">Estimated Tokens / Daily Cap</div>
                <div className="font-semibold text-lg mt-1">
                  {(aiOverview.telemetry?.tokenSummary?.estimatedTokens ?? 0).toLocaleString()}
                  <span className="text-xs font-normal text-muted-foreground ml-1.5">
                    (Cap: {aiOverview.platformConfig?.dailyLimitPerUser ?? "—"}/user)
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">Estimated · Costs via provider console</div>
              </div>
            </div>

            {/* Authorized Policy Config Controls */}
            {aiOverview.canManageConfig && (
              <div className="rounded-lg border p-4 space-y-3 bg-muted/20">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Platform AI Policy Controls (Secrets Masked &amp; Encrypted)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="space-y-1">
                    <Label className="text-xs">Default Provider</Label>
                    <Select value={aiProvider} onValueChange={(v) => setAiProvider(v as any)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="gemini">Google Gemini</SelectItem>
                        <SelectItem value="openai_compatible">OpenAI-Compatible</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Default Model</Label>
                    <Input value={aiModel} onChange={(e) => setAiModel(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Daily Limit / User</Label>
                    <Input type="number" min={1} max={500} value={aiDailyLimit} onChange={(e) => setAiDailyLimit(e.target.value)} />
                  </div>
                  <Button type="button" size="sm" disabled={savingAiPolicy} onClick={handleSaveAiPolicy}>
                    {savingAiPolicy ? "Saving..." : "Save AI Policy"}
                  </Button>
                </div>
                <div className="flex flex-wrap gap-6 pt-1 text-xs">
                  <label className="flex items-center gap-2">
                    <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
                    <span>Platform AI Features Enabled</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <Switch checked={aiAllowUserKeys} onCheckedChange={setAiAllowUserKeys} />
                    <span>Allow Student BYO API Keys</span>
                  </label>
                </div>
              </div>
            )}

            {/* Breakdown by Feature & Top Users */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border p-3 space-y-2">
                <div className="font-semibold">Usage by Feature ({aiDays}d)</div>
                {(aiOverview.telemetry?.byFeature || []).length === 0 ? (
                  <p className="text-muted-foreground">No AI feature usage recorded in this window.</p>
                ) : (
                  <div className="space-y-1.5">
                    {(aiOverview.telemetry.byFeature || []).slice(0, 8).map((f: any) => (
                      <div key={f._id} className="flex items-center justify-between border-b last:border-0 pb-1">
                        <span className="font-medium capitalize">{String(f._id).replace(/_/g, " ")}</span>
                        <span className="text-muted-foreground">
                          {f.calls} reqs ({f.failed || 0} err) · {f.reportedTokens || 0} actual / {f.estimatedTokens || 0} est tok
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border p-3 space-y-2">
                <div className="font-semibold">Top Users by AI Requests ({aiDays}d)</div>
                {(aiOverview.telemetry?.topUsers || []).length === 0 ? (
                  <p className="text-muted-foreground">No user AI requests recorded in this window.</p>
                ) : (
                  <div className="space-y-1.5">
                    {(aiOverview.telemetry.topUsers || []).slice(0, 8).map((u: any, idx: number) => (
                      <div key={u._id || idx} className="flex items-center justify-between border-b last:border-0 pb-1">
                        <span className="font-medium">
                          {u.userName || "Student"}
                          {u.department ? ` (${u.department})` : ""}
                        </span>
                        <span className="text-muted-foreground">
                          {u.calls} reqs · {u.reportedTokens || 0} actual / {u.estimatedTokens || 0} est tok
                        </span>
                      </div>
                    ))}
                  </div>
                )}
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
  const [targetType, setTargetType] = useState("all");
  const [actorFilter, setActorFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [inspectLog, setInspectLog] = useState<any>(null);

  const load = useCallback(async (targetPage = 1) => {
    setLoading(true);
    try {
      const res = await fetchGovernanceAuditLogs({
        category,
        outcome,
        targetType,
        actor: actorFilter.trim() || undefined,
        action: actionFilter.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        q: q.trim() || undefined,
        page: targetPage,
        limit: 20,
      });
      setLogs(res.logs || []);
      setTotal(res.total || 0);
      setPage(res.page || 1);
      setPages(res.pages || 1);
    } catch {
      toast.error("Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [category, outcome, targetType, actorFilter, actionFilter, dateFrom, dateTo, q]);

  useEffect(() => {
    load(1);
  }, [load]);

  const openDetail = async (log: any) => {
    try {
      const res = await fetchGovernanceAuditLogDetail(log._id);
      setInspectLog(res.log || log);
    } catch {
      setInspectLog(log);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-primary" />
            Immutable Audit Logs ({total})
          </h2>
          <p className="text-sm text-muted-foreground">
            Append-only record of user verifications, suspensions, RBAC changes, moderation, placement, events, announcements, and AI configuration.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => load(1)}>
          <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh
        </Button>
      </div>

      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              placeholder="Search keywords..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load(1)}
            />
            <Input
              placeholder="Filter actor email or role..."
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
            />
            <Input
              placeholder="Filter action (e.g. role_assigned)..."
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            />
            <Select value={targetType} onValueChange={setTargetType}>
              <SelectTrigger><SelectValue placeholder="Target Entity" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Target Entities</SelectItem>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="opportunity">Opportunity</SelectItem>
                <SelectItem value="placement_drive">Placement Drive</SelectItem>
                <SelectItem value="event">Event</SelectItem>
                <SelectItem value="platform_announcement">Announcement</SelectItem>
                <SelectItem value="governance_report">Report</SelectItem>
                <SelectItem value="ai_provider_config">AI Config</SelectItem>
                <SelectItem value="institutional_config">Institution Config</SelectItem>
                <SelectItem value="community">Community</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="user">User Governance</SelectItem>
                <SelectItem value="rbac">RBAC &amp; Roles</SelectItem>
                <SelectItem value="content">Content Moderation</SelectItem>
                <SelectItem value="report">Reports</SelectItem>
                <SelectItem value="institution">Institution</SelectItem>
                <SelectItem value="placement">Placement</SelectItem>
                <SelectItem value="event">Events</SelectItem>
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
            <Input type="date" aria-label="Audit start date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <Input type="date" aria-label="Audit end date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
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
                <th className="p-3 text-right font-medium">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Loading audit records...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No matching audit entries found.</td></tr>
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
                    <td className="p-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => openDetail(l)}>
                        <Eye className="h-3.5 w-3.5 mr-1" /> View
                      </Button>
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

      <Dialog open={Boolean(inspectLog)} onOpenChange={(o) => !o && setInspectLog(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Audit Record Detail (Read-Only)</DialogTitle>
            <DialogDescription>
              Historical audit records are strictly immutable and sanitized against secret exposure.
            </DialogDescription>
          </DialogHeader>
          {inspectLog && (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded border p-2">
                  <div className="text-muted-foreground">Action</div>
                  <div className="font-semibold">{inspectLog.action}</div>
                </div>
                <div className="rounded border p-2">
                  <div className="text-muted-foreground">Outcome</div>
                  <div className="font-semibold capitalize">{inspectLog.outcome}</div>
                </div>
                <div className="rounded border p-2">
                  <div className="text-muted-foreground">Actor</div>
                  <div className="font-medium">{inspectLog.actorEmail || inspectLog.actorId?.email || "Admin"} ({inspectLog.actorRole})</div>
                </div>
                <div className="rounded border p-2">
                  <div className="text-muted-foreground">Timestamp</div>
                  <div className="font-medium">{new Date(inspectLog.createdAt).toISOString()}</div>
                </div>
              </div>
              <div className="rounded border p-2">
                <div className="text-muted-foreground">Target Entity</div>
                <div className="font-medium">{inspectLog.targetType}: {inspectLog.targetLabel || "—"} ({inspectLog.targetId})</div>
              </div>
              <div className="rounded border p-2">
                <div className="text-muted-foreground mb-1">Sanitized Metadata</div>
                <pre className="whitespace-pre-wrap break-all font-mono text-[11px] bg-muted/40 p-2 rounded">
                  {JSON.stringify(inspectLog.metadata || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. PHASE 11 PILOT ANALYTICS, MULTI-COLLEGE ONBOARDING & AMBASSADORS
// ---------------------------------------------------------------------------

export const GovernanceGrowthPilotPanel = ({
  hasPermission,
}: {
  hasPermission: (p: string) => boolean;
}) => {
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState<any>(null);
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [inquiries, setInquiries] = useState<any[]>([]);
  const [ambassadors, setAmbassadors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newContact, setNewContact] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [savingInst, setSavingInst] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [anRes, instRes, inqRes, ambRes] = await Promise.all([
        fetchGovernanceProductAnalytics({ days }).catch(() => null),
        hasPermission("manage_institutions")
          ? fetchGovernanceInstitutions().catch(() => ({ institutions: [] }))
          : Promise.resolve({ institutions: [] }),
        hasPermission("manage_institutions")
          ? fetchGovernanceInquiries().catch(() => ({ inquiries: [] }))
          : Promise.resolve({ inquiries: [] }),
        hasPermission("view_users")
          ? fetchGovernanceAmbassadors().catch(() => ({ ambassadors: [] }))
          : Promise.resolve({ ambassadors: [] }),
      ]);
      setAnalytics(anRes);
      setInstitutions(instRes.institutions || []);
      setInquiries(inqRes.inquiries || []);
      setAmbassadors(ambRes.ambassadors || []);
    } finally {
      setLoading(false);
    }
  }, [days, hasPermission]);

  useEffect(() => {
    load();
  }, [load]);

  const handleOnboardInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInst(true);
    try {
      await createGovernanceInstitution({
        name: newName,
        domain: newDomain,
        billingContact: newContact,
        adminEmail: newAdminEmail || undefined,
      });
      toast.success("Institution provisioned with isolated College Config.");
      setNewName("");
      setNewDomain("");
      setNewContact("");
      setNewAdminEmail("");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to provision institution.");
    } finally {
      setSavingInst(false);
    }
  };

  const handleAmbassadorDecision = async (id: string, status: "approved" | "paused") => {
    try {
      await updateGovernanceAmbassador(id, status);
      toast.success(`Ambassador marked ${status}.`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Action failed.");
    }
  };

  const handleInquiryStatus = async (id: string, status: string) => {
    try {
      await updateGovernanceInquiry(id, { status });
      toast.success(`Inquiry updated to ${status}.`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not update inquiry.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Pilot Adoption, Retention &amp; Multi-College Readiness</h2>
          <p className="text-xs text-muted-foreground">
            Privacy-conscious engagement metrics, onboarding drop-off funnel, multi-college tenants &amp; ambassador workflows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7d</SelectItem>
              <SelectItem value="30">Last 30d</SelectItem>
              <SelectItem value="90">Last 90d</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {analytics && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Registered Users</div><div className="text-2xl font-bold">{analytics.engagement.totalRegistered}</div><div className="text-[11px] text-muted-foreground">{analytics.engagement.pilotParticipants} pilot participants</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">WAU / MAU</div><div className="text-2xl font-bold">{analytics.engagement.wau} / {analytics.engagement.mau}</div><div className="text-[11px] text-muted-foreground">Stickiness: {analytics.engagement.stickinessPct !== null ? `${analytics.engagement.stickinessPct}%` : "Unavailable"}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Onboarding Rate</div><div className="text-2xl font-bold">{analytics.engagement.onboardingCompletionPct !== null ? `${analytics.engagement.onboardingCompletionPct}%` : "N/A"}</div><div className="text-[11px] text-muted-foreground">{analytics.engagement.completedOnboarding} completed</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Day-7 Retention</div><div className="text-2xl font-bold">{analytics.engagement.day7RetentionPct !== null ? `${analytics.engagement.day7RetentionPct}%` : "Unavailable"}</div><div className="text-[11px] text-muted-foreground">Cohort size: {analytics.engagement.day7CohortSize}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Attributed Signups</div><div className="text-2xl font-bold">{analytics.growth.referralsAttributedCount}</div><div className="text-[11px] text-muted-foreground">{analytics.growth.approvedAmbassadorsCount} approved ambassadors</div></CardContent></Card>
          </div>

          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Pilot Rollout &amp; Expansion Recommendation</CardTitle>
                <Badge className="uppercase">{String(analytics.pilotHealth.expansionRecommendation).replace(/_/g, " ")}</Badge>
              </div>
              <CardDescription>{analytics.pilotHealth.expansionReason}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <div>Open Bug Reports: {analytics.pilotHealth.openBugReportsCount} · Open Support Tickets: {analytics.pilotHealth.openTicketsCount}</div>
              <div>{analytics.measurementNote}</div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Module Adoption &amp; Underused Modules ({analytics.windowDays}d)</CardTitle>
                <CardDescription>Real database records created plus consented telemetry events per module.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {analytics.moduleBreakdown.map((m: any) => (
                  <div key={m.module} className="flex items-center justify-between border-b pb-1.5 last:border-b-0">
                    <div>
                      <span className="font-medium">{m.label}</span>
                      <span className="text-muted-foreground ml-2">({m.recordsCreated} records · {m.trackedEvents} events)</span>
                    </div>
                    <Badge variant={m.isUnderused ? "outline" : "secondary"}>
                      {m.isUnderused ? "Underused" : `${m.totalSignal} active`}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Onboarding Step Funnel</CardTitle>
                <CardDescription>Drop-off progression across the 7 onboarding stages.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {analytics.onboardingFunnel.map((s: any) => (
                  <div key={s.stepId} className="flex items-center justify-between border-b pb-1.5 last:border-b-0">
                    <span>{s.label}</span>
                    <span className="font-mono">
                      {s.completedCount} completed ({s.completionPct !== null ? `${s.completionPct}%` : "N/A"})
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {hasPermission("manage_institutions") && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Onboarded Institutions ({institutions.length})</CardTitle>
              <CardDescription>Multi-college tenant boundaries with scoped College Admin configs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 text-xs">
                {institutions.length === 0 ? (
                  <p className="text-muted-foreground">No separate Institution tenants created yet (using default single-campus config).</p>
                ) : (
                  institutions.map((inst) => (
                    <div key={inst._id} className="border rounded-lg p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">{inst.name}</div>
                        <div className="text-muted-foreground">{inst.domain} · {inst.actualUsersCount} users · seats {inst.seatsUsed}/{inst.seatLimit}</div>
                      </div>
                      <Badge variant="outline" className="capitalize">{inst.status}</Badge>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleOnboardInstitution} className="pt-3 border-t space-y-2.5">
                <div className="text-xs font-semibold">Provision New Institution Tenant</div>
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Institution Name" value={newName} onChange={(e) => setNewName(e.target.value)} required className="h-8 text-xs" />
                  <Input placeholder="Domain (college.edu)" value={newDomain} onChange={(e) => setNewDomain(e.target.value)} required className="h-8 text-xs" />
                  <Input placeholder="Contact Email" value={newContact} onChange={(e) => setNewContact(e.target.value)} required className="h-8 text-xs" />
                  <Input placeholder="Existing Admin Email (opt)" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} className="h-8 text-xs" />
                </div>
                <Button size="sm" type="submit" disabled={savingInst}>
                  {savingInst ? "Provisioning..." : "Create Institution"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Institutional Inquiries &amp; Ambassadors</CardTitle>
              <CardDescription>Campus onboarding requests and student outreach applications.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="font-semibold">Recent Campus Inquiries ({inquiries.length})</div>
                {inquiries.length === 0 ? (
                  <p className="text-muted-foreground">No institutional inquiries queued yet.</p>
                ) : (
                  inquiries.slice(0, 4).map((inq) => (
                    <div key={inq._id} className="border rounded-lg p-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{inq.institutionName} ({inq.domain || "no domain"})</div>
                        <div className="text-muted-foreground truncate">{inq.contactName} · {inq.contactEmail}</div>
                      </div>
                      <Select value={inq.status} onValueChange={(v) => handleInquiryStatus(inq._id, v)}>
                        <SelectTrigger className="w-28 h-7 text-[11px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new">New</SelectItem>
                          <SelectItem value="reviewing">Reviewing</SelectItem>
                          <SelectItem value="onboarding">Onboarding</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="declined">Declined</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ))
                )}
              </div>

              {hasPermission("manage_users") && (
                <div className="space-y-2 pt-2 border-t">
                  <div className="font-semibold">Campus Ambassadors ({ambassadors.length})</div>
                  {ambassadors.length === 0 ? (
                    <p className="text-muted-foreground">No ambassador applications yet.</p>
                  ) : (
                    ambassadors.slice(0, 5).map((amb) => (
                      <div key={amb._id} className="border rounded-lg p-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{amb.full_name || amb.email} ({amb.ambassadorStatus})</div>
                          <div className="text-muted-foreground truncate">
                            Referred: {amb.totalReferred} ({amb.onboardedReferred} onboarded)
                          </div>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          {amb.ambassadorStatus !== "approved" && (
                            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => handleAmbassadorDecision(amb._id, "approved")}>
                              Approve
                            </Button>
                          )}
                          {amb.ambassadorStatus === "approved" && (
                            <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => handleAmbassadorDecision(amb._id, "paused")}>
                              Pause
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
