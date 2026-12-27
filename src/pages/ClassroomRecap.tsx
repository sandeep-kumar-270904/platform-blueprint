import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, ArrowLeft, BarChart2, Star, Sparkles, Brain, Clock, Users, CheckCircle2, FileText, PlayCircle, Headphones } from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { SubjectSquircle } from "@/components/virtual-classroom/classroomTheme";

const ClassroomRecap = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [classroom, setClassroom] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [transcriptLang, setTranscriptLang] = useState('en');
  const [translating, setTranslating] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [analytics, setAnalytics] = useState<any>(null);
  const [polls, setPolls] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [whiteboardStrokeCount, setWhiteboardStrokeCount] = useState(0);
  const [aiGenerating, setAiGenerating] = useState(false);

  useEffect(() => {
    const fetchRecap = async () => {
      if (!id || !user) return;
      try {
        const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
        const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
        const res = await fetch(`${API_URL}/api/classrooms/${id}/recap`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          credentials: 'include'
        });
        
        if (res.ok) {
          const data = await res.json();
          setClassroom(data.classroom);
          setFeedbackSubmitted(data.feedbackSubmitted);
          setPolls(Array.isArray(data.polls) ? data.polls : []);
          setMessages(Array.isArray(data.recentMessages) ? data.recentMessages : Array.isArray(data.messages) ? data.messages : []);
          setWhiteboardStrokeCount(Number(data.whiteboardStrokeCount || 0));
          if (data.analytics) {
            setAnalytics(data.analytics);
          }
        }
      } catch {}
      setLoading(false);
    };

    fetchRecap();
  }, [id, user]);

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) return toast.error("Please select a rating.");
    
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${API_URL}/api/classrooms/${id}/feedback`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ rating, comment })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to submit feedback");
      }
      setFeedbackSubmitted(true);
      toast.success("Thanks for your feedback!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit feedback");
    }
  };

  const generateAI = async () => {
    if (!id) return;
    setAiGenerating(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await fetch(`${API_URL}/api/classrooms/${id}/ai-summary`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({})
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to generate summary');
      }
      const updated = await res.json();
      setClassroom(updated);
      toast.success("Session Summary Generated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to generate summary");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleTranslate = async (lang: string) => {
    setTranscriptLang(lang);
    if (lang === 'en' || !id) return;
    if (classroom?.translated_transcripts?.[lang]) return;
    setTranslating(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/classrooms/${id}/translate-transcript`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ lang })
      });
      if (!res.ok) throw new Error('Translation failed');
      const data = await res.json();
      setClassroom((prev: any) => prev ? ({
        ...prev,
        translated_transcripts: {
          ...(prev.translated_transcripts || {}),
          [lang]: data.transcript
        }
      }) : prev);
    } catch {
      toast.error("Failed to translate transcript");
    } finally {
      setTranslating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!classroom) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <Header />
        <div className="container mx-auto px-4 pt-28 text-center">
          <h1 className="text-2xl font-bold mb-2">Recap Unavailable</h1>
          <p className="text-muted-foreground mb-6">This classroom recap could not be found or requires enrollment access.</p>
          <Link to="/classrooms"><Button>Back to Classrooms</Button></Link>
        </div>
      </div>
    );
  }

  const hostId = typeof classroom?.host_id === 'string' ? classroom.host_id : classroom?.host_id?._id;
  const isHost = Boolean(hostId && user?.id && hostId === user.id);

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background pb-20">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-24 pb-8 max-w-6xl space-y-6">
        <div className="rounded-[24px] border border-slate-200/80 dark:border-border bg-white/95 dark:bg-card p-5 sm:p-6 shadow-xs">
          <Link to="/classrooms" className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-3">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Classrooms
          </Link>
          <div className="flex items-start gap-4">
            <SubjectSquircle subject={classroom.subject} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <Badge variant="secondary" className="rounded-full text-[11px]">Post-Session Recap</Badge>
                {classroom.sessionCategory === 'study_room' && (
                  <Badge variant="outline" className="rounded-full text-[11px] capitalize">
                    Study Room ({classroom.studyRoomType || 'group'})
                  </Badge>
                )}
                {classroom.subject && <Badge variant="outline" className="rounded-full text-[11px]">{classroom.subject}</Badge>}
                {classroom.communityId?.slug && (
                  <Link to={`/communities/${classroom.communityId.slug}`} className="text-xs text-primary hover:underline">
                    Community: {classroom.communityId.name} ↗
                  </Link>
                )}
                {classroom.studyGroupId?._id && (
                  <Link to={`/study-groups/${classroom.studyGroupId._id}`} className="text-xs text-primary hover:underline">
                    Study Group: {classroom.studyGroupId.name} ↗
                  </Link>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Session Recap: {classroom.title}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Session date: {new Date(classroom.scheduled_at || classroom.updatedAt || Date.now()).toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            
            {/* Host Session Summary */}
            {isHost && analytics && (
              <Card className="rounded-[20px] border-primary/30 bg-white/95 dark:bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <BarChart2 className="h-5 w-5 text-primary" /> Host Session Summary
                  </CardTitle>
                  <CardDescription>Post-session real-time analytics</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 p-3.5 rounded-2xl">
                      <p className="text-[11px] text-muted-foreground font-medium">Unique Attendees</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{analytics.uniqueAttendees || 0}</p>
                    </div>
                    <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 p-3.5 rounded-2xl">
                      <p className="text-[11px] text-muted-foreground font-medium">Peak Concurrent</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{analytics.peakConcurrent || 0}</p>
                    </div>
                    <div className="bg-sky-50/70 dark:bg-sky-500/10 border border-sky-100 dark:border-sky-500/20 p-3.5 rounded-2xl">
                      <p className="text-[11px] text-muted-foreground font-medium">Avg Session Time</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{analytics.avgSessionTime || 0}m</p>
                    </div>
                    <div className="bg-amber-50/70 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 p-3.5 rounded-2xl">
                      <p className="text-[11px] text-muted-foreground font-medium">Chat Messages</p>
                      <p className="text-2xl font-bold tabular-nums mt-0.5">{analytics.totalChatMessages || 0}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* AI Summary Section */}
            <Card className="rounded-[20px] border-slate-200/80 dark:border-border bg-white/95 dark:bg-card overflow-hidden relative shadow-xs">
              <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" /> AI Session Summary
                  <Badge variant="outline" className="ml-2 border-primary/30 text-primary bg-primary/10">AI-Generated</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {classroom.ai_summary ? (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed">{classroom.ai_summary}</p>
                    
                    {classroom.ai_action_items && (
                      <div>
                        <h4 className="font-semibold text-sm mb-2 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-500" /> Action Items</h4>
                        <ul className="list-disc pl-5 text-sm space-y-1 text-muted-foreground">
                          {classroom.ai_action_items.map((item: string, i: number) => <li key={i}>{item}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Brain className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground text-sm mb-4">No summary generated yet.</p>
                    {isHost && (
                      <Button onClick={generateAI} disabled={aiGenerating}>
                        {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
                        {aiGenerating ? "Analyzing Session..." : "Generate AI Summary"}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Collaborative Shared Notes */}
            {(classroom.sharedNotes || whiteboardStrokeCount > 0) && (
              <Card className="rounded-[20px] border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-xs">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <FileText className="h-5 w-5 text-primary" /> Collaborative Session Notes
                    </CardTitle>
                    {whiteboardStrokeCount > 0 && (
                      <CardDescription>{whiteboardStrokeCount} whiteboard annotations saved during this session.</CardDescription>
                    )}
                  </div>
                  {classroom.sharedNotes && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const blob = new Blob([classroom.sharedNotes], { type: 'text/markdown;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `session-notes-${id}.md`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Download .md
                    </Button>
                  )}
                </CardHeader>
                {classroom.sharedNotes && (
                  <CardContent>
                    <pre className="bg-muted/40 p-4 rounded-xl text-sm whitespace-pre-wrap font-mono leading-relaxed max-h-72 overflow-y-auto">
                      {classroom.sharedNotes}
                    </pre>
                  </CardContent>
                )}
              </Card>
            )}

            {/* Polls & Chat Archive */}
            {(polls.length > 0 || messages.length > 0) && (
              <Card className="rounded-[20px] border-slate-200/80 dark:border-border bg-white/95 dark:bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-lg">Polls &amp; Discussion Archive</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {polls.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs uppercase font-semibold text-muted-foreground">Session Polls ({polls.length})</h4>
                      {polls.map((poll: any) => (
                        <div key={poll._id} className="p-3 rounded-xl border bg-muted/20 space-y-1.5">
                          <p className="text-sm font-medium">{poll.question}</p>
                          <div className="flex flex-wrap gap-2">
                            {(poll.options || []).map((opt: any) => (
                              <Badge key={opt._id || opt.text} variant="outline" className="text-xs">
                                {opt.text}: {Array.isArray(opt.votes) ? opt.votes.length : (opt.vote_count || 0)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {messages.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs uppercase font-semibold text-muted-foreground">Recent Chat ({messages.length})</h4>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {messages.map((m: any) => (
                          <div key={m._id || m.id} className="text-xs p-2 rounded-lg bg-muted/30 flex justify-between gap-2">
                            <span>
                              <strong className="text-foreground">{m.sender_name || m.sender || 'Student'}:</strong>{' '}
                              <span className="text-muted-foreground">{m.content || m.text}</span>
                            </span>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Auto-Transcript Section */}
            {classroom.transcript_text && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileText className="h-5 w-5" /> Session Transcript
                  </CardTitle>
                  <select 
                    value={transcriptLang} 
                    onChange={e => handleTranslate(e.target.value)}
                    className="text-sm border rounded p-1 bg-background text-foreground"
                    disabled={translating}
                  >
                    <option value="en">English (Original)</option>
                    <option value="hi">Hindi (हिंदी)</option>
                    <option value="ta">Tamil (தமிழ்)</option>
                    <option value="te">Telugu (తెలుగు)</option>
                  </select>
                </CardHeader>
                <CardContent>
                  {translating ? (
                    <div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
                  ) : (
                    <div className="bg-muted/30 p-4 rounded-md text-sm whitespace-pre-wrap max-h-64 overflow-y-auto font-mono">
                      {transcriptLang === 'en' ? classroom.transcript_text : (classroom.translated_transcripts?.[transcriptLang] || "Translation unavailable")}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

          </div>

          <div className="space-y-6">

            {/* Recordings and Materials */}
            {(classroom.recording_url || (classroom.materials && classroom.materials.length > 0)) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Class Resources</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {classroom.recording_url && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button variant="outline" className="flex-1" onClick={() => { if (/^https?:\/\//i.test(classroom.recording_url)) window.open(classroom.recording_url, '_blank', 'noopener,noreferrer'); }}>
                        <PlayCircle className="h-4 w-4 mr-2" /> Watch High Quality
                      </Button>
                      <Button variant="secondary" className="flex-1" onClick={() => { if (/^https?:\/\//i.test(classroom.recording_url)) window.open(classroom.recording_url + "?audio=true", '_blank', 'noopener,noreferrer'); }}>
                        <Headphones className="h-4 w-4 mr-2" /> Audio Only (Low Bandwidth)
                      </Button>
                    </div>
                  )}
                  {classroom.materials && classroom.materials.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-sm mb-2 mt-4">Materials</h4>
                      <div className="space-y-2">
                        {classroom.materials.map((m: any, i: number) => (
                          <div key={i} className="flex justify-between items-center p-2 bg-muted/50 rounded text-sm">
                            <span>{m.title}</span>
                            <div className="space-x-2">
                              <Button variant="ghost" size="sm" onClick={() => { if (/^https?:\/\//i.test(m.url)) window.open(m.url, '_blank', 'noopener,noreferrer'); }}>View</Button>
                              <Button variant="ghost" size="sm" className="text-xs" onClick={() => { if (/^https?:\/\//i.test(m.url)) window.open(m.url + "?compress=true", '_blank', 'noopener,noreferrer'); }}>Low Res</Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            {/* Host Analytics */}
            {isHost && analytics && (
              <Card className="bg-primary/5 border-primary/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <BarChart2 className="h-5 w-5" /> Host Analytics
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-muted-foreground">Show-up Rate</span>
                      <span className="font-medium">{analytics.totalRSVP > 0 ? Math.round((analytics.actualAttendance / analytics.totalRSVP) * 100) : 0}%</span>
                    </div>
                    <Progress value={analytics.totalRSVP > 0 ? (analytics.actualAttendance / analytics.totalRSVP) * 100 : 0} className="h-2" />
                    <p className="text-[10px] text-muted-foreground mt-1">{analytics.actualAttendance} attended / {analytics.totalRSVP} RSVP'd</p>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-primary/10">
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground font-semibold">Avg Watch Time</p>
                      <p className="text-xl font-bold flex items-center gap-1"><Clock className="h-4 w-4 text-primary" /> {analytics.avgDuration}m</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-muted-foreground font-semibold">Peak Attendees</p>
                      <p className="text-xl font-bold flex items-center gap-1"><Users className="h-4 w-4 text-primary" /> {analytics.actualAttendance}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Feedback */}
            {!isHost && !feedbackSubmitted && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Rate this session</CardTitle>
                  <CardDescription>Help the host improve future sessions.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={submitFeedback} className="space-y-4">
                    <div className="flex justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button type="button" key={star} onClick={() => setRating(star)} className="focus:outline-none transition-transform hover:scale-110">
                          <Star className={`h-8 w-8 ${rating >= star ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/30'}`} />
                        </button>
                      ))}
                    </div>
                    <Textarea 
                      placeholder="Optional feedback..." 
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      className="resize-none"
                    />
                    <Button type="submit" className="w-full">Submit Feedback</Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {!isHost && feedbackSubmitted && (
              <Card className="bg-green-500/10 border-green-500/20">
                <CardContent className="pt-6 text-center">
                  <Star className="h-12 w-12 text-yellow-400 fill-yellow-400 mx-auto mb-3" />
                  <h3 className="font-semibold">Feedback Received</h3>
                  <p className="text-sm text-muted-foreground">Thank you for rating this session!</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClassroomRecap;
