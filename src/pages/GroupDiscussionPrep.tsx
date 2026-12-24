import React, { useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GDTopicsLibrary } from '@/components/placement/GDTopicsLibrary';
import { GDSelfPractice } from '@/components/placement/GDSelfPractice';
import { CommunicationLessons } from '@/components/placement/CommunicationLessons';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { StatCard } from '@/components/ui/stat-card';
import { Users, BookOpen } from 'lucide-react';

export default function GroupDiscussionPrep() {
  const [topicsPracticed, setTopicsPracticed] = useState(0);
  const [lessonsCompleted, setLessonsCompleted] = useState(0);

  const totalLessons = 5;
  const lessonProgress = (lessonsCompleted / totalLessons) * 100;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Preparation"
          title="Group Discussion & Communication"
          description="Explore curated GD prompts, run structured speaking timers, and practice communication frameworks."
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Group Discussion' },
          ]}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <StatCard
            label="Session Topics Practiced"
            value={topicsPracticed}
            icon={Users}
            helper="Tracked during your active session"
          />
          <Card>
            <CardContent className="p-4 flex flex-col justify-between h-full gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Micro-Lessons</p>
                    <p className="text-sm font-semibold type-numeric">{lessonsCompleted} / {totalLessons} completed</p>
                  </div>
                </div>
              </div>
              <Progress value={lessonProgress} className="h-2 w-full" />
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="library" className="w-full">
          <TabsList className="mb-6 grid w-full max-w-xl grid-cols-3">
            <TabsTrigger value="library">Topics Library</TabsTrigger>
            <TabsTrigger value="practice">Self-Practice</TabsTrigger>
            <TabsTrigger value="lessons">Communication Skills</TabsTrigger>
          </TabsList>

          <TabsContent value="library" className="space-y-6">
            <GDTopicsLibrary />
          </TabsContent>

          <TabsContent value="practice" className="space-y-6">
            <GDSelfPractice onPracticeComplete={() => setTopicsPracticed(p => p + 1)} />
          </TabsContent>

          <TabsContent value="lessons" className="space-y-6">
            <CommunicationLessons
              completedCount={lessonsCompleted}
              onUpdateCount={setLessonsCompleted}
              totalLessons={totalLessons}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
