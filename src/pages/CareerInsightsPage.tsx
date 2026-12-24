import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Target, TrendingUp, Lightbulb, FileText } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/badge';
import { CareerSimulator } from '@/components/resume/CareerSimulator';
import api from '@/lib/api';

export const CareerInsightsPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [insights, setInsights] = useState<any>(null);
  const [defaultResumeId, setDefaultResumeId] = useState<string>('');
  const [benchmark, setBenchmark] = useState<any>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [insightsRes, resumesRes] = await Promise.all([
        api.get('/resumes/insights').catch((err) => {
          if (err?.response?.status === 404) return { data: null };
          throw err;
        }),
        api.get('/resumes').catch(() => ({ data: [] })),
      ]);

      setInsights(insightsRes.data);

      const resumesList = Array.isArray(resumesRes.data) ? resumesRes.data : [];
      const primary = resumesList.find((r: any) => r.isDefault) || resumesList[0];
      if (primary?._id) {
        setDefaultResumeId(primary._id);
      }

      const token = localStorage.getItem('token');
      if (token) {
        const targetRole = encodeURIComponent(primary?.targetRole || 'developer');
        fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/resumes/insights/benchmark?role=${targetRole}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => data && setBenchmark(data))
          .catch(() => {});
      }
    } catch {
      setError('Unable to load resume and career insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const latestScore =
    insights?.atsTrend?.length > 0
      ? insights.atsTrend[insights.atsTrend.length - 1]?.score ?? 0
      : null;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Resume Studio"
          title="Career & Resume Insights"
          description="ATS score progression, requested skill gaps, role benchmarks, and actionable next steps."
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Career Insights' },
          ]}
        />

        {loading ? (
          <div className="grid md:grid-cols-2 gap-5">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState title="Unable to load insights" description={error} onRetry={loadData} />
        ) : !insights ? (
          <EmptyState
            icon={FileText}
            title="Not enough resume data yet"
            description="Create a resume and run an ATS check in Resume Studio to unlock personalized insights."
            actionLabel="Open Resume Studio"
            onAction={() => navigate('/resume-builder')}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid md:grid-cols-3 gap-5">
              {/* ATS Trend Chart */}
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    ATS Score Trend
                  </CardTitle>
                  <CardDescription>How your saved resumes score against ATS structural checks</CardDescription>
                </CardHeader>
                <CardContent>
                  {insights.atsTrend?.length > 0 ? (
                    <div className="h-60 flex items-end gap-4 px-4 pb-4 border-b border-l border-border">
                      {insights.atsTrend.map((pt: any, i: number) => (
                        <div key={i} className="flex flex-col items-center flex-1 group">
                          <div
                            className="w-full max-w-[44px] bg-primary/80 hover:bg-primary transition-colors rounded-t relative"
                            style={{ height: `${Math.max(8, pt.score || 0)}%` }}
                          >
                            <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-popover text-popover-foreground border border-border text-xs py-0.5 px-1.5 rounded shadow-xs type-numeric">
                              {pt.score}
                            </div>
                          </div>
                          <span
                            className="text-xs text-muted-foreground mt-2 truncate w-full text-center"
                            title={pt.title}
                          >
                            {(pt.title || 'Resume').substring(0, 12)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground py-8 text-center">
                      No ATS score history recorded yet.
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Skill Gaps */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Target className="h-4 w-4 text-warning" />
                    Skill Gaps
                  </CardTitle>
                  <CardDescription>Requested skills missing across tailored roles</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {!insights.skillGaps?.length ? (
                      <p className="text-sm text-muted-foreground">No major skill gaps detected across your resumes.</p>
                    ) : (
                      insights.skillGaps.map((gap: any, i: number) => (
                        <div key={i} className="flex justify-between items-center gap-2">
                          <span className="font-medium text-sm capitalize truncate">{gap.skill}</span>
                          <StatusBadge status="warning" label={`${gap.demand} roles`} />
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Next Steps */}
              <Card className="md:col-span-3">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Lightbulb className="h-4 w-4 text-warning" />
                    Recommended Next Steps
                  </CardTitle>
                  <CardDescription>Concrete improvements derived from your current resume data</CardDescription>
                </CardHeader>
                <CardContent>
                  {insights.nextSteps?.length > 0 ? (
                    <ul className="space-y-3">
                      {insights.nextSteps.map((step: string, i: number) => (
                        <li key={i} className="flex gap-3 items-start">
                          <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-warning-subtle border border-warning-border text-warning font-semibold text-xs type-numeric">
                            {i + 1}
                          </span>
                          <p className="text-sm text-foreground leading-relaxed">{step}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No pending recommendations.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Tailoring Effectiveness */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Target className="h-4 w-4 text-primary" />
                  Tailoring Effectiveness
                </CardTitle>
              </CardHeader>
              <CardContent>
                {insights.tailoringEffectiveness ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 border border-border rounded-lg bg-surface-muted/40">
                      <h4 className="font-semibold text-sm mb-2">Tailored Applications</h4>
                      <div className="flex justify-between items-center text-sm mb-1">
                        <span className="text-muted-foreground">Total sent:</span>
                        <span className="font-medium type-numeric">{insights.tailoringEffectiveness.tailored.total}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm mb-2">
                        <span className="text-muted-foreground">Interviews/Offers:</span>
                        <span className="font-medium text-success type-numeric">
                          {insights.tailoringEffectiveness.tailored.interviewed}
                        </span>
                      </div>
                      <div className="mt-3 text-xl font-bold text-primary type-numeric">
                        {insights.tailoringEffectiveness.tailored.rate.toFixed(1)}%{' '}
                        <span className="text-xs font-normal text-muted-foreground">Response Rate</span>
                      </div>
                    </div>

                    <div className="p-4 border border-border rounded-lg bg-surface-muted/40">
                      <h4 className="font-semibold text-sm mb-2">Untailored Applications</h4>
                      <div className="flex justify-between items-center text-sm mb-1">
                        <span className="text-muted-foreground">Total sent:</span>
                        <span className="font-medium type-numeric">{insights.tailoringEffectiveness.untailored.total}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm mb-2">
                        <span className="text-muted-foreground">Interviews/Offers:</span>
                        <span className="font-medium text-success type-numeric">
                          {insights.tailoringEffectiveness.untailored.interviewed}
                        </span>
                      </div>
                      <div className="mt-3 text-xl font-bold text-muted-foreground type-numeric">
                        {insights.tailoringEffectiveness.untailored.rate.toFixed(1)}%{' '}
                        <span className="text-xs font-normal">Response Rate</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Not enough application outcome history to compute tailoring effectiveness yet.
                  </p>
                )}
              </CardContent>
            </Card>

            {defaultResumeId && <CareerSimulator resumeId={defaultResumeId} />}

            {benchmark?.available && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Role Benchmark</CardTitle>
                  <CardDescription>How your latest ATS score compares against your target role average</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">Your Latest Score</p>
                      <p className="text-2xl font-bold type-numeric mt-1">{latestScore ?? 'N/A'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">Role Benchmark</p>
                      <p className="text-2xl font-bold text-primary type-numeric mt-1">{benchmark.averageScore}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default CareerInsightsPage;
