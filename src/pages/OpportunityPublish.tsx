import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/EmptyState';
import { ShieldAlert, Save, Send } from 'lucide-react';
import { toast } from 'sonner';
import { OPPORTUNITY_TYPE_LABELS } from '@/components/opportunities/OpportunityHelpers';

export const OpportunityPublish: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState(user?.recruiterProfile?.companyName || '');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companyOverview, setCompanyOverview] = useState('');
  const [location, setLocation] = useState('Remote');
  const [workMode, setWorkMode] = useState('remote');
  const [jobType, setJobType] = useState('internship');
  const [experienceLevel, setExperienceLevel] = useState('entry');
  const [department, setDepartment] = useState('');
  const [minSalary, setMinSalary] = useState('');
  const [maxSalary, setMaxSalary] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [period, setPeriod] = useState('monthly');
  const [description, setDescription] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [preferredSkills, setPreferredSkills] = useState('');
  const [requiredDocuments, setRequiredDocuments] = useState('Resume');
  const [selectionProcess, setSelectionProcess] = useState('Resume Screening, Technical Interview, HR Discussion');
  const [eligibleDepts, setEligibleDepts] = useState('');
  const [eligibleYears, setEligibleYears] = useState('');
  const [minCgpa, setMinCgpa] = useState('');
  const [applyMode, setApplyMode] = useState('in-app');
  const [externalUrl, setExternalUrl] = useState('');
  const [officialSourceUrl, setOfficialSourceUrl] = useState('');
  const [applicationInstructions, setApplicationInstructions] = useState('');
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.get(`/opportunities/${id}`).then((res) => {
      const o = res.data?.opportunity;
      if (!o) return;
      setTitle(o.title || '');
      setCompanyName(o.company?.name || '');
      setCompanyWebsite(o.company?.website || '');
      setCompanyOverview(o.companyOverview || '');
      setLocation(o.location || '');
      setWorkMode(o.workMode || 'remote');
      setJobType(o.jobType || 'internship');
      setExperienceLevel(o.experienceLevel || 'entry');
      setDepartment(o.department || '');
      setMinSalary(o.salary?.min != null ? String(o.salary.min) : '');
      setMaxSalary(o.salary?.max != null ? String(o.salary.max) : '');
      setCurrency(o.salary?.currency || 'INR');
      setPeriod(o.salary?.period || 'monthly');
      setDescription(o.description || '');
      setResponsibilities((o.responsibilities || []).join('\n'));
      setRequiredSkills((o.requiredSkills || []).join(', '));
      setPreferredSkills((o.preferredSkills || []).join(', '));
      setRequiredDocuments((o.requiredDocuments || []).join(', '));
      setSelectionProcess((o.selectionProcess || []).join(', '));
      setEligibleDepts((o.eligibility?.departments || []).join(', '));
      setEligibleYears((o.eligibility?.academicYears || []).join(', '));
      setMinCgpa(o.eligibility?.minCgpa != null ? String(o.eligibility.minCgpa) : '');
      setApplyMode(o.applyMode || 'in-app');
      setExternalUrl(o.externalUrl || '');
      setOfficialSourceUrl(o.verification?.officialSourceUrl || '');
      setApplicationInstructions(o.applicationInstructions || '');
      setApplicationDeadline(o.applicationDeadline ? o.applicationDeadline.slice(0, 10) : '');
    }).catch(() => toast.error('Unable to load opportunity for editing'));
  }, [id]);

  const splitCsv = (val: string) => val.split(',').map((s) => s.trim()).filter(Boolean);
  const splitLines = (val: string) => val.split('\n').map((s) => s.trim()).filter(Boolean);

  const handleSubmit = async (targetStatus: 'draft' | 'published') => {
    if (!title.trim() || !companyName.trim() || !description.trim()) {
      toast.error('Role title, company name, and description are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        company: {
          name: companyName.trim(),
          website: companyWebsite.trim() || undefined,
        },
        companyOverview: companyOverview.trim(),
        location: location.trim() || 'Remote',
        workMode,
        jobType,
        experienceLevel,
        department: department.trim(),
        salary: (minSalary || maxSalary) ? {
          min: minSalary ? Number(minSalary) : undefined,
          max: maxSalary ? Number(maxSalary) : undefined,
          currency,
          period,
        } : undefined,
        description: description.trim(),
        responsibilities: splitLines(responsibilities),
        requiredSkills: splitCsv(requiredSkills),
        preferredSkills: splitCsv(preferredSkills),
        requiredDocuments: splitCsv(requiredDocuments),
        selectionProcess: splitCsv(selectionProcess),
        eligibility: {
          departments: splitCsv(eligibleDepts),
          academicYears: splitCsv(eligibleYears),
          minCgpa: minCgpa ? Number(minCgpa) : undefined,
        },
        applyMode,
        externalUrl: externalUrl.trim() || undefined,
        officialSourceUrl: officialSourceUrl.trim() || undefined,
        applicationInstructions: applicationInstructions.trim(),
        applicationDeadline: applicationDeadline || undefined,
        status: targetStatus,
      };

      const res = isEditing
        ? await api.put(`/opportunities/${id}`, payload)
        : await api.post('/opportunities', payload);

      toast.success(targetStatus === 'draft' ? 'Saved opportunity as draft' : 'Opportunity published!');
      navigate(`/opportunities/${res.data.opportunity._id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to save opportunity');
    } finally {
      setSaving(false);
    }
  };

  if (user?.role === 'recruiter' && user.recruiterProfile?.verificationStatus !== 'verified') {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Header />
        <main className="container mx-auto px-4 py-10 max-w-3xl">
          <EmptyState
            icon={ShieldAlert}
            title="Recruiter Verification Required"
            description="Only verified recruiters, placement administrators, and authorized alumni/community organizers may publish opportunities."
            actionLabel="Submit Verification Request"
            onAction={() => navigate('/recruiter/verify')}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-4xl space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Publisher Console"
          title={isEditing ? 'Edit Opportunity' : 'Publish Opportunity'}
          description="Provide accurate role details, verified links, eligibility criteria, and selection stages."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: isEditing ? 'Edit' : 'New' },
          ]}
          actions={
            <Button variant="outline" size="sm" asChild>
              <Link to="/opportunities">Cancel</Link>
            </Button>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Role & Organization Information</CardTitle>
            <CardDescription>Avoid unverified claims; official sources and recruiter badges are verified on the backend.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pub-title">Role Title *</Label>
                <Input id="pub-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Software Engineering Intern" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-company">Company / Organization *</Label>
                <Input id="pub-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="e.g. Acme Systems" />
              </div>
              <div className="space-y-1.5">
                <Label>Opportunity Type</Label>
                <Select value={jobType} onValueChange={setJobType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(OPPORTUNITY_TYPE_LABELS).map(([k, lbl]) => (
                      <SelectItem key={k} value={k}>{lbl}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Work Arrangement</Label>
                <Select value={workMode} onValueChange={setWorkMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="onsite">On-site</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-loc">Location</Label>
                <Input id="pub-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-deadline">Application Deadline</Label>
                <Input id="pub-deadline" type="date" value={applicationDeadline} onChange={(e) => setApplicationDeadline(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pub-desc">Role Description *</Label>
              <Textarea id="pub-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pub-resp">Responsibilities (one per line)</Label>
              <Textarea id="pub-resp" rows={3} value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pub-rskills">Required Skills (comma separated)</Label>
                <Input id="pub-rskills" value={requiredSkills} onChange={(e) => setRequiredSkills(e.target.value)} placeholder="TypeScript, React, Node.js" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-pskills">Preferred Skills (comma separated)</Label>
                <Input id="pub-pskills" value={preferredSkills} onChange={(e) => setPreferredSkills(e.target.value)} placeholder="Docker, MongoDB" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-depts">Eligible Departments (optional CSV)</Label>
                <Input id="pub-depts" value={eligibleDepts} onChange={(e) => setEligibleDepts(e.target.value)} placeholder="CSE, ECE, IT" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-cgpa">Minimum CGPA (optional)</Label>
                <Input id="pub-cgpa" type="number" step="0.1" value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)} placeholder="7.0" />
              </div>
              <div className="space-y-1.5">
                <Label>Apply Mode</Label>
                <Select value={applyMode} onValueChange={setApplyMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in-app">Apply Inside StudentHub</SelectItem>
                    <SelectItem value="external">External Application Link</SelectItem>
                    <SelectItem value="both">Both Internal & External</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-ext">Official Application Link</Label>
                <Input id="pub-ext" type="url" value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} placeholder="https://careers.example.com/..." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-min">Salary / Stipend Min ({currency}/{period})</Label>
                <Input id="pub-min" type="number" value={minSalary} onChange={(e) => setMinSalary(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pub-max">Salary / Stipend Max</Label>
                <Input id="pub-max" type="number" value={maxSalary} onChange={(e) => setMaxSalary(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pub-src">Official Source URL (optional)</Label>
              <Input id="pub-src" type="url" value={officialSourceUrl} onChange={(e) => setOfficialSourceUrl(e.target.value)} placeholder="https://..." />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-4 border-t">
              <Button type="button" variant="outline" disabled={saving} onClick={() => handleSubmit('draft')} className="gap-1.5">
                <Save className="h-4 w-4" /> Save Draft
              </Button>
              <Button type="button" disabled={saving} onClick={() => handleSubmit('published')} className="gap-1.5">
                <Send className="h-4 w-4" /> {isEditing ? 'Save & Publish' : 'Publish Opportunity'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default OpportunityPublish;
