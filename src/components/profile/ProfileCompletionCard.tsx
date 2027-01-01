import React from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ProfileCompletionSummary } from "@/hooks/usePhase9Ux";
import { AlertCircle, ArrowUpRight, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";

interface ProfileCompletionCardProps {
  completion: ProfileCompletionSummary | null;
  institutionVerified?: boolean;
  compact?: boolean;
}

export const ProfileCompletionCard: React.FC<ProfileCompletionCardProps> = ({
  completion,
  institutionVerified = false,
  compact = false,
}) => {
  if (!completion) return null;

  const coreSections = completion.sections.filter((s) => !s.optional);
  const optionalSections = completion.sections.filter((s) => s.optional);
  const missingCore = coreSections.filter((s) => !s.completed);

  return (
    <Card className="border-primary/20">
      <CardHeader className={compact ? "pb-3" : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <span>Profile Completion</span>
              <Badge variant={completion.percentage === 100 ? "default" : "secondary"}>
                {completion.percentage}% Core Complete
              </Badge>
            </CardTitle>
            <CardDescription className="mt-1">
              {completion.completedCount} of {completion.totalCoreCount} core sections complete
              {completion.optionalTotalCount > 0 &&
                ` · ${completion.optionalCompletedCount}/${completion.optionalTotalCount} optional enhancements added`}
            </CardDescription>
          </div>

          <Badge
            variant="outline"
            className={
              institutionVerified
                ? "gap-1 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                : "gap-1 text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10"
            }
          >
            {institutionVerified ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Institutional Profile
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                Self-Reported (Pending Verification)
              </>
            )}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Progress value={completion.percentage} aria-label="Core profile completion percentage" />

        {missingCore.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Missing Core Sections
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {missingCore.map((sec) => (
                <Link
                  key={sec.id}
                  to={sec.href}
                  className="flex items-start justify-between gap-2 rounded-lg border p-2.5 hover:border-primary/50 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span>{sec.label}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      Missing: {sec.missingFields.join(", ")}
                    </p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>All core profile sections are complete.</span>
          </div>
        )}

        {!compact && optionalSections.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Optional Enhancements
            </p>
            <div className="flex flex-wrap gap-2">
              {optionalSections.map((sec) => (
                <Link
                  key={sec.id}
                  to={sec.href}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs border transition-colors ${
                    sec.completed
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-muted/40 text-muted-foreground border-border hover:text-foreground hover:border-primary/40"
                  }`}
                >
                  {sec.completed ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <span>+</span>
                  )}
                  <span>{sec.label}</span>
                  <span className="text-[10px] opacity-75">(Optional)</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {!institutionVerified && (
          <p className="text-[11px] text-muted-foreground">
            Self-reported college and department details help personalize StudentHub, and remain separate from{" "}
            <Link to="/settings/account" className="text-primary underline underline-offset-2">
              official institutional verification
            </Link>
            .
          </p>
        )}
      </CardContent>
    </Card>
  );
};
