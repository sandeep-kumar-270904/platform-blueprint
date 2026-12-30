import React from 'react';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ExternalLink, AlertTriangle, CheckCircle2, HelpCircle, Clock, Building2 } from 'lucide-react';
import { safeHref } from '@/lib/safeUrl';

export const OPPORTUNITY_TYPE_LABELS: Record<string, string> = {
  internship: 'Internship',
  'full-time': 'Full-Time',
  'part-time': 'Part-Time',
  'graduate-trainee': 'Graduate Trainee',
  'campus-placement': 'Campus Placement',
  'off-campus-placement': 'Off-Campus Placement',
  research: 'Research Opportunity',
  fellowship: 'Fellowship',
  apprenticeship: 'Apprenticeship',
  contract: 'Contract',
};

export const APPLICATION_STATUS_META: Record<string, { label: string; className: string }> = {
  interested: { label: 'Interested', className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300' },
  preparing: { label: 'Preparing', className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300' },
  applied: { label: 'Applied', className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-300' },
  under_review: { label: 'Under Review', className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300' },
  assessment: { label: 'Assessment', className: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950 dark:text-violet-300' },
  shortlisted: { label: 'Shortlisted', className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300' },
  interview: { label: 'Interview', className: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300' },
  offered: { label: 'Offer Received', className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300' },
  hired: { label: 'Hired', className: 'bg-green-100 text-green-800 border-green-300 dark:bg-green-950 dark:text-green-300' },
  accepted: { label: 'Accepted', className: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300' },
  rejected: { label: 'Rejected', className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300' },
  withdrawn: { label: 'Withdrawn', className: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400' },
  expired: { label: 'Expired', className: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300' },
};

export function VerificationBadge({ level, compact = false }: { level?: string; compact?: boolean }) {
  switch (level) {
    case 'verified_organization':
      return (
        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 gap-1 text-[11px] font-medium">
          <ShieldCheck className="h-3 w-3 shrink-0" />
          {compact ? 'Verified' : 'Verified Organization'}
        </Badge>
      );
    case 'official_source_linked':
      return (
        <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800 gap-1 text-[11px] font-medium">
          <ExternalLink className="h-3 w-3 shrink-0" />
          {compact ? 'Official Link' : 'Official Source Linked'}
        </Badge>
      );
    case 'organizer_provided':
      return (
        <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 gap-1 text-[11px] font-normal">
          <Building2 className="h-3 w-3 shrink-0" />
          Organizer-Provided
        </Badge>
      );
    case 'under_review':
      return (
        <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 gap-1 text-[11px] font-medium">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Under Review
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 gap-1 text-[11px] font-normal">
          <Clock className="h-3 w-3 shrink-0" />
          Awaiting Verification
        </Badge>
      );
  }
}

export function EligibilityBadge({ eligibility }: { eligibility?: { state?: string; label?: string } | null }) {
  if (!eligibility?.state) return null;
  switch (eligibility.state) {
    case 'appears_eligible':
      return (
        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 gap-1 text-[11px]">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Appears Eligible
        </Badge>
      );
    case 'possibly_eligible':
      return (
        <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 gap-1 text-[11px]">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Possibly Eligible
        </Badge>
      );
    case 'not_eligible':
      return (
        <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 gap-1 text-[11px]">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Not Eligible
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 gap-1 text-[11px]">
          <HelpCircle className="h-3 w-3 shrink-0" />
          Complete Profile to Check
        </Badge>
      );
  }
}

export function formatSalarySummary(salary?: { min?: number; max?: number; currency?: string; period?: string; verified?: boolean }) {
  if (!salary || (salary.min == null && salary.max == null)) return null;
  const cur = salary.currency || 'INR';
  const minTxt = salary.min != null ? salary.min.toLocaleString() : '';
  const maxTxt = salary.max != null ? salary.max.toLocaleString() : '';
  const range = minTxt && maxTxt ? `${minTxt} - ${maxTxt}` : minTxt || maxTxt;
  const periodTxt = salary.period ? ` / ${salary.period}` : '';
  return `${cur} ${range}${periodTxt}${salary.verified ? ' (Verified)' : ' (Organizer stated)'}`;
}

export function ApplicationStatusBadge({ status }: { status?: string }) {
  const meta = APPLICATION_STATUS_META[status || 'applied'] || { label: status || 'Applied', className: 'bg-slate-100 text-slate-700' };
  return (
    <Badge variant="outline" className={`${meta.className} text-[11px] font-medium capitalize`}>
      {meta.label}
    </Badge>
  );
}

export function SafeExternalAnchor({ url, children, className }: { url?: string; children: React.ReactNode; className?: string }) {
  const clean = safeHref(url);
  if (!clean) return null;
  return (
    <a href={clean} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
