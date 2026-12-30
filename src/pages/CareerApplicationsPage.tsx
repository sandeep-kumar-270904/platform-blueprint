import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import {
  Archive, Calendar, ClipboardList, Clock, Plus, FileText, History, CheckCircle2
} from 'lucide-react';
import { toast } from 'sonner';
import { APPLICATION_STATUS_META, ApplicationStatusBadge, SafeExternalAnchor } from '@/components/opportunities/OpportunityHelpers';

const STUDENT_TRACKER_STATUSES = [
  'interested',
  'preparing',
  'applied',
  'assessment',
  'shortlisted',
  'interview',
  'offered',
  'rejected',
  'withdrawn',
  'expired',
];

export const CareerApplicationsPage: React.FC = () => {
  const [applications, setApplications] = useState<any[]>([]);
  const [resumes, setResumes] = useState<any[]>([]);
  const [resumeFiles, setResumeFiles] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newExternalUrl, setNewExternalUrl] = useState('');
  const [newStatus, setNewStatus] = useState('applied');
  const [newResumeFileId, setNewResumeFileId] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [selectedApp, setSelectedApp] = useState<any>(null);
  const [editStatus, setEditStatus] = useState('applied');
  const [editNextAction, setEditNextAction] = useState('');
  const [editAssessmentDate, setEditAssessmentDate] = useState('');
  const [editInterviewDate, setEditInterviewDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editOutcome, setEditOutcome] = useState('');
  const [editResumeFileId, setEditResumeFileId] = useState('');
  const [timelineNote, setTimelineNote] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, rRes, fRes] = await Promise.all([
        api.get('/applications', { params: { status: statusFilter, archived: String(showArchived) } }),
        api.get('/resumes').catch(() => ({ data: [] })),
        api.get('/resumes/files').catch(() => ({ data: { files: [] } })),
      ]);
      setApplications(appRes.data?.applications || []);
      setResumes(Array.isArray(rRes.data) ? rRes.data : []);
      setResumeFiles(Array.isArray(fRes.data?.files) ? fRes.data.files : []);
    } catch {
      toast.error('Failed to load your applications');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showArchived]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newRole.trim()) {
      toast.error('Company and role are required.');
      return;
    }
    try {
      await api.post('/applications', {
        manualCompany: newCompany.trim(),
        manualRole: newRole.trim(),
        manualLocation: newLocation.trim() || undefined,
        externalUrl: newExternalUrl.trim() || undefined,
        status: newStatus,
        resumeFileId: newResumeFileId || undefined,
        personalNotes: newNotes.trim() || undefined,
      });
      toast.success('Application added to tracker');
      setAddOpen(false);
      setNewCompany('');
      setNewRole('');
      setNewLocation('');
      setNewExternalUrl('');
      setNewNotes('');
      loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not add application');
    }
  };

  const openManageDialog = (app: any) => {
    setSelectedApp(app);
    setEditStatus(app.status || 'applied');
    setEditNextAction(app.nextAction || '');
    setEditAssessmentDate(app.assessmentDate ? app.assessmentDate.slice(0, 10) : '');
    setEditInterviewDate(app.interviewDate ? app.interviewDate.slice(0, 10) : '');
    setEditNotes(app.personalNotes || '');
    setEditOutcome(app.outcomeDetails || '');
    setEditResumeFileId(app.resumeFileId?._id || '');
    setTimelineNote('');
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    try {
      const payload: Record<string, any> = {
        nextAction: editNextAction,
        assessmentDate: editAssessmentDate || null,
        interviewDate: editInterviewDate || null,
        personalNotes: editNotes,
        outcomeDetails: editOutcome,
        resumeFileId: editResumeFileId || null,
      };
      if (selectedApp.studentManaged || selectedApp.applyMode !== 'in-app' || editStatus === 'withdrawn') {
        payload.status = editStatus;
      }
      const res = await api.patch(`/applications/${selectedApp._id}`, payload);
      setSelectedApp(res.data.application);
      toast.success('Application updated');
      loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Update failed');
    }
  };

  const handleAddTimelineEvent = async () => {
    if (!selectedApp || !timelineNote.trim()) return;
    try {
      const res = await api.post(`/applications/${selectedApp._id}/timeline`, {
        eventType: 'milestone',
        note: timelineNote.trim(),
      });
      setSelectedApp((prev: any) => ({ ...prev, statusHistory: res.data.statusHistory }));
      setTimelineNote('');
      toast.success('Timeline entry recorded');
      loadData();
    } catch {
      toast.error('Could not add timeline entry');
    }
  };

  const handleArchiveToggle = async (app: any) => {
    try {
      await api.patch(`/applications/${app._id}`, { archived: !app.archived });
      toast.success(app.archived ? 'Application restored' : 'Application archived');
      loadData();
    } catch {
      toast.error('Could not update archive status');
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Application Tracker"
          title="My Career Applications"
          description="Track internal applications, manually log external company applications, monitor assessments & interviews, and review status timelines."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: 'Applications' },
          ]}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/tracker">College Applications</Link>
              </Button>
              <Button size="sm" onClick={() => setAddOpen(true)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" /> Track External Application
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-48" aria-label="Filter by status">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {Object.entries(APPLICATION_STATUS_META).map(([k, meta]) => (
                  <SelectItem key={k} value={k}>{meta.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant={showArchived ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setShowArchived((v) => !v)}
              className="gap-1.5"
            >
              <Archive className="h-3.5 w-3.5" />
              {showArchived ? 'Showing Archived' : 'Active Applications'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            External applications are manually updated; internal applications reflect verified organizer stage updates.
          </p>
        </div>

        {loading ? (
          <SkeletonList rows={4} />
        ) : applications.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={showArchived ? 'No archived applications' : 'No applications tracked yet'}
            description="Apply to opportunities on StudentHub or manually log external company applications to keep every stage and interview date organized."
            actionLabel="Track External Application"
            onAction={() => setAddOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {applications.map((app) => {
              const roleTitle = app.job?.title || app.manualRole || 'Opportunity';
              const companyName = app.job?.company?.name || app.manualCompany || 'Company';
              return (
                <Card key={app._id} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <ApplicationStatusBadge status={app.status} />
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {String(app.applicationSource || 'internal').replace('_', ' ')}
                          </Badge>
                        </div>
                        <CardTitle className="text-lg">{roleTitle}</CardTitle>
                        <CardDescription>{companyName}</CardDescription>
                      </div>
                      <Button variant="ghost" size="icon" aria-label="Archive application" onClick={() => handleArchiveToggle(app)}>
                        <Archive className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    {app.resumeFileId && (
                      <div className="flex items-center gap-1.5 text-foreground">
                        <FileText className="h-3.5 w-3.5" />
                        Resume: {app.resumeFileId.versionLabel} ({app.resumeFileId.originalName})
                      </div>
                    )}
                    {!app.resumeFileId && app.resumeSnapshot?.title && (
                      <div className="flex items-center gap-1.5 text-foreground">
                        <FileText className="h-3.5 w-3.5" />
                        Resume: {app.resumeSnapshot.title}
                      </div>
                    )}
                    {app.assessmentDate && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-violet-600" />
                        Assessment: {new Date(app.assessmentDate).toLocaleDateString()}
                      </div>
                    )}
                    {app.interviewDate && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                        Interview: {new Date(app.interviewDate).toLocaleDateString()}
                      </div>
                    )}
                    {app.nextAction && (
                      <div><strong>Next action:</strong> {app.nextAction}</div>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> Updated {new Date(app.updatedAt).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-2">
                        {app.externalUrl && (
                          <SafeExternalAnchor url={app.externalUrl} className="text-primary hover:underline">
                            Portal Link
                          </SafeExternalAnchor>
                        )}
                        <Button variant="outline" size="sm" onClick={() => openManageDialog(app)}>
                          Details & Timeline
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      {/* Add External Application Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Track External Application</DialogTitle>
            <DialogDescription>Record an application submitted outside StudentHub to track interviews, notes, and outcomes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateManual} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="man-comp">Company *</Label>
                <Input id="man-comp" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-role">Role *</Label>
                <Input id="man-role" value={newRole} onChange={(e) => setNewRole(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-loc">Location</Label>
                <Input id="man-loc" value={newLocation} onChange={(e) => setNewLocation(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STUDENT_TRACKER_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>{APPLICATION_STATUS_META[s]?.label || s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="man-url">Company Career URL (Optional)</Label>
              <Input id="man-url" type="url" value={newExternalUrl} onChange={(e) => setNewExternalUrl(e.target.value)} placeholder="https://..." />
            </div>
            {resumeFiles.length > 0 && (
              <div className="space-y-1">
                <Label>Resume Version Used</Label>
                <Select value={newResumeFileId} onValueChange={setNewResumeFileId}>
                  <SelectTrigger><SelectValue placeholder="Optional resume file" /></SelectTrigger>
                  <SelectContent>
                    {resumeFiles.map((f) => (
                      <SelectItem key={f._id} value={f._id}>{f.versionLabel} ({f.originalName})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="man-notes">Personal Notes</Label>
              <Textarea id="man-notes" rows={3} value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit">Save Application</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Application Detail & Timeline Dialog */}
      <Dialog open={Boolean(selectedApp)} onOpenChange={(o) => !o && setSelectedApp(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedApp?.job?.title || selectedApp?.manualRole}</DialogTitle>
            <DialogDescription>{selectedApp?.job?.company?.name || selectedApp?.manualCompany}</DialogDescription>
          </DialogHeader>

          {selectedApp && (
            <div className="space-y-5">
              <form onSubmit={handleSaveManage} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Current Status</Label>
                    <Select
                      value={editStatus}
                      onValueChange={setEditStatus}
                      disabled={!selectedApp.studentManaged && selectedApp.applyMode === 'in-app'}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STUDENT_TRACKER_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>{APPLICATION_STATUS_META[s]?.label || s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {!selectedApp.studentManaged && selectedApp.applyMode === 'in-app' && (
                      <p className="text-[11px] text-muted-foreground">Organizer controls internal screening stages.</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label>Resume Used</Label>
                    <Select value={editResumeFileId} onValueChange={setEditResumeFileId}>
                      <SelectTrigger><SelectValue placeholder="None linked" /></SelectTrigger>
                      <SelectContent>
                        {resumeFiles.map((f) => (
                          <SelectItem key={f._id} value={f._id}>{f.versionLabel} ({f.originalName})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-assess">Assessment Date</Label>
                    <Input id="ed-assess" type="date" value={editAssessmentDate} onChange={(e) => setEditAssessmentDate(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-inter">Interview Date</Label>
                    <Input id="ed-inter" type="date" value={editInterviewDate} onChange={(e) => setEditInterviewDate(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-next">Next Action</Label>
                  <Input id="ed-next" value={editNextAction} onChange={(e) => setEditNextAction(e.target.value)} placeholder="e.g. Revise system design notes before round 2" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-notes">Private Notes</Label>
                  <Textarea id="ed-notes" rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ed-outcome">Outcome Summary</Label>
                  <Input id="ed-outcome" value={editOutcome} onChange={(e) => setEditOutcome(e.target.value)} placeholder="Optional outcome details" />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm">Save Changes</Button>
                </div>
              </form>

              <div className="border-t pt-4 space-y-3">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" /> Application Timeline
                </h3>
                <div className="flex gap-2">
                  <Input
                    placeholder="Log milestone (e.g. Completed online assessment)"
                    value={timelineNote}
                    onChange={(e) => setTimelineNote(e.target.value)}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={handleAddTimelineEvent}>
                    Add Log
                  </Button>
                </div>
                <ol className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {[...(selectedApp.statusHistory || [])].reverse().map((ev: any, idx: number) => (
                    <li key={idx} className="rounded-lg border p-2.5 text-xs flex items-start gap-2.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground">{ev.note || ev.status}</p>
                        <p className="text-muted-foreground">
                          {ev.status && <span className="capitalize mr-2">{String(ev.status).replace('_', ' ')}</span>}
                          · {ev.changedAt ? new Date(ev.changedAt).toLocaleString() : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CareerApplicationsPage;
