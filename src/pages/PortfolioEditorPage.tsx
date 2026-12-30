import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { ExternalLink, Save, Loader2, Sparkles, Copy, Globe } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { SectionHeader } from '@/components/ui/section-header';
import { ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/skeleton';
import api from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';

export const PortfolioEditorPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [portfolio, setPortfolio] = useState<any>(null);
  const [resumes, setResumes] = useState<any[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resumesRes, portfolioRes] = await Promise.all([
        api.get('/resumes'),
        api.get('/portfolios/my-portfolio').catch((e) => {
          if (e.response?.status === 404) return { data: null };
          throw e;
        }),
      ]);
      setResumes(resumesRes.data);
      if (portfolioRes.data) {
        setPortfolio(portfolioRes.data);
      } else {
        setPortfolio({
          slug: user?.name?.toLowerCase().replace(/[^a-z0-9]/g, '-') || '',
          syncMode: resumesRes.data.length > 0 ? 'sync-from-resume' : 'independent',
          theme: 'modern',
          isPublished: false,
          resumeId: resumesRes.data.length > 0 ? resumesRes.data[0]._id : '',
        });
      }
    } catch {
      setError('Failed to load portfolio settings. Verify your session and try again.');
    } finally {
      setLoading(false);
    }
  }, [user?.name]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSave = async () => {
    if (!portfolio) return;
    setSaving(true);
    try {
      const res = await api.post('/portfolios/my-portfolio', portfolio);
      setPortfolio(res.data);
      toast({ title: 'Saved', description: 'Portfolio settings saved successfully.' });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to save portfolio.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!portfolio?.slug) return;
    const shareUrl = `${window.location.origin}/portfolio/${portfolio.slug}`;
    await navigator.clipboard.writeText(shareUrl);
    toast({ title: 'Link copied', description: shareUrl });
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Resume Studio"
          title="Portfolio Settings"
          description="Publish your live student portfolio and sync experience and projects directly from any resume."
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Portfolio Editor' },
          ]}
          actions={
            portfolio && (
              <div className="flex flex-wrap items-center gap-2">
                {portfolio.isPublished && portfolio.slug && (
                  <>
                    <Button variant="outline" size="sm" onClick={handleCopyUrl} className="gap-1.5">
                      <Copy className="h-3.5 w-3.5" /> Copy URL
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(`/portfolio/${encodeURIComponent(portfolio.slug)}`, '_blank', 'noopener,noreferrer')}
                      className="gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View Live
                    </Button>
                  </>
                )}
                <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1.5">
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Portfolio
                </Button>
              </div>
            )
          }
        />

        {loading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState title="Unable to load portfolio" description={error} onRetry={fetchData} />
        ) : (
          <div className="grid gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Publishing & Public URL</CardTitle>
                <CardDescription>Control public visibility, custom path slug, and presentation theme.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-surface-muted/40">
                  <div>
                    <h4 className="font-semibold text-sm flex items-center gap-2">
                      <Globe className="h-4 w-4 text-primary" />
                      Publish Portfolio
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Allow anyone with your custom link to view your portfolio.
                    </p>
                  </div>
                  <Switch
                    aria-label="Publish Portfolio"
                    checked={portfolio.isPublished}
                    onCheckedChange={(v) => setPortfolio({ ...portfolio, isPublished: v })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="portfolio-slug">Custom Slug URL</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm text-muted-foreground shrink-0">/portfolio/</span>
                    <Input
                      id="portfolio-slug"
                      value={portfolio.slug}
                      onChange={(e) => setPortfolio({ ...portfolio, slug: e.target.value })}
                      placeholder="your-name"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="portfolio-theme">Visual Theme</Label>
                  <Select value={portfolio.theme} onValueChange={(v) => setPortfolio({ ...portfolio, theme: v })}>
                    <SelectTrigger id="portfolio-theme">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="modern">Modern Professional</SelectItem>
                      <SelectItem value="creative">Warm Editorial</SelectItem>
                      <SelectItem value="minimal">Clean Minimalist</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Content Synchronization</CardTitle>
                <CardDescription>Choose whether your portfolio mirrors a Resume Studio document.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="portfolio-sync-mode">Sync Mode</Label>
                  <Select value={portfolio.syncMode} onValueChange={(v) => setPortfolio({ ...portfolio, syncMode: v })}>
                    <SelectTrigger id="portfolio-sync-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sync-from-resume">Sync from Resume (Auto-updates)</SelectItem>
                      <SelectItem value="independent">Independent Profile</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {portfolio.syncMode === 'sync-from-resume' && (
                  <div className="space-y-2.5 bg-info-subtle p-4 rounded-lg border border-info-border">
                    <Label htmlFor="portfolio-source-resume">Source Resume</Label>
                    <Select value={portfolio.resumeId} onValueChange={(v) => setPortfolio({ ...portfolio, resumeId: v })}>
                      <SelectTrigger id="portfolio-source-resume">
                        <SelectValue placeholder="Select a resume to sync from" />
                      </SelectTrigger>
                      <SelectContent>
                        {resumes.map((r) => (
                          <SelectItem key={r._id} value={r._id}>
                            {r.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-info flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      Updates saved to the linked resume automatically appear on your public portfolio page.
                    </p>
                  </div>
                )}

                {portfolio.syncMode === 'independent' && (
                  <div className="p-4 rounded-lg border border-border bg-surface-muted/40 text-sm text-muted-foreground space-y-2">
                    <p>
                      Independent mode publishes your portfolio slug and header without binding to a resume document.
                      For full experience and project blocks, select <strong>Sync from Resume</strong> above.
                    </p>
                    <Button variant="link" className="px-0 h-auto" onClick={() => navigate('/resume-builder')}>
                      Edit source resumes in Resume Studio
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
};

export default PortfolioEditorPage;
