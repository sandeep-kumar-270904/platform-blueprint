import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { SkeletonList } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/EmptyState';
import { ArrowLeft, Calendar, CheckCircle2, HelpCircle, AlertTriangle, Megaphone, Layers } from 'lucide-react';
import { toast } from 'sonner';
import { EligibilityBadge } from '@/components/opportunities/OpportunityHelpers';

export const PlacementDriveDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [drive, setDrive] = useState<any>(null);
  const [eligibility, setEligibility] = useState<any>(null);
  const [myReg, setMyReg] = useState<any>(null);
  const [resumeFiles, setResumeFiles] = useState<any[]>([]);
  const [selectedFileId, setSelectedFileId] = useState('');
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);

  const loadDrive = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [res, filesRes] = await Promise.all([
        api.get(`/placement-drives/${id}`),
        user ? api.get('/resumes/files').catch(() => ({ data: { files: [] } })) : Promise.resolve({ data: { files: [] } }),
      ]);
      setDrive(res.data?.drive);
      setEligibility(res.data?.eligibility);
      setMyReg(res.data?.myRegistration);
      const files = filesRes.data?.files || [];
      setResumeFiles(files);
      const pref = files.find((f: any) => f.isPreferred) || files[0];
      if (pref) setSelectedFileId(pref._id);
    } catch {
      setDrive(null);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    loadDrive();
  }, [loadDrive]);

  const handleRegister = async () => {
    if (!user) return navigate('/auth');
    if (!drive) return;
    setRegistering(true);
    try {
      const res = await api.post(`/placement-drives/${drive._id}/register`, {
        resumeFileId: selectedFileId || undefined,
      });
      setMyReg(res.data.registration);
      toast.success('Successfully registered for placement drive!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Registration failed');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 max-w-5xl space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate('/placement/drives')} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Placement Drives
        </Button>

        {loading ? (
          <SkeletonList rows={3} />
        ) : !drive ? (
          <ErrorState title="Placement drive not found" onRetry={loadDrive} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge variant="secondary" className="capitalize">{drive.status.replace('_', ' ')}</Badge>
                    {eligibility && <EligibilityBadge eligibility={eligibility} />}
                  </div>
                  <CardTitle className="text-2xl">{drive.company} — {drive.role}</CardTitle>
                  <CardDescription>{drive.location} · {drive.compensation?.display || 'Compensation announced in drive'}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground whitespace-pre-line">{drive.description}</p>
                  {drive.otherConditions && (
                    <div className="text-xs rounded-lg border p-3 bg-muted/40">
                      <strong>Eligibility Conditions:</strong> {drive.otherConditions}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" /> Recruitment Rounds
                  </CardTitle>
                  <CardDescription>Stages configured for this drive.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(drive.rounds || []).map((r: any) => {
                    const myRound = (myReg?.roundStatuses || []).find((rs: any) => rs.roundNumber === r.roundNumber);
                    return (
                      <div key={r.roundNumber} className="rounded-lg border p-3 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">Round {r.roundNumber}: {r.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">{String(r.stageType).replace('_', ' ')} · Stage {r.status}</p>
                          {r.description && <p className="text-xs text-muted-foreground mt-1">{r.description}</p>}
                          {myRound?.feedback && <p className="text-xs text-primary mt-1">Feedback: {myRound.feedback}</p>}
                        </div>
                        {myRound && (
                          <Badge variant="outline" className="capitalize shrink-0">
                            Your Status: {myRound.status}
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-primary" /> Drive Announcements
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(drive.announcements || []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">No announcements posted yet.</p>
                  ) : (
                    drive.announcements.map((a: any, i: number) => (
                      <div key={i} className="rounded-lg border p-3 space-y-1">
                        <p className="text-sm font-semibold">{a.title}</p>
                        <p className="text-xs text-muted-foreground">{a.message}</p>
                        <p className="text-[11px] text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</p>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Participation & Eligibility</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5" /> Deadline: {new Date(drive.applicationDeadline).toLocaleDateString()}
                  </div>

                  {eligibility?.criteriaBreakdown?.length > 0 && (
                    <ul className="space-y-1.5 border-t pt-2">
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

                  {myReg ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/30 p-3 space-y-1">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300 capitalize">
                        Registered · {myReg.status.replace('_', ' ')}
                      </p>
                      <p>Current Round: {myReg.currentRoundNumber}</p>
                      {myReg.disclosedOutcome && <p>Outcome: {myReg.disclosedOutcome}</p>}
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2 border-t">
                      {resumeFiles.length > 0 && (
                        <div className="space-y-1">
                          <Label>Attach Resume Version</Label>
                          <Select value={selectedFileId} onValueChange={setSelectedFileId}>
                            <SelectTrigger><SelectValue placeholder="Choose resume file" /></SelectTrigger>
                            <SelectContent>
                              {resumeFiles.map((rf) => (
                                <SelectItem key={rf._id} value={rf._id}>{rf.versionLabel} ({rf.originalName})</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      {eligibility?.missingProfileFields?.length > 0 && (
                        <p className="text-amber-700 dark:text-amber-300">
                          Complete {eligibility.missingProfileFields.join(', ')} in your{' '}
                          <Link to="/career/profile" className="underline">Career Profile</Link> before registering.
                        </p>
                      )}
                      <Button className="w-full" disabled={registering || eligibility?.state === 'not_eligible'} onClick={handleRegister}>
                        {registering ? 'Registering...' : 'Register for Placement Drive'}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PlacementDriveDetail;
