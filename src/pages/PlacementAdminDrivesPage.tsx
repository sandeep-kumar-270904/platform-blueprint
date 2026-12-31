import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { API_ORIGIN } from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download, Megaphone, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { PlacementDriveRoundsEditor } from '@/components/placement/PlacementDriveRoundsEditor';

export const PlacementAdminDrivesPage: React.FC = () => {
  const [drives, setDrives] = useState<any[]>([]);
  const [selectedDrive, setSelectedDrive] = useState<any>(null);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);

  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');
  const [depts, setDepts] = useState('CSE, ECE, IT');
  const [years, setYears] = useState('2027');
  const [minCgpa, setMinCgpa] = useState('7.0');
  const [maxBacklogs, setMaxBacklogs] = useState('0');
  const [deadline, setDeadline] = useState('');
  const [compDisplay, setCompDisplay] = useState('');
  const [roundsCsv, setRoundsCsv] = useState('Registration, Resume Screening, Coding Round, Technical Interview, HR Interview');

  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');

  const loadDrives = useCallback(async () => {
    try {
      const res = await api.get('/placement-drives', { params: { status: 'all' } });
      const list = res.data?.drives || [];
      setDrives(list);
      if (list[0] && !selectedDrive) {
        selectDrive(list[0]);
      }
    } catch {
      toast.error('Failed to load placement drives');
    }
  }, [selectedDrive]);

  const selectDrive = async (drive: any) => {
    setSelectedDrive(drive);
    try {
      const res = await api.get(`/placement-drives/${drive._id}/registrations`);
      setRegistrations(res.data?.registrations || []);
    } catch {
      setRegistrations([]);
    }
  };

  useEffect(() => {
    loadDrives();
  }, [loadDrives]);

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const stagesMap: Record<string, string> = {
        registration: 'registration',
        'resume screening': 'resume_screening',
        'aptitude test': 'aptitude_test',
        'technical assessment': 'technical_assessment',
        'coding round': 'coding_round',
        'group discussion': 'group_discussion',
        'technical interview': 'technical_interview',
        'hr interview': 'hr_interview',
        'final selection': 'final_selection',
      };
      const rounds = roundsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name, idx) => ({
          roundNumber: idx + 1,
          name,
          stageType: stagesMap[name.toLowerCase()] || 'technical_interview',
          status: idx === 0 ? 'active' : 'upcoming',
        }));

      await api.post('/placement-drives', {
        company: company.trim(),
        role: role.trim(),
        description: description.trim(),
        eligibleDepartments: depts.split(',').map((s) => s.trim()).filter(Boolean),
        eligibleAcademicYears: years.split(',').map((s) => s.trim()).filter(Boolean),
        minCgpa: minCgpa ? Number(minCgpa) : null,
        maxBacklogs: maxBacklogs ? Number(maxBacklogs) : null,
        compensation: { display: compDisplay.trim(), verified: true },
        applicationDeadline: deadline,
        rounds,
      });
      toast.success('Placement drive created');
      setShowCreate(false);
      setCompany('');
      setRole('');
      setDescription('');
      loadDrives();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create drive');
    }
  };

  const handleUpdateReg = async (regId: string, status: string, currentRoundNumber: number) => {
    if (!selectedDrive) return;
    try {
      await api.patch(`/placement-drives/${selectedDrive._id}/registrations/${regId}`, {
        status,
        currentRoundNumber,
        roundNumber: currentRoundNumber,
        roundStatus: status === 'not_selected' ? 'rejected' : status === 'selected' ? 'cleared' : 'shortlisted',
      });
      toast.success('Candidate stage updated');
      selectDrive(selectedDrive);
    } catch {
      toast.error('Update failed');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDrive || !annTitle.trim() || !annMsg.trim()) return;
    try {
      await api.post(`/placement-drives/${selectedDrive._id}/announcements`, {
        title: annTitle.trim(),
        message: annMsg.trim(),
      });
      toast.success('Announcement published to registrants');
      setAnnTitle('');
      setAnnMsg('');
      loadDrives();
    } catch {
      toast.error('Failed to publish announcement');
    }
  };

  const handleExportCsv = async () => {
    if (!selectedDrive) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`${API_ORIGIN}/api/placement-drives/${selectedDrive._id}/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return toast.error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `placement_${selectedDrive.company}_${selectedDrive._id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Administration"
          title="Placement Drive Management"
          description="Create drives, configure eligibility & recruitment rounds, announce updates, record student round progress, and export reports."
          breadcrumbs={[
            { label: 'Placement Drives', href: '/placement/drives' },
            { label: 'Admin' },
          ]}
          actions={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/placement/drives">Student View</Link>
              </Button>
              <Button size="sm" onClick={() => setShowCreate((v) => !v)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" /> {showCreate ? 'Close Form' : 'New Placement Drive'}
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/admin?section=overview">Back to Governance</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/admin/career-opportunities">Opportunity Review Queue</Link>
          </Button>
        </div>

        {showCreate && (
          <Card>
            <CardHeader>
              <CardTitle>Create Placement Drive</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateDrive} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1"><Label>Company *</Label><Input value={company} onChange={(e) => setCompany(e.target.value)} required /></div>
                  <div className="space-y-1"><Label>Role *</Label><Input value={role} onChange={(e) => setRole(e.target.value)} required /></div>
                  <div className="space-y-1"><Label>Deadline *</Label><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} required /></div>
                  <div className="space-y-1"><Label>Eligible Departments</Label><Input value={depts} onChange={(e) => setDepts(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Eligible Batches</Label><Input value={years} onChange={(e) => setYears(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Compensation</Label><Input value={compDisplay} onChange={(e) => setCompDisplay(e.target.value)} placeholder="e.g. 14 LPA CTC" /></div>
                  <div className="space-y-1"><Label>Min CGPA</Label><Input type="number" step="0.1" value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Max Backlogs</Label><Input type="number" value={maxBacklogs} onChange={(e) => setMaxBacklogs(e.target.value)} /></div>
                </div>
                <div className="space-y-1"><Label>Recruitment Rounds (comma separated)</Label><Input value={roundsCsv} onChange={(e) => setRoundsCsv(e.target.value)} /></div>
                <div className="space-y-1"><Label>Description *</Label><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required /></div>
                <Button type="submit">Publish Drive</Button>
              </form>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            {drives.map((d) => (
              <Card
                key={d._id}
                onClick={() => selectDrive(d)}
                className={`cursor-pointer ${selectedDrive?._id === d._id ? 'border-primary ring-1 ring-primary' : ''}`}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm">{d.company} — {d.role}</p>
                    <Badge variant="outline" className="text-[10px] capitalize">{d.status.replace('_', ' ')}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{d.registrationCount || 0} registered</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="lg:col-span-2 space-y-5">
            {selectedDrive ? (
              <>
                <PlacementDriveRoundsEditor
                  drive={selectedDrive}
                  onUpdated={(updated) => {
                    setSelectedDrive(updated);
                    setDrives((prev) => prev.map((d) => (d._id === updated._id ? updated : d)));
                  }}
                />
                <Card>
                  <CardHeader className="flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Users className="h-4 w-4 text-primary" /> Registrants ({registrations.length})
                      </CardTitle>
                      <CardDescription>{selectedDrive.company} — {selectedDrive.role}</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {registrations.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No student registrations yet.</p>
                    ) : (
                      registrations.map((reg) => (
                        <div key={reg._id} className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium">{reg.studentId?.full_name || 'Student'}</p>
                            <p className="text-xs text-muted-foreground">
                              {reg.studentId?.department || 'Dept N/A'} · Batch {reg.studentId?.graduation_year || 'N/A'} · Round {reg.currentRoundNumber}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Select value={reg.status} onValueChange={(v) => handleUpdateReg(reg._id, v, reg.currentRoundNumber)}>
                              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="registered">Registered</SelectItem>
                                <SelectItem value="shortlisted">Shortlisted</SelectItem>
                                <SelectItem value="in_round">In Round</SelectItem>
                                <SelectItem value="selected">Selected</SelectItem>
                                <SelectItem value="not_selected">Not Selected</SelectItem>
                              </SelectContent>
                            </Select>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleUpdateReg(reg._id, reg.status, (reg.currentRoundNumber || 1) + 1)}
                            >
                              Advance Round
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-primary" /> Publish Drive Announcement
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handlePublishAnnouncement} className="space-y-3">
                      <Input placeholder="Announcement Title (e.g. Coding Round Schedule)" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
                      <Textarea rows={2} placeholder="Message for registered candidates..." value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} />
                      <Button type="submit" size="sm">Broadcast Announcement</Button>
                    </form>
                  </CardContent>
                </Card>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Select a drive on the left to manage applicants and announcements.</p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default PlacementAdminDrivesPage;
