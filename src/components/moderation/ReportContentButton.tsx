import React, { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { submitContentReport } from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

interface ReportContentButtonProps {
  targetType: string;
  targetId: string;
  targetUserId?: string | null;
  targetTitle?: string;
  defaultCategory?: string;
  label?: string;
  variant?: "ghost" | "outline" | "secondary";
  size?: "sm" | "default" | "icon";
  className?: string;
}

const REPORT_CATEGORIES = [
  { value: "inappropriate_post", label: "Inappropriate Post or Content" },
  { value: "harassment", label: "Harassment or Abuse" },
  { value: "spam", label: "Spam or Self-Promotion" },
  { value: "misleading_opportunity", label: "Misleading Opportunity or Scam" },
  { value: "suspicious_account", label: "Suspicious or Impersonation Account" },
  { value: "inappropriate_resource", label: "Inappropriate Academic Resource" },
  { value: "community_misuse", label: "Misuse of Community Space" },
  { value: "policy_violation", label: "Other Policy Violation" },
];

export const ReportContentButton: React.FC<ReportContentButtonProps> = ({
  targetType,
  targetId,
  targetUserId,
  targetTitle = "",
  defaultCategory = "policy_violation",
  label = "Report",
  variant = "outline",
  size = "sm",
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(defaultCategory);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please provide a short reason for your report.");
      return;
    }
    setSubmitting(true);
    try {
      await submitContentReport({
        category,
        targetType,
        targetId,
        targetUserId,
        targetTitle,
        reason: reason.trim(),
        details: details.trim(),
      });
      toast.success("Report submitted confidentially to StudentHub moderators.");
      setReason("");
      setDetails("");
      setOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        onClick={() => setOpen(true)}
      >
        <Flag className="h-3.5 w-3.5 mr-1.5" />
        {label}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Content or Policy Concern</DialogTitle>
            <DialogDescription>
              Submit a confidential report to the moderation team. Your identity is never shown to the reported account.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="report-category">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="report-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-reason">Summary Reason</Label>
              <Input
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe the issue (required)"
                maxLength={300}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-details">Additional Context (Optional)</Label>
              <Textarea
                id="report-details"
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Include specific timestamps, quotes, or context for moderators..."
                maxLength={1500}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Submit Report
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
