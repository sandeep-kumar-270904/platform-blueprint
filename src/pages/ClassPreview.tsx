import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Video, Calendar, Clock, Users, ArrowLeft, Loader2, CheckCircle2, Globe } from "lucide-react";
import { formatToTimezone } from "@/utils/calendarUtils";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { SubjectSquircle, SeatCapacityBar, LearnerAvatarStack } from "@/components/virtual-classroom/classroomTheme";

export function ClassPreview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [classroom, setClassroom] = useState<any>(null);
  const [joining, setJoining] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => {
    fetch(`${API_URL}/api/classrooms/public/${id}`, { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error("Classroom not found");
        return res.json();
      })
      .then(data => {
        setClassroom(data);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  }, [id, API_URL]);

  const handleJoinAndEnter = async () => {
    if (!user) {
      navigate(`/auth?redirect=/class-preview/${id}`);
      return;
    }
    if (!classroom) return;

    const hostId = typeof classroom.host_id === 'string' ? classroom.host_id : classroom.host_id?._id;
    if (hostId === user.id) {
      navigate(`/classroom/${classroom._id}`);
      return;
    }

    setJoining(true);
    try {
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${API_URL}/api/classrooms/${classroom._id}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok || data.message === 'Already joined') {
        if (data.status === 'waitlisted') {
          toast({ title: "Added to Waitlist", description: "This session is currently full. You will be notified if a spot opens." });
        } else {
          navigate(`/classroom/${classroom._id}`);
        }
      } else {
        throw new Error(data.message || 'Unable to join classroom');
      }
    } catch (err: any) {
      toast({ title: "Join failed", description: err.message, variant: "destructive" });
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </main>
      </div>
    );
  }

  if (error || !classroom) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="w-full max-w-md text-center py-12">
            <CardContent>
              <Video className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-xl font-semibold mb-2">Class Not Found</h2>
              <p className="text-muted-foreground mb-6">This class may have been removed or the link is invalid.</p>
              <Link to="/classrooms">
                <Button>Browse All Classes</Button>
              </Link>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main className="flex-1 container max-w-3xl py-12 pt-24 px-4">
        <Link to="/classrooms" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-5">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Classrooms
        </Link>
        
        <Card className="rounded-[24px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-[0_8px_30px_-10px_rgba(15,23,42,0.1)] overflow-hidden">
          <CardHeader className="pb-5 bg-gradient-to-br from-slate-50/90 via-white to-teal-50/40 dark:from-card dark:to-primary/5 border-b border-slate-100 dark:border-border">
            <div className="flex justify-between items-start gap-4 mb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="default" className="rounded-full">
                  Free Session
                </Badge>
                {classroom.subject && (
                  <Badge variant="outline" className="rounded-full">
                    {classroom.subject}
                  </Badge>
                )}
              </div>
              {classroom.series_total > 1 && (
                <Badge variant="outline" className="rounded-full">Session {classroom.series_index} of {classroom.series_total}</Badge>
              )}
            </div>
            <div className="flex items-start gap-4">
              <SubjectSquircle subject={classroom.subject} size="lg" featured={Boolean(classroom.is_featured)} />
              <div className="min-w-0">
                <CardTitle className="text-2xl sm:text-3xl leading-tight">{classroom.title}</CardTitle>
                <div className="flex items-center text-sm text-muted-foreground mt-2 gap-1.5">
                  <span className="font-medium text-foreground/85">
                    Hosted by {classroom.host_id?.full_name || `${classroom.host_id?.first_name || ''} ${classroom.host_id?.last_name || ''}`.trim() || classroom.host_id?.name || 'Instructor'}
                  </span>
                  {classroom.host_id?.is_verified_host && <CheckCircle2 className="h-4 w-4 text-blue-500" aria-label="Verified Host" />}
                </div>
              </div>
            </div>
          </CardHeader>
          
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-muted/40 border border-slate-200/70 dark:border-border px-3.5 py-2.5 rounded-2xl">
                <Calendar className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs sm:text-sm font-medium">{formatToTimezone(classroom.scheduled_at, Intl.DateTimeFormat().resolvedOptions().timeZone, 'en')}</span>
              </div>
              <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-muted/40 border border-slate-200/70 dark:border-border px-3.5 py-2.5 rounded-2xl">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs sm:text-sm font-medium">{classroom.duration_minutes} min session</span>
              </div>
              <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-muted/40 border border-slate-200/70 dark:border-border px-3.5 py-2.5 rounded-2xl">
                <Globe className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs sm:text-sm font-medium">{classroom.language || 'English'} · {classroom.participant_count}/{classroom.max_participants} joined</span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex-1">
                <SeatCapacityBar current={classroom.participant_count} max={classroom.max_participants} subject={classroom.subject} />
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <Users className="h-4 w-4 text-muted-foreground" />
                <LearnerAvatarStack count={classroom.participant_count} seedLabel={classroom.title} />
              </div>
            </div>

            {classroom.description && (
              <div>
                <h3 className="font-semibold mb-2">About this class</h3>
                <p className="text-muted-foreground whitespace-pre-line">{classroom.description}</p>
              </div>
            )}

            {(classroom.tags?.length > 0 || classroom.prerequisites) && (
              <div className="space-y-4 pt-4 border-t">
                {classroom.prerequisites && (
                  <div>
                    <h4 className="text-sm font-semibold mb-1">Prerequisites</h4>
                    <p className="text-sm text-muted-foreground">{classroom.prerequisites}</p>
                  </div>
                )}
                {classroom.tags?.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold mb-2">Topics</h4>
                    <div className="flex flex-wrap gap-2">
                      {classroom.tags.map((t: string) => <Badge key={t} variant="secondary">{t}</Badge>)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
          
          <CardFooter className="flex flex-col gap-3 pt-6 border-t bg-muted/30 rounded-b-xl">
            <h3 className="font-medium text-center">Ready to participate?</h3>
            <Button size="lg" className="w-full" onClick={handleJoinAndEnter} disabled={joining}>
              {joining ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {user ? "Join Free Session & Enter" : "Sign In to Join Free"}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              All Virtual Classrooms are free for StudentHub members.
            </p>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}
