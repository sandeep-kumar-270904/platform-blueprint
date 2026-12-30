import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, SubjectItem } from '@/services/learningWorkspaceApi';
import { Archive, FolderKanban, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const SubjectsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [semesters, setSemesters] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [semester, setSemester] = useState('');
  const [courseType, setCourseType] = useState<'academic' | 'personal' | 'independent'>('academic');
  const [instructor, setInstructor] = useState('');
  const [credits, setCredits] = useState('');
  const [description, setDescription] = useState('');
  const [initialTopicsText, setInitialTopicsText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSubjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await learningWorkspaceApi.listSubjects({
        archived: showArchived ? 'true' : 'false',
        semester: semesterFilter,
        courseType: typeFilter,
        search,
      });
      setSubjects(data.subjects || []);
      setSemesters(data.semesters || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load subjects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubjects();
  }, [showArchived, semesterFilter, typeFilter]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
    }
  }, [searchParams]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Subject name is required');
      return;
    }
    try {
      setSubmitting(true);
      const topics = initialTopicsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((title, idx) => ({ title, order: idx + 1, status: 'pending' }));

      await learningWorkspaceApi.createSubject({
        name: name.trim(),
        code: code.trim(),
        semester: semester.trim(),
        courseType,
        instructor: instructor.trim(),
        credits: credits ? Number(credits) : null,
        description: description.trim(),
        topics,
      });
      toast.success('Subject created');
      setCreateOpen(false);
      setSearchParams({});
      setName('');
      setCode('');
      setSemester('');
      setInstructor('');
      setCredits('');
      setDescription('');
      setInitialTopicsText('');
      loadSubjects();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create subject');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveToggle = async (sub: SubjectItem) => {
    try {
      if (sub.isArchived) {
        await learningWorkspaceApi.updateSubject(sub._id, { isArchived: false });
        toast.success(`Restored "${sub.name}"`);
      } else {
        await learningWorkspaceApi.archiveOrDeleteSubject(sub._id, false);
        toast.success(`Archived "${sub.name}"`);
      }
      loadSubjects();
    } catch {
      toast.error('Unable to update subject');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <SectionHeader
            title="Subjects & Coursework"
            description="Organize academic courses and independent tracks with topic checklists, notes, resources, and deadlines."
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowArchived((v) => !v)}>
              <Archive className="h-4 w-4 mr-1.5" /> {showArchived ? 'Active Subjects' : 'Archived'}
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> New Subject
            </Button>
          </div>
        </div>

        <LearningSubNav />

        {/* Filters */}
        <Card className="mb-6 border-slate-200/80 bg-white dark:bg-card">
          <CardContent className="pt-4 pb-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
              <Input
                placeholder="Search subject name, code, or syllabus..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadSubjects()}
                className="pl-9"
              />
            </div>
            <Select value={semesterFilter} onValueChange={setSemesterFilter}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="Semester" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Semesters</SelectItem>
                {semesters.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="Course Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="academic">Academic</SelectItem>
                <SelectItem value="personal">Personal Course</SelectItem>
                <SelectItem value="independent">Independent Study</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="secondary" onClick={loadSubjects}>Filter</Button>
          </CardContent>
        </Card>

        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title="Could not load subjects" description={error} onRetry={loadSubjects} />
        ) : subjects.length === 0 ? (
          <EmptyState
            title={showArchived ? 'No archived subjects' : 'No subjects yet'}
            description="Create a subject or personal course to structure your topics, study notes, resources, and assignments."
            actionLabel={!showArchived ? 'Add First Subject' : undefined}
            onAction={!showArchived ? () => setCreateOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((sub) => {
              const p = sub.progressSummary || { calculatedPercent: 0, totalTopics: 0, completedTopics: 0, manualProgressOverride: null, progressSource: 'calculated' };
              const displayPct = p.manualProgressOverride !== null ? p.manualProgressOverride : p.calculatedPercent;
              return (
                <Card key={sub._id} className="border-slate-200/90 bg-white dark:bg-card flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/learning/subjects/${sub._id}`} className="font-semibold text-base hover:text-primary transition-colors line-clamp-1">
                          {sub.name}
                        </Link>
                        <CardDescription className="mt-0.5">
                          {[sub.code, sub.semester, sub.instructor].filter(Boolean).join(' · ') || 'Personal study track'}
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="capitalize shrink-0">{sub.courseType}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {sub.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{sub.description}</p>
                    )}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium">{displayPct}% complete</span>
                        <span className="text-muted-foreground">
                          {p.progressSource === 'user_entered'
                            ? 'User-entered progress'
                            : `${p.completedTopics}/${p.totalTopics} topics done`}
                        </span>
                      </div>
                      <Progress value={displayPct} className="h-2" />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t">
                      <Button size="sm" variant="default" asChild>
                        <Link to={`/learning/subjects/${sub._id}`}>Open Workspace</Link>
                      </Button>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleArchiveToggle(sub)}
                          title={sub.isArchived ? 'Restore subject' : 'Archive subject'}
                          aria-label={sub.isArchived ? 'Restore subject' : 'Archive subject'}
                        >
                          {sub.isArchived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Create Subject Modal */}
        <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) setSearchParams({}); }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create Subject or Personal Course</DialogTitle>
              <DialogDescription>Add a subject to group notes, materials, study plans, and assignments.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <Label htmlFor="sub-name">Subject Name *</Label>
                <Input id="sub-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Database Management Systems" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="sub-code">Course Code</Label>
                  <Input id="sub-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS304" />
                </div>
                <div>
                  <Label htmlFor="sub-sem">Semester / Term</Label>
                  <Input id="sub-sem" value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Sem 5 / Fall" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Course Type</Label>
                  <Select value={courseType} onValueChange={(v: any) => setCourseType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="academic">Academic</SelectItem>
                      <SelectItem value="personal">Personal Course</SelectItem>
                      <SelectItem value="independent">Independent Study</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sub-inst">Instructor (optional)</Label>
                  <Input id="sub-inst" value={instructor} onChange={(e) => setInstructor(e.target.value)} placeholder="Prof. Sharma" />
                </div>
              </div>
              <div>
                <Label htmlFor="sub-desc">Overview / Syllabus Notes</Label>
                <Textarea id="sub-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Key modules, grading notes, or goals..." />
              </div>
              <div>
                <Label htmlFor="sub-topics">Initial Topics Checklist (one per line)</Label>
                <Textarea
                  id="sub-topics"
                  rows={3}
                  value={initialTopicsText}
                  onChange={(e) => setInitialTopicsText(e.target.value)}
                  placeholder={"ER Modeling\nRelational Algebra & SQL\nNormalization (1NF-BCNF)"}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Subject'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default SubjectsPage;
