import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { redeemInvite } from "@/hooks/useGroupInvites";
import { sendConnectionRequest } from "@/hooks/usePhase1Social";
import {
  Loader2,
  Users,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  Sparkles,
  ArrowRight,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

const InviteAccept = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [meta, setMeta] = useState<any>(null);
  const [inviter, setInviter] = useState<any>(null);
  const [group, setGroup] = useState<any>(null);
  const [community, setCommunity] = useState<any>(null);
  const [classroom, setClassroom] = useState<any>(null);
  const [eventItem, setEventItem] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "redeeming" | "done">("loading");
  const [error, setError] = useState<string | null>(null);
  const [acceptResult, setAcceptResult] = useState<any>(null);
  const [sendingConnect, setSendingConnect] = useState(false);
  const [connSent, setConnSent] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
        const res = await fetch(`${API_URL}/api/invites/token/${token}`);
        if (!res.ok) {
          setState("invalid");
          setError("Invitation not found or link is invalid.");
          return;
        }

        const data = await res.json();
        const inv = data.invite;

        if (inv.revoked || inv.status === "revoked") {
          setState("invalid");
          setError("This invitation has been revoked by the sender.");
          return;
        }
        if (inv.status === "expired" || new Date(inv.expiresAt || inv.expires_at).getTime() < Date.now()) {
          setState("invalid");
          setError("This invitation link has expired.");
          return;
        }
        if (inv.uses >= (inv.maxUses ?? inv.max_uses)) {
          setState("invalid");
          setError("This invitation has already reached its usage limit.");
          return;
        }

        setMeta(inv);
        setInviter(data.inviter);
        setGroup(data.group);
        setCommunity(data.community);
        setClassroom(data.classroom);
        setEventItem(data.event);
        setState("ready");
      } catch {
        setState("invalid");
        setError("Unable to load invitation details.");
      }
    })();
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    if (!user) {
      navigate(`/auth?redirect=/invite/${token}`);
      return;
    }
    setState("redeeming");
    const res = await redeemInvite(token);
    if (res?.ok) {
      setAcceptResult(res);
      setState("done");
      if (res.type === "study_group" && res.groupId) {
        setTimeout(() => navigate(`/study-groups/${res.groupId}`), 1200);
      } else if (res.type === "community" && (res as any).community?.slug) {
        setTimeout(() => navigate(`/communities/${(res as any).community.slug}`), 1200);
      } else if (res.type === "classroom" && res.classroomId) {
        setTimeout(() => navigate(`/classroom/${res.classroomId}`), 1000);
      } else if (res.type === "event" && res.eventId) {
        setTimeout(() => navigate(`/events/${res.eventId}`), 1000);
      }
    } else {
      setState("ready");
    }
  };

  const handleSendConnection = async () => {
    const targetId = acceptResult?.inviter?._id || inviter?._id;
    if (!targetId) return;
    try {
      setSendingConnect(true);
      await sendConnectionRequest(targetId, "Accepted your StudentHub invitation!");
      setConnSent(true);
      toast.success("Connection request sent!");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not send connection request");
    } finally {
      setSendingConnect(false);
    }
  };

  const inviterName = inviter?.full_name || inviter?.username || "A fellow student";
  const isGroupInvite = meta?.type === "study_group" && group;
  const isCommunityInvite = meta?.type === "community" && community;
  const isClassroomInvite = meta?.type === "classroom" && classroom;
  const isEventInvite = meta?.type === "event" && eventItem;

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-16 max-w-lg">
        <Card className="bg-white dark:bg-card border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              {isGroupInvite || isCommunityInvite ? (
                <Users className="h-5 w-5 text-primary" />
              ) : (
                <Sparkles className="h-5 w-5 text-primary" />
              )}
              {isGroupInvite
                ? "Study Group Invitation"
                : isCommunityInvite
                ? "Community Invitation"
                : isClassroomInvite
                ? classroom?.sessionCategory === "study_room"
                  ? "Study Room Invitation"
                  : "Classroom Invitation"
                : isEventInvite
                ? "Event Invitation"
                : "You're Invited to StudentHub"}
            </CardTitle>
            {inviter && (
              <CardDescription>
                Invited by <span className="font-medium text-foreground">{inviterName}</span>
                {inviter.university ? ` · ${inviter.university}` : ""}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            {state === "loading" || authLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : state === "invalid" ? (
              <div className="text-center py-4 space-y-3">
                <AlertTriangle className="h-10 w-10 mx-auto text-destructive" />
                <p className="font-semibold text-base">{error}</p>
                <p className="text-sm text-muted-foreground">
                  Ask the sender for a fresh invitation link or explore StudentHub directly.
                </p>
                <div className="flex justify-center gap-2 pt-2">
                  <Button variant="outline" asChild>
                    <Link to="/people">Discover People</Link>
                  </Button>
                  <Button asChild>
                    <Link to="/study-groups">Browse Study Groups</Link>
                  </Button>
                </div>
              </div>
            ) : state === "done" ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-600" />
                {isGroupInvite ? (
                  <>
                    <p className="font-semibold text-lg">You joined {group?.name}!</p>
                    <p className="text-sm text-muted-foreground">Opening your study group workspace...</p>
                  </>
                ) : isCommunityInvite ? (
                  <>
                    <p className="font-semibold text-lg">Welcome to {community?.name}!</p>
                    <p className="text-sm text-muted-foreground">Opening the community workspace...</p>
                  </>
                ) : isClassroomInvite ? (
                  <>
                    <p className="font-semibold text-lg">You joined {classroom?.title}!</p>
                    <p className="text-sm text-muted-foreground">Entering the pre-join room...</p>
                  </>
                ) : isEventInvite ? (
                  <>
                    <p className="font-semibold text-lg">You&apos;re invited to {eventItem?.title}!</p>
                    <p className="text-sm text-muted-foreground">Opening the event page...</p>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="font-semibold text-lg">Invitation Accepted!</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Welcome! For your privacy, invitations never connect accounts automatically. You can choose to connect with {inviterName} below.
                      </p>
                    </div>

                    {inviter && (
                      <div className="p-4 rounded-xl border bg-muted/30 flex items-center justify-between gap-3 text-left">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={inviter.avatar_url} alt={inviterName} />
                            <AvatarFallback>{inviterName.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{inviterName}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {[inviter.university, inviter.department].filter(Boolean).join(" · ") || "StudentHub Member"}
                            </p>
                          </div>
                        </div>

                        {acceptResult?.connectionStatus === "connected" ? (
                          <Badge variant="secondary">Connected</Badge>
                        ) : connSent || acceptResult?.connectionStatus === "pending_sent" ? (
                          <Badge variant="outline" className="gap-1">
                            <Clock className="h-3 w-3" /> Requested
                          </Badge>
                        ) : (
                          <Button size="sm" onClick={handleSendConnection} disabled={sendingConnect}>
                            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                            Send Request
                          </Button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {inviter?._id && (
                        <Button variant="outline" asChild>
                          <Link to={`/profile/${inviter._id}`}>View Profile</Link>
                        </Button>
                      )}
                      <Button asChild>
                        <Link to="/dashboard">
                          Go to Dashboard
                          <ArrowRight className="h-4 w-4 ml-1.5" />
                        </Link>
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {isGroupInvite ? (
                  <div className="rounded-xl border bg-muted/30 p-4 text-center space-y-2">
                    <h3 className="text-lg font-bold">{group?.name}</h3>
                    <Badge variant="outline">{group?.category}</Badge>
                    <p className="text-sm text-muted-foreground">{group?.description}</p>
                    <p className="text-xs text-muted-foreground pt-1">
                      Joining as <span className="font-semibold capitalize">{meta?.role || "member"}</span> ·{" "}
                      {group?.member_count}/{group?.member_limit} members
                    </p>
                  </div>
                ) : isCommunityInvite ? (
                  <div className="rounded-xl border bg-muted/30 p-4 text-center space-y-2">
                    <h3 className="text-lg font-bold">{community?.name}</h3>
                    <Badge variant="outline">{community?.category}</Badge>
                    <p className="text-sm text-muted-foreground">{community?.description}</p>
                    <p className="text-xs text-muted-foreground pt-1">
                      Joining as <span className="font-semibold capitalize">{meta?.role || "member"}</span> ·{" "}
                      {community?.memberCount} members · {community?.spaceCount} spaces
                    </p>
                  </div>
                ) : isClassroomInvite ? (
                  <div className="rounded-xl border bg-muted/30 p-4 text-center space-y-2">
                    <h3 className="text-lg font-bold">{classroom?.title}</h3>
                    {classroom?.subject && <Badge variant="outline">{classroom.subject}</Badge>}
                    {classroom?.description && <p className="text-sm text-muted-foreground">{classroom.description}</p>}
                    <p className="text-xs text-muted-foreground pt-1">
                      {classroom?.participant_count ?? 0}/{classroom?.max_participants ?? 50} participants ·{" "}
                      {classroom?.scheduled_at ? new Date(classroom.scheduled_at).toLocaleString() : "Live now"}
                    </p>
                  </div>
                ) : isEventInvite ? (
                  <div className="rounded-xl border bg-muted/30 p-4 text-center space-y-2">
                    <h3 className="text-lg font-bold">{eventItem?.title}</h3>
                    {eventItem?.eventType && <Badge variant="outline" className="capitalize">{String(eventItem.eventType).replace(/_/g, " ")}</Badge>}
                    <p className="text-xs text-muted-foreground pt-1">
                      {eventItem?.startDate ? new Date(eventItem.startDate).toLocaleDateString() : "Date TBA"}
                      {eventItem?.startTime ? ` • ${eventItem.startTime}` : ""} ·{" "}
                      {eventItem?.isVirtual ? "Online" : eventItem?.venue || "Campus"}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border bg-muted/30 p-4 flex items-center gap-3.5">
                    <Avatar className="h-12 w-12 border">
                      <AvatarImage src={inviter?.avatar_url} alt={inviterName} />
                      <AvatarFallback>{inviterName.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-semibold text-base truncate">{inviterName}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[inviter?.university, inviter?.department].filter(Boolean).join(" · ") || "Invited you to join StudentHub"}
                      </p>
                    </div>
                  </div>
                )}

                {meta?.note && (
                  <blockquote className="rounded-lg border-l-2 border-primary bg-primary/[0.04] px-3.5 py-2.5 text-sm italic text-foreground">
                    &ldquo;{meta.note}&rdquo;
                  </blockquote>
                )}

                <Button className="w-full" onClick={handleAccept} disabled={state === "redeeming"}>
                  {state === "redeeming" && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {user
                    ? isGroupInvite
                      ? "Accept & Join Study Group"
                      : isCommunityInvite
                      ? "Accept & Join Community"
                      : isClassroomInvite
                      ? "Accept & Open Classroom"
                      : isEventInvite
                      ? "Accept & Open Event"
                      : "Accept Invitation"
                    : "Sign In or Create Account to Accept"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default InviteAccept;
