import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Calendar, Edit3, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface PlacementDriveRoundsEditorProps {
  drive: any;
  onUpdated: (updatedDrive: any) => void;
}

const STAGE_OPTIONS = [
  { value: "registration", label: "Registration" },
  { value: "resume_screening", label: "Resume Screening" },
  { value: "aptitude_test", label: "Aptitude Test" },
  { value: "technical_assessment", label: "Technical Assessment" },
  { value: "coding_round", label: "Coding Round" },
  { value: "group_discussion", label: "Group Discussion" },
  { value: "technical_interview", label: "Technical Interview" },
  { value: "hr_interview", label: "HR Interview" },
  { value: "final_selection", label: "Final Selection" },
];

export const PlacementDriveRoundsEditor: React.FC<PlacementDriveRoundsEditorProps> = ({ drive, onUpdated }) => {
  const [editDriveOpen, setEditDriveOpen] = useState(false);
  const [roundsOpen, setRoundsOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [status, setStatus] = useState(drive.status || "open");
  const [deadline, setDeadline] = useState(
    drive.applicationDeadline ? new Date(drive.applicationDeadline).toISOString().slice(0, 10) : ""
  );
  const [eligibleDepartments, setEligibleDepartments] = useState((drive.eligibleDepartments || []).join(", "));
  const [eligibleYears, setEligibleYears] = useState((drive.eligibleAcademicYears || []).join(", "));
  const [minCgpa, setMinCgpa] = useState(drive.minCgpa !== null && drive.minCgpa !== undefined ? String(drive.minCgpa) : "");
  const [maxBacklogs, setMaxBacklogs] = useState(
    drive.maxBacklogs !== null && drive.maxBacklogs !== undefined ? String(drive.maxBacklogs) : ""
  );

  const [rounds, setRounds] = useState<any[]>(() =>
    (drive.rounds || []).map((r: any, i: number) => ({
      roundNumber: r.roundNumber || i + 1,
      name: r.name || `Round ${i + 1}`,
      stageType: r.stageType || "registration",
      scheduledAt: r.scheduledAt ? new Date(r.scheduledAt).toISOString().slice(0, 16) : "",
      locationOrLink: r.locationOrLink || "",
      status: r.status || "upcoming",
    }))
  );
  const [notifyStudents, setNotifyStudents] = useState(false);

  const syncFromDrive = () => {
    setStatus(drive.status || "open");
    setDeadline(drive.applicationDeadline ? new Date(drive.applicationDeadline).toISOString().slice(0, 10) : "");
    setEligibleDepartments((drive.eligibleDepartments || []).join(", "));
    setEligibleYears((drive.eligibleAcademicYears || []).join(", "));
    setMinCgpa(drive.minCgpa !== null && drive.minCgpa !== undefined ? String(drive.minCgpa) : "");
    setMaxBacklogs(drive.maxBacklogs !== null && drive.maxBacklogs !== undefined ? String(drive.maxBacklogs) : "");
    setRounds(
      (drive.rounds || []).map((r: any, i: number) => ({
        roundNumber: r.roundNumber || i + 1,
        name: r.name || `Round ${i + 1}`,
        stageType: r.stageType || "registration",
        scheduledAt: r.scheduledAt ? new Date(r.scheduledAt).toISOString().slice(0, 16) : "",
        locationOrLink: r.locationOrLink || "",
        status: r.status || "upcoming",
      }))
    );
  };

  const handleSaveDrive = async () => {
    setSaving(true);
    try {
      const res = await api.put(`/placement-drives/${drive._id}`, {
        status,
        applicationDeadline: deadline || undefined,
        eligibleDepartments: eligibleDepartments.split(",").map((s) => s.trim()).filter(Boolean),
        eligibleAcademicYears: eligibleYears.split(",").map((s) => s.trim()).filter(Boolean),
        minCgpa: minCgpa !== "" ? Number(minCgpa) : null,
        maxBacklogs: maxBacklogs !== "" ? Number(maxBacklogs) : null,
      });
      toast.success("Placement drive details updated");
      setEditDriveOpen(false);
      onUpdated(res.data.drive);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update drive");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRounds = async () => {
    if (rounds.length === 0) {
      toast.error("At least one recruitment round is required");
      return;
    }
    setSaving(true);
    try {
      const res = await api.patch(`/placement-drives/${drive._id}/rounds`, {
        rounds: rounds.map((r, idx) => ({
          roundNumber: idx + 1,
          name: r.name,
          stageType: r.stageType,
          scheduledAt: r.scheduledAt ? new Date(r.scheduledAt).toISOString() : undefined,
          locationOrLink: r.locationOrLink,
          status: r.status,
        })),
        notifyStudents,
      });
      toast.success("Recruitment schedule updated");
      setRoundsOpen(false);
      onUpdated(res.data.drive);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update rounds schedule");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            Drive Eligibility &amp; Recruitment Rounds
          </CardTitle>
          <CardDescription>
            Status: <span className="capitalize font-medium">{String(drive.status || "open").replace("_", " ")}</span>
            {drive.applicationDeadline ? ` · Deadline ${new Date(drive.applicationDeadline).toLocaleDateString()}` : ""}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              syncFromDrive();
              setEditDriveOpen(true);
            }}
          >
            <Edit3 className="h-3.5 w-3.5 mr-1" /> Edit Eligibility
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              syncFromDrive();
              setRoundsOpen(true);
            }}
          >
            Manage Rounds ({(drive.rounds || []).length})
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">
            Depts: {drive.eligibleDepartments?.length ? drive.eligibleDepartments.join(", ") : "All"}
          </Badge>
          {drive.minCgpa !== null && drive.minCgpa !== undefined && (
            <Badge variant="outline">Min CGPA: {drive.minCgpa}</Badge>
          )}
          {drive.maxBacklogs !== null && drive.maxBacklogs !== undefined && (
            <Badge variant="outline">Max Backlogs: {drive.maxBacklogs}</Badge>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-2">
          {(drive.rounds || []).map((r: any, idx: number) => (
            <div key={idx} className="rounded-md border p-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between font-medium">
                <span>{r.roundNumber}. {r.name}</span>
                <Badge variant={r.status === "active" ? "default" : "secondary"} className="text-[10px] capitalize">
                  {r.status || "upcoming"}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                {r.scheduledAt ? new Date(r.scheduledAt).toLocaleString() : "Schedule TBD"}
                {r.locationOrLink ? ` · ${r.locationOrLink}` : ""}
              </p>
            </div>
          ))}
        </div>

        {(drive.announcements || []).length > 0 && (
          <div className="pt-2 border-t space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Recent Drive Announcements</p>
            {(drive.announcements || []).slice(0, 3).map((ann: any, i: number) => (
              <div key={i} className="text-xs rounded border px-2.5 py-1.5 bg-muted/30">
                <span className="font-medium">{ann.title}:</span> {ann.message}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Edit Drive Eligibility Dialog */}
      <Dialog open={editDriveOpen} onOpenChange={setEditDriveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Placement Drive &amp; Eligibility</DialogTitle>
            <DialogDescription>{drive.company} — {drive.role}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Drive Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Application Deadline</Label>
                <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Eligible Departments (comma-separated)</Label>
              <Input value={eligibleDepartments} onChange={(e) => setEligibleDepartments(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Eligible Batches / Academic Years</Label>
              <Input value={eligibleYears} onChange={(e) => setEligibleYears(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Min CGPA</Label>
                <Input type="number" step="0.1" value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Max Backlogs</Label>
                <Input type="number" value={maxBacklogs} onChange={(e) => setMaxBacklogs(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDriveOpen(false)}>Cancel</Button>
            <Button disabled={saving} onClick={handleSaveDrive}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recruitment Rounds Scheduler Dialog */}
      <Dialog open={roundsOpen} onOpenChange={setRoundsOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Recruitment Rounds &amp; Schedule</DialogTitle>
            <DialogDescription>{drive.company} — {drive.role}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {rounds.map((r, idx) => (
              <div key={idx} className="rounded-md border p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Round {idx + 1}</span>
                  {rounds.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-destructive"
                      onClick={() => setRounds((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">Round Name</Label>
                    <Input
                      value={r.name}
                      onChange={(e) =>
                        setRounds((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Stage Type</Label>
                    <Select
                      value={r.stageType}
                      onValueChange={(v) =>
                        setRounds((prev) => prev.map((it, i) => (i === idx ? { ...it, stageType: v } : it)))
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STAGE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={r.status}
                      onValueChange={(v) =>
                        setRounds((prev) => prev.map((it, i) => (i === idx ? { ...it, status: v } : it)))
                      }
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upcoming">Upcoming</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">Scheduled Date &amp; Time</Label>
                    <Input
                      type="datetime-local"
                      value={r.scheduledAt}
                      onChange={(e) =>
                        setRounds((prev) => prev.map((it, i) => (i === idx ? { ...it, scheduledAt: e.target.value } : it)))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Venue or Assessment Link</Label>
                    <Input
                      value={r.locationOrLink}
                      placeholder="Auditorium A or https://..."
                      onChange={(e) =>
                        setRounds((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, locationOrLink: e.target.value } : it))
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRounds((prev) => [
                  ...prev,
                  {
                    roundNumber: prev.length + 1,
                    name: `Round ${prev.length + 1}`,
                    stageType: "technical_interview",
                    scheduledAt: "",
                    locationOrLink: "",
                    status: "upcoming",
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Round
            </Button>

            <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer">
              <Checkbox checked={notifyStudents} onCheckedChange={(v) => setNotifyStudents(Boolean(v))} />
              <span>Notify registered candidates about this schedule update</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoundsOpen(false)}>Cancel</Button>
            <Button disabled={saving} onClick={handleSaveRounds}>Save Rounds Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
