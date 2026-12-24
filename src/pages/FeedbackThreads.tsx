import React, { useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { MessageSquare, Plus, HandHelping } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const FeedbackThreads = () => {
  const navigate = useNavigate();
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [assignedToMe, setAssignedToMe] = useState<any[]>([]);
  const [openRequests, setOpenRequests] = useState<any[]>([]);
  const [resumes, setResumes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token') || '';
      const headers = { Authorization: `Bearer ${token}` };

      const [resumesRes, directedRes, openRes] = await Promise.all([
        fetch(`${API_URL}/api/resumes`, { headers }),
        fetch(`${API_URL}/api/resume-feedback/requests`, { headers }),
        fetch(`${API_URL}/api/resume-feedback/requests/open`, { headers }),
      ]);

      const resumesList = resumesRes.ok ? await resumesRes.json() : [];
      setResumes(Array.isArray(resumesList) ? resumesList : []);
      if (Array.isArray(resumesList) && resumesList.length > 0 && !selectedResumeId) {
        setSelectedResumeId(resumesList[0]._id);
      }

      if (directedRes.ok) {
        const directed = await directedRes.json();
        setAssignedToMe(Array.isArray(directed) ? directed : []);
      }

      if (openRes.ok) {
        const openData = await openRes.json();
        setOpenRequests(Array.isArray(openData) ? openData : []);
      }

      // Fetch requests owned by the user across their saved resumes
      if (Array.isArray(resumesList) && resumesList.length > 0) {
        const perResume = await Promise.all(
          resumesList.slice(0, 6).map((r: any) =>
            fetch(`${API_URL}/api/resume-feedback/requests?resumeId=${r._id}`, { headers })
              .then((resp) => (resp.ok ? resp.json() : []))
              .catch(() => []),
          ),
        );
        const flattened = perResume.flat().map((req: any) => {
          const matchingResume = resumesList.find((r: any) => r._id === req.resumeId);
          return { ...req, resumeTitle: matchingResume?.title || req.resumeSnapshot?.title || 'Resume' };
        });
        setMyRequests(flattened);
      } else {
        setMyRequests([]);
      }
    } catch {
      setError('Unable to load feedback requests.');
    } finally {
      setLoading(false);
    }
  }, [selectedResumeId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleRequestOpenReview = async () => {
    if (!selectedResumeId) return;
    setSubmitting(true);
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/resume-feedback/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ resumeId: selectedResumeId, requestedFrom: 'open' }),
      });
      if (!res.ok) throw new Error('Failed to request review');
      toast.success('Open feedback request posted!');
      setRequestOpen(false);
      fetchAll();
    } catch (e: any) {
      toast.error(e?.message || 'Unable to post feedback request');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickup = async (id: string) => {
    try {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/resume-feedback/requests/${id}/pickup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to claim feedback request');
      toast.success('Request claimed! You can now add review comments.');
      fetchAll();
    } catch (e: any) {
      toast.error(e?.message || 'Could not claim request');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Resume Studio"
          title="Resume Feedback Threads"
          description="Request structured peer and mentor reviews on your resumes or pick up open community review requests."
          breadcrumbs={[
            { label: 'Resume Studio', href: '/resume-builder' },
            { label: 'Feedback Threads' },
          ]}
          actions={
            <Button size="sm" onClick={() => setRequestOpen(true)} disabled={resumes.length === 0}>
              <Plus className="h-4 w-4 mr-1.5" /> Request Feedback
            </Button>
          }
        />

        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title="Failed to load feedback threads" description={error} onRetry={fetchAll} />
        ) : (
          <Tabs defaultValue="requested" className="space-y-6">
            <TabsList>
              <TabsTrigger value="requested">My Requests ({myRequests.length})</TabsTrigger>
              <TabsTrigger value="reviewing">Assigned to Me ({assignedToMe.length})</TabsTrigger>
              <TabsTrigger value="open">Open Queue ({openRequests.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="requested" className="space-y-4">
              {myRequests.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No feedback requests yet"
                  description={
                    resumes.length > 0
                      ? 'Submit one of your resumes to the open peer/mentor review queue.'
                      : 'Create a resume in Resume Studio first before requesting peer feedback.'
                  }
                  actionLabel={resumes.length > 0 ? 'Request Review' : 'Go to Resume Studio'}
                  onAction={() => (resumes.length > 0 ? setRequestOpen(true) : navigate('/resume-builder'))}
                />
              ) : (
                myRequests.map((req) => (
                  <Card key={req._id}>
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <CardTitle className="text-base">{req.resumeTitle || 'Resume'}</CardTitle>
                          <CardDescription>
                            Reviewer: {req.pickedUpBy?.name || (req.requestedFrom === 'open' ? 'Open Queue' : req.requestedFrom?.name || 'Pending')}
                          </CardDescription>
                        </div>
                        <StatusBadge
                          status={req.status === 'completed' ? 'success' : req.status === 'in_progress' ? 'info' : 'warning'}
                          label={req.status}
                        />
                      </div>
                    </CardHeader>
                    <CardContent className="text-xs text-muted-foreground">
                      Requested on {new Date(req.createdAt || req.requestedAt || Date.now()).toLocaleDateString()}
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="reviewing" className="space-y-4">
              {assignedToMe.length === 0 ? (
                <EmptyState
                  icon={HandHelping}
                  title="No assigned reviews"
                  description="Pick up an open resume review request from the Open Queue tab."
                />
              ) : (
                assignedToMe.map((req) => (
                  <Card key={req._id}>
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <CardTitle className="text-base">
                            {req.resumeId?.title || req.resumeSnapshot?.title || 'Resume Review'}
                          </CardTitle>
                          <CardDescription>
                            Requested by {req.requestedBy?.name || 'Student'}
                          </CardDescription>
                        </div>
                        <StatusBadge status="info" label={req.status} />
                      </div>
                    </CardHeader>
                    <CardContent className="text-xs text-muted-foreground">
                      Target Role: {req.resumeId?.targetRole || req.resumeSnapshot?.targetRole || 'General'}
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="open" className="space-y-4">
              {openRequests.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Open review queue is clear"
                  description="There are currently no pending open resume review requests from peers."
                />
              ) : (
                openRequests.map((req) => (
                  <Card key={req._id}>
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <CardTitle className="text-base">
                            {req.resumeSnapshot?.title || 'Peer Resume'}
                          </CardTitle>
                          <CardDescription>
                            Submitted by {req.requestedBy?.name || 'Student'}
                          </CardDescription>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => handlePickup(req._id)}>
                          Pick Up Review
                        </Button>
                      </div>
                    </CardHeader>
                  </Card>
                ))
              )}
            </TabsContent>
          </Tabs>
        )}

        <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request Resume Feedback</DialogTitle>
              <DialogDescription>
                Submit a resume to the open peer/mentor review queue.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="feedback-resume-select">Select Resume</Label>
                <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
                  <SelectTrigger id="feedback-resume-select">
                    <SelectValue placeholder="Choose a resume" />
                  </SelectTrigger>
                  <SelectContent>
                    {resumes.map((r) => (
                      <SelectItem key={r._id} value={r._id}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={handleRequestOpenReview} disabled={submitting || !selectedResumeId}>
                {submitting ? 'Submitting...' : 'Submit Open Request'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default FeedbackThreads;
