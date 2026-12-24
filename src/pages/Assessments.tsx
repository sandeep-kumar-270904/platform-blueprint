import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { SectionHeader } from '@/components/ui/section-header';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/skeleton';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Clock, FileQuestion, Target, Award } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

interface Question {
  _id: string;
  questionText: string;
  options: string[];
}

interface Assessment {
  _id: string;
  skill: string;
  title: string;
  description: string;
  durationMinutes: number;
  passingScorePercent: number;
  questionCount: number;
  canAttempt: boolean;
  nextEligibleDate?: string;
  latestAttempt?: {
    score: number;
    passed: boolean;
    completedAt: string;
  };
}

export default function Assessments() {
  const queryClient = useQueryClient();
  const [activeTest, setActiveTest] = useState<{
    _id: string;
    title: string;
    durationMinutes: number;
    questions: Question[];
  } | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const answersRef = useRef<number[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const { data: assessments, isLoading, isError, refetch } = useQuery<Assessment[]>({
    queryKey: ['assessments'],
    queryFn: async () => {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/assessments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch assessments');
      return res.json();
    },
  });

  const submitMutation = useMutation({
    mutationFn: async ({ id, answersPayload }: { id: string; answersPayload: number[] }) => {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/assessments/${id}/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ answers: answersPayload }),
      });
      if (!res.ok) throw new Error('Failed to submit');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.passed ? `Passed! Score: ${data.score}%` : `Completed. Score: ${data.score}%`);
      setActiveTest(null);
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to submit assessment');
    },
  });

  const submitTest = useCallback(
    (testId: string) => {
      submitMutation.mutate({ id: testId, answersPayload: answersRef.current });
    },
    [submitMutation],
  );

  useEffect(() => {
    if (!activeTest) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          submitTest(activeTest._id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTest, submitTest]);

  const startMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${API_URL}/api/assessments/${id}/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || 'Failed to start');
      }
      return res.json();
    },
    onSuccess: (data) => {
      const initialAnswers = new Array(data.questions.length).fill(-1);
      setActiveTest(data);
      setCurrentQuestionIndex(0);
      setAnswers(initialAnswers);
      answersRef.current = initialAnswers;
      setTimeLeft(data.durationMinutes * 60);
    },
    onError: (error: any) => {
      toast.error(error.message);
    },
  });

  if (activeTest) {
    const q = activeTest.questions[currentQuestionIndex];
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3 border-b border-border pb-4">
            <div>
              <p className="label">Active Assessment</p>
              <h1 className="text-xl font-semibold">{activeTest.title}</h1>
            </div>
            <StatusBadge
              status={timeLeft <= 60 ? 'error' : 'warning'}
              icon={Clock}
              label={`${Math.floor(timeLeft / 60)}:${('0' + (timeLeft % 60)).slice(-2)} left`}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground type-numeric">
                Question {currentQuestionIndex + 1} of {activeTest.questions.length}
              </CardTitle>
              <CardDescription className="text-base text-foreground font-medium pt-2">
                {q.questionText}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5" role="radiogroup" aria-label="Answer options">
              {q.options.map((opt, i) => {
                const selected = answers[currentQuestionIndex] === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      const newAnswers = [...answers];
                      newAnswers[currentQuestionIndex] = i;
                      setAnswers(newAnswers);
                    }}
                    className={`w-full text-left p-3.5 rounded-lg border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selected
                        ? 'bg-primary/10 border-primary text-foreground font-medium'
                        : 'border-border bg-surface hover:bg-surface-muted'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button
                variant="outline"
                onClick={() => setCurrentQuestionIndex((p) => Math.max(0, p - 1))}
                disabled={currentQuestionIndex === 0}
              >
                Previous
              </Button>

              {currentQuestionIndex === activeTest.questions.length - 1 ? (
                <Button onClick={() => submitTest(activeTest._id)} disabled={submitMutation.isPending}>
                  {submitMutation.isPending ? 'Submitting...' : 'Submit Assessment'}
                </Button>
              ) : (
                <Button
                  onClick={() => setCurrentQuestionIndex((p) => Math.min(activeTest.questions.length - 1, p + 1))}
                >
                  Next
                </Button>
              )}
            </CardFooter>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Career & Placement"
          title="Skill Assessments"
          description="Complete timed technical checks to earn verified skill badges and benchmark readiness."
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Assessments' },
          ]}
        />

        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : isError ? (
          <ErrorState
            title="Unable to load assessments"
            description="Sign in and verify your backend connection, then retry."
            onRetry={() => refetch()}
          />
        ) : !assessments?.length ? (
          <EmptyState
            icon={Award}
            title="No active assessments available"
            description="Skill assessments will appear here once published for your cohort."
          />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {assessments.map((a) => (
              <Card key={a._id} className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start gap-2">
                    <CardTitle className="text-base">{a.title}</CardTitle>
                    {a.latestAttempt?.passed && <StatusBadge status="success" label="Verified" />}
                  </div>
                  <CardDescription>{a.skill}</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                  <p className="text-sm text-muted-foreground">{a.description}</p>
                  <div className="text-xs text-muted-foreground space-y-1.5 type-numeric">
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>{a.durationMinutes} Minutes</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileQuestion className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>{a.questionCount} Questions</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Target className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>Passing: {a.passingScorePercent}%</span>
                    </div>
                  </div>

                  {a.latestAttempt && (
                    <div className="p-3 bg-surface-muted/60 border border-border rounded-lg text-xs space-y-1">
                      <p>
                        Latest Score: <strong className="type-numeric">{a.latestAttempt.score}%</strong>
                      </p>
                      <p>
                        Status:{' '}
                        <span className={a.latestAttempt.passed ? 'text-success font-medium' : 'text-destructive font-medium'}>
                          {a.latestAttempt.passed ? 'Passed' : 'Failed'}
                        </span>
                      </p>
                    </div>
                  )}
                </CardContent>
                <CardFooter>
                  {a.canAttempt ? (
                    <Button
                      className="w-full"
                      onClick={() => startMutation.mutate(a._id)}
                      disabled={startMutation.isPending}
                    >
                      {a.latestAttempt ? 'Retake Assessment' : 'Start Assessment'}
                    </Button>
                  ) : (
                    <Button className="w-full" variant="secondary" disabled>
                      Available on {new Date(a.nextEligibleDate!).toLocaleDateString()}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
