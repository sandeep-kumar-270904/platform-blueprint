import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Archive, ArrowLeft, Check, Clock, FileCheck, Flag, History, Lock, RotateCcw, Trash2, X } from "lucide-react";
import { fetchModerationContentDetail, moderateContentItem } from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

type LifecycleAction = "approve" | "reject" | "flag" | "remove" | "archive" | "restore";

const ContentReviewPage: React.FC = () => {
  const { type = "", id = "" } = useParams<{ type: string; id: string }>();

  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchModerationContentDetail>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [actionModal, setActionModal] = useState<LifecycleAction | null>(null);
  const [reason, setReason] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!type || !id) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await fetchModerationContentDetail(type, id);
      setDetail(res);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to load content review item.");
    } finally {
      setLoading(false);
    }
  }, [type, id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConfirmModeration = async () => {
    if (!actionModal) return;
    try {
      setSubmitting(true);
      await moderateContentItem(type, id, { action: actionModal, reason: reason.trim(), internalNote: internalNote.trim() });
      toast.success(`Content ${actionModal} applied cleanly.`);
      setActionModal(null);
      setReason("");
      setInternalNote("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Moderation update failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const item = detail?.item;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-12 space-y-6 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
          <div>
            <Button variant="ghost" size="sm" className="-ml-2 mb-1" asChild>
              <Link to="/admin?section=content">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Content Queue
              </Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <FileCheck className="h-6 w-6 text-primary" />
              Content Approval &amp; Moderation Review
            </h1>
            <p className="text-sm text-muted-foreground">
              Review submission metadata, execute lifecycle transitions, and trace audit logs.
            </p>
          </div>
          {item && (
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" onClick={() => setActionModal("approve")}>
                <Check className="h-3.5 w-3.5 mr-1" /> Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActionModal("restore")}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActionModal("flag")}>
                <Flag className="h-3.5 w-3.5 mr-1" /> Flag
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActionModal("archive")}>
                <Archive className="h-3.5 w-3.5 mr-1" /> Archive
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActionModal("reject")}>
                <X className="h-3.5 w-3.5 mr-1" /> Reject
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setActionModal("remove")}>
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground animate-pulse">Loading content item...</div>
        ) : errorMsg || !item ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
              <p className="font-medium text-destructive">{errorMsg || "Content unavailable."}</p>
              <Button variant="outline" asChild>
                <Link to="/admin?section=content">Return to Content Queue</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <Badge variant="outline" className="uppercase text-[11px]">{type.replace("_", " ")}</Badge>
                  <Badge>{item.status}</Badge>
                  <Badge variant="secondary">{detail?.reportsCount ?? 0} linked governance reports</Badge>
                </div>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>
                  {item.subtitle || "Submitted content"} • Author: {item.author || "Member"}
                </CardDescription>
              </CardHeader>
              {item.excerpt && (
                <CardContent>
                  <div className="rounded-lg border p-3.5 bg-muted/20 text-sm whitespace-pre-wrap">{item.excerpt}</div>
                </CardContent>
              )}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  Moderation Audit History
                </CardTitle>
                <CardDescription>Actions and status transitions applied to this item</CardDescription>
              </CardHeader>
              <CardContent>
                {!detail?.auditHistory?.length ? (
                  <p className="text-sm text-muted-foreground">No moderation actions logged yet for this item.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.auditHistory.map((h: any) => (
                      <div key={h._id} className="rounded-lg border p-3 text-xs space-y-1 bg-muted/15">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{h.action}</span>
                          <span className="text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-muted-foreground">
                          Moderator: {h.actorEmail || h.actorRole} • Outcome: {h.outcome}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <Dialog open={Boolean(actionModal)} onOpenChange={(o) => !o && setActionModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="capitalize">Confirm Content {actionModal}</DialogTitle>
            <DialogDescription>
              Applies moderation status directly to the student-facing module and creates an immutable audit record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Moderation Reason (Visible to Author)</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for approval, flag, rejection, or removal..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Internal Moderator Note (Hidden from Students)</Label>
              <Textarea
                rows={2}
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Internal audit context..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionModal(null)}>Cancel</Button>
            <Button onClick={handleConfirmModeration} disabled={submitting}>
              {submitting ? "Updating..." : "Confirm Action"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ContentReviewPage;
