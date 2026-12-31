import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Lock,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  fetchGovernanceReportDetail,
  fetchModeratorsList,
  updateReportLifecycle,
} from "@/hooks/useAdminGovernance";
import { sanitizeUrl } from "@/lib/safeUrl";
import { toast } from "sonner";

const MODERATABLE_CONTENT_TYPES = new Set([
  "note",
  "learning_resource",
  "community_post",
  "event",
  "opportunity",
  "interview_experience",
]);

const ReportDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchGovernanceReportDetail>> | null>(null);
  const [moderators, setModerators] = useState<Array<{ _id: string; name: string; governanceRole: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState("under_review");
  const [nextPriority, setNextPriority] = useState("medium");
  const [assignedMod, setAssignedMod] = useState("unassigned");
  const [internalNote, setInternalNote] = useState("");
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [saving, setSaving] = useState(false);

  const [resolveModal, setResolveModal] = useState<"resolved" | "dismissed" | null>(null);
  const [modalSummary, setModalSummary] = useState("");
  const [modalNote, setModalNote] = useState("");

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [repRes, modRes] = await Promise.all([
        fetchGovernanceReportDetail(id),
        fetchModeratorsList().catch(() => ({ moderators: [] })),
      ]);
      setDetail(repRes);
      setModerators(modRes.moderators || []);

      const r = repRes.report;
      setNextStatus(r.status || "submitted");
      setNextPriority(r.priority || "medium");
      setAssignedMod(r.assignedModeratorId?._id || "unassigned");
      setResolutionSummary(r.resolutionSummary || "");
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to load report details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveLifecycle = async (escalate = false) => {
    if (!id) return;
    try {
      setSaving(true);
      await updateReportLifecycle(id, {
        status: escalate ? undefined : nextStatus,
        priority: escalate ? "critical" : nextPriority,
        assignedModeratorId: assignedMod === "unassigned" ? null : assignedMod,
        internalNote: internalNote.trim() || undefined,
        resolutionSummary: resolutionSummary.trim() || undefined,
        escalate,
      });
      toast.success(escalate ? "Case escalated to critical attention." : "Report case updated.");
      setInternalNote("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update report case.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResolution = async () => {
    if (!id || !resolveModal) return;
    try {
      setSaving(true);
      await updateReportLifecycle(id, {
        status: resolveModal,
        resolutionSummary: modalSummary.trim() || (resolveModal === "resolved" ? "Resolved by moderator" : "Dismissed after review"),
        internalNote: modalNote.trim() || undefined,
      });
      toast.success(`Report marked as ${resolveModal}.`);
      setResolveModal(null);
      setModalSummary("");
      setModalNote("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Action failed.");
    } finally {
      setSaving(false);
    }
  };

  const report = detail?.report;
  const preview = detail?.targetPreview;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-12 space-y-6 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
          <div>
            <Button variant="ghost" size="sm" className="-ml-2 mb-1" asChild>
              <Link to="/admin?section=reports">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Moderation Center
              </Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-destructive" />
              Moderation Report Detail
            </h1>
            <p className="text-sm text-muted-foreground">
              Protected reporter workflow with assignment, internal traceability, and resolution timeline.
            </p>
          </div>
          {report && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => handleSaveLifecycle(true)} disabled={saving}>
                <AlertTriangle className="h-4 w-4 mr-1.5 text-amber-600" /> Escalate Case
              </Button>
              <Button
                size="sm"
                variant="default"
                onClick={() => {
                  setModalSummary(report.resolutionSummary || "");
                  setModalNote("");
                  setResolveModal("resolved");
                }}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" /> Resolve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setModalSummary(report.resolutionSummary || "");
                  setModalNote("");
                  setResolveModal("dismissed");
                }}
              >
                <XCircle className="h-4 w-4 mr-1.5" /> Dismiss
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground animate-pulse">Loading case file...</div>
        ) : errorMsg || !report ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
              <p className="font-medium text-destructive">{errorMsg || "Report unavailable."}</p>
              <Button variant="outline" asChild>
                <Link to="/admin?section=reports">Return to Moderation Center</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Case Content, Evidence & History */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <Badge variant="outline" className="uppercase text-[11px]">
                      {String(report.category || "policy_violation").replace("_", " ")}
                    </Badge>
                    <Badge variant={report.priority === "critical" || report.priority === "high" ? "destructive" : "secondary"}>
                      {report.priority} priority
                    </Badge>
                    <Badge>{report.status}</Badge>
                  </div>
                  <CardTitle className="text-lg">{report.reason}</CardTitle>
                  <CardDescription>
                    Submitted {report.createdAt ? new Date(report.createdAt).toLocaleString() : "—"} • Reporter:{" "}
                    <strong>{report.reporter?.label || "Protected Student"}</strong>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {report.details && (
                    <div className="rounded-lg border p-3 bg-muted/20">
                      <span className="text-xs font-semibold uppercase text-muted-foreground block mb-1">
                        Reporter Description
                      </span>
                      <p className="whitespace-pre-wrap">{report.details}</p>
                    </div>
                  )}

                  {Array.isArray(report.evidenceReferences) && report.evidenceReferences.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs uppercase text-muted-foreground">Evidence References</Label>
                      <div className="space-y-1.5">
                        {report.evidenceReferences.map((refStr: string, idx: number) => {
                          const safeHref = sanitizeUrl(refStr, { allowRelative: true });
                          return (
                            <div key={idx} className="text-xs rounded border px-2.5 py-2 flex items-center justify-between gap-2">
                              <span className="truncate font-mono">{refStr}</span>
                              {safeHref && (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary inline-flex items-center gap-1 shrink-0 hover:underline"
                                >
                                  Inspect <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Reported Content / Account Preview */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Reported Target Preview</CardTitle>
                    <CardDescription>
                      Target Type: {report.targetType} • ID: <span className="font-mono">{report.targetId}</span>
                    </CardDescription>
                  </div>
                  {MODERATABLE_CONTENT_TYPES.has(report.targetType) ? (
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/admin/moderation/content/${report.targetType}/${report.targetId}`}>
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Content Review
                      </Link>
                    </Button>
                  ) : (
                    report.targetType === "user" && (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/admin/users/${report.targetId}`}>
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Inspect Account
                        </Link>
                      </Button>
                    )
                  )}
                </CardHeader>
                <CardContent>
                  {preview ? (
                    <div className="rounded-lg border p-3.5 space-y-1.5 text-sm bg-muted/15">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{preview.title}</span>
                        <Badge variant="outline">{preview.status}</Badge>
                      </div>
                      {preview.subtitle && <p className="text-xs text-muted-foreground">{preview.subtitle}</p>}
                      {preview.excerpt && <p className="text-xs text-muted-foreground pt-1">{preview.excerpt}</p>}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Target preview unavailable (content may have been removed or belongs to an unsupported type).
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Status & Resolution History */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4 text-primary" />
                    Moderation &amp; Resolution History
                  </CardTitle>
                  <CardDescription>Full chronological lifecycle transitions and internal notes</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {Array.isArray(report.internalNotes) && report.internalNotes.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-xs uppercase text-muted-foreground">Internal Moderator Notes</Label>
                      {report.internalNotes.map((n: any, idx: number) => (
                        <div key={n._id || idx} className="rounded-lg border p-2.5 text-xs bg-amber-500/5">
                          <div className="flex justify-between gap-2 font-medium">
                            <span>{n.authorName || "Moderator"}</span>
                            <span className="text-muted-foreground">
                              {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">{n.note}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-xs uppercase text-muted-foreground">Lifecycle Transitions</Label>
                    {!report.statusHistory?.length ? (
                      <p className="text-xs text-muted-foreground">No transitions logged beyond initial submission.</p>
                    ) : (
                      <div className="space-y-2">
                        {[...report.statusHistory].reverse().map((h: any, idx: number) => (
                          <div key={h._id || idx} className="rounded-lg border p-2.5 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {h.action} ({h.fromStatus ? `${h.fromStatus} → ` : ""}{h.toStatus})
                              </span>
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Clock className="h-3 w-3" /> {new Date(h.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-muted-foreground">
                              By {h.actorName || h.actorRole} ({h.actorRole})
                            </p>
                            {h.reason && <p className="text-foreground">Summary: {h.reason}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Moderator Triage & Assignment Controls */}
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-primary" />
                    Case Controls
                  </CardTitle>
                  <CardDescription>Assign moderator, adjust priority, and record internal notes.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Lifecycle Status</Label>
                    <Select value={nextStatus} onValueChange={setNextStatus}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="submitted">Submitted</SelectItem>
                        <SelectItem value="under_review">Under Review</SelectItem>
                        <SelectItem value="assigned">Assigned</SelectItem>
                        <SelectItem value="action_required">Action Required</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="dismissed">Dismissed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Priority</Label>
                    <Select value={nextPriority} onValueChange={setNextPriority}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Assigned Moderator</Label>
                    <Select value={assignedMod} onValueChange={setAssignedMod}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {moderators.map((m) => (
                          <SelectItem key={m._id} value={m._id}>
                            {m.name} ({m.governanceRole})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-internal-note">Add Internal Note</Label>
                    <Textarea
                      id="detail-internal-note"
                      rows={3}
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      placeholder="Traceability note (hidden from students)..."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="detail-res-summary">Resolution Summary</Label>
                    <Textarea
                      id="detail-res-summary"
                      rows={2}
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                      placeholder="Final outcome or guidance..."
                    />
                  </div>

                  <Button className="w-full" onClick={() => handleSaveLifecycle(false)} disabled={saving}>
                    {saving ? "Saving..." : "Save Case Update"}
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Resolve / Dismiss Confirmation Dialog */}
      <Dialog open={Boolean(resolveModal)} onOpenChange={(o) => !o && setResolveModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">
              Confirm Report {resolveModal === "resolved" ? "Resolution" : "Dismissal"}
            </DialogTitle>
            <DialogDescription>
              Closing this case updates the report lifecycle, notifies the reporter cleanly without leaking internal notes, and writes an audit record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Resolution Summary</Label>
              <Textarea
                rows={2}
                value={modalSummary}
                onChange={(e) => setModalSummary(e.target.value)}
                placeholder="Summarize findings and actions taken..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Internal Moderator Note (Optional)</Label>
              <Textarea
                rows={2}
                value={modalNote}
                onChange={(e) => setModalNote(e.target.value)}
                placeholder="Internal audit details..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveModal(null)}>Cancel</Button>
            <Button onClick={handleConfirmResolution} disabled={saving}>
              Confirm {resolveModal === "resolved" ? "Resolve" : "Dismiss"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ReportDetailPage;
