import React, { useState, useEffect, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { SectionHeader } from '@/components/ui/section-header';
import { SkeletonCard } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { Target, ArrowRight, Briefcase, Users, FileText, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const CareerPath: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [roles, setRoles] = useState<any[]>([]);
  const [careerGoal, setCareerGoal] = useState<any>(null);
  const [pathData, setPathData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [targetRole, setTargetRole] = useState('');
  const [targetRoleId, setTargetRoleId] = useState('');

  const fetchData = useCallback(async () => {
    if (!user) return;
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const rolesRes = await fetch(`${API_URL}/api/career/roles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (rolesRes.ok) {
        setRoles(await rolesRes.json());
      }

      const pathRes = await fetch(`${API_URL}/api/career/path`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (pathRes.ok) {
        const data = await pathRes.json();
        setCareerGoal(data.careerGoal);
        setPathData(data);
        setTargetRole(data.careerGoal?.targetRole || '');
        setTargetRoleId(data.careerGoal?.targetRoleId || '');
      } else if (user.careerGoal?.targetRole) {
        setCareerGoal(user.careerGoal);
        setTargetRole(user.careerGoal.targetRole || '');
        setTargetRoleId(user.careerGoal.targetRoleId || '');
      } else {
        setCareerGoal(null);
        setPathData(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/api/career/goal`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          targetRole,
          targetRoleId: targetRoleId || undefined,
        }),
      });

      if (!res.ok) throw new Error('Failed to update goal');
      toast.success('Career goal updated successfully');
      setIsEditingGoal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Career & Placement"
          title="Career Path Foundation"
          description="Set your target role to align skills, recommended mentors, and preparation next steps."
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Career Path' },
          ]}
        />

        {loading ? (
          <div className="space-y-4">
            <SkeletonCard />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
        ) : !careerGoal?.targetRole || isEditingGoal || !pathData ? (
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Set Your Career Goal</CardTitle>
              <CardDescription>Choose a structured career track or enter a custom target role.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveGoal} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="career-role-input">Target Role Title</Label>
                  <Input
                    id="career-role-input"
                    required
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Frontend Engineer"
                  />
                </div>
                {roles.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="career-role-select">Defined Career Path (Optional)</Label>
                    <select
                      id="career-role-select"
                      className="flex h-10 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={targetRoleId}
                      onChange={(e) => {
                        setTargetRoleId(e.target.value);
                        if (e.target.value) {
                          const r = roles.find((role) => role._id === e.target.value);
                          if (r) setTargetRole(r.title);
                        }
                      }}
                    >
                      <option value="">-- Custom Role --</option>
                      {roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex gap-3 pt-2">
                  <Button type="submit">Save Goal</Button>
                  {careerGoal && (
                    <Button type="button" variant="ghost" onClick={() => setIsEditingGoal(false)}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        ) : pathData && (
          <div className="space-y-6">
            <Card>
              <CardContent className="p-6 flex flex-col sm:flex-row justify-between items-start gap-4">
                <div>
                  <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-1">Active Goal</p>
                  <h2 className="text-2xl font-bold flex items-center gap-2.5">
                    <Target className="w-6 h-6 text-primary shrink-0" />
                    <span>{careerGoal.targetRole}</span>
                  </h2>
                  {careerGoal.targetSkills && careerGoal.targetSkills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {careerGoal.targetSkills.map((s: string) => (
                        <Badge key={s} variant="secondary">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={() => setIsEditingGoal(true)}>
                  Edit Goal
                </Button>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Card className="flex flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Briefcase className="w-4 h-4 text-primary" /> Matched Opportunities
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    {pathData.relevantOpportunities?.length > 0 ? (
                      pathData.relevantOpportunities.map((opp: any) => (
                        <button
                          key={opp._id}
                          type="button"
                          onClick={() => navigate('/jobs')}
                          className="w-full text-left p-3 border border-border rounded-lg hover:bg-surface-muted transition-colors"
                        >
                          <p className="font-medium text-sm">{opp.title}</p>
                          <p className="text-xs text-muted-foreground">{opp.company}</p>
                        </button>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No open job listings matched yet. Live opportunities appear when the Jobs feed is active.
                      </p>
                    )}
                  </div>
                  <Button variant="link" asChild className="p-0 h-auto w-fit">
                    <Link to="/jobs">
                      Open Jobs Portal <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              <Card className="flex flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="w-4 h-4 text-primary" /> Recommended Alumni
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    {pathData.relevantAlumni?.length > 0 ? (
                      pathData.relevantAlumni.map((alumni: any) => (
                        <div key={alumni._id} className="p-3 border border-border rounded-lg flex items-center gap-3">
                          <img
                            src={
                              alumni.userId?.avatar_url ||
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(alumni.userId?.full_name || 'Alumni')}`
                            }
                            className="w-9 h-9 rounded-full object-cover border border-border"
                            alt={alumni.userId?.full_name || 'Alumni'}
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">{alumni.userId?.full_name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {alumni.currentRole} @ {alumni.currentCompany}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No specific alumni matched yet.</p>
                    )}
                  </div>
                  <Button variant="link" asChild className="p-0 h-auto w-fit">
                    <Link to="/alumni/connections">
                      Browse Alumni Network <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              <Card className="flex flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CheckCircle2 className="w-4 h-4 text-primary" /> Recommended Next Actions
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {pathData.recommendedActions?.length > 0 ? (
                    pathData.recommendedActions.map((action: any, i: number) => (
                      <div key={i} className="flex items-start gap-2.5 p-3 bg-surface-muted/50 border border-border rounded-lg">
                        <div className="mt-0.5 shrink-0">
                          {action.type === 'resume' ? (
                            <FileText className="w-4 h-4 text-primary" />
                          ) : action.type === 'apply' ? (
                            <Briefcase className="w-4 h-4 text-success" />
                          ) : (
                            <Users className="w-4 h-4 text-info" />
                          )}
                        </div>
                        <p className="text-sm">{action.title}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Update your resume in Resume Studio or practice DSA problems to build momentum.
                    </p>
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

export default CareerPath;
