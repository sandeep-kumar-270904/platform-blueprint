import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { SkeletonList } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/EmptyState';
import {
  ArrowLeft, Bookmark, Building2, Calendar, CheckCircle2, ExternalLink, Flag,
  HelpCircle, MapPin, MessageSquare, Share2, ShieldCheck, AlertTriangle, FileText, Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppShell } from '@/components/layout/AppShell';
import { safeOpenExternal } from '@/lib/safeUrl';
import {
  ApplicationStatusBadge,
  EligibilityBadge,
  OPPORTUNITY_TYPE_LABELS,
  SafeExternalAnchor,
  VerificationBadge,
  formatSalarySummary,
} from '@/components/opportunities/OpportunityHelpers';

export const OpportunityDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { openAssistant } = useAppShell();

  const [data, setData] = useState<any>(null);
  const [resumes, setResumes] = useState<any[]>([]);
  const [resumeFiles, setResumeFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Apply / Question / Report dialogs
  const [applyOpen, setApplyOpen] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [selectedFileId, setSelectedFileId] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  const [questionText, setQuestionText] = useState('');
  const [postingQuestion, setPostingQuestion] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('misleading');
  const [reportDetails, setReportDetails] = useState('');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/opportunities/${id}`);
      setData(res.data);

      if (user) {
        const [rRes, fRes] = await Promise.all([
          api.get('/resumes').catch(() => ({ data: [] })),
          api.get('/resumes/files').catch(() => ({ data: { files: [] } })),
        ]);
        const rList = Array.isArray(rRes.data) ? rRes.data : [];
        const fList = Array.isArray(fRes.data?.files) ? fRes.data.files : [];
        setResumes(rList);
        setResumeFiles(fList);
        const defR = rList.find((r: any) => r.isDefault) || rList[0];
        const defF = fList.find((f: any) => f.isPreferred) || fList[0];
        if (defR) setSelectedResumeId(defR._id);
        if (defF) setSelectedFileId(defF._id);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load opportunity details.');
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const opp = data?.opportunity;
  const eligibility = data?.eligibility;
  const myApplication = data?.myApplication;
  const similar = data?.similarOpportunities || [];

  const handleToggleSave = async () => {
    if (!user || !opp) {
      toast.error('Please sign in to save this opportunity.');
      navigate('/auth');
      return;
    }
    try {
      if (data.isSaved) {
        await api.delete(`/opportunities/${opp._id}/save`);
        setData((prev: any) => ({ ...prev, isSaved: false }));
        toast.success('Removed from saved');
      } else {
        await api.post(`/opportunities/${opp._id}/save`);
        setData((prev: any) => ({ ...prev, isSaved: true }));
        toast.success('Saved opportunity');
      }
    } catch {
      toast.error('Could not update saved state');
    }
  };

  const handleInternalApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opp) return;
    setSubmittingApp(true);
    try {
      const res = await api.post(`/opportunities/${opp._id}/apply`, {
        applyMode: 'in-app',
        resumeId: selectedResumeId || undefined,
        resumeFileId: selectedFileId || undefined,
        coverLetter: coverLetter.trim() || undefined,
      });
      setData((prev: any) => ({ ...prev, myApplication: res.data.application }));
      toast.success('Application submitted and added to your Application Tracker!');
      setApplyOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit application');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleExternalApply = async () => {
    if (!opp?.externalUrl) return;
    safeOpenExternal(opp.externalUrl);
    if (!user) return;
    if (!myApplication) {
      try {
        const res = await api.post(`/opportunities/${opp._id}/apply`, {
          applyMode: 'external',
        });
        setData((prev: any) => ({ ...prev, myApplication: res.data.application }));
        toast.success('Recorded in your Application Tracker (manual updates supported).');
      } catch {
        // Already tracked or deadline closed
      }
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || !opp) return;
    setPostingQuestion(true);
    try {
      const res = await api.post(`/opportunities/${opp._id}/questions`, { question: questionText.trim() });
      setData((prev: any) => ({
        ...prev,
        opportunity: { ...prev.opportunity, questions: res.data.questions },
      }));
      setQuestionText('');
      toast.success('Question posted');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to post question');
    } finally {
      setPostingQuestion(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opp) return;
    try {
      await api.post(`/opportunities/${opp._id}/report`, {
        reason: reportReason,
        details: reportDetails.trim(),
      });
      toast.success('Report submitted for moderation review.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not submit report');
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success('Opportunity link copied');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 max-w-6xl space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Opportunities
        </Button>

        {loading ? (
          <SkeletonList rows={4} />
        ) : error || !opp ? (
          <ErrorState title="Opportunity not found" description={error || 'Unable to load listing.'} onRetry={loadDetail} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Detail Column */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="capitalize">
                      {OPPORTUNITY_TYPE_LABELS[opp.jobType] || opp.jobType}
                    </Badge>
                    <VerificationBadge level={opp.verification?.level} />
                    <Badge variant="outline" className="capitalize">{opp.status}</Badge>
                    {myApplication && <ApplicationStatusBadge status={myApplication.status} />}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{opp.title}</h1>
                      <p className="text-base text-muted-foreground mt-1 flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        <span className="font-medium text-foreground">{opp.company?.name}</span>
                        <span>· {opp.location || 'Remote'} ({opp.workMode})</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {user && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openAssistant({ contextModule: 'opportunities', contextLabel: opp.title })}
                        >
                          <Sparkles className="h-3.5 w-3.5 mr-1 text-primary" /> AI Prep
                        </Button>
                      )}
                      <Button variant="outline" size="icon" aria-label="Save opportunity" onClick={handleToggleSave}>
                        <Bookmark className="h-4 w-4" fill={data.isSaved ? 'currentColor' : 'none'} />
                      </Button>
                      <Button variant="outline" size="icon" aria-label="Share opportunity" onClick={handleShare}>
                        <Share2 className="h-4 w-4" />
                      </Button>
                      {user && (
                        <Button variant="outline" size="icon" aria-label="Report incorrect info" onClick={() => setReportOpen(true)}>
                          <Flag className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {opp.companyOverview && (
                    <section>
                      <h2 className="font-semibold text-base mb-1.5">Company Overview</h2>
                      <p className="text-sm text-muted-foreground whitespace-pre-line">{opp.companyOverview}</p>
                    </section>
                  )}

                  <section>
                    <h2 className="font-semibold text-base mb-1.5">Role Description</h2>
                    <p className="text-sm text-muted-foreground whitespace-pre-line">{opp.description}</p>
                  </section>

                  {opp.responsibilities?.length > 0 && (
                    <section>
                      <h2 className="font-semibold text-base mb-1.5">Responsibilities</h2>
                      <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
                        {opp.responsibilities.map((r: string, idx: number) => <li key={idx}>{r}</li>)}
                      </ul>
                    </section>
                  )}

                  {(opp.requiredSkills?.length > 0 || opp.preferredSkills?.length > 0 || opp.skills?.length > 0) && (
                    <section className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <h3 className="font-semibold text-sm mb-2">Required Skills</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {(opp.requiredSkills?.length ? opp.requiredSkills : opp.skills).map((s: string) => (
                            <Badge key={s} variant="secondary">{s}</Badge>
                          ))}
                        </div>
                      </div>
                      {opp.preferredSkills?.length > 0 && (
                        <div>
                          <h3 className="font-semibold text-sm mb-2">Preferred Skills</h3>
                          <div className="flex flex-wrap gap-1.5">
                            {opp.preferredSkills.map((s: string) => (
                              <Badge key={s} variant="outline">{s}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {opp.selectionProcess?.length > 0 && (
                    <section>
                      <h2 className="font-semibold text-base mb-2">Selection Process</h2>
                      <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-1">
                        {opp.selectionProcess.map((step: string, idx: number) => <li key={idx}>{step}</li>)}
                      </ol>
                    </section>
                  )}

                  {opp.requiredDocuments?.length > 0 && (
                    <section>
                      <h2 className="font-semibold text-base mb-1.5">Required Documents</h2>
                      <div className="flex flex-wrap gap-2">
                        {opp.requiredDocuments.map((d: string, i: number) => (
                          <Badge key={i} variant="outline" className="gap-1"><FileText className="h-3 w-3" /> {d}</Badge>
                        ))}
                      </div>
                    </section>
                  )}
                </CardContent>
              </Card>

              {/* Q&A Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" /> Questions & Clarifications
                  </CardTitle>
                  <CardDescription>Ask questions about role requirements, process, or deadlines.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {user && (
                    <form onSubmit={handleAskQuestion} className="space-y-2">
                      <Textarea
                        placeholder="Ask a question about this opportunity..."
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        rows={2}
                      />
                      <Button type="submit" size="sm" disabled={postingQuestion || !questionText.trim()}>
                        {postingQuestion ? 'Posting...' : 'Ask Question'}
                      </Button>
                    </form>
                  )}
                  {(opp.questions || []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">No questions yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {opp.questions.map((q: any) => (
                        <div key={q._id} className="rounded-lg border p-3 space-y-1.5">
                          <p className="text-sm font-medium">{q.question}</p>
                          <p className="text-xs text-muted-foreground">
                            Asked by {q.user?.full_name || 'Student'} · {new Date(q.createdAt).toLocaleDateString()}
                          </p>
                          {q.answer && (
                            <div className="mt-2 pl-3 border-l-2 border-primary/40 text-sm text-foreground">
                              <span className="font-medium text-xs text-primary block">Organizer Answer</span>
                              {q.answer}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Sidebar: Apply, Eligibility, Metadata & Similar */}
            <div className="space-y-5">
              {/* Apply Action Card */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Apply & Track</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {myApplication ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Tracked in Applications</span>
                        <ApplicationStatusBadge status={myApplication.status} />
                      </div>
                      <Button variant="outline" size="sm" className="w-full" asChild>
                        <Link to="/opportunities/applications">Open Application Tracker</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(opp.applyMode === 'in-app' || opp.applyMode === 'both') && (
                        <Button
                          className="w-full"
                          disabled={opp.status !== 'published'}
                          onClick={() => {
                            if (!user) return navigate('/auth');
                            setApplyOpen(true);
                          }}
                        >
                          Apply via StudentHub
                        </Button>
                      )}
                      {(opp.applyMode === 'external' || opp.applyMode === 'both') && opp.externalUrl && (
                        <Button
                          variant={opp.applyMode === 'external' ? 'default' : 'outline'}
                          className="w-full gap-1.5"
                          onClick={handleExternalApply}
                        >
                          Apply on Official Site <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  )}

                  {opp.applicationInstructions && (
                    <p className="text-xs text-muted-foreground border-t pt-2">{opp.applicationInstructions}</p>
                  )}

                  <div className="text-xs text-muted-foreground space-y-1.5 border-t pt-3">
                    {formatSalarySummary(opp.salary) && (
                      <div><span className="font-medium text-foreground">Compensation:</span> {formatSalarySummary(opp.salary)}</div>
                    )}
                    <div><span className="font-medium text-foreground">Experience:</span> {opp.experienceLevel || 'Entry'}</div>
                    <div>
                      <span className="font-medium text-foreground">Deadline:</span>{' '}
                      {opp.applicationDeadline ? new Date(opp.applicationDeadline).toLocaleDateString() : 'Rolling / Not specified'}
                    </div>
                    <div>
                      <span className="font-medium text-foreground">Source:</span>{' '}
                      <span className="capitalize">{String(opp.sourceType || 'recruiter').replace('_', ' ')}</span>
                    </div>
                    {opp.verification?.lastVerifiedAt && (
                      <div>
                        <span className="font-medium text-foreground">Last Verified:</span>{' '}
                        {new Date(opp.verification.lastVerifiedAt).toLocaleDateString()}
                      </div>
                    )}
                    {opp.verification?.officialSourceUrl && (
                      <div>
                        <SafeExternalAnchor url={opp.verification.officialSourceUrl} className="text-primary inline-flex items-center gap-1 hover:underline">
                          Official Source <ExternalLink className="h-3 w-3" />
                        </SafeExternalAnchor>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Eligibility Evaluation Card */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center justify-between gap-2">
                    <span>Eligibility Check</span>
                    {eligibility && <EligibilityBadge eligibility={eligibility} />}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {!user ? (
                    <p className="text-muted-foreground">Sign in and complete your Career Profile to evaluate eligibility.</p>
                  ) : eligibility ? (
                    <>
                      {eligibility.criteriaBreakdown?.length > 0 && (
                        <ul className="space-y-1.5">
                          {eligibility.criteriaBreakdown.map((c: any, idx: number) => (
                            <li key={idx} className="flex items-start gap-2">
                              {c.status === 'met' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              ) : c.status === 'failed' ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                              ) : (
                                <HelpCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                              )}
                              <span><strong>{c.criterion}:</strong> {c.detail}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {eligibility.matchingSkills?.length > 0 && (
                        <div>
                          <span className="font-medium text-emerald-700 dark:text-emerald-300">Matching skills: </span>
                          {eligibility.matchingSkills.join(', ')}
                        </div>
                      )}
                      {eligibility.missingSkills?.length > 0 && (
                        <div>
                          <span className="font-medium text-amber-700 dark:text-amber-300">Skills to strengthen: </span>
                          {eligibility.missingSkills.join(', ')}
                        </div>
                      )}
                      {eligibility.missingProfileFields?.length > 0 && (
                        <div className="rounded bg-amber-50 dark:bg-amber-950/30 p-2 text-amber-800 dark:text-amber-200">
                          Missing profile fields: {eligibility.missingProfileFields.join(', ')}.{' '}
                          <Link to="/career/profile" className="underline font-medium">Update Career Profile</Link>
                        </div>
                      )}
                    </>
                  ) : null}
                </CardContent>
              </Card>

              {/* Similar Opportunities */}
              {similar.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Similar Opportunities</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {similar.map((s: any) => (
                      <Link key={s._id} to={`/opportunities/${s._id}`} className="block rounded-lg border p-2.5 hover:bg-accent/50 transition">
                        <p className="text-sm font-medium line-clamp-1">{s.title}</p>
                        <p className="text-xs text-muted-foreground">{s.company?.name} · {s.location}</p>
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Internal Apply Dialog */}
      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply to {opp?.title}</DialogTitle>
            <DialogDescription>Choose a resume version or private uploaded file to submit with your application.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInternalApply} className="space-y-4">
            {resumeFiles.length > 0 && (
              <div className="space-y-1.5">
                <Label>Uploaded Resume File (Private)</Label>
                <Select value={selectedFileId} onValueChange={setSelectedFileId}>
                  <SelectTrigger><SelectValue placeholder="Optional resume file" /></SelectTrigger>
                  <SelectContent>
                    {resumeFiles.map((f: any) => (
                      <SelectItem key={f._id} value={f._id}>
                        {f.versionLabel} ({f.originalName})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {resumes.length > 0 && (
              <div className="space-y-1.5">
                <Label>StudentHub Resume Version</Label>
                <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
                  <SelectTrigger><SelectValue placeholder="Optional builder resume" /></SelectTrigger>
                  <SelectContent>
                    {resumes.map((r: any) => (
                      <SelectItem key={r._id} value={r._id}>{r.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="apply-cover">Cover Note (Optional)</Label>
              <Textarea
                id="apply-cover"
                rows={4}
                placeholder="Briefly share relevant experience or motivation..."
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setApplyOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submittingApp}>{submittingApp ? 'Submitting...' : 'Submit Application'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Report Incorrect Info Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Opportunity Listing</DialogTitle>
            <DialogDescription>Help keep StudentHub opportunities accurate and verified.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReport} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Select value={reportReason} onValueChange={setReportReason}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="misleading">Misleading / Outdated Details</SelectItem>
                  <SelectItem value="fraud_scam">Suspected Fraud or Scam</SelectItem>
                  <SelectItem value="spam">Spam Listing</SelectItem>
                  <SelectItem value="discriminatory">Discriminatory Criteria</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-details">Details</Label>
              <Textarea id="rep-details" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} rows={3} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
              <Button type="submit" variant="destructive">Submit Report</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OpportunityDetail;
