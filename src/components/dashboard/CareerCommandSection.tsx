import React, { useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Bookmark,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  GraduationCap,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { ApplicationStatusBadge, EligibilityBadge } from "@/components/opportunities/OpportunityHelpers";

export interface CareerOverviewData {
  recommendedOpportunities?: Array<any>;
  applicationsSummary?: {
    activeCount: number;
    totalCount: number;
    stageCounts: Record<string, number>;
    upcomingAssessments: Array<any>;
    upcomingInterviews: Array<any>;
    recentUpdates: Array<any>;
  };
  placementDrives?: Array<any>;
  profileCompletion?: {
    missingItems: string[];
    hasResume: boolean;
    resumesCount: number;
    skillsCount: number;
    projectsCount: number;
    visibility: string;
  };
  preparationProgress?: {
    activePlansCount: number;
    totalTasks: number;
    completedTasks: number;
    recentPlans: Array<any>;
  };
  alumniMentorship?: {
    suggestions: Array<any>;
    pendingRequestsCount: number;
    acceptedConnectionsCount: number;
  };
  careerReminders?: Array<{
    id: string;
    kind: string;
    title: string;
    date: string;
    href: string;
  }>;
}

export const CareerCommandSection: React.FC<{
  career?: CareerOverviewData | null;
  onRefresh?: () => void;
}> = ({ career, onRefresh }) => {
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>({});

  const recommended = career?.recommendedOpportunities || [];
  const apps = career?.applicationsSummary;
  const drives = career?.placementDrives || [];
  const profile = career?.profileCompletion;
  const prep = career?.preparationProgress;
  const alumni = career?.alumniMentorship;
  const reminders = career?.careerReminders || [];

  const handleQuickSave = async (e: React.MouseEvent, jobId: string, currentSaved: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (currentSaved) {
        await api.delete(`/opportunities/${jobId}/save`);
        setSavedOverrides((prev) => ({ ...prev, [jobId]: false }));
        toast.success("Removed from saved opportunities");
      } else {
        await api.post(`/opportunities/${jobId}/save`);
        setSavedOverrides((prev) => ({ ...prev, [jobId]: true }));
        toast.success("Saved opportunity");
      }
      onRefresh?.();
    } catch {
      toast.error("Could not update saved opportunity");
    }
  };

  return (
    <div className="rounded-[24px] bg-white dark:bg-card border border-slate-100 dark:border-white/10 p-5 sm:p-6 shadow-[0_6px_28px_-8px_rgba(15,23,42,0.06)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Briefcase className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Opportunities, Placements &amp; Career
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Matched roles, active applications, drives, prep plans &amp; alumni connections
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" asChild>
            <Link to="/opportunities/applications">
              <ClipboardList className="h-3.5 w-3.5 mr-1" /> Applications ({apps?.activeCount ?? 0})
            </Link>
          </Button>
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" asChild>
            <Link to="/opportunities">
              Explore All <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Link>
          </Button>
        </div>
      </div>

      {/* A. Recommended Opportunities */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recommended Opportunities</h3>
          <Link to="/opportunities?tab=recommended" className="text-xs text-primary hover:underline">See recommendations</Link>
        </div>
        {recommended.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No open recommendations yet"
            description="Complete your Career Profile skills or explore open internships and graduate opportunities."
            actionLabel="Browse Opportunities"
            onAction={() => { window.location.assign("/opportunities"); }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recommended.slice(0, 4).map((opp) => {
              const isSaved = savedOverrides[opp._id] !== undefined ? savedOverrides[opp._id] : Boolean(opp.isSaved);
              return (
                <Link
                  key={opp._id}
                  to={`/opportunities/${opp._id}`}
                  className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">{opp.title}</p>
                      <p className="text-xs text-slate-500 truncate">{opp.company?.name} · {opp.location}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={isSaved ? "Remove bookmark" : "Quick save"}
                      onClick={(e) => handleQuickSave(e, opp._id, isSaved)}
                      className="text-slate-400 hover:text-primary p-1 rounded"
                    >
                      <Bookmark className="h-3.5 w-3.5" fill={isSaved ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <EligibilityBadge eligibility={opp.eligibility} />
                    {opp.applicationDeadline && (
                      <span className="text-[11px] text-slate-500">
                        Due {new Date(opp.applicationDeadline).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* B. My Applications, C. Placement Drives, D. Career Profile, E. Prep Progress, F. Alumni & G. Reminders */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
        {/* B. My Applications Summary */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5 text-sky-600" /> My Applications
            </span>
            <Link to="/opportunities/applications" className="text-[11px] text-primary hover:underline">Manage</Link>
          </div>
          <p className="text-sm font-bold">{apps?.activeCount ?? 0} Active <span className="text-xs font-normal text-muted-foreground">/ {apps?.totalCount ?? 0} Total</span></p>
          {(apps?.recentUpdates || []).slice(0, 2).map((u: any) => (
            <div key={u._id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate">{u.role} · {u.company}</span>
              <ApplicationStatusBadge status={u.status} />
            </div>
          ))}
        </div>

        {/* C. Placement Drives */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-indigo-600" /> Placement Drives
            </span>
            <Link to="/placement/drives" className="text-[11px] text-primary hover:underline">View Drives</Link>
          </div>
          {drives.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active drives currently scheduled.</p>
          ) : (
            drives.slice(0, 2).map((d: any) => (
              <Link key={d._id} to={`/placement/drives/${d._id}`} className="block text-xs hover:text-primary">
                <p className="font-medium truncate">{d.company} — {d.role}</p>
                <p className="text-[11px] text-muted-foreground">{d.eligibility?.label || d.status} · Due {new Date(d.applicationDeadline).toLocaleDateString()}</p>
              </Link>
            ))
          )}
        </div>

        {/* D. Career Profile Status (No misleading percentage calculation) */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-emerald-600" /> Career Profile
            </span>
            <Link to="/career/profile" className="text-[11px] text-primary hover:underline">Edit Profile</Link>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <Badge variant="outline" className="capitalize">Visibility: {String(profile?.visibility || 'private').replace('_', ' ')}</Badge>
            <Badge variant="outline">Resumes: {profile?.resumesCount ?? 0}</Badge>
          </div>
          {profile?.missingItems?.length ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Missing: {profile.missingItems.slice(0, 2).join(', ')}
            </p>
          ) : (
            <p className="text-[11px] text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Core career profile items populated
            </p>
          )}
        </div>

        {/* E. Preparation Progress */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-violet-600" /> Preparation Progress
            </span>
            <Link to="/career/preparation" className="text-[11px] text-primary hover:underline">Workspace</Link>
          </div>
          <p className="text-sm font-bold">
            {prep?.activePlansCount ?? 0} Active Plans
          </p>
          <p className="text-[11px] text-muted-foreground">
            {prep?.completedTasks ?? 0} of {prep?.totalTasks ?? 0} checklist items completed
          </p>
        </div>

        {/* F. Alumni & Mentorship */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-sky-600" /> Alumni &amp; Mentorship
            </span>
            <Link to="/alumni/connections" className="text-[11px] text-primary hover:underline">Connect</Link>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {alumni?.acceptedConnectionsCount ?? 0} accepted · {alumni?.pendingRequestsCount ?? 0} pending requests
          </p>
          {(alumni?.suggestions || []).slice(0, 1).map((a: any) => (
            <Link key={a._id} to={`/alumni/connections/profile/${a._id}`} className="flex items-center justify-between text-xs text-primary hover:underline">
              <span className="truncate">{a.userId?.full_name || 'Verified Alumni'} ({a.currentCompany || 'Mentor'})</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          ))}
        </div>

        {/* G. Career Reminders */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-rose-600" /> Career Reminders
            </span>
            <Link to="/calendar" className="text-[11px] text-primary hover:underline">Calendar</Link>
          </div>
          {reminders.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">No upcoming deadlines or interview dates.</p>
          ) : (
            reminders.slice(0, 2).map((rem) => (
              <Link key={rem.id} to={rem.href} className="block text-[11px] hover:text-primary">
                <p className="font-medium truncate">{rem.title}</p>
                <p className="text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {new Date(rem.date).toLocaleDateString()}
                </p>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
