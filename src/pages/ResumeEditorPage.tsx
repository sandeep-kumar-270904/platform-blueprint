import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState } from '@/components/ui/EmptyState';
import { ResumeEditor } from '@/components/resume/ResumeEditor';
import { FileText } from 'lucide-react';

const ResumeEditorPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  if (!id) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 py-12 max-w-2xl">
          <EmptyState
            icon={FileText}
            title="No resume selected"
            description="Select a resume from Resume Studio to start editing."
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
          title="Resume Editor"
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Editor' },
          ]}
        />
        <ResumeEditor resumeId={id} />
      </main>
    </div>
  );
};

export default ResumeEditorPage;
