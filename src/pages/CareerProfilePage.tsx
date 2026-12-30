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
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SkeletonList } from '@/components/ui/skeleton';
import {
  CheckCircle2, Circle, Download, FileText, Lock, Plus, Save, Star, Trash2, Upload, FolderGit2
} from 'lucide-react';
import { toast } from 'sonner';

export const CareerProfilePage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [headline, setHeadline] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [cgpa, setCgpa] = useState('');
  const [backlogsCount, setBacklogsCount] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [techSkillsText, setTechSkillsText] = useState('');
  const [preferredRolesText, setPreferredRolesText] = useState('');
  const [preferredLocationsText, setPreferredLocationsText] = useState('');
  const [careerInterestsText, setCareerInterestsText] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [allowProfileView, setAllowProfileView] = useState(false);
  const [allowResumeDownload, setAllowResumeDownload] = useState(false);
  const [allowAcademicDetails, setAllowAcademicDetails] = useState(false);
  const [allowContact, setAllowContact] = useState(false);

  const [projects, setProjects] = useState<any[]>([]);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newProjectStack, setNewProjectStack] = useState('');

  const [certifications, setCertifications] = useState<any[]>([]);
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');

  const [completion, setCompletion] = useState<any>(null);
  const [resumeFiles, setResumeFiles] = useState<any[]>([]);
  const [versionLabel, setVersionLabel] = useState('General Resume');
  const [uploadingFile, setUploadingFile] = useState(false);

  const splitCsv = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, filesRes] = await Promise.all([
        api.get('/career-profile/me'),
        api.get('/resumes/files'),
      ]);
      const p = profRes.data?.profile;
      if (p) {
        setHeadline(p.headline || '');
        setIntroduction(p.introduction || '');
        setDepartment(p.department || '');
        setAcademicYear(p.academicYear || '');
        setCgpa(p.cgpa != null ? String(p.cgpa) : '');
        setBacklogsCount(p.backlogsCount != null ? String(p.backlogsCount) : '');
        setSkillsText((p.skills || []).join(', '));
        setTechSkillsText((p.technicalSkills || []).join(', '));
        setPreferredRolesText((p.preferredRoles || []).join(', '));
        setPreferredLocationsText((p.preferredLocations || []).join(', '));
        setCareerInterestsText((p.careerInterests || []).join(', '));
        setPortfolioUrl(p.portfolioUrl || '');
        setGithubUrl(p.githubUrl || '');
        setLinkedinUrl(p.linkedinUrl || '');
        setVisibility(p.visibility || 'private');
        setAllowProfileView(Boolean(p.recruiterAccess?.allowProfileView));
        setAllowResumeDownload(Boolean(p.recruiterAccess?.allowResumeDownload));
        setAllowAcademicDetails(Boolean(p.recruiterAccess?.allowAcademicDetails));
        setAllowContact(Boolean(p.recruiterAccess?.allowContact));
        setProjects(Array.isArray(p.projects) ? p.projects : []);
        setCertifications(Array.isArray(p.certifications) ? p.certifications : []);
      }
      setCompletion(profRes.data?.completion || null);
      setResumeFiles(filesRes.data?.files || []);
    } catch {
      toast.error('Failed to load career profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/career-profile/me', {
        headline,
        introduction,
        department,
        academicYear,
        cgpa: cgpa === '' ? null : Number(cgpa),
        backlogsCount: backlogsCount === '' ? null : Number(backlogsCount),
        skills: splitCsv(skillsText),
        technicalSkills: splitCsv(techSkillsText),
        preferredRoles: splitCsv(preferredRolesText),
        preferredLocations: splitCsv(preferredLocationsText),
        careerInterests: splitCsv(careerInterestsText),
        portfolioUrl,
        githubUrl,
        linkedinUrl,
        projects,
        certifications,
        visibility,
        recruiterAccess: {
          allowProfileView,
          allowResumeDownload,
          allowAcademicDetails,
          allowContact,
        },
      });
      setCompletion(res.data?.completion || null);
      toast.success('Career profile saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProject = () => {
    if (!newProjectTitle.trim()) return;
    setProjects((prev) => [
      ...prev,
      {
        title: newProjectTitle.trim(),
        description: newProjectDesc.trim(),
        techStack: splitCsv(newProjectStack),
      },
    ]);
    setNewProjectTitle('');
    setNewProjectDesc('');
    setNewProjectStack('');
  };

  const handleAddCert = () => {
    if (!newCertName.trim()) return;
    setCertifications((prev) => [
      ...prev,
      { name: newCertName.trim(), issuer: newCertIssuer.trim() },
    ]);
    setNewCertName('');
    setNewCertIssuer('');
  };

  const handleUploadResumeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('versionLabel', versionLabel.trim() || 'General Resume');
    setUploadingFile(true);
    try {
      await api.post('/resumes/files', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Resume uploaded securely to private storage');
      loadProfile();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Resume upload failed');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleSetPreferredFile = async (fileId: string) => {
    try {
      await api.patch(`/resumes/files/${fileId}/preferred`);
      toast.success('Preferred resume updated');
      loadProfile();
    } catch {
      toast.error('Failed to update preferred resume');
    }
  };

  const handleDownloadPrivateResume = async (file: any) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_ORIGIN}/api/resumes/files/${file._id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Download denied or file unavailable');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName || 'resume.pdf';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || 'Unable to download resume');
    }
  };

  const handleDeleteResumeFile = async (fileId: string) => {
    try {
      await api.delete(`/resumes/files/${fileId}`);
      toast.success('Resume deleted and link revoked');
      loadProfile();
    } catch {
      toast.error('Could not delete resume file');
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6 max-w-6xl">
        <SectionHeader
          as="h1"
          eyebrow="Career Identity"
          title="Career Profile & Private Resume Manager"
          description="Manage career skills, projects, academic eligibility data, recruiter privacy permissions, and private versioned resumes."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: 'Career Profile' },
          ]}
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link to="/resume-builder">Open Resume Builder</Link>
            </Button>
          }
        />

        {loading ? (
          <SkeletonList rows={4} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <form onSubmit={handleSaveProfile} className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Professional Summary & Academics</CardTitle>
                    <CardDescription>Used for transparent opportunity matching without exposing restricted academic details unless permitted.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="cp-head">Professional Headline</Label>
                      <Input id="cp-head" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Final Year CSE Student · Full Stack & Distributed Systems" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cp-intro">Career Introduction</Label>
                      <Textarea id="cp-intro" rows={3} value={introduction} onChange={(e) => setIntroduction(e.target.value)} />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-dept">Department</Label>
                        <Input id="cp-dept" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Computer Science" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-year">Academic Year / Graduation Batch</Label>
                        <Input id="cp-year" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="e.g. 2027" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-cgpa">CGPA (Optional, Privacy Controlled)</Label>
                        <Input id="cp-cgpa" type="number" step="0.01" min="0" max="10" value={cgpa} onChange={(e) => setCgpa(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-backlogs">Active Backlogs (Optional)</Label>
                        <Input id="cp-backlogs" type="number" min="0" value={backlogsCount} onChange={(e) => setBacklogsCount(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-skills">Core Skills (comma separated)</Label>
                        <Input id="cp-skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="Problem Solving, Teamwork, System Design" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-tech">Technical Skills (comma separated)</Label>
                        <Input id="cp-tech" value={techSkillsText} onChange={(e) => setTechSkillsText(e.target.value)} placeholder="React, TypeScript, Node.js, MongoDB" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-roles">Preferred Roles</Label>
                        <Input id="cp-roles" value={preferredRolesText} onChange={(e) => setPreferredRolesText(e.target.value)} placeholder="Backend Intern, Software Engineer" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-locs">Preferred Locations</Label>
                        <Input id="cp-locs" value={preferredLocationsText} onChange={(e) => setPreferredLocationsText(e.target.value)} placeholder="Remote, Bengaluru, Hyderabad" />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3 pt-2">
                      <div className="space-y-1">
                        <Label htmlFor="cp-port">Portfolio URL</Label>
                        <Input id="cp-port" type="url" value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="cp-gh">GitHub URL</Label>
                        <Input id="cp-gh" type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="cp-li">LinkedIn URL</Label>
                        <Input id="cp-li" type="url" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Projects & Certifications */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><FolderGit2 className="h-4 w-4 text-primary" /> Projects & Certifications</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid sm:grid-cols-3 gap-2">
                      <Input placeholder="Project Title" value={newProjectTitle} onChange={(e) => setNewProjectTitle(e.target.value)} />
                      <Input placeholder="Tech Stack (CSV)" value={newProjectStack} onChange={(e) => setNewProjectStack(e.target.value)} />
                      <Button type="button" variant="outline" onClick={handleAddProject} className="gap-1.5">
                        <Plus className="h-4 w-4" /> Add Project
                      </Button>
                    </div>
                    <Textarea rows={2} placeholder="Brief project summary..." value={newProjectDesc} onChange={(e) => setNewProjectDesc(e.target.value)} />
                    {projects.length > 0 && (
                      <div className="space-y-2">
                        {projects.map((p, i) => (
                          <div key={i} className="flex items-start justify-between rounded-lg border p-3 text-sm">
                            <div>
                              <p className="font-medium">{p.title}</p>
                              {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                            </div>
                            <Button type="button" variant="ghost" size="icon" onClick={() => setProjects((prev) => prev.filter((_, idx) => idx !== i))}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="border-t pt-4 grid sm:grid-cols-3 gap-2">
                      <Input placeholder="Certification Name" value={newCertName} onChange={(e) => setNewCertName(e.target.value)} />
                      <Input placeholder="Issuer" value={newCertIssuer} onChange={(e) => setNewCertIssuer(e.target.value)} />
                      <Button type="button" variant="outline" onClick={handleAddCert} className="gap-1.5">
                        <Plus className="h-4 w-4" /> Add Certification
                      </Button>
                    </div>
                    {certifications.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {certifications.map((c, i) => (
                          <Badge key={i} variant="secondary" className="gap-2">
                            {c.name}{c.issuer ? ` · ${c.issuer}` : ''}
                            <button type="button" onClick={() => setCertifications((prev) => prev.filter((_, idx) => idx !== i))} aria-label="Remove certification">×</button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Privacy & Recruiter Permissions */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-primary" /> Visibility & Recruiter Permissions</CardTitle>
                    <CardDescription>Control who can inspect your career profile and academic credentials.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label>Profile Visibility</Label>
                      <Select value={visibility} onValueChange={setVisibility}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="private">Private (Only You & Applications You Submit)</SelectItem>
                          <SelectItem value="alumni">Verified Alumni Only</SelectItem>
                          <SelectItem value="verified_recruiters">Verified Recruiters & Alumni</SelectItem>
                          <SelectItem value="campus_placement">Campus Placement & Verified Recruiters</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="perm-view">Allow verified recruiters to view Career Profile</Label>
                        <Switch id="perm-view" checked={allowProfileView} onCheckedChange={setAllowProfileView} />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="perm-dl">Allow verified recruiters to download preferred resume</Label>
                        <Switch id="perm-dl" checked={allowResumeDownload} onCheckedChange={setAllowResumeDownload} />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="perm-acad">Share CGPA / backlogs details with recruiters</Label>
                        <Switch id="perm-acad" checked={allowAcademicDetails} onCheckedChange={setAllowAcademicDetails} />
                      </div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor="perm-contact">Allow verified recruiters to see contact email</Label>
                        <Switch id="perm-contact" checked={allowContact} onCheckedChange={setAllowContact} />
                      </div>
                    </div>
                    <div className="flex justify-end pt-2">
                      <Button type="submit" disabled={saving} className="gap-1.5">
                        <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Career Profile'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </form>
            </div>

            {/* Right Rail: Checklist & Private Resume Files */}
            <div className="space-y-6">
              {completion && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Profile Checklist ({completion.completedCount} of {completion.totalChecks})</CardTitle>
                    <CardDescription>Complete missing sections to improve opportunity eligibility matching.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {completion.checks.map((c: any) => (
                      <div key={c.key} className="flex items-center gap-2 text-xs">
                        {c.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="h-4 w-4 text-amber-500 shrink-0" />
                        )}
                        <span className={c.completed ? 'text-muted-foreground line-through' : 'text-foreground font-medium'}>
                          {c.label}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              <Card id="resumes">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" /> Private Resume Versions
                  </CardTitle>
                  <CardDescription>PDF or DOCX (max 5 MB). Stored privately; deleting immediately revokes access links.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="rf-label">Version Label</Label>
                    <Input id="rf-label" value={versionLabel} onChange={(e) => setVersionLabel(e.target.value)} placeholder="e.g. Full Stack Developer" />
                    <Label htmlFor="rf-upload" className="block">
                      <Button type="button" variant="outline" className="w-full gap-1.5" disabled={uploadingFile} asChild>
                        <span>
                          <Upload className="h-4 w-4" />
                          {uploadingFile ? 'Uploading...' : 'Upload PDF / DOCX'}
                        </span>
                      </Button>
                    </Label>
                    <input id="rf-upload" type="file" accept=".pdf,.docx" className="hidden" onChange={handleUploadResumeFile} disabled={uploadingFile} />
                  </div>

                  {resumeFiles.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No private resume files uploaded yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {resumeFiles.map((rf) => (
                        <div key={rf._id} className="rounded-lg border p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-medium truncate">{rf.versionLabel}</span>
                                {rf.isPreferred && <Badge className="text-[10px]">Preferred</Badge>}
                              </div>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {rf.originalName} · {Math.max(1, Math.round((rf.size || 0) / 1024))} KB
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {!rf.isPreferred && (
                              <Button type="button" variant="outline" size="sm" onClick={() => handleSetPreferredFile(rf._id)} className="h-7 text-xs gap-1">
                                <Star className="h-3 w-3" /> Set Preferred
                              </Button>
                            )}
                            <Button type="button" variant="outline" size="sm" onClick={() => handleDownloadPrivateResume(rf)} className="h-7 text-xs gap-1">
                              <Download className="h-3 w-3" /> Download
                            </Button>
                            <Button type="button" variant="ghost" size="sm" onClick={() => handleDeleteResumeFile(rf._id)} className="h-7 text-xs text-destructive gap-1">
                              <Trash2 className="h-3 w-3" /> Delete
                            </Button>
                          </div>
                        </div>
                      ))}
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

export default CareerProfilePage;
