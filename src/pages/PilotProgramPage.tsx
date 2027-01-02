import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import api, { API_ORIGIN } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Compass,
  Copy,
  LifeBuoy,
  Lock,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";

interface ReferralOverview {
  referralCode: string;
  inviteUrl: string;
  referredUsersCount: number;
  referredOnboardedCount: number;
  weeklyActiveReferredCount: number;
  ambassador: {
    status: "none" | "pending" | "approved" | "paused";
    appliedAt: string | null;
    approvedAt: string | null;
    permissionsNote: string;
  };
  rewardsNotice: string;
}

export default function PilotProgramPage() {
  const { user, fetchUser } = useAuth();
  const [enrollingPilot, setEnrollingPilot] = useState(false);
  const [pilotStatus, setPilotStatus] = useState<{ enrolled: boolean; cohort?: string }>({
    enrolled: Boolean((user as any)?.isPilotParticipant),
    cohort: (user as any)?.pilotCohort || "",
  });

  // Peer Referral & Campus Ambassador state
  const [referralData, setReferralData] = useState<ReferralOverview | null>(null);
  const [applyCodeInput, setApplyCodeInput] = useState("");
  const [applyingRef, setApplyingRef] = useState(false);
  const [ambassadorMotivation, setAmbassadorMotivation] = useState("");
  const [applyingAmb, setApplyingAmb] = useState(false);

  // Institutional Inquiry state (11A / 11E)
  const [instName, setInstName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [roleTitle, setRoleTitle] = useState("Department Coordinator");
  const [domain, setDomain] = useState("");
  const [estimatedStudents, setEstimatedStudents] = useState("");
  const [inquiryMessage, setInquiryMessage] = useState("");
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [inquirySubmittedId, setInquirySubmittedId] = useState<string | null>(null);

  useEffect(() => {
    setPilotStatus({
      enrolled: Boolean((user as any)?.isPilotParticipant),
      cohort: (user as any)?.pilotCohort || "",
    });
    if (!user?.id) return;
    api
      .get("/platform-referrals/me")
      .then((res) => setReferralData(res.data))
      .catch(() => {});
  }, [user]);

  const handleJoinPilot = async () => {
    setEnrollingPilot(true);
    try {
      const res = await api.post("/analytics/pilot/enroll", { cohort: "pilot-cohort-1" });
      setPilotStatus({ enrolled: true, cohort: res.data?.pilotCohort || "pilot-cohort-1" });
      await fetchUser();
      toast.success("Enrolled in StudentHub Pilot Cohort.");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not enroll in pilot cohort.");
    } finally {
      setEnrollingPilot(false);
    }
  };

  const handleCopyInviteLink = () => {
    if (!referralData) return;
    const fullUrl = `${window.location.origin}${referralData.inviteUrl}`;
    navigator.clipboard?.writeText(fullUrl).then(
      () => {
        toast.success("Referral invite link copied.");
        api
          .post("/analytics/event", {
            eventType: "referral_link_shared",
            module: "referrals",
            dedupeKey: `ref_share:${user?.id}:${new Date().toISOString().slice(0, 10)}`,
          })
          .catch(() => {});
      },
      () => toast.error("Copy failed. Please copy the link manually.")
    );
  };

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingRef(true);
    try {
      const res = await api.post("/platform-referrals/apply", { code: applyCodeInput });
      toast.success(res.data?.message || "Referral code attributed.");
      setApplyCodeInput("");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not apply referral code.");
    } finally {
      setApplyingRef(false);
    }
  };

  const handleApplyAmbassador = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyingAmb(true);
    try {
      const res = await api.post("/platform-referrals/ambassador/apply", {
        motivation: ambassadorMotivation,
      });
      toast.success(res.data?.message || "Ambassador application submitted.");
      setAmbassadorMotivation("");
      const updated = await api.get("/platform-referrals/me");
      setReferralData(updated.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not submit application.");
    } finally {
      setApplyingAmb(false);
    }
  };

  const handleInstitutionalInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingInquiry(true);
    try {
      const res = await fetch(`${API_ORIGIN}/api/institution/inquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionName: instName,
          contactName,
          contactEmail,
          roleTitle,
          domain,
          estimatedStudents: estimatedStudents ? Number(estimatedStudents) : undefined,
          message: inquiryMessage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not submit institutional inquiry.");
      setInquirySubmittedId(data.inquiry?._id || "submitted");
      toast.success("Institutional inquiry submitted cleanly.");
      setInstName("");
      setContactName("");
      setContactEmail("");
      setDomain("");
      setEstimatedStudents("");
      setInquiryMessage("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to send inquiry.");
    } finally {
      setSubmittingInquiry(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 pt-24 pb-16 max-w-6xl space-y-10">
        <section className="rounded-2xl border bg-card p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Controlled Launch Programme</Badge>
            <Badge variant="outline">Privacy-First Analytics</Badge>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            StudentHub Pilot, Peer Invites &amp; Campus Onboarding
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm sm:text-base leading-relaxed">
            StudentHub unifies lecture notes, virtual classrooms, study groups, events, and placement prep into one workspace. Join our controlled student pilot, invite peers ethically without spam, or request multi-college onboarding for your institution.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {user ? (
              pilotStatus.enrolled ? (
                <Badge className="py-1.5 px-3 text-xs gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled ({pilotStatus.cohort || "pilot-cohort-1"})
                </Badge>
              ) : (
                <Button onClick={handleJoinPilot} disabled={enrollingPilot}>
                  <Sparkles className="h-4 w-4 mr-2" />
                  {enrollingPilot ? "Joining Pilot..." : "Join Student Pilot Cohort"}
                </Button>
              )
            ) : (
              <Button asChild>
                <Link to="/auth?mode=signup&pilot=pilot-cohort-1">
                  Register for Student Pilot <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/support?tab=feedback">
                <LifeBuoy className="h-4 w-4 mr-2" /> Report Usability Issue or Bug
              </Link>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/help">
                <Compass className="h-4 w-4 mr-2" /> Read Student Guide &amp; FAQ
              </Link>
            </Button>
          </div>
        </section>

        {/* How Pilot Works + Privacy */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" /> 1. Controlled Participation
              </CardTitle>
              <CardDescription>
                Enroll via registration or invite token, complete 2-minute onboarding, and use real modules across your courses.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-primary" /> 2. Direct Issue Triage
              </CardTitle>
              <CardDescription>
                Every bug report or UX friction ticket submitted in Support &amp; Feedback gets prioritized and tracked by severity.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="h-4 w-4 text-primary" /> 3. Strict Student Privacy
              </CardTitle>
              <CardDescription>
                Analytics measure only aggregated feature counts and never inspect private notes or DMs. You can opt out anytime in{" "}
                <Link to="/settings/privacy" className="underline text-primary">Privacy Settings</Link>.
              </CardDescription>
            </CardHeader>
          </Card>
        </section>

        {/* Peer Invitations & Campus Ambassador Section (Authenticated) */}
        {user && referralData && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Share2 className="h-5 w-5 text-primary" /> Peer Referral Link &amp; Attribution
                </CardTitle>
                <CardDescription>{referralData.rewardsNotice}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    aria-label="Your personal StudentHub invite link"
                    value={`${window.location.origin}${referralData.inviteUrl}`}
                    className="font-mono text-xs"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={handleCopyInviteLink} aria-label="Copy invite link">
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg border p-3">
                    <div className="text-2xl font-bold">{referralData.referredUsersCount}</div>
                    <div className="text-xs text-muted-foreground">Verified Signups</div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="text-2xl font-bold">{referralData.referredOnboardedCount}</div>
                    <div className="text-xs text-muted-foreground">Onboarded Peers</div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="text-2xl font-bold">{referralData.weeklyActiveReferredCount}</div>
                    <div className="text-xs text-muted-foreground">Active (7d)</div>
                  </div>
                </div>

                <form onSubmit={handleApplyReferralCode} className="pt-2 border-t flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="apply-ref-code" className="text-xs">Were you invited by a classmate? Enter code (within 7 days of signup)</Label>
                    <Input
                      id="apply-ref-code"
                      placeholder="e.g. SH-XXXXXXXX"
                      value={applyCodeInput}
                      onChange={(e) => setApplyCodeInput(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={applyingRef || applyCodeInput.trim().length < 6}>
                    {applyingRef ? "Applying..." : "Apply"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Award className="h-5 w-5 text-primary" /> Campus Ambassador Programme
                </CardTitle>
                <CardDescription>{referralData.ambassador.permissionsNote}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Application Status:</span>
                  <Badge variant={referralData.ambassador.status === "approved" ? "default" : "secondary"} className="capitalize">
                    {referralData.ambassador.status}
                  </Badge>
                </div>

                {referralData.ambassador.status === "none" && (
                  <form onSubmit={handleApplyAmbassador} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="amb-motivation">How will you help students onboard cleanly at your campus?</Label>
                      <Textarea
                        id="amb-motivation"
                        rows={3}
                        placeholder="Describe your club, class study circle, or campus outreach plan..."
                        value={ambassadorMotivation}
                        onChange={(e) => setAmbassadorMotivation(e.target.value)}
                        required
                      />
                    </div>
                    <Button type="submit" disabled={applyingAmb || ambassadorMotivation.trim().length < 15}>
                      {applyingAmb ? "Submitting..." : "Apply as Campus Ambassador"}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Institutional Onboarding Inquiry Form (11A / 11E) */}
        <section id="institutions">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" /> Request Institutional Pilot or Campus Onboarding
              </CardTitle>
              <CardDescription>
                Colleges, departments, and placement cells can request an isolated campus configuration with scoped College Admin governance and domain verification.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {inquirySubmittedId ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm space-y-2">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Institutional inquiry logged (Ref: {inquirySubmittedId})
                  </p>
                  <p className="text-muted-foreground">
                    Your inquiry is queued in the Platform Governance console. No automatic provisioning occurs until verified by a platform administrator.
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setInquirySubmittedId(null)}>
                    Submit Another Inquiry
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleInstitutionalInquiry} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-name">Institution / College Name</Label>
                    <Input id="inst-name" required value={instName} onChange={(e) => setInstName(e.target.value)} placeholder="e.g. ANITS / National Institute of Technology" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-domain">Official Email Domain</Label>
                    <Input id="inst-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. college.edu.in" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-contact-name">Coordinator Name</Label>
                    <Input id="inst-contact-name" required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Dr. / Prof. / Coordinator Name" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-contact-email">Coordinator Email</Label>
                    <Input id="inst-contact-email" type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="coordinator@college.edu" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-role">Role / Title</Label>
                    <Input id="inst-role" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="inst-students">Estimated Student Cohort Size</Label>
                    <Input id="inst-students" type="number" min={1} value={estimatedStudents} onChange={(e) => setEstimatedStudents(e.target.value)} placeholder="e.g. 250" />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="inst-msg">Pilot Objectives &amp; Modules Needed</Label>
                    <Textarea
                      id="inst-msg"
                      rows={3}
                      required
                      value={inquiryMessage}
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      placeholder="Describe target departments, placement cell goals, or classroom pilot dates..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={submittingInquiry}>
                      {submittingInquiry ? "Submitting Inquiry..." : "Submit Institutional Inquiry"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
