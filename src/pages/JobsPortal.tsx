import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { useJobs } from '@/hooks/useJobs';
import { JobCard } from '@/components/JobCard';
import { SectionHeader } from '@/components/ui/section-header';
import { SearchInput } from '@/components/ui/search-input';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Briefcase, ArrowRight } from 'lucide-react';
import { OpportunitiesHub } from './OpportunitiesHub';

const JobsPortal = () => {
  const [search, setSearch] = useState('');
  const { jobs, loading, error, unavailable, refetch } = useJobs({ search });

  // Render full redesigned Phase 5 Opportunities Hub once live API responds,
  // while preserving honest offline fallback whenever /api/jobs is unavailable (404/501/503).
  if (!loading && !unavailable && !error) {
    return <OpportunitiesHub initialTab="discover" apiBase="jobs" />;
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 py-8 flex-1">
        <div className="container w-full mx-auto space-y-6">
          <SectionHeader
            as="h1"
            eyebrow="Opportunities"
            title="Jobs & Internships"
            description="Discover internships, entry-level roles, and career opportunities aligned with your profile."
            breadcrumbs={[
              { label: 'Career Path', href: '/career-path' },
              { label: 'Jobs Portal' },
            ]}
            actions={
              <Button variant="outline" size="sm" asChild>
                <Link to="/placement/dashboard">
                  Placement Workspace
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            }
          />

          {!unavailable && (
            <div className="flex flex-col sm:flex-row gap-3">
              <SearchInput
                placeholder="Search by job title, company, or skills..."
                value={search}
                onChange={setSearch}
                containerClassName="max-w-md"
                aria-label="Search jobs and internships"
              />
            </div>
          )}

          {loading ? (
            <SkeletonList rows={4} />
          ) : unavailable ? (
            <EmptyState
              variant="offline"
              icon={Briefcase}
              title="Jobs Portal Temporarily Unavailable"
              description="The live jobs feed (/api/jobs) is not currently enabled on this server. You can continue building your resume, preparing for interviews, or tracking college applications."
              actionLabel="Go to Career Path"
              onAction={() => { window.location.assign('/career-path'); }}
              secondaryActionLabel="Open Resume Builder"
              onSecondaryAction={() => { window.location.assign('/resume-builder'); }}
            />
          ) : error ? (
            <ErrorState
              title="Unable to load job opportunities"
              description={error}
              onRetry={refetch}
            />
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No matching roles found"
              description={
                search
                  ? `No open positions matched "${search}". Try clearing your search filter.`
                  : 'There are currently no open positions posted.'
              }
              actionLabel={search ? 'Clear search' : undefined}
              onAction={search ? () => setSearch('') : undefined}
            />
          ) : (
            <div className="space-y-4">
              {jobs.map(job => (
                <JobCard key={job._id} job={job} />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default JobsPortal;
