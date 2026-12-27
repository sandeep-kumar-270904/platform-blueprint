import { useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { safeHref } from "@/lib/safeUrl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { SectionHeader } from "@/components/ui/section-header";
import { SearchInput } from "@/components/ui/search-input";
import { SimplePagination } from "@/components/ui/pagination";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SkeletonList } from "@/components/ui/skeleton";
import { useDSAProblems, useDSAProgress, useDSAMetadata, useToggleSolve, useResetDSAProgress } from "@/hooks/useDSA";
import { Code, ExternalLink, RefreshCw } from "lucide-react";

const DSAPractice = () => {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const [company, setCompany] = useState("");

  const {
    data: problemsData,
    isLoading: problemsLoading,
    isError: problemsError,
    refetch: refetchProblems,
  } = useDSAProblems(page, search, difficulty, topic, company);
  const { data: progressData, isLoading: progressLoading } = useDSAProgress();
  const { data: metadata } = useDSAMetadata();
  const { mutate: toggleSolve } = useToggleSolve();
  const { mutate: resetProgress, isPending: isResetting } = useResetDSAProgress();

  const [isResetOpen, setIsResetOpen] = useState(false);

  const getDifficultyStatus = (diff: string) => {
    switch (diff.toLowerCase()) {
      case "easy":
        return "success" as const;
      case "medium":
        return "warning" as const;
      case "hard":
        return "error" as const;
      default:
        return "neutral" as const;
    }
  };

  const isSolved = (id: string) => progressData?.solved_problems.includes(id) || false;

  const handleToggle = (id: string, checked: boolean) => {
    toggleSolve({ id, solved: checked });
  };

  const handleReset = () => {
    resetProgress(undefined, {
      onSuccess: () => setIsResetOpen(false),
    });
  };

  const solvedCount = progressData?.solved_problems.length || 0;
  const totalCount = progressData?.totalProblems || 0;
  const percentComplete = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Preparation"
          title="DSA Practice"
          description="Curated data structures and algorithms problem set filtered by topic, difficulty, and target company."
          breadcrumbs={[
            { label: "Placement Hub", href: "/placement" },
            { label: "DSA Practice" },
          ]}
          actions={
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => setIsResetOpen(true)}
              disabled={solvedCount === 0}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Reset Progress
            </Button>
          }
        />

        <ConfirmationDialog
          open={isResetOpen}
          onOpenChange={setIsResetOpen}
          variant="destructive"
          title="Reset DSA Progress"
          description="Are you sure you want to reset your DSA progress? This will unmark all solved problems and cannot be undone."
          confirmLabel="Yes, Reset Progress"
          isLoading={isResetting}
          onConfirm={handleReset}
        />

        {/* Progress Bar Section */}
        <Card className="p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-semibold">Completion Progress</h2>
              <p className="text-sm text-muted-foreground type-numeric">
                {progressLoading ? "Calculating..." : `${solvedCount} of ${totalCount} problems solved`}
              </p>
            </div>
            <span className="text-2xl font-bold type-numeric text-primary">{percentComplete}%</span>
          </div>
          <Progress value={percentComplete} className="h-2.5" />
        </Card>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SearchInput
            placeholder="Search problems..."
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            aria-label="Search DSA problems"
          />

          <Select
            value={difficulty || "all"}
            onValueChange={(v) => {
              setDifficulty(v === "all" ? "" : v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter by difficulty">
              <SelectValue placeholder="Difficulty" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="Easy">Easy</SelectItem>
              <SelectItem value="Medium">Medium</SelectItem>
              <SelectItem value="Hard">Hard</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={topic || "all"}
            onValueChange={(v) => {
              setTopic(v === "all" ? "" : v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter by topic">
              <SelectValue placeholder="Topic" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Topics</SelectItem>
              {metadata?.topics.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={company || "all"}
            onValueChange={(v) => {
              setCompany(v === "all" ? "" : v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter by company">
              <SelectValue placeholder="Company" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Companies</SelectItem>
              {metadata?.companies.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Problem List */}
        {problemsLoading ? (
          <SkeletonList rows={6} />
        ) : problemsError ? (
          <ErrorState
            title="Unable to load DSA problems"
            description="Check your connection or sign-in status and try again."
            onRetry={() => refetchProblems()}
          />
        ) : !problemsData?.problems?.length ? (
          <EmptyState
            icon={Code}
            title="No problems match your filters"
            description="Try clearing the search query or selecting a broader topic or company filter."
            actionLabel={search || difficulty || topic || company ? "Clear filters" : undefined}
            onAction={
              search || difficulty || topic || company
                ? () => {
                    setSearch("");
                    setDifficulty("");
                    setTopic("");
                    setCompany("");
                    setPage(1);
                  }
                : undefined
            }
          />
        ) : (
          <div className="border border-border rounded-xl bg-card overflow-hidden">
            <div className="grid grid-cols-[44px_1fr_auto] sm:grid-cols-[44px_1fr_110px_130px_70px] gap-4 px-4 py-3 border-b border-border bg-surface-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <div className="flex justify-center">Done</div>
              <div>Problem</div>
              <div className="hidden sm:block">Difficulty</div>
              <div className="hidden sm:block">Topic</div>
              <div className="hidden sm:flex justify-end">Link</div>
            </div>

            <div className="divide-y divide-border">
              {problemsData.problems.map((problem) => {
                const solved = isSolved(problem._id);
                return (
                  <div
                    key={problem._id}
                    className={`grid grid-cols-[44px_1fr_auto] sm:grid-cols-[44px_1fr_110px_130px_70px] gap-4 px-4 py-3.5 items-center hover:bg-surface-muted/40 transition-colors ${
                      solved ? "opacity-75" : ""
                    }`}
                  >
                    <div className="flex justify-center">
                      <Checkbox
                        checked={solved}
                        aria-label={`Mark ${problem.title} as solved`}
                        onCheckedChange={(c) => handleToggle(problem._id, Boolean(c))}
                        className="h-5 w-5 rounded-md"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className={`font-medium text-sm ${solved ? "line-through text-muted-foreground" : "text-foreground"}`}>
                        {problem.title}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1 sm:hidden">
                        <StatusBadge status={getDifficultyStatus(problem.difficulty)} label={problem.difficulty} />
                        <Badge variant="outline" className="text-[11px]">
                          {problem.topic}
                        </Badge>
                      </div>
                      {problem.companies?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {problem.companies.map((c) => (
                            <Badge key={c} variant="secondary" className="text-[11px] font-normal">
                              {c}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="hidden sm:block">
                      <StatusBadge status={getDifficultyStatus(problem.difficulty)} label={problem.difficulty} />
                    </div>
                    <div className="hidden sm:block text-sm text-muted-foreground truncate">
                      {problem.topic}
                    </div>
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" asChild>
                        <a
                          href={safeHref(problem.link, { allowRelative: false })}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${problem.title} problem link`}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {problemsData && problemsData.totalPages > 1 && (
          <SimplePagination
            currentPage={page}
            totalPages={problemsData.totalPages}
            onPageChange={setPage}
            className="pt-2"
          />
        )}
      </main>
    </div>
  );
};

export default DSAPractice;
