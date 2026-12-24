import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/skeleton";
import { CheckCircle, XCircle, FileWarning } from "lucide-react";
import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const OAResults = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchResults = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_URL}/api/oa/results/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setResult(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchResults();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
          <SkeletonCard />
          <SkeletonCard />
        </main>
      </div>
    );
  }
  if (!result) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main id="main-content" className="container mx-auto px-4 py-12 max-w-3xl">
          <EmptyState
            icon={FileWarning}
            title="OA Result not found"
            description="We could not locate this assessment attempt or you do not have access to it."
            actionLabel="Back to Interview Prep"
            onAction={() => navigate('/placement/interview-prep')}
          />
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
          eyebrow="Online Assessment"
          title="Simulation Results"
          description={result.oaDefinition?.name || "Assessment performance and section review."}
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Interview Prep', href: '/placement/interview-prep' },
            { label: 'OA Results' },
          ]}
        />

        <Card>
          <CardContent className="p-6 text-center">
            <div className="flex flex-wrap justify-center gap-10">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Auto-Scored Points</p>
                <p className="text-3xl font-bold type-numeric text-primary mt-1">{result.overallScore} / {result.maxScore}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Time Taken</p>
                <p className="text-3xl font-bold type-numeric mt-1">{Math.floor(result.timeSpentSeconds / 60)}m {result.timeSpentSeconds % 60}s</p>
              </div>
            </div>

            {result.tabSwitches > 0 && (
              <div className="mt-5 p-3 bg-error-subtle border border-error-border text-error rounded-lg text-sm max-w-md mx-auto">
                <strong>Proctoring Notice:</strong> Tab focus changed {result.tabSwitches} times during the simulation.
              </div>
            )}
          </CardContent>
        </Card>

        <h2 className="text-lg font-semibold">Section Breakdown & Review</h2>
        <div className="space-y-6">
          {result.sections.map((sec: any, sIdx: number) => (
            <Card key={sIdx}>
              <CardHeader className="bg-muted/30 border-b">
                <h3 className="font-bold text-lg">{sec.title} ({sec.type})</h3>
              </CardHeader>
              <CardContent className="p-0">
                {sec.type === 'Aptitude' ? (
                  <div className="divide-y">
                    {sec.aptitudeResponses.map((r: any, qIdx: number) => (
                      <div key={qIdx} className="p-4 flex gap-4">
                        <div className="mt-1 shrink-0">
                          {r.isCorrect ? <CheckCircle className="w-5 h-5 text-green-500"/> : <XCircle className="w-5 h-5 text-red-500"/>}
                        </div>
                        <div>
                          <p className="font-medium mb-2">{r.question.questionText}</p>
                          <p className="text-sm text-muted-foreground mb-1">Your Answer: {r.selectedAnswer !== null ? r.question.options[r.selectedAnswer] : 'Skipped'}</p>
                          <p className="text-sm text-green-600">Correct Answer: {r.question.options[r.question.correctAnswer]}</p>
                          {!r.isCorrect && r.question.explanation && (
                            <p className="text-sm mt-2 p-2 bg-muted rounded">{r.question.explanation}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="divide-y">
                    {sec.codingResponses.map((r: any, qIdx: number) => (
                      <div key={qIdx} className="p-4">
                        <div className="flex justify-between items-start mb-4">
                          <h4 className="font-bold">{r.question?.title || "Coding Question"}</h4>
                          <div className="text-right">
                            {result.executionCapability && !result.executionCapability.available ? (
                              <>
                                <span className="text-xs font-medium border border-amber-500/40 text-amber-600 rounded px-2 py-1 bg-amber-500/10">
                                  Execution Unavailable — Draft Saved
                                </span>
                                <p className="text-xs text-muted-foreground mt-1">Not auto-scored</p>
                              </>
                            ) : (
                              <>
                                <span className="text-sm font-medium border rounded px-2 py-1 bg-muted">{r.score} / 10 pts</span>
                                <p className="text-xs text-muted-foreground mt-1">{r.testCasesPassed} / {r.totalTestCases} Test Cases</p>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="bg-[#1e1e1e] p-4 rounded text-green-400 font-mono text-xs overflow-x-auto">
                          {r.code || "// No code submitted"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
};
