import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState } from '@/components/ui/EmptyState';
import { CoverLetterEditor } from '@/components/resume/CoverLetterEditor';
import { MessageSquare } from 'lucide-react';

const CoverLetterEditorPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  if (!id) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 py-12 max-w-2xl">
          <EmptyState
            icon={MessageSquare}
            title="No cover letter selected"
            description="Open a saved cover letter from Resume Studio to edit its draft."
            actionLabel="Back to Resume Studio"
            onAction={() => navigate('/resume-builder')}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-6 space-y-4">
        <SectionHeader
          as="h1"
          eyebrow="Resume Studio"
          title="Cover Letter Editor"
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Cover Letter' },
          ]}
        />
        <CoverLetterEditor letterId={id} onBack={() => navigate('/resume-builder')} />
      </main>
    </div>
  );
};

export default CoverLetterEditorPage;
