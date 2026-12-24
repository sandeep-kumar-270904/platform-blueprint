import React from 'react';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState } from '@/components/ui/EmptyState';
import { Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const PeerBenchmarking = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Resume Studio"
          title="Peer Benchmarking"
          description="Compare resume readiness and preparation milestones within cohort accountability groups."
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Peer Benchmarking' },
          ]}
        />

        <EmptyState
          variant="offline"
          icon={Users}
          title="Cohort Benchmarking Not Yet Enabled"
          description="Dedicated peer benchmarking endpoints (/api/peer-benchmarking) are not currently mounted on this server, so placeholder cohort metrics are disabled. You can compare your resume against role targets in Career Insights or collaborate in Study Groups."
          actionLabel="Open Career Insights"
          onAction={() => navigate('/resume-builder/insights')}
          secondaryActionLabel="Explore Study Groups"
          onSecondaryAction={() => navigate('/study-groups')}
        />
      </main>
    </div>
  );
};

export default PeerBenchmarking;
