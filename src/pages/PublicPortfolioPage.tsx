import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Globe } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/skeleton';

export const PublicPortfolioPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [portfolio, setPortfolio] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchPortfolio = async () => {
      try {
        const res = await api.get(`/portfolios/public/${slug}`);
        setPortfolio(res.data);
      } catch (err: any) {
        setError(err.response?.data?.message || 'Portfolio not found');
      } finally {
        setLoading(false);
      }
    };
    fetchPortfolio();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background py-16 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="min-h-screen bg-background py-16 px-4">
        <div className="max-w-xl mx-auto">
          <ErrorState
            title="Portfolio Unavailable"
            description={error || 'This public portfolio does not exist or is currently unpublished.'}
            actionLabel="Go to StudentHub"
            onRetry={() => navigate('/')}
          />
        </div>
      </div>
    );
  }

  const data = portfolio.syncMode === 'sync-from-resume' ? portfolio.syncedResume : portfolio;

  const themeClass =
    portfolio.theme === 'modern'
      ? 'bg-slate-50 text-slate-900'
      : portfolio.theme === 'creative'
      ? 'bg-amber-50 text-amber-950'
      : 'bg-white text-slate-950';

  const hasContent = Boolean(data?.experience?.length || data?.projects?.length);

  return (
    <main className={`min-h-screen py-14 px-4 ${themeClass}`}>
      <div className="container w-full mx-auto space-y-12">
        <header className="text-center space-y-3 border-b border-black/10 pb-8">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            {data?.personalInfo?.fullName || 'Student Portfolio'}
          </h1>
          <p className="text-base sm:text-lg opacity-80 max-w-2xl mx-auto">
            {data?.personalInfo?.professionalSummary || 'Engineering, projects, and academic work.'}
          </p>
          {(data?.personalInfo?.email || data?.personalInfo?.location) && (
            <div className="flex flex-wrap justify-center gap-4 text-sm opacity-75">
              {data?.personalInfo?.email && <span>{data.personalInfo.email}</span>}
              {data?.personalInfo?.location && <span>{data.personalInfo.location}</span>}
            </div>
          )}
        </header>

        {!hasContent && (
          <EmptyState
            icon={Globe}
            title="No portfolio sections added yet"
            description="Link a resume in Portfolio Settings or add experience and projects to populate this public page."
          />
        )}

        {data?.experience && data.experience.length > 0 && (
          <section>
            <h2 className="text-xl font-semibold mb-5 border-b border-black/10 pb-2">Experience</h2>
            <div className="space-y-4">
              {data.experience.map((exp: any, i: number) => (
                <Card key={i} className="bg-white/90 text-slate-900 border-black/10 shadow-xs">
                  <CardContent className="p-5">
                    <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                      <div>
                        <h3 className="font-semibold text-base">{exp.title}</h3>
                        <p className="text-slate-600 text-sm">{exp.company}</p>
                      </div>
                      <span className="text-xs text-slate-500 type-numeric">
                        {exp.startDate} - {exp.isCurrent ? 'Present' : exp.endDate}
                      </span>
                    </div>
                    {exp.bulletPoints?.length > 0 && (
                      <ul className="list-disc list-inside mt-3 space-y-1 text-slate-700 text-sm">
                        {exp.bulletPoints.map((bp: string, j: number) => (
                          <li key={j}>{bp}</li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {data?.projects && data.projects.length > 0 && (
          <section>
            <h2 className="text-xl font-semibold mb-5 border-b border-black/10 pb-2">Projects</h2>
            <div className="grid md:grid-cols-2 gap-4">
              {data.projects.map((proj: any, i: number) => (
                <Card key={i} className="bg-white/90 text-slate-900 border-black/10 shadow-xs h-full">
                  <CardContent className="p-5">
                    <h3 className="font-semibold text-base mb-1.5">{proj.name}</h3>
                    {proj.description && <p className="text-slate-600 text-sm mb-3">{proj.description}</p>}
                    {proj.bulletPoints?.length > 0 && (
                      <ul className="list-disc list-inside space-y-1 text-slate-700 text-sm">
                        {proj.bulletPoints.map((bp: string, j: number) => (
                          <li key={j}>{bp}</li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default PublicPortfolioPage;
