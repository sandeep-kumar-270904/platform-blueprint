import React, { useRef } from 'react';
import { Header } from '@/components/layout/Header';
import { PlacementNotificationBell } from '@/components/placement/PlacementNotificationBell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard, SkeletonList } from '@/components/ui/skeleton';
import { ActivityHeatmap } from '@/components/placement/ActivityHeatmap';
import { TargetCompaniesWidget } from '@/components/placement/TargetCompaniesWidget';
import { useProgressDashboard } from '@/hooks/useProgressDashboard';
import { Download, Target, Code, Video, AlertCircle, ArrowRight, Brain, MessageSquare, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlacementGamificationWidget } from '@/components/placement/PlacementGamificationWidget';
import { PlacementBadges } from '@/components/placement/PlacementBadges';
import { PlacementLeaderboard } from '@/components/placement/PlacementLeaderboard';
import { PlacementChallenges } from '@/components/placement/PlacementChallenges';
import { ReferralsDashboardTab } from '@/components/placement/ReferralsDashboardTab';
import { PlacementOnboardingWizard } from '@/components/placement/PlacementOnboardingWizard';
import { PlacementPrepPlanWidget } from '@/components/placement/PlacementPrepPlanWidget';
import { UnifiedSearchBar } from '@/components/placement/UnifiedSearchBar';
import { QnAFeed } from '@/components/placement/QnAFeed';
import { PlacementScheduleTab } from '@/components/placement/PlacementScheduleTab';
import { usePlacementOnboarding } from '@/hooks/usePlacementOnboarding';
import { useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import html2canvas from 'html2canvas';

export default function PlacementDashboard() {
  const { data: progress, isLoading, isError } = useProgressDashboard();
  const { data: onboardingData, isLoading: isOnboardingLoading } = usePlacementOnboarding();
  const queryClient = useQueryClient();
  const dashboardRef = useRef<HTMLDivElement>(null);
  const [showWizard, setShowWizard] = useState(false);

  useEffect(() => {
    if (onboardingData && !onboardingData.has_completed) {
      setShowWizard(true);
    }
  }, [onboardingData]);

  const handleWizardComplete = () => {
    setShowWizard(false);
    queryClient.invalidateQueries({ queryKey: ['placementOnboarding'] });
  };

  const handleExport = async () => {
    if (dashboardRef.current) {
      try {
        const canvas = await html2canvas(dashboardRef.current, { scale: 2 });
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = 'My-Placement-Progress.png';
        link.href = dataUrl;
        link.click();
      } catch (err) {
        console.error('Failed to export dashboard', err);
      }
    }
  };

  if (isLoading || isOnboardingLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonList rows={3} />
        </main>
      </div>
    );
  }
  if (isError || !progress) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8">
          <ErrorState
            title="Unable to load placement dashboard"
            description="Make sure you are signed in and the backend server is reachable."
            onRetry={() => queryClient.invalidateQueries({ queryKey: ['progress-dashboard'] })}
          />
        </main>
      </div>
    );
  }

  // Zero Activity State (Get Started) - Only if onboarding is complete and they STILL haven't done anything
  if (progress.overallReadiness === 0 && progress.history.length === 0 && onboardingData?.has_completed) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 py-12 max-w-3xl">
          <EmptyState
            icon={Target}
            title="Get Started with Placement Prep"
            description="Your placement dashboard fills automatically as you solve DSA problems, review company interview guides, or complete mock interviews."
            actionLabel="Practice DSA"
            onAction={() => { window.location.assign('/placement/dsa'); }}
            secondaryActionLabel="Explore Companies"
            onSecondaryAction={() => { window.location.assign('/placement/interview-prep'); }}
          />
        </main>
      </div>
    );
  }

  // Calculate streaks in local timezone
  const calculateStreaks = (rawHistory: string[]) => {
    // Map to local calendar days (YYYY-MM-DD in local time)
    const localDays = rawHistory.map(d => {
      const date = new Date(d);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    });
    const uniqueDays = Array.from(new Set(localDays)).sort();
    
    let currentStreak = 0;
    let longestStreak = 0;
    
    if (uniqueDays.length > 0) {
      let tempStreak = 1;
      longestStreak = 1;
      for (let i = 1; i < uniqueDays.length; i++) {
        const prev = new Date(uniqueDays[i - 1]);
        const curr = new Date(uniqueDays[i]);
        // Difference in local calendar days
        const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
          tempStreak++;
          longestStreak = Math.max(longestStreak, tempStreak);
        } else {
          tempStreak = 1;
        }
      }
      
      const lastDay = new Date(uniqueDays[uniqueDays.length - 1]);
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Local midnight today
      lastDay.setHours(0, 0, 0, 0); // Local midnight last active day
      
      const diffToday = Math.round((today.getTime() - lastDay.getTime()) / (1000 * 60 * 60 * 24));
      if (diffToday <= 1) {
        currentStreak = tempStreak;
      }
    }
    
    return { currentStreak, longestStreak, history: uniqueDays };
  };

  const { currentStreak, longestStreak, history } = calculateStreaks(progress.history);
  const focusAreas = progress.focusAreas || [];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <PlacementOnboardingWizard 
        open={showWizard} 
        onComplete={handleWizardComplete} 
        onSkip={handleWizardComplete} 
      />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Career & Placement"
          title="Placement Command Center"
          description="Track coding readiness, company preparation, mock interviews, and peer prep sessions in one workspace."
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Dashboard' },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PlacementNotificationBell />
              <Button onClick={handleExport} variant="outline" size="sm" className="gap-2">
                <Download className="w-4 h-4" />
                Export Summary
              </Button>
            </div>
          }
        />

        <div className="max-w-xl">
          <UnifiedSearchBar />
        </div>

        <PlacementGamificationWidget />
        
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="mb-6 flex overflow-x-auto snap-x md:grid w-full md:max-w-4xl md:grid-cols-6 justify-start scrollbar-hide">
            <TabsTrigger className="shrink-0 snap-start" value="overview">Overview</TabsTrigger>
            <TabsTrigger className="shrink-0 snap-start" value="rewards">Leaderboards & Rewards</TabsTrigger>
            <TabsTrigger className="shrink-0 snap-start" value="doubt">Doubt Solving</TabsTrigger>
            <TabsTrigger className="shrink-0 snap-start" value="schedule">My Schedule</TabsTrigger>
            <TabsTrigger className="shrink-0 snap-start" value="referrals">Referrals</TabsTrigger>
          </TabsList>
          
          <TabsContent value="overview" className="space-y-6">
        {onboardingData?.has_completed && onboardingData.active_plan && (
          <div className="mb-4">
            <PlacementPrepPlanWidget
              planData={onboardingData.active_plan}
              onAdjustPlan={() => setShowWizard(true)}
            />
          </div>
        )}

        {/* Exportable Area */}
        <div ref={dashboardRef} className="space-y-6 bg-background p-4 -m-4 rounded-xl">
          
          {/* Top Summary Area */}
          <Card>
            <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="flex-1 w-full">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-lg font-semibold">Overall Placement Readiness</h2>
                  <StatusBadge
                    status={progress.overallReadiness >= 70 ? 'success' : progress.overallReadiness >= 40 ? 'info' : 'neutral'}
                    label={`${progress.overallReadiness}% Ready`}
                  />
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  Weighted from your live activity across DSA practice, company interview preparation, and scheduled mock interviews.
                </p>
                <div className="flex items-center gap-4">
                  <Progress value={progress.overallReadiness} className="h-3 w-full" />
                  <span className="text-2xl font-bold type-numeric text-primary shrink-0">{progress.overallReadiness}%</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Three Individual Progress Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              label="DSA Solved"
              value={progress.dsaStats.totalSolved}
              icon={Code}
              helper={`Easy ${progress.dsaStats.easy} · Medium ${progress.dsaStats.medium} · Hard ${progress.dsaStats.hard}`}
              href="/placement/dsa"
            />
            <StatCard
              label="Interview Prep Readiness"
              value={`${progress.interviewPrepStats.targetReadiness}%`}
              icon={Target}
              helper={`${progress.interviewPrepStats.itemsReviewed} items across ${progress.interviewPrepStats.companiesTargeted} companies`}
              href="/placement/interview-prep"
            />
            <StatCard
              label="Mock Interviews"
              value={progress.mockStats.completed}
              icon={Video}
              helper={`${progress.mockStats.upcoming} upcoming scheduled`}
              href="/placement/mock-interviews"
            />

            <Card variant="interactive">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Brain className="w-4 h-4 text-primary" /> Skill Assessments & OAs
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Test your technical fundamentals and practice timed Online Assessments per company.
                </p>
                <Button variant="outline" className="w-full justify-between" asChild>
                  <Link to="/assessments">
                    Open Assessments <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card variant="interactive">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageSquare className="w-4 h-4 text-primary" /> GD & Communication
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Browse structured topics, run timed speaking practice, and join group discussions.
                </p>
                <Button variant="outline" className="w-full justify-between" asChild>
                  <Link to="/placement/group-discussion">
                    Start Prep <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card variant="interactive">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <HelpCircle className="w-4 h-4 text-primary" /> Doubt Solving
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Ask questions, share code snippets, and get answers from peers and seniors.
                </p>
                <Button variant="outline" className="w-full justify-between" asChild>
                  <Link to="/placement/doubt-solving">
                    Ask a Senior <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Middle Row: Heatmap & Targets */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="targets">
            <ActivityHeatmap
              history={history}
              currentStreak={currentStreak}
              longestStreak={longestStreak}
            />
            <TargetCompaniesWidget />
          </div>
          
        </div>
        {/* End of Exportable Area */}

        {/* Focus Areas Panel */}
        <div className="pt-4">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-warning" /> Focus Areas
            </h2>
            {focusAreas.length === 0 ? (
              <Card className="bg-success-subtle border-success-border">
                <CardContent className="p-5 text-sm text-success">
                  You're maintaining balanced progress across active modules. Keep up the consistent streak.
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {focusAreas.map((area, idx) => (
                  <Card key={idx} className="border-l-4 border-l-warning">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{area.title}</CardTitle>
                      <CardDescription>{area.desc}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      {area.link.startsWith('#') ? (
                        <Button variant="secondary" size="sm" className="w-full justify-between" onClick={() => {
                          document.getElementById(area.link.substring(1))?.scrollIntoView({ behavior: 'smooth' });
                        }}>
                          {area.btnText} <ArrowRight className="w-4 h-4" />
                        </Button>
                      ) : (
                        <Button variant="secondary" size="sm" className="w-full justify-between" asChild>
                          <Link to={area.link}>
                            {area.btnText} <ArrowRight className="w-4 h-4" />
                          </Link>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
    </TabsContent>

    <TabsContent value="rewards" className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <PlacementLeaderboard />
        </div>
        <div className="space-y-6">
          <PlacementChallenges />
        </div>
      </div>
      <div className="mt-6">
        <PlacementBadges />
      </div>
    </TabsContent>

    <TabsContent value="doubt" className="mt-6">
      <QnAFeed />
    </TabsContent>
    
    <TabsContent value="schedule" className="mt-6">
      <PlacementScheduleTab />
    </TabsContent>

    <TabsContent value="referrals" className="space-y-6 mt-6">
      <ReferralsDashboardTab />
    </TabsContent>
  </Tabs>
</main>
</div>
  );
}
