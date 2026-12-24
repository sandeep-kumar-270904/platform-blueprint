import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeader } from "@/components/ui/section-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  Target,
  Code,
  FileText,
  TrendingUp,
  CheckCircle2,
  Users,
  Compass,
  ArrowRight,
  MessageSquare,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useDSAProblems, useDSAProgress } from "@/hooks/useDSA";
import { useInterviewCompanies } from "@/hooks/useInterviewPrep";
import { useMentors } from "@/hooks/useMockInterviews";

const PlacementCell = () => {
  const { data: progress } = useDSAProgress();
  const { data: dsaData } = useDSAProblems(1, "", "", "", "");
  const { data: companies = [] } = useInterviewCompanies("", "");
  const { data: mentors = [] } = useMentors();

  const totalProblems = progress?.totalProblems ?? dsaData?.total ?? 0;
  const solvedCount = progress?.solved_problems?.length ?? 0;
  const dsaPercent = totalProblems > 0 ? Math.round((solvedCount / totalProblems) * 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-8">
        <SectionHeader
          as="h1"
          eyebrow="Career & Placement"
          title="Placement Preparation Hub"
          description="Company-specific guides, DSA practice, mock interviews, and career readiness workflows in one structured workspace."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/career-path">
                  <Compass className="mr-1.5 h-4 w-4" />
                  Career Path
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/placement/dashboard">
                  Command Center
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="DSA Problems Solved"
            value={totalProblems > 0 ? `${solvedCount}/${totalProblems}` : solvedCount}
            icon={Code}
            helper={`${dsaPercent}% completion`}
            href="/placement/dsa"
          />
          <StatCard
            label="Company Guides"
            value={companies.length}
            icon={FileText}
            helper="Interview archives & OA sets"
            href="/placement/interview-prep"
          />
          <StatCard
            label="Interview Mentors"
            value={mentors.length}
            icon={TrendingUp}
            helper="Mock interview slots"
            href="/placement/mock-interviews"
          />
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Code className="h-4 w-4" />
                </div>
                <StatusBadge
                  status="info"
                  label={totalProblems > 0 ? `${totalProblems} Problems` : "Practice Set"}
                />
              </div>
              <CardTitle className="text-lg">DSA Practice</CardTitle>
              <CardDescription>
                Structured data structures and algorithms problem sets filtered by topic, difficulty, and company.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-muted-foreground">Progress</span>
                  <span className="font-medium type-numeric">{dsaPercent}%</span>
                </div>
                <Progress value={dsaPercent} />
              </div>
              <Button className="w-full" asChild>
                <Link to="/placement/dsa">Start Practice</Link>
              </Button>
            </CardContent>
          </Card>

          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Target className="h-4 w-4" />
                </div>
                <StatusBadge
                  status="neutral"
                  label={companies.length > 0 ? `${companies.length} Companies` : "Company Prep"}
                />
              </div>
              <CardTitle className="text-lg">Interview Prep & OAs</CardTitle>
              <CardDescription>
                Company-specific technical rounds, HR insights, referral paths, and timed OA practice.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>Technical & HR round guides</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>Company OA simulation tests</span>
                </div>
              </div>
              <Button className="w-full" asChild>
                <Link to="/placement/interview-prep">View Companies</Link>
              </Button>
            </CardContent>
          </Card>

          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <StatusBadge
                  status={mentors.length > 0 ? "success" : "neutral"}
                  label={mentors.length > 0 ? `${mentors.length} Mentors` : "Live Slots"}
                />
              </div>
              <CardTitle className="text-lg">Mock Interviews</CardTitle>
              <CardDescription>
                Book 1-on-1 mock sessions with verified mentors and track scheduled sessions.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <p className="text-sm text-muted-foreground">
                Schedule realistic DSA, system design, or behavioral practice rounds.
              </p>
              <Button className="w-full" asChild>
                <Link to="/placement/mock-interviews">Book Session</Link>
              </Button>
            </CardContent>
          </Card>

          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </div>
                <StatusBadge status="info" label="Builder Suite" />
              </div>
              <CardTitle className="text-lg">Resume & Portfolio Studio</CardTitle>
              <CardDescription>
                Build ATS-aligned resumes, manage cover letters, and publish a recruiter-ready portfolio.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>ATS scoring & job tailoring</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>Public portfolio link publishing</span>
                </div>
              </div>
              <Button className="w-full" asChild>
                <Link to="/resume-builder">Open Resume Studio</Link>
              </Button>
            </CardContent>
          </Card>

          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <StatusBadge status="neutral" label="Communication" />
              </div>
              <CardTitle className="text-lg">GD & Placement Resources</CardTitle>
              <CardDescription>
                Practice group discussion frameworks and browse verified community preparation notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto flex flex-col gap-2">
              <Button className="w-full" asChild>
                <Link to="/placement/group-discussion">Group Discussion Prep</Link>
              </Button>
              <Button variant="outline" className="w-full" asChild>
                <Link to="/placement/resources">Browse Resource Library</Link>
              </Button>
            </CardContent>
          </Card>

          <Card variant="interactive" className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Users className="h-4 w-4" />
                </div>
                <StatusBadge status="neutral" label="Collaborate" />
              </div>
              <CardTitle className="text-lg">Peer Study Groups</CardTitle>
              <CardDescription>
                Join peer cohorts to share interview prep goals, solve doubts, and stay accountable.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>Peer accountability rooms</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  <span>Live doubt discussions</span>
                </div>
              </div>
              <Button className="w-full" asChild>
                <Link to="/study-groups">Explore Study Groups</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default PlacementCell;
