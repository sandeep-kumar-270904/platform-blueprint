import { useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/skeleton";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import {
  FileText,
  Plus,
  Copy,
  Trash2,
  Target,
  Mic,
  DollarSign,
  Award,
  MessageSquare,
  Users,
  LineChart,
  ShieldAlert,
  LayoutDashboard,
  PlayCircle,
  Star,
} from "lucide-react";
import { useResumes } from "@/hooks/useResume";
import { ResumeAnalytics } from "@/components/resume/ResumeAnalytics";
import { formatDistanceToNow } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CoverLetterList } from "@/components/resume/CoverLetterList";
import { CertificationWallet } from "@/components/resume/CertificationWallet";
import { InterviewSimulator } from "@/components/resume/InterviewSimulator";
import { SalaryNegotiator } from "@/components/resume/SalaryNegotiator";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const ResumeDashboard = () => {
  const { resumes, loading, createResume, deleteResume, duplicateResume, setDefaultResume } = useResumes();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("resumes");
  const [tailorOpen, setTailorOpen] = useState(false);
  const [tailorResumeId, setTailorResumeId] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [tailoring, setTailoring] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [negotiatorOpen, setNegotiatorOpen] = useState(false);
  const [activeResumeId, setActiveResumeId] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [panicOpen, setPanicOpen] = useState(false);
  const [panicResumeId, setPanicResumeId] = useState<string>("");
  const [panicInput, setPanicInput] = useState("");
  const [panicking, setPanicking] = useState(false);

  const handleTailor = async () => {
    if (!tailorResumeId || !jobDescription) return;
    setTailoring(true);
    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/resumes/${tailorResumeId}/tailor`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ jobDescription }),
        },
      );
      if (res.ok) {
        const tailored = await res.json();
        setTailorOpen(false);
        setJobDescription("");
        navigate(`/resume-builder/editor/${tailored._id}`);
      } else {
        toast.error("Failed to generate tailored resume.");
      }
    } catch {
      toast.error("Unable to reach tailoring service.");
    } finally {
      setTailoring(false);
    }
  };

  const handlePanicRebuild = async () => {
    const targetId = panicResumeId || resumes[0]?._id;
    if (!targetId || !panicInput.trim()) return;
    setPanicking(true);
    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(
        `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/resumes/${targetId}/panic-rebuild`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ targetJob: panicInput }),
        },
      );
      if (res.ok) {
        const rebuilt = await res.json();
        setPanicOpen(false);
        setPanicInput("");
        toast.success("Focused resume draft created");
        navigate(`/resume-builder/editor/${rebuilt._id}`);
      } else {
        toast.error("Panic rebuild unavailable or failed.");
      }
    } catch {
      toast.error("Failed to rebuild resume.");
    } finally {
      setPanicking(false);
    }
  };

  const handleCreateNew = async () => {
    try {
      const newResume = await createResume({
        title: "New Resume",
        targetRole: "",
        personalInfo: { fullName: "", email: "", phone: "", location: "" },
      });
      if (newResume) navigate(`/resume-builder/editor/${newResume._id}`);
    } catch {
      toast.error("Failed to create resume.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteResume(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const sidebarLinks = [
    { id: "resumes", label: "My Resumes", icon: FileText, route: null },
    { id: "cover-letters", label: "Cover Letters", icon: MessageSquare, route: null },
    { id: "wallet", label: "Certifications", icon: Award, route: null },
    { id: "campaigns", label: "Job Campaigns", icon: Target, route: "/resume-builder/campaigns" },
    { id: "feedback", label: "Feedback Threads", icon: Star, route: "/resume-builder/feedback" },
    { id: "benchmarking", label: "Peer Benchmarking", icon: Users, route: "/resume-builder/benchmarking" },
    { id: "portfolios", label: "Portfolio Editor", icon: LayoutDashboard, route: "/resume-builder/portfolio" },
    { id: "insights", label: "Career Insights", icon: LineChart, route: "/resume-builder/insights" },
    { id: "workshops", label: "Live Workshops", icon: PlayCircle, route: "/resume/workshops" },
    { id: "panic", label: "Quick Tailored Rebuild", icon: ShieldAlert, route: null },
  ];

  const formatUpdated = (resume: any) => {
    const raw = resume.updatedAt || resume.updated_at || resume.created_at;
    if (!raw) return "Recently";
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return "Recently";
    return formatDistanceToNow(parsed, { addSuffix: true });
  };

  const renderContent = () => {
    if (activeTab === "cover-letters") {
      return <CoverLetterList />;
    }
    if (activeTab === "wallet") {
      return <CertificationWallet />;
    }

    return (
      <div className="space-y-6">
        <SectionHeader
          as="h2"
          title="My Resumes"
          description="Edit, score against ATS criteria, duplicate, or tailor resumes for specific roles."
          actions={
            <Button size="sm" onClick={handleCreateNew}>
              <Plus className="h-4 w-4 mr-1.5" /> Create Resume
            </Button>
          }
        />

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No Resumes Yet"
            description="Create your first ATS-friendly resume to get started on your career preparation."
            actionLabel="Create Resume"
            onAction={handleCreateNew}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {resumes.map((resume: any) => (
              <Card
                key={resume._id}
                variant="interactive"
                className={`flex flex-col relative ${resume.isDefault ? "border-primary" : ""}`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base line-clamp-1">{resume.title}</CardTitle>
                    {resume.isDefault && <StatusBadge status="info" label="Default" />}
                  </div>
                  <CardDescription className="truncate">
                    {resume.targetRole || "General target role"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5 text-sm">
                    <p className="text-xs text-muted-foreground">Updated {formatUpdated(resume)}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground text-xs">ATS Score</span>
                      <StatusBadge
                        status={
                          resume.showAtsScore && resume.atsScore?.score > 70
                            ? "success"
                            : resume.showAtsScore && resume.atsScore?.score
                            ? "warning"
                            : "neutral"
                        }
                        label={resume.showAtsScore ? String(resume.atsScore?.score || "Not scored") : "Hidden"}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 mt-auto pt-3 border-t border-border">
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={() => navigate(`/resume-builder/editor/${resume._id}`)}
                    >
                      Edit Resume
                    </Button>
                    <div className="flex items-center justify-between gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs"
                        onClick={() => setDefaultResume(resume._id as string)}
                        disabled={resume.isDefault}
                      >
                        {resume.isDefault ? "Default" : "Set Default"}
                      </Button>
                      <div className="flex items-center">
                        <ResumeAnalytics analytics={resume.analytics} />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Duplicate ${resume.title}`}
                          onClick={() => duplicateResume(resume._id as string)}
                          title="Duplicate"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Tailor ${resume.title} for a job`}
                          onClick={() => {
                            setTailorResumeId(resume._id as string);
                            setTailorOpen(true);
                          }}
                          title="Tailor for Job"
                        >
                          <Target className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Practice interview from ${resume.title}`}
                          onClick={() => {
                            setActiveResumeId(resume._id as string);
                            setInterviewOpen(true);
                          }}
                          title="Mock Interview"
                        >
                          <Mic className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Salary negotiation for ${resume.title}`}
                          onClick={() => {
                            setActiveResumeId(resume._id as string);
                            setNegotiatorOpen(true);
                          }}
                          title="Salary Negotiation"
                        >
                          <DollarSign className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          aria-label={`Delete ${resume.title}`}
                          onClick={() => setDeleteTarget({ id: resume._id as string, title: resume.title })}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Career Studio"
          title="Resume & Career Studio"
          description="Craft tailored resumes, manage cover letters, launch your public portfolio, and prepare with role insights."
          breadcrumbs={[
            { label: "Placement Hub", href: "/placement" },
            { label: "Resume Studio" },
          ]}
        />

        {/* Mobile Suite Strip */}
        <div className="flex md:hidden gap-2 overflow-x-auto pb-2">
          {sidebarLinks.map((link) => {
            const Icon = link.icon;
            const active = activeTab === link.id && !link.route;
            return (
              <Button
                key={link.id}
                size="sm"
                variant={active ? "default" : "outline"}
                className="shrink-0"
                onClick={() => {
                  if (link.id === "panic") {
                    setPanicResumeId(resumes[0]?._id || "");
                    setPanicOpen(true);
                  } else if (link.route) {
                    navigate(link.route);
                  } else {
                    setActiveTab(link.id);
                  }
                }}
              >
                <Icon className="h-3.5 w-3.5 mr-1.5" />
                {link.label}
              </Button>
            );
          })}
        </div>

        <div className="flex gap-8 items-start">
          {/* Desktop Suite Menu */}
          <aside className="w-60 shrink-0 hidden md:block">
            <div className="sticky top-24 rounded-xl border border-border bg-card p-2 space-y-1">
              <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Builder Suite
              </p>
              {sidebarLinks.map((link) => {
                const Icon = link.icon;
                const active = activeTab === link.id && !link.route;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      if (link.id === "panic") {
                        setPanicResumeId(resumes[0]?._id || "");
                        setPanicOpen(true);
                      } else if (link.route) {
                        navigate(link.route);
                      } else {
                        setActiveTab(link.id);
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-sm font-medium ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground/80 hover:bg-surface-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{link.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <main id="main-content" className="flex-1 min-w-0 pb-12">
            {renderContent()}
          </main>
        </div>
      </div>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        variant="destructive"
        title="Delete Resume"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Resume"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
      />

      <Dialog open={tailorOpen} onOpenChange={setTailorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tailor Resume</DialogTitle>
            <DialogDescription>
              Duplicate this resume and generate targeted bullet-point suggestions matching the target description.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Textarea
              placeholder="Paste the job description here..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              rows={6}
            />
            <Button className="w-full" onClick={handleTailor} disabled={tailoring || !jobDescription}>
              {tailoring ? "Tailoring..." : "Generate Tailored Resume"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={panicOpen} onOpenChange={setPanicOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Quick Tailored Rebuild</DialogTitle>
            <DialogDescription>
              Generate a focused copy of an existing resume tailored to an urgent deadline or specific target role.
            </DialogDescription>
          </DialogHeader>
          {resumes.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Create a base resume first"
              description="You need at least one saved resume before running a tailored rebuild."
              actionLabel="Create Resume"
              onAction={() => {
                setPanicOpen(false);
                handleCreateNew();
              }}
            />
          ) : (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="panic-resume-select">Base Resume</Label>
                <Select value={panicResumeId || resumes[0]?._id} onValueChange={setPanicResumeId}>
                  <SelectTrigger id="panic-resume-select">
                    <SelectValue placeholder="Choose base resume" />
                  </SelectTrigger>
                  <SelectContent>
                    {resumes.map((r: any) => (
                      <SelectItem key={r._id} value={r._id}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="panic-target">Target Role or Job Posting Summary</Label>
                <Textarea
                  id="panic-target"
                  placeholder="e.g. Backend Engineering Intern (Node.js, MongoDB, REST APIs)..."
                  value={panicInput}
                  onChange={(e) => setPanicInput(e.target.value)}
                  rows={4}
                />
              </div>
              <Button className="w-full" onClick={handlePanicRebuild} disabled={panicking || !panicInput.trim()}>
                {panicking ? "Rebuilding..." : "Generate Focused Draft"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <InterviewSimulator open={interviewOpen} onOpenChange={setInterviewOpen} resumeId={activeResumeId} />
      <SalaryNegotiator open={negotiatorOpen} onOpenChange={setNegotiatorOpen} resumeId={activeResumeId} />
    </div>
  );
};

export default ResumeDashboard;
