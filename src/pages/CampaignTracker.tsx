import React from 'react';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState } from '@/components/ui/EmptyState';
import { Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const CampaignTracker = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Resume Builder Suite"
          title="Job Search Campaigns"
          description="Track job-application funnels and response rates across tailored resume variants."
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Job Campaigns' },
          ]}
        />

        <EmptyState
          variant="offline"
          icon={Target}
          title="Job Campaign Tracking Not Yet Available"
          description="A dedicated job-search campaign backend (/api/campaigns) is not yet enabled on this server. To keep reporting accurate, placeholder campaigns are disabled. You can manage tailored resumes or track college applications in the meantime."
          actionLabel="Open Resume Studio"
          onAction={() => navigate('/resume-builder')}
          secondaryActionLabel="Placement Dashboard"
          onSecondaryAction={() => navigate('/placement/dashboard')}
        />
      </main>
    </div>
  );
};

export default CampaignTracker;
