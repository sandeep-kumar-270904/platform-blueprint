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
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { BookOpen, CheckSquare, Plus, Square, Trash2, Code2, Mic, Users, Video, Layers } from 'lucide-react';
import { toast } from 'sonner';

export const CareerPreparationPage: React.FC = () => {
  const [categories, setCategories] = useState<string[]>([]);
  const [integrations, setIntegrations] = useState<any>({ resources: [], studyGroups: [], communities: [], classrooms: [] });
  const [plans, setPlans] = useState<any[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('DSA');
  const [newGoal, setNewGoal] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({});

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, planRes] = await Promise.all([
        api.get('/preparation-plans/categories'),
        api.get('/preparation-plans', { params: { category: categoryFilter } }),
      ]);
      setCategories(catRes.data?.categories || []);
      setIntegrations(catRes.data?.integrations || { resources: [], studyGroups: [], communities: [], classrooms: [] });
      setPlans(planRes.data?.plans || []);
    } catch {
      toast.error('Failed to load preparation workspace');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return toast.error('Plan title is required');
    try {
      await api.post('/preparation-plans', {
        title: newTitle.trim(),
        category: newCategory,
        studyGoal: newGoal.trim(),
        notes: newNotes.trim(),
        tasks: newTaskText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((title) => ({ title })),
      });
      toast.success('Preparation plan created');
      setNewTitle('');
      setNewGoal('');
      setNewNotes('');
      setNewTaskText('');
      loadWorkspace();
    } catch {
      toast.error('Failed to create preparation plan');
    }
  };

  const handleToggleTask = async (planId: string, taskId: string) => {
    try {
      const res = await api.patch(`/preparation-plans/${planId}/tasks/${taskId}/toggle`);
      setPlans((prev) => prev.map((p) => (p._id === planId ? res.data.plan : p)));
    } catch {
      toast.error('Could not update task');
    }
  };

  const handleAddTask = async (planId: string) => {
    const title = taskInputs[planId]?.trim();
    if (!title) return;
    try {
      const res = await api.post(`/preparation-plans/${planId}/tasks`, { title });
      setPlans((prev) => prev.map((p) => (p._id === planId ? res.data.plan : p)));
      setTaskInputs((prev) => ({ ...prev, [planId]: '' }));
    } catch {
      toast.error('Could not add checklist item');
    }
  };

  const handleDeletePlan = async (planId: string) => {
    try {
      await api.delete(`/preparation-plans/${planId}`);
      setPlans((prev) => prev.filter((p) => p._id !== planId));
      toast.success('Preparation plan deleted');
    } catch {
      toast.error('Failed to delete plan');
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Preparation Workspace"
          title="Career & Interview Preparation"
          description="Organize topic plans, personal checklists, study goals, and connect directly with StudentHub DSA, Aptitude, Mock Interviews, Study Groups, Communities, and Classrooms."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: 'Preparation' },
          ]}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild><Link to="/placement/dsa"><Code2 className="h-3.5 w-3.5 mr-1" /> DSA</Link></Button>
              <Button variant="outline" size="sm" asChild><Link to="/placement/aptitude">Aptitude</Link></Button>
              <Button variant="outline" size="sm" asChild><Link to="/placement/mock-interviews"><Mic className="h-3.5 w-3.5 mr-1" /> Mock Interviews</Link></Button>
              <Button variant="outline" size="sm" asChild><Link to="/career/interview-experiences">Interview Experiences</Link></Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">New Preparation Plan</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreatePlan} className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="prep-title">Plan Title *</Label>
                      <Input id="prep-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Graphs & System Design Sprint" />
                    </div>
                    <div className="space-y-1">
                      <Label>Category</Label>
                      <Select value={newCategory} onValueChange={setNewCategory}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Input placeholder="Study Goal (e.g. 20 problems before Friday)" value={newGoal} onChange={(e) => setNewGoal(e.target.value)} />
                    <Input placeholder="Initial checklist items (comma separated)" value={newTaskText} onChange={(e) => setNewTaskText(e.target.value)} />
                  </div>
                  <Textarea rows={2} placeholder="Preparation notes..." value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
                  <Button type="submit" size="sm" className="gap-1.5"><Plus className="h-3.5 w-3.5" /> Create Plan</Button>
                </form>
              </CardContent>
            </Card>

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">My Preparation Checklists</h2>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {loading ? (
              <SkeletonList rows={3} />
            ) : plans.length === 0 ? (
              <EmptyState icon={BookOpen} title="No preparation plans yet" description="Create a checklist above to track technical topics, aptitude practice, or interview prep notes." />
            ) : (
              <div className="space-y-4">
                {plans.map((plan) => (
                  <Card key={plan._id}>
                    <CardHeader className="pb-2 flex-row items-start justify-between">
                      <div>
                        <Badge variant="secondary" className="mb-1">{plan.category}</Badge>
                        <CardTitle className="text-base">{plan.title}</CardTitle>
                        {plan.studyGoal && <CardDescription>{plan.studyGoal}</CardDescription>}
                      </div>
                      <Button variant="ghost" size="icon" aria-label="Delete plan" onClick={() => handleDeletePlan(plan._id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {plan.notes && <p className="text-xs text-muted-foreground whitespace-pre-line">{plan.notes}</p>}
                      <div className="space-y-1.5">
                        {(plan.tasks || []).map((t: any) => (
                          <button
                            key={t._id}
                            type="button"
                            onClick={() => handleToggleTask(plan._id, t._id)}
                            className="w-full text-left flex items-center gap-2 rounded-lg border px-3 py-2 text-xs hover:bg-accent/50 transition"
                          >
                            {t.completed ? <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" /> : <Square className="h-4 w-4 text-muted-foreground shrink-0" />}
                            <span className={t.completed ? 'line-through text-muted-foreground' : 'text-foreground'}>{t.title}</span>
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Add checklist task..."
                          value={taskInputs[plan._id] || ''}
                          onChange={(e) => setTaskInputs((prev) => ({ ...prev, [plan._id]: e.target.value }))}
                        />
                        <Button type="button" variant="outline" size="sm" onClick={() => handleAddTask(plan._id)}>Add</Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Right Rail: Integrated Learning Ecosystem Links */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><Layers className="h-4 w-4 text-primary" /> Connected Study Hubs</CardTitle>
                <CardDescription>Continue preparing alongside StudentHub modules.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Link to="/placement/resources" className="block rounded-lg border p-2.5 hover:bg-accent/50">
                  <p className="font-medium">Placement Resources ({integrations.resources?.length || 0})</p>
                  <p className="text-muted-foreground">Shared study notes & interview guides</p>
                </Link>
                <Link to="/study-groups" className="block rounded-lg border p-2.5 hover:bg-accent/50">
                  <p className="font-medium flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Study Groups ({integrations.studyGroups?.length || 0})</p>
                  <p className="text-muted-foreground">Peer accountability & prep sessions</p>
                </Link>
                <Link to="/communities" className="block rounded-lg border p-2.5 hover:bg-accent/50">
                  <p className="font-medium">Communities ({integrations.communities?.length || 0})</p>
                  <p className="text-muted-foreground">Subject-specific discussions & Q&A</p>
                </Link>
                <Link to="/classrooms" className="block rounded-lg border p-2.5 hover:bg-accent/50">
                  <p className="font-medium flex items-center gap-1"><Video className="h-3.5 w-3.5" /> Virtual Classrooms ({integrations.classrooms?.length || 0})</p>
                  <p className="text-muted-foreground">Live prep workshops & study rooms</p>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CareerPreparationPage;
