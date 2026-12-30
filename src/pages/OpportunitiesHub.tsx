import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import {
  Briefcase, Bookmark, MapPin, Clock, Sparkles, Plus, Building2,
  ClipboardList, GraduationCap, BookOpen, Filter, ArrowUpRight, CheckCircle2, Search, ShieldCheck
} from 'lucide-react';
import { toast } from 'sonner';
import {
  EligibilityBadge,
  OPPORTUNITY_TYPE_LABELS,
  VerificationBadge,
  ApplicationStatusBadge,
  formatSalarySummary,
} from '@/components/opportunities/OpportunityHelpers';

type MainTab =
  | 'discover'
  | 'recommended'
  | 'internships'
  | 'jobs'
  | 'campus_placements'
  | 'saved'
  | 'applications'
  | 'preparation';

interface OpportunitiesHubProps {
  initialTab?: MainTab;
  apiBase?: 'opportunities' | 'jobs';
}

export const OpportunitiesHub: React.FC<OpportunitiesHubProps> = ({
  initialTab = 'discover',
  apiBase = 'opportunities',
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as MainTab) || initialTab;

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [locationFilter, setLocationFilter] = useState('');
  const [workMode, setWorkMode] = useState('all');
  const [opportunityType, setOpportunityType] = useState('all');
  const [experienceLevel, setExperienceLevel] = useState('all');
  const [department, setDepartment] = useState('');
  const [minSalary, setMinSalary] = useState('');
  const [deadlineBefore, setDeadlineBefore] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'relevance' | 'deadline'>('latest');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const setTab = (tab: MainTab) => {
    if (tab === 'applications') {
      navigate('/opportunities/applications');
      return;
    }
    if (tab === 'preparation') {
      navigate('/career/preparation');
      return;
    }
    if (tab === 'campus_placements') {
      navigate('/placement/drives');
      return;
    }
    setPage(1);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next);
  };

  const fetchOpportunities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let res;
      if (activeTab === 'recommended') {
        res = await api.get(`/${apiBase}/recommended`);
      } else if (activeTab === 'saved') {
        res = await api.get(`/${apiBase}/saved`);
      } else {
        const params: Record<string, string> = {
          page: String(page),
          limit: '12',
          sort: sortBy,
        };
        if (search.trim()) params.search = search.trim();
        if (locationFilter.trim()) params.location = locationFilter.trim();
        if (workMode !== 'all') params.workMode = workMode;
        if (experienceLevel !== 'all') params.experienceLevel = experienceLevel;
        if (department.trim()) params.department = department.trim();
        if (minSalary.trim()) params.minSalary = minSalary.trim();
        if (deadlineBefore) params.deadlineBefore = deadlineBefore;
        if (eligibleOnly) params.eligibleOnly = 'true';

        if (activeTab === 'internships') {
          params.opportunityType = 'internship';
        } else if (activeTab === 'jobs') {
          params.opportunityType = opportunityType !== 'all' ? opportunityType : 'full-time';
        } else if (opportunityType !== 'all') {
          params.opportunityType = opportunityType;
        }

        res = await api.get(`/${apiBase}`, { params });
      }
      const list = res.data?.opportunities || res.data?.jobs || [];
      setItems(list);
      setTotal(res.data?.total ?? list.length);
      setTotalPages(res.data?.totalPages ?? 1);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load opportunities.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, apiBase, search, locationFilter, workMode, opportunityType, experienceLevel, department, minSalary, deadlineBefore, eligibleOnly, sortBy, page]);

  useEffect(() => {
    fetchOpportunities();
  }, [fetchOpportunities]);

  const handleToggleSave = async (e: React.MouseEvent, id: string, currentlySaved: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.error('Please sign in to save opportunities.');
      navigate('/auth');
      return;
    }
    try {
      if (currentlySaved) {
        await api.delete(`/opportunities/${id}/save`);
        toast.success('Removed from saved opportunities');
      } else {
        await api.post(`/opportunities/${id}/save`);
        toast.success('Saved opportunity');
      }
      setItems((prev) =>
        activeTab === 'saved' && currentlySaved
          ? prev.filter((item) => item._id !== id)
          : prev.map((item) => (item._id === id ? { ...item, isSaved: !currentlySaved } : item))
      );
    } catch {
      toast.error('Could not update saved state.');
    }
  };

  const canPublish = Boolean(
    user &&
    (user.role === 'admin' ||
      (user.role === 'recruiter' && user.recruiterProfile?.verificationStatus === 'verified') ||
      (user as any).isAlumni)
  );

  const navTabs: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'discover', label: 'Discover', icon: Briefcase },
    { id: 'recommended', label: 'Recommended', icon: Sparkles },
    { id: 'internships', label: 'Internships', icon: GraduationCap },
    { id: 'jobs', label: 'Jobs', icon: Building2 },
    { id: 'campus_placements', label: 'Campus Placements', icon: CheckCircle2 },
    { id: 'saved', label: 'Saved', icon: Bookmark },
    { id: 'applications', label: 'My Applications', icon: ClipboardList },
    { id: 'preparation', label: 'Preparation', icon: BookOpen },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Career Ecosystem"
          title="Opportunities, Internships & Placements"
          description="Explore verified roles, evaluate eligibility against your Career Profile, track applications, and prepare for campus drives."
          breadcrumbs={[
            { label: 'Dashboard', href: '/dashboard' },
            { label: 'Opportunities' },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/career/profile">Career Profile</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link to="/career/interview-experiences">Interview Experiences</Link>
              </Button>
              {user?.role === 'recruiter' && user.recruiterProfile?.verificationStatus !== 'verified' && (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/recruiter/verify">
                    <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                    Verify Recruiter Account
                  </Link>
                </Button>
              )}
              {(canPublish || user?.role === 'admin' || user?.role === 'recruiter') && (
                <Button size="sm" asChild>
                  <Link to="/opportunities/new">
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Publish Opportunity
                  </Link>
                </Button>
              )}
            </div>
          }
        />

        {/* Primary Phase 5 Navigation Strip */}
        <nav aria-label="Opportunities workspace sections" className="flex flex-wrap gap-1.5 border-b pb-3">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <Button
                key={t.id}
                variant={isActive ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setTab(t.id)}
                className="gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </Button>
            );
          })}
        </nav>

        {/* Search & Filter Toolbar */}
        {activeTab !== 'recommended' && activeTab !== 'saved' && (
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                  <Input
                    aria-label="Search opportunities"
                    className="pl-9"
                    placeholder="Search by company, role, skills, or location..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                  <SelectTrigger className="w-full md:w-44" aria-label="Sort opportunities">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="latest">Latest Posted</SelectItem>
                    <SelectItem value="relevance">Most Relevant</SelectItem>
                    <SelectItem value="deadline">Earliest Deadline</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant={showFilters ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setShowFilters((p) => !p)}
                  className="gap-1.5"
                >
                  <Filter className="h-3.5 w-3.5" />
                  Filters
                </Button>
              </div>

              {showFilters && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t">
                  <div className="space-y-1">
                    <Label htmlFor="opp-location">Location</Label>
                    <Input
                      id="opp-location"
                      placeholder="e.g. Bengaluru, Remote"
                      value={locationFilter}
                      onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Opportunity Type</Label>
                    <Select value={opportunityType} onValueChange={(v) => { setOpportunityType(v); setPage(1); }}>
                      <SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Opportunity Types</SelectItem>
                        {Object.entries(OPPORTUNITY_TYPE_LABELS).map(([k, lbl]) => (
                          <SelectItem key={k} value={k}>{lbl}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Work Arrangement</Label>
                    <Select value={workMode} onValueChange={(v) => { setWorkMode(v); setPage(1); }}>
                      <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any Arrangement</SelectItem>
                        <SelectItem value="remote">Remote</SelectItem>
                        <SelectItem value="hybrid">Hybrid</SelectItem>
                        <SelectItem value="onsite">On-site</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Experience Level</Label>
                    <Select value={experienceLevel} onValueChange={(v) => { setExperienceLevel(v); setPage(1); }}>
                      <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Levels</SelectItem>
                        <SelectItem value="internship">Internship</SelectItem>
                        <SelectItem value="fresher">Fresher</SelectItem>
                        <SelectItem value="entry">Entry Level</SelectItem>
                        <SelectItem value="intermediate">Intermediate</SelectItem>
                        <SelectItem value="mid">Mid Level</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="opp-dept">Department</Label>
                    <Input
                      id="opp-dept"
                      placeholder="e.g. Computer Science"
                      value={department}
                      onChange={(e) => { setDepartment(e.target.value); setPage(1); }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="opp-minsal">Minimum Salary / Stipend</Label>
                    <Input
                      id="opp-minsal"
                      type="number"
                      placeholder="e.g. 25000"
                      value={minSalary}
                      onChange={(e) => { setMinSalary(e.target.value); setPage(1); }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="opp-deadline">Deadline Before</Label>
                    <Input
                      id="opp-deadline"
                      type="date"
                      value={deadlineBefore}
                      onChange={(e) => { setDeadlineBefore(e.target.value); setPage(1); }}
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <Button
                      type="button"
                      variant={eligibleOnly ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => { setEligibleOnly((v) => !v); setPage(1); }}
                      className="w-full"
                    >
                      {eligibleOnly ? 'Showing Eligible Only' : 'Filter: Appears/Possibly Eligible'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Content */}
        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title="Unable to load opportunities" description={error} onRetry={fetchOpportunities} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={activeTab === 'saved' ? 'No saved opportunities yet' : 'No matching opportunities found'}
            description={
              activeTab === 'saved'
                ? 'Bookmark opportunities while browsing to track deadlines and revisit them later.'
                : 'Try adjusting your search keywords, location, or opportunity filters.'
            }
            actionLabel={search || opportunityType !== 'all' ? 'Reset Filters' : undefined}
            onAction={
              search || opportunityType !== 'all'
                ? () => {
                    setSearch('');
                    setLocationFilter('');
                    setWorkMode('all');
                    setOpportunityType('all');
                    setExperienceLevel('all');
                    setDepartment('');
                    setMinSalary('');
                    setDeadlineBefore('');
                    setEligibleOnly(false);
                  }
                : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Showing {items.length} of {total} opportunity listing{total === 1 ? '' : 's'}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((opp) => {
                const salaryText = formatSalarySummary(opp.salary);
                return (
                  <Card
                    key={opp._id}
                    className="hover:border-primary/40 transition-colors flex flex-col justify-between cursor-pointer"
                    onClick={() => navigate(`/opportunities/${opp._id}`)}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary" className="text-[11px] capitalize">
                              {OPPORTUNITY_TYPE_LABELS[opp.jobType] || opp.jobType}
                            </Badge>
                            <VerificationBadge level={opp.verification?.level} compact />
                            {opp.myApplicationStatus && (
                              <ApplicationStatusBadge status={opp.myApplicationStatus} />
                            )}
                          </div>
                          <CardTitle className="text-lg leading-snug pt-1">{opp.title}</CardTitle>
                          <CardDescription className="flex items-center gap-2 text-sm">
                            <span className="font-medium text-foreground">{opp.company?.name || 'Organization'}</span>
                            <span className="text-xs">· Source: {String(opp.sourceType || 'recruiter').replace('_', ' ')}</span>
                          </CardDescription>
                        </div>

                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={opp.isSaved ? 'Remove bookmark' : 'Save opportunity'}
                          onClick={(e) => handleToggleSave(e, opp._id, Boolean(opp.isSaved))}
                        >
                          <Bookmark className="h-4 w-4" fill={opp.isSaved ? 'currentColor' : 'none'} />
                        </Button>
                      </div>
                    </CardHeader>

                    <CardContent className="pb-3 space-y-3">
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" /> {opp.location || 'Remote'} ({opp.workMode})
                        </span>
                        {salaryText && (
                          <span className="font-medium text-foreground">· {salaryText}</span>
                        )}
                      </div>

                      {opp.eligibility && (
                        <div className="flex flex-wrap items-center gap-2">
                          <EligibilityBadge eligibility={opp.eligibility} />
                          {opp.eligibility.reasons?.[0] && (
                            <span className="text-xs text-muted-foreground">{opp.eligibility.reasons[0]}</span>
                          )}
                        </div>
                      )}

                      {Array.isArray(opp.skills) && opp.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {opp.skills.slice(0, 5).map((sk: string) => (
                            <Badge key={sk} variant="outline" className="text-[11px] font-normal">
                              {sk}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </CardContent>

                    <CardFooter className="pt-2 border-t text-xs text-muted-foreground flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          Posted {new Date(opp.createdAt).toLocaleDateString()}
                        </span>
                        {opp.applicationDeadline && (
                          <span>Deadline: {new Date(opp.applicationDeadline).toLocaleDateString()}</span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-primary font-medium">
                        Details <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default OpportunitiesHub;
