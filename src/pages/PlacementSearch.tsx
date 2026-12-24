import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { UnifiedSearchBar } from '@/components/placement/UnifiedSearchBar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { Search, Building2, Code, FileText, Users, MessageSquare, ArrowRight } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

interface SearchResultItem {
  _id: string;
  moduleType: string;
  referenceId: string;
  title: string;
  description?: string;
  matchTags?: string[];
  companyTags?: string[];
}

const ICONS: Record<string, typeof Search> = {
  company: Building2,
  dsa: Code,
  interview: FileText,
  aptitude: FileText,
  group: Users,
  qa: MessageSquare,
  referrer: Users,
  mock_interviewer: Users,
};

const TYPE_LABELS: Record<string, string> = {
  all: 'All Results',
  company: 'Companies',
  dsa: 'DSA Problems',
  interview: 'Interview Prep',
  aptitude: 'Assessments & Topics',
  group: 'Study Groups',
  qa: 'Q&A',
  referrer: 'Referrers',
  mock_interviewer: 'Mentors',
};

const resolveItemRoute = (item: SearchResultItem): string => {
  switch (item.moduleType) {
    case 'company':
    case 'interview':
      return item.referenceId ? `/placement/interview-prep/${item.referenceId}` : '/placement/interview-prep';
    case 'dsa':
      return '/placement/dsa';
    case 'group':
      return item.referenceId ? `/placement/study-groups/${item.referenceId}` : '/study-groups';
    case 'qa':
      return item.referenceId ? `/placement/doubt-solving/${item.referenceId}` : '/placement/doubt-solving';
    case 'mock_interviewer':
      return '/placement/mock-interviews';
    case 'aptitude':
      return '/assessments';
    default:
      return '/placement/dashboard';
  }
};

export default function PlacementSearch() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = (searchParams.get('q') || '').trim();
  const [activeTab, setActiveTab] = useState('all');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    if (query.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/placement-search?q=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error('Unable to search placement index right now.');
      }
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to execute placement search.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    setActiveTab('all');
    runSearch();
  }, [runSearch]);

  const counts = results.reduce((acc, item) => {
    acc[item.moduleType] = (acc[item.moduleType] || 0) + 1;
    acc.all = (acc.all || 0) + 1;
    return acc;
  }, { all: 0 } as Record<string, number>);

  const displayResults = activeTab === 'all' ? results : results.filter(r => r.moduleType === activeTab);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Search"
          title="Search Placement Workspace"
          description={
            query
              ? `Showing live index matches for "${query}" across companies, DSA, study groups, and Q&A.`
              : 'Enter at least 2 characters to search companies, DSA problems, study groups, and Q&A.'
          }
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Dashboard', href: '/placement/dashboard' },
            { label: 'Search' },
          ]}
        />

        <div className="max-w-xl">
          <UnifiedSearchBar />
        </div>

        {loading ? (
          <SkeletonList rows={5} />
        ) : error ? (
          <ErrorState
            title="Search unavailable"
            description={error}
            onRetry={runSearch}
          />
        ) : query.length < 2 ? (
          <EmptyState
            icon={Search}
            title="Start typing to search"
            description="Search for target companies, algorithm topics, mock mentors, or peer Q&A threads."
          />
        ) : results.length > 0 ? (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="w-full lg:w-60 shrink-0">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                Filter by Category
              </h2>
              <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1">
                {Object.entries(TYPE_LABELS).map(([key, label]) => {
                  const count = counts[key] || 0;
                  if (key !== 'all' && count === 0) return null;

                  return (
                    <Button
                      key={key}
                      variant={activeTab === key ? 'secondary' : 'ghost'}
                      size="sm"
                      className="justify-between shrink-0"
                      onClick={() => setActiveTab(key)}
                    >
                      <span>{label}</span>
                      <Badge variant="outline" className="ml-2 type-numeric">
                        {count}
                      </Badge>
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 space-y-3">
              {displayResults.map((item) => {
                const Icon = ICONS[item.moduleType] || Search;
                const targetUrl = resolveItemRoute(item);
                return (
                  <Card key={item._id} variant="interactive" className="group">
                    <CardContent className="p-4 flex gap-4 items-start">
                      <div className="mt-0.5 bg-surface-muted p-2 rounded-lg text-muted-foreground group-hover:text-primary transition-colors">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">
                          {TYPE_LABELS[item.moduleType] || item.moduleType}
                        </p>
                        <h3 className="text-base font-semibold text-foreground truncate">{item.title}</h3>
                        {item.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{item.description}</p>
                        )}
                        {(item.matchTags?.length || item.companyTags?.length) ? (
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {[...(item.companyTags || []), ...(item.matchTags || [])].slice(0, 4).map((tag) => (
                              <Badge key={tag} variant="outline" className="text-[11px] font-normal">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => navigate(targetUrl)} className="shrink-0">
                        Open
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={Search}
            title="No matching items found"
            description={`No indexed items matched "${query}". You can ask peers directly in Doubt Solving.`}
            actionLabel="Go to Doubt Solving"
            onAction={() => navigate('/placement/doubt-solving')}
            secondaryActionLabel="Explore Companies"
            onSecondaryAction={() => navigate('/placement/interview-prep')}
          />
        )}
      </main>
    </div>
  );
}
