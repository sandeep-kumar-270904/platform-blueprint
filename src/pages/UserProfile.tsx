import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Header } from "@/components/layout/Header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FollowButton } from "@/components/community-feed/FollowButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Award,
  GraduationCap,
  MapPin,
  Edit3,
  Flame,
  Trophy,
  CalendarDays,
  Calendar,
  UserPlus,
  Check,
  X,
  Clock,
  MessageSquare,
  ShieldAlert,
  Flag,
  Lock,
  Users,
  BookOpen,
  Briefcase,
  UserMinus,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { EventCard } from "@/components/events/EventCard";
import {
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  removeOrCancelConnection,
  toggleBlockUser,
} from "@/hooks/usePhase1Social";
import api from "@/lib/api";
import { toast } from "sonner";

export default function UserProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  const myId = currentUser?.id || currentUser?._id;
  const isOwnProfile = !id || id === myId;
  const profileId = id || myId;

  const [connectOpen, setConnectOpen] = useState(false);
  const [connectNote, setConnectNote] = useState("");
  const [submittingConn, setSubmittingConn] = useState(false);

  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("harassment");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const { data: profile, isLoading, error, refetch } = useQuery({
    queryKey: ["user-profile", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const res = await api.get(`/users/${profileId}/profile`);
      return res.data;
    },
    enabled: !!profileId,
    retry: false,
  });

  const { data: publicEvents, isLoading: isEventsLoading } = useQuery({
    queryKey: ["user-events", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const res = await api.get(`/users/${profileId}/events/public`);
      return res.data;
    },
    enabled: !!profileId && !error,
  });

  const refreshProfile = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ["user-profile", profileId] });
  };

  const handleSendRequest = async () => {
    if (!currentUser) {
      navigate(`/auth?redirect=/profile/${profileId}`);
      return;
    }
    try {
      setSubmittingConn(true);
      await sendConnectionRequest(profileId!, connectNote);
      toast.success("Connection request sent!");
      setConnectOpen(false);
      setConnectNote("");
      await refreshProfile();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to send connection request");
    } finally {
      setSubmittingConn(false);
    }
  };

  const handleAccept = async () => {
    if (!profile?.connectionId) return;
    try {
      await acceptConnectionRequest(profile.connectionId);
      toast.success(`You are now connected with ${profile.full_name || profile.username}`);
      await refreshProfile();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to accept request");
    }
  };

  const handleDecline = async () => {
    if (!profile?.connectionId) return;
    try {
      await declineConnectionRequest(profile.connectionId);
      toast.info("Connection request declined");
      await refreshProfile();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to decline request");
    }
  };

  const handleRemoveOrCancel = async () => {
    if (!profile?.connectionId) return;
    try {
      await removeOrCancelConnection(profile.connectionId);
      toast.success(
        profile.connectionStatus === "pending_sent"
          ? "Connection request canceled"
          : "Connection removed"
      );
      setRemoveConfirmOpen(false);
      await refreshProfile();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Action failed");
    }
  };

  const handleBlockToggle = async () => {
    if (!profileId) return;
    try {
      const res = await toggleBlockUser(profileId);
      toast.success(res.message);
      setBlockConfirmOpen(false);
      navigate("/people");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update block status");
    }
  };

  const handleReportSubmit = async () => {
    if (!profileId) return;
    try {
      setReportSubmitting(true);
      await api.post("/users/report", {
        content_type: "user",
        content_id: profileId,
        reason: reportReason,
        details: reportDetails,
      });
      toast.success("Report submitted. Thank you for helping keep StudentHub safe.");
      setReportOpen(false);
      setReportDetails("");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to submit report");
    } finally {
      setReportSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
        <Header />
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12 max-w-6xl">
          <Skeleton className="h-56 w-full rounded-2xl mb-8" />
          <div className="grid md:grid-cols-3 gap-6">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl md:col-span-2" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    const status = (error as any)?.response?.status;
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
        <Header />
        <div className="container mx-auto px-4 pt-28 max-w-lg text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-white border flex items-center justify-center">
            <Lock className="h-7 w-7 text-muted-foreground" />
          </div>
          <h2 className="text-2xl font-bold">
            {status === 403 ? "Profile Unavailable" : "Profile not found"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {status === 403
              ? "This profile cannot be viewed due to block or privacy settings."
              : "The student profile you requested could not be found."}
          </p>
          <Button variant="outline" asChild>
            <Link to="/people">Back to Discover People</Link>
          </Button>
        </div>
      </div>
    );
  }

  const displayName = profile.full_name || profile.username || "Student";

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 max-w-6xl">
        {/* Clean Profile Header Card */}
        <div className="bg-white dark:bg-card rounded-2xl shadow-xs border border-slate-200/90 dark:border-border overflow-hidden mb-6">
          <div className="h-28 bg-slate-900 dark:bg-slate-950 relative">
            <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] opacity-30" />
          </div>

          <div className="px-6 pb-6 relative">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end -mt-12 sm:-mt-14 mb-4 gap-4">
              <div className="relative">
                <Avatar className="h-24 w-24 sm:h-28 sm:w-28 border-4 border-white dark:border-card shadow-sm">
                  <AvatarImage src={profile.avatar_url || ""} alt={displayName} />
                  <AvatarFallback className="text-3xl bg-slate-900 text-white">
                    {displayName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {profile.isOnline && (
                  <span
                    title="Online now"
                    className="absolute bottom-1.5 right-1.5 h-4 w-4 rounded-full bg-emerald-500 border-2 border-white"
                  />
                )}
              </div>

              {isOwnProfile ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/settings">
                      <Edit3 className="h-4 w-4 mr-1.5" />
                      Edit Profile &amp; Privacy
                    </Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link to="/people">Manage Connections</Link>
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {profile.connectionStatus === "connected" && (
                    <>
                      <Button size="sm" variant="secondary" disabled className="gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Connected
                      </Button>
                      {profile.canMessage ? (
                        <Button size="sm" onClick={() => navigate(`/messages?userId=${profile._id}`)}>
                          <MessageSquare className="h-4 w-4 mr-1.5" />
                          Message
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled title={profile.messageRestrictedReason || "Messaging unavailable"}>
                          <Lock className="h-3.5 w-3.5 mr-1.5" />
                          Messaging Off
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRemoveConfirmOpen(true)}
                      >
                        <UserMinus className="h-4 w-4 mr-1.5" />
                        Remove
                      </Button>
                    </>
                  )}

                  {profile.connectionStatus === "pending_sent" && (
                    <>
                      <Button size="sm" variant="secondary" disabled>
                        <Clock className="h-4 w-4 mr-1.5" />
                        Request Sent
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRemoveConfirmOpen(true)}
                      >
                        Cancel Request
                      </Button>
                    </>
                  )}

                  {profile.connectionStatus === "pending_received" && (
                    <>
                      <Button size="sm" onClick={handleAccept}>
                        <Check className="h-4 w-4 mr-1.5" />
                        Accept Request
                      </Button>
                      <Button size="sm" variant="outline" onClick={handleDecline}>
                        <X className="h-4 w-4 mr-1.5" />
                        Decline
                      </Button>
                    </>
                  )}

                  {profile.connectionStatus === "none" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          if (!currentUser) {
                            navigate(`/auth?redirect=/profile/${profile._id}`);
                            return;
                          }
                          setConnectOpen(true);
                        }}
                      >
                        <UserPlus className="h-4 w-4 mr-1.5" />
                        Connect
                      </Button>
                      {profile.canMessage && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/messages?userId=${profile._id}`)}
                        >
                          <MessageSquare className="h-4 w-4 mr-1.5" />
                          Message
                        </Button>
                      )}
                    </>
                  )}

                  <FollowButton targetId={profile._id || id} type="user" />

                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground hover:text-destructive"
                    title="Block user"
                    aria-label="Block user"
                    onClick={() => setBlockConfirmOpen(true)}
                  >
                    <ShieldAlert className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground hover:text-amber-600"
                    title="Report profile"
                    aria-label="Report profile"
                    onClick={() => setReportOpen(true)}
                  >
                    <Flag className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-foreground">
                  {displayName}
                </h1>
                {profile.institutionVerified && (
                  <Badge variant="secondary" className="gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    Verified Student
                  </Badge>
                )}
                {(profile.role === "admin" || profile.role === "recruiter") && (
                  <Badge variant="outline" className="capitalize">
                    {profile.role}
                  </Badge>
                )}
                {profile.isOnline && (
                  <Badge variant="outline" className="text-emerald-700 border-emerald-200 bg-emerald-50">
                    Online
                  </Badge>
                )}
              </div>

              {profile.username && (
                <p className="text-sm text-muted-foreground">@{profile.username}</p>
              )}

              <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-muted-foreground">
                {profile.university && (
                  <div className="flex items-center gap-1.5">
                    <GraduationCap className="h-4 w-4" />
                    <span>
                      {[
                        profile.university,
                        profile.department,
                        profile.degree,
                        profile.graduation_year ? `Class of ${profile.graduation_year}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                )}
                {profile.location && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    <span>{profile.location}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Restricted Privacy Banner */}
        {profile.isRestricted ? (
          <Card className="bg-white dark:bg-card border-slate-200">
            <CardContent className="p-8 text-center space-y-3">
              <Lock className="h-8 w-8 text-muted-foreground mx-auto" />
              <h2 className="text-lg font-semibold">This profile is limited</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                {profile.privacySettings?.profileVisibility === "connections"
                  ? `${displayName} shares full academic details, study groups, and connections only with connected students.`
                  : `${displayName} has set their profile visibility to private.`}
              </p>
              {profile.bio && <p className="text-sm text-slate-700 max-w-lg mx-auto pt-2">{profile.bio}</p>}
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-3 gap-6">
            {/* Left Sidebar */}
            <div className="md:col-span-1 space-y-6">
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">About</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                    {profile.bio ||
                      (isOwnProfile
                        ? "You haven't written a bio yet. Add one in Settings so classmates can get to know you."
                        : "This student hasn't added a bio yet.")}
                  </p>
                  {(profile.department || profile.degree || profile.graduation_year) && (
                    <div className="pt-3 border-t space-y-2">
                      {profile.department && (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Department
                          </h4>
                          <p className="text-sm">{profile.department}</p>
                        </div>
                      )}
                      {profile.degree && (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Degree
                          </h4>
                          <p className="text-sm">{profile.degree}</p>
                        </div>
                      )}
                      {(profile.academicYear || profile.semester || profile.section || profile.batch) && (
                        <div>
                          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Academic Cohort
                          </h4>
                          <p className="text-sm">
                            {[profile.academicYear, profile.semester, profile.section ? `Sec ${profile.section}` : "", profile.batch ? `Batch ${profile.batch}` : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Learning Stats</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-orange-50 text-orange-600 rounded-lg border border-orange-200/60">
                      <Flame className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xl font-bold">{profile.learningStreak?.current || 0}</p>
                      <p className="text-xs text-muted-foreground">Day Streak</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-50 text-amber-600 rounded-lg border border-amber-200/60">
                      <Trophy className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xl font-bold">{profile.totalQuizPoints || 0}</p>
                      <p className="text-xs text-muted-foreground">Quiz Points</p>
                    </div>
                  </div>
                  {profile.privacySettings?.showConnections !== false && (
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-50 text-blue-600 rounded-lg border border-blue-200/60">
                        <Users className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xl font-bold">{profile.connectionsCount || 0}</p>
                        <p className="text-xs text-muted-foreground">Connections</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Connections Preview Card */}
              {profile.privacySettings?.showConnections !== false &&
                Array.isArray(profile.connections) &&
                profile.connections.length > 0 && (
                  <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                    <CardHeader className="pb-3 flex flex-row items-center justify-between">
                      <CardTitle className="text-base">
                        Connections ({profile.connectionsCount})
                      </CardTitle>
                      {isOwnProfile && (
                        <Link to="/people?tab=connections" className="text-xs text-primary hover:underline">
                          View all
                        </Link>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {profile.connections.slice(0, 5).map((peer: any) => (
                        <Link
                          key={peer._id}
                          to={`/profile/${peer._id}`}
                          className="flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-muted/60 transition-colors"
                        >
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={peer.avatar_url} alt={peer.full_name} />
                            <AvatarFallback>{(peer.full_name || "U").charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{peer.full_name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {peer.university || (peer.username ? `@${peer.username}` : "Student")}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </CardContent>
                  </Card>
                )}
            </div>

            {/* Main Content */}
            <div className="md:col-span-2 space-y-6">
              {/* Skills & Interests */}
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Skills &amp; Interests</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {profile.skills && profile.skills.length > 0 ? (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Skills
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {profile.skills.map((skill: any, idx: number) => (
                          <Badge key={idx} variant="secondary" className="px-3 py-1 text-xs font-medium">
                            {skill.skillName || skill.skill || skill}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No skills listed yet.</p>
                  )}

                  {Array.isArray(profile.nonTechnicalSkills) && profile.nonTechnicalSkills.length > 0 && (
                    <div className="pt-2 border-t">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Non-Technical Skills
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.nonTechnicalSkills.map((tag: string) => (
                          <Badge key={tag} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(profile.preferredTechnologies) && profile.preferredTechnologies.length > 0 && (
                    <div className="pt-2 border-t">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Preferred Technologies
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.preferredTechnologies.map((tag: string) => (
                          <Badge key={tag} variant="outline" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(profile.interestTags) && profile.interestTags.length > 0 && (
                    <div className="pt-2 border-t">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Learning Interests
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.interestTags.map((tag: string) => (
                          <Badge key={tag} variant="outline" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {(profile.careerGoal?.targetRole ||
                    (Array.isArray(profile.careerInterests) && profile.careerInterests.length > 0) ||
                    (Array.isArray(profile.domainsOfInterest) && profile.domainsOfInterest.length > 0)) && (
                    <div className="pt-2 border-t space-y-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Career &amp; Domains
                      </h4>
                      {profile.careerGoal?.targetRole && (
                        <p className="text-xs font-medium text-foreground">
                          Target Role: {profile.careerGoal.targetRole}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {(profile.careerInterests || []).map((c: string) => (
                          <Badge key={`c-${c}`} variant="secondary" className="text-xs">
                            {c}
                          </Badge>
                        ))}
                        {(profile.domainsOfInterest || []).map((d: string) => (
                          <Badge key={`d-${d}`} variant="outline" className="text-xs">
                            {d}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Study Groups & Teams */}
              <div className="grid sm:grid-cols-2 gap-6">
                <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-primary" />
                      Study Groups
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {profile.studyGroups && profile.studyGroups.length > 0 ? (
                      <div className="space-y-2.5">
                        {profile.studyGroups.map((g: any) => (
                          <Link
                            key={g._id}
                            to={`/study-groups/${g._id}`}
                            className="block p-3 rounded-lg border hover:border-primary/40 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-sm truncate">{g.name}</span>
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                {g.member_count} members
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{g.category}</p>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No visible study groups yet.</p>
                    )}
                  </CardContent>
                </Card>

                <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-primary" />
                      Projects &amp; Teams
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {profile.teams && profile.teams.length > 0 ? (
                      <div className="space-y-2.5">
                        {profile.teams.map((team: any) => (
                          <Link
                            key={team._id}
                            to={`/team-hunt/${team._id}`}
                            className="block p-3 rounded-lg border hover:border-primary/40 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-sm truncate">{team.title}</span>
                              <Badge variant="secondary" className="text-[10px] capitalize shrink-0">
                                {team.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">{team.category}</p>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No active project teams yet.</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Badges */}
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Badges &amp; Achievements</CardTitle>
                </CardHeader>
                <CardContent>
                  {profile.badges && profile.badges.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {profile.badges.map((badge: any, idx: number) => (
                        <div key={idx} className="flex flex-col items-center p-3.5 bg-muted/30 rounded-xl border text-center">
                          <Award className="h-7 w-7 text-primary mb-1.5" />
                          <span className="text-xs font-medium">{badge.badgeId || badge}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No badges earned yet. Participate in quizzes, study groups, and discussions to unlock badges!
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Public Events */}
              <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-primary" />
                    Hackathons &amp; Events
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {isEventsLoading ? (
                    <div className="space-y-4">
                      <Skeleton className="h-28 w-full rounded-xl" />
                    </div>
                  ) : publicEvents && (publicEvents.upcoming?.length > 0 || publicEvents.past?.length > 0) ? (
                    <div className="space-y-5">
                      {publicEvents.upcoming?.length > 0 && (
                        <div className="space-y-3">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Upcoming ({publicEvents.upcoming.length})
                          </h4>
                          <div className="grid sm:grid-cols-2 gap-4">
                            {publicEvents.upcoming.map((evt: any) => (
                              <EventCard key={evt._id} event={{ ...evt, id: evt._id }} />
                            ))}
                          </div>
                        </div>
                      )}
                      {publicEvents.past?.length > 0 && (
                        <div className="space-y-3">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Past Participation ({publicEvents.past.length})
                          </h4>
                          <div className="grid sm:grid-cols-2 gap-4 opacity-80">
                            {publicEvents.past.map((evt: any) => (
                              <EventCard key={evt._id} event={{ ...evt, id: evt._id }} />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground text-center py-6">
                      <Calendar className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2" />
                      No public events to show yet.
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      {/* Connect Dialog */}
      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Connect with {displayName}</DialogTitle>
            <DialogDescription>
              Add an optional introduction note to your connection request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="profile-connect-note">Personal Note (optional)</Label>
            <Textarea
              id="profile-connect-note"
              rows={3}
              maxLength={300}
              value={connectNote}
              onChange={(e) => setConnectNote(e.target.value)}
              placeholder="Hi! Would love to connect on StudentHub."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConnectOpen(false)}>Cancel</Button>
            <Button onClick={handleSendRequest} disabled={submittingConn}>Send Request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Connection Confirmation */}
      <AlertDialog open={removeConfirmOpen} onOpenChange={setRemoveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {profile.connectionStatus === "pending_sent" ? "Cancel connection request?" : "Remove connection?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {profile.connectionStatus === "pending_sent"
                ? `Cancel your pending connection request to ${displayName}?`
                : `Are you sure you want to disconnect from ${displayName}?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveOrCancel}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Block User Confirmation */}
      <AlertDialog open={blockConfirmOpen} onOpenChange={setBlockConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Block {displayName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Blocking hides each other&apos;s profiles from discovery, stops direct messages, and prevents connection requests.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBlockToggle} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Block User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Report User Dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report {displayName}</DialogTitle>
            <DialogDescription>
              Let our moderation team know what happened. Reports are reviewed confidentially.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="report-reason">Reason</Label>
              <Select value={reportReason} onValueChange={setReportReason}>
                <SelectTrigger id="report-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="harassment">Harassment or abuse</SelectItem>
                  <SelectItem value="spam">Spam or unsolicited promotion</SelectItem>
                  <SelectItem value="impersonation">Fake account / impersonation</SelectItem>
                  <SelectItem value="inappropriate">Inappropriate content</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-details">Additional Details</Label>
              <Textarea
                id="report-details"
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share helpful context..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button onClick={handleReportSubmit} disabled={reportSubmitting}>Submit Report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
