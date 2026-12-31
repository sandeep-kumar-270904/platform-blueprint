import React, { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  History,
  Plus,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  createAdminOpportunity,
  fetchAdminOpportunities,
  fetchAdminOpportunityHistory,
  fetchPublicInstitutionalConfig,
  InstitutionalStructure,
  updateAdminOpportunity,
} from "@/hooks/useAdminGovernance";

interface OpportunityReviewPanelProps {
  onStatusChanged?: () => void;
}

const STATUS_BADGE_MAP: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  published: "default",
  approved: "secondary",
  pending_review: "outline",
  under_review: "outline",
  rejected: "destructive",
  closed: "secondary",
  archived: "outline",
  draft: "outline",
};

export const OpportunityReviewPanel: React.FC<OpportunityReviewPanelProps> = ({ onStatusChanged }) => {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [institution, setInstitution] = useState<InstitutionalStructure | null>(null);

  // Create opportunity dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newLocation, setNewLocation] = useState("On Campus");
  const [newWorkMode, setNewWorkMode] = useState("onsite");
  const [newJobType, setNewJobType] = useState("campus-placement");
  const [newDeadline, setNewDeadline] = useState("");
  const [newDepts, setNewDepts] = useState("");
  const [newYears, setNewYears] = useState("");
  const [newMinCgpa, setNewMinCgpa] = useState("");
  const [newMaxBacklogs, setNewMaxBacklogs] = useState("");
  const [newVerificationLevel, setNewVerificationLevel] = useState("verified_organization");
  const [newStatus, setNewStatus] = useState("published");
  const [newDesc, setNewDesc] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit / Eligibility modal
  const [editJob, setEditJob] = useState<any>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDepts, setEditDepts] = useState("");
  const [editYears, setEditYears] = useState("");
  const [editMinCgpa, setEditMinCgpa] = useState("");
  const [editMaxBacklogs, setEditMaxBacklogs] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editVerification, setEditVerification] = useState("verified_organization");
  const [editOfficialUrl, setEditOfficialUrl] = useState("");

  // Reject modal
  const [rejectJob, setRejectJob] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");

  // History modal
  const [historyData, setHistoryData] = useState<{ job: any; auditLogs: any[] } | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAdminOpportunities({
        status: statusFilter,
        q: search.trim() || undefined,
        limit: 30,
      });
      setJobs(res.jobs || []);
    } catch {
      toast.error("Failed to load opportunities queue");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    fetchPublicInstitutionalConfig().then(setInstitution).catch(() => {});
  }, []);

  const handleStatusTransition = async (job: any, nextStatus: string, reason = "") => {
    try {
      await updateAdminOpportunity(job._id, { status: nextStatus, reason });
      toast.success(`Opportunity marked as ${nextStatus.replace("_", " ")}`);
      await loadJobs();
      onStatusChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update opportunity status");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createAdminOpportunity({
        title: newTitle,
        companyName: newCompany,
        location: newLocation,
        workMode: newWorkMode,
        jobType: newJobType,
        applicationDeadline: newDeadline || undefined,
        eligibleDepartments: newDepts.split(",").map((s) => s.trim()).filter(Boolean),
        eligibleAcademicYears: newYears.split(",").map((s) => s.trim()).filter(Boolean),
        minCgpa: newMinCgpa ? Number(newMinCgpa) : undefined,
        maxBacklogs: newMaxBacklogs !== "" ? Number(newMaxBacklogs) : undefined,
        verificationLevel: newVerificationLevel,
        status: newStatus,
        description: newDesc,
      });
      toast.success("Official opportunity saved");
      setCreateOpen(false);
      setNewTitle("");
      setNewCompany("");
      setNewDesc("");
      await loadJobs();
      onStatusChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not create opportunity");
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (job: any) => {
    setEditJob(job);
    setEditTitle(job.title || "");
    setEditDepts((job.eligibility?.departments || []).join(", "));
    setEditYears((job.eligibility?.academicYears || []).join(", "));
    setEditMinCgpa(job.eligibility?.minCgpa !== undefined && job.eligibility?.minCgpa !== null ? String(job.eligibility.minCgpa) : "");
    setEditMaxBacklogs(job.eligibility?.maxBacklogs !== undefined && job.eligibility?.maxBacklogs !== null ? String(job.eligibility.maxBacklogs) : "");
    setEditDeadline(job.applicationDeadline ? new Date(job.applicationDeadline).toISOString().slice(0, 10) : "");
    setEditVerification(job.verification?.level || "awaiting_verification");
    setEditOfficialUrl(job.verification?.officialSourceUrl || "");
  };

  const handleSaveEdit = async () => {
    if (!editJob) return;
    setSubmitting(true);
    try {
      await updateAdminOpportunity(editJob._id, {
        title: editTitle,
        applicationDeadline: editDeadline || null,
        eligibility: {
          departments: editDepts.split(",").map((s) => s.trim()).filter(Boolean),
          academicYears: editYears.split(",").map((s) => s.trim()).filter(Boolean),
          minCgpa: editMinCgpa !== "" ? Number(editMinCgpa) : null,
          maxBacklogs: editMaxBacklogs !== "" ? Number(editMaxBacklogs) : null,
        },
        verification: {
          level: editVerification,
          officialSourceUrl: editOfficialUrl,
        },
      });
      toast.success("Opportunity eligibility and verification updated");
      setEditJob(null);
      await loadJobs();
      onStatusChanged?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update opportunity");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectJob || !rejectReason.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    await handleStatusTransition(rejectJob, "rejected", rejectReason.trim());
    setRejectJob(null);
    setRejectReason("");
  };

  const openHistory = async (job: any) => {
    try {
      const data = await fetchAdminOpportunityHistory(job._id);
      setHistoryData(data);
    } catch {
      toast.error("Failed to load publication history");
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Opportunity Approval &amp; Eligibility Review Queue
          </CardTitle>
          <CardDescription>
            Review submitted postings, verify official employer details, configure academic eligibility, and maintain publication audit trails.
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5 shrink-0">
          <Plus className="h-4 w-4" /> Publish Opportunity
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              className="pl-9"
              placeholder="Search role, company, location, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-52">
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending Review</SelectItem>
              <SelectItem value="approved">Approved (Ready)</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Drafts</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading opportunities queue...</p>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No opportunities match the current filter.</p>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <div key={job._id} className="rounded-lg border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{job.title}</span>
                    <Badge variant={STATUS_BADGE_MAP[job.status] || "outline"} className="capitalize">
                      {String(job.status || "published").replace("_", " ")}
                    </Badge>
                    <Badge variant="outline" className="text-[11px] gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {String(job.verification?.level || "awaiting_verification").replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {job.company?.name || "Employer"} · {job.location || "Remote"} · {job.jobType} · {job.applicantCount || 0} applications
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Eligibility: {job.eligibility?.departments?.length ? job.eligibility.departments.join(", ") : "All depts"}
                    {job.eligibility?.minCgpa ? ` · Min CGPA ${job.eligibility.minCgpa}` : ""}
                    {job.applicationDeadline ? ` · Deadline ${new Date(job.applicationDeadline).toLocaleDateString()}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(job.status === "pending_review" || job.status === "under_review" || job.status === "draft") && (
                    <Button size="sm" variant="outline" onClick={() => handleStatusTransition(job, "approved")}>
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Approve
                    </Button>
                  )}
                  {job.status !== "published" && (
                    <Button size="sm" onClick={() => handleStatusTransition(job, "published")}>
                      Publish
                    </Button>
                  )}
                  {job.status !== "rejected" && job.status !== "archived" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => {
                        setRejectJob(job);
                        setRejectReason("");
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                    </Button>
                  )}
                  {job.status === "published" && (
                    <Button size="sm" variant="outline" onClick={() => handleStatusTransition(job, "closed")}>
                      Close
                    </Button>
                  )}
                  {job.status !== "archived" && (
                    <Button size="sm" variant="ghost" onClick={() => handleStatusTransition(job, "archived")}>
                      <Archive className="h-3.5 w-3.5 mr-1" /> Archive
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => openEditModal(job)}>
                    <Edit3 className="h-3.5 w-3.5 mr-1" /> Eligibility
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openHistory(job)}>
                    <History className="h-3.5 w-3.5 mr-1" /> History
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Create Opportunity Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Publish Official Opportunity</DialogTitle>
            <DialogDescription>
              Create or publish a verified opportunity directly from Placement Administration.
              {institution?.departments?.length ? ` Configured departments: ${institution.departments.map((d) => d.code).join(", ")}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Role Title *</Label>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder="Software Engineer Intern" />
              </div>
              <div className="space-y-1">
                <Label>Company *</Label>
                <Input value={newCompany} onChange={(e) => setNewCompany(e.target.value)} required placeholder="Acme Systems" />
              </div>
              <div className="space-y-1">
                <Label>Location</Label>
                <Input value={newLocation} onChange={(e) => setNewLocation(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Application Deadline</Label>
                <Input type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Work Mode</Label>
                <Select value={newWorkMode} onValueChange={setNewWorkMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="onsite">Onsite</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Opportunity Type</Label>
                <Select value={newJobType} onValueChange={setNewJobType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="campus-placement">Campus Placement</SelectItem>
                    <SelectItem value="internship">Internship</SelectItem>
                    <SelectItem value="full-time">Full-time</SelectItem>
                    <SelectItem value="graduate-trainee">Graduate Trainee</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Eligible Departments (comma-separated)</Label>
                <Input value={newDepts} onChange={(e) => setNewDepts(e.target.value)} placeholder="CSE, ECE" />
              </div>
              <div className="space-y-1">
                <Label>Eligible Batches / Years</Label>
                <Input value={newYears} onChange={(e) => setNewYears(e.target.value)} placeholder="2026, 2027" />
              </div>
              <div className="space-y-1">
                <Label>Min CGPA</Label>
                <Input type="number" step="0.1" value={newMinCgpa} onChange={(e) => setNewMinCgpa(e.target.value)} placeholder="7.0" />
              </div>
              <div className="space-y-1">
                <Label>Max Backlogs</Label>
                <Input type="number" value={newMaxBacklogs} onChange={(e) => setNewMaxBacklogs(e.target.value)} placeholder="0" />
              </div>
              <div className="space-y-1">
                <Label>Verification Status</Label>
                <Select value={newVerificationLevel} onValueChange={setNewVerificationLevel}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="verified_organization">Verified Organization</SelectItem>
                    <SelectItem value="official_source_linked">Official Source Linked</SelectItem>
                    <SelectItem value="organizer_provided">Organizer Provided</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Initial Publication Status</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Published Now</SelectItem>
                    <SelectItem value="approved">Approved (Pre-publish)</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Description *</Label>
              <Textarea rows={3} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? "Saving..." : "Save Opportunity"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Eligibility & Verification Modal */}
      <Dialog open={Boolean(editJob)} onOpenChange={(o) => !o && setEditJob(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Opportunity Eligibility &amp; Verification</DialogTitle>
            <DialogDescription>{editJob?.company?.name} — {editJob?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Title</Label>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Departments (comma-separated)</Label>
                <Input value={editDepts} onChange={(e) => setEditDepts(e.target.value)} placeholder="CSE, ECE" />
              </div>
              <div className="space-y-1">
                <Label>Academic Years / Batches</Label>
                <Input value={editYears} onChange={(e) => setEditYears(e.target.value)} placeholder="2026, 2027" />
              </div>
              <div className="space-y-1">
                <Label>Min CGPA</Label>
                <Input type="number" step="0.1" value={editMinCgpa} onChange={(e) => setEditMinCgpa(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Max Backlogs</Label>
                <Input type="number" value={editMaxBacklogs} onChange={(e) => setEditMaxBacklogs(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Application Deadline</Label>
                <Input type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Verification Level</Label>
                <Select value={editVerification} onValueChange={setEditVerification}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="verified_organization">Verified Organization</SelectItem>
                    <SelectItem value="official_source_linked">Official Source Linked</SelectItem>
                    <SelectItem value="organizer_provided">Organizer Provided</SelectItem>
                    <SelectItem value="awaiting_verification">Awaiting Verification</SelectItem>
                    <SelectItem value="under_review">Under Review</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Official Source URL</Label>
              <Input value={editOfficialUrl} onChange={(e) => setEditOfficialUrl(e.target.value)} placeholder="https://careers.company.com/role" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditJob(null)}>Cancel</Button>
            <Button type="button" disabled={submitting} onClick={handleSaveEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Reason Modal */}
      <Dialog open={Boolean(rejectJob)} onOpenChange={(o) => !o && setRejectJob(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Opportunity</DialogTitle>
            <DialogDescription>Provide a clear reason recorded in the publication history and sent to the submitter.</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Missing official verification or unclear compensation details..." />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejectJob(null)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={handleConfirmReject}>Confirm Rejection</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publication History Modal */}
      <Dialog open={Boolean(historyData)} onOpenChange={(o) => !o && setHistoryData(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Publication History</DialogTitle>
            <DialogDescription>{historyData?.job?.title} ({historyData?.job?.company?.name})</DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 text-xs">
            {(historyData?.job?.publicationHistory || []).length === 0 ? (
              <p className="text-muted-foreground">No status transitions recorded yet.</p>
            ) : (
              [...(historyData?.job?.publicationHistory || [])].reverse().map((entry: any, i: number) => (
                <div key={i} className="rounded-md border p-2.5 space-y-1">
                  <div className="flex items-center justify-between font-medium">
                    <span>{entry.fromStatus ? `${entry.fromStatus} -> ${entry.toStatus}` : entry.toStatus}</span>
                    <span className="text-muted-foreground">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}</span>
                  </div>
                  <p className="text-muted-foreground">
                    By {entry.actorName || "Administrator"} ({entry.actorRole || "admin"}) · Action: {entry.action}
                  </p>
                  {entry.reason && <p className="text-foreground">Reason: {entry.reason}</p>}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
