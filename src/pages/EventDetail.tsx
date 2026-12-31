import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { safeOpenExternal, safeHref } from "@/lib/safeUrl";
import { resolveMediaUrl } from "@/lib/api";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Calendar, MapPin, Users, Trophy, Clock, ArrowLeft, Loader2, CheckCircle2, Star, MessageSquare, ExternalLink, Globe, User, QrCode, Megaphone, Video, UserPlus, Copy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ReportContentButton } from "@/components/moderation/ReportContentButton";
import { toast } from "@/hooks/use-toast";
import { EventRow, fetchEventTicketQr, inviteUserToEvent } from "@/hooks/useEvents";
import { exportCalendarIcs } from "@/hooks/useCalendarAndReminders";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { io } from "socket.io-client";
import QRCode from "react-qr-code";
import { Html5QrcodeScanner } from "html5-qrcode";
import { formatDistanceToNowStrict, isPast as isDatePast, isFuture } from "date-fns";

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const isValidDate = (d: any) => {
  if (!d) return false;
  const date = new Date(d);
  return date.getTime() > 0 && date.getFullYear() > 1971;
};

const formatEventType = (type: string) => {
  if (!type) return "";
  if (type === 'community_content') return 'Community';
  return type.replace(/_/g, ' ');
};

const EventDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [event, setEvent] = useState<EventRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [myStatus, setMyStatus] = useState<string | null>(null);
  const [myRegDetails, setMyRegDetails] = useState<any>(null);
  const [attendees, setAttendees] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  
  const [feedbackForm, setFeedbackForm] = useState({ rating: 5, reviewText: "", wouldRecommend: true });
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Discussions states
  const [discussions, setDiscussions] = useState<any[]>([]);
  const [discussionText, setDiscussionText] = useState("");
  const [submittingDiscussion, setSubmittingDiscussion] = useState(false);

  // Team Formation states

  // QR Check-in & Ticket states
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [ticketQr, setTicketQr] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [regQuestionsOpen, setRegQuestionsOpen] = useState(false);
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, string>>({});

  const [countdown, setCountdown] = useState<string>("");

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
        const res = await fetch(`${API_URL}/api/events/${id}`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          credentials: 'include'
        });
        if (!res.ok) throw new Error("Event not found");
        const data = await res.json();
        setEvent({ ...data, id: data._id });
        if (data.myRegistration) {
          setMyStatus(data.myRegistration.status);
          setMyRegDetails(data.myRegistration);
        } else if (token && user) {
          fetch(`${API_URL}/api/events/${id}/registrations/me`, {
            headers: { 'Authorization': `Bearer ${token}` },
            credentials: 'include'
          })
          .then(r => r.ok ? r.json() : null)
          .then(reg => {
            if (reg) {
              setMyStatus(reg.status);
              setMyRegDetails(reg);
            }
          })
          .catch(console.error);
        }
        
        if (data.status === 'completed' || data.lifecycleStatus === 'completed') {
          fetch(`${API_URL}/api/events/${id}/feedback`)
            .then(r => r.json())
            .then(fData => setFeedbacks(fData.feedbacks || []))
            .catch(console.error);
        }

        fetch(`${API_URL}/api/events/${id}/discussions`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        })
          .then(r => r.ok ? r.json() : [])
          .then(setDiscussions)
          .catch(console.error);
      } catch (err) {
        toast({ title: "Error", description: "Failed to load event details", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  }, [id, user]);

  useEffect(() => {
    if (!event) return;
    const interval = setInterval(() => {
      const now = new Date();
      const start = new Date(event.startDate);
      const end = new Date(event.endDate);
      
      if (event.isExternalContent) {
        setCountdown("Community Content");
      } else if (event.lifecycleStatus === 'cancelled') {
        setCountdown("Event Cancelled");
      } else if (event.lifecycleStatus === 'completed' || now >= end) {
        setCountdown("Event Completed");
      } else if (now >= start && now < end || event.lifecycleStatus === 'live') {
        setCountdown("LIVE NOW");
      } else {
        setCountdown(`Starts in ${formatDistanceToNowStrict(start)}`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [event]);

  useEffect(() => {
    const socket = io(API_URL);
    socket.on('event_updated', (data: any) => {
      if (!data || data.eventId === id) {
        fetch(`${API_URL}/api/events/${id}`)
          .then(r => r.json())
          .then(d => setEvent(prev => ({ ...prev, ...d, id: d._id })))
          .catch(console.error);
      }
    });
    return () => { socket.disconnect(); };
  }, [id]);

  const loadAttendees = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/attendees`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAttendees(data);
      }
    } catch (err) {
      console.error(err);
    }
  };



  useEffect(() => {
    if (event && user) {
      if (event.hostedBy?._id === user.id || event.hostedBy === user.id) {
        loadAttendees();
      }
      if (['registered', 'approved', 'attended'].includes(myStatus || '') && event.attendanceEnabled !== false) {
        fetchEventTicketQr(event._id || event.id)
          .then((t) => setTicketQr(t.qrToken || null))
          .catch(() => {});
      } else {
        setTicketQr(null);
      }
    }
  }, [event, user, myStatus]);

  const handleShareInvite = async () => {
    if (!event) return;
    try {
      const res = await inviteUserToEvent(event._id || event.id, {});
      const fullUrl = `${window.location.origin}${res.inviteUrl}`;
      setShareUrl(fullUrl);
      navigator.clipboard?.writeText(fullUrl).catch(() => {});
      toast({ title: "Invite Link Ready", description: "Shareable event invitation copied to clipboard." });
    } catch (err: any) {
      toast({ title: "Unable to create invite", description: err.message, variant: "destructive" });
    }
  };

  const submitRegistration = async (answersPayload: Array<{ question: string; answer: string }> = []) => {
    const isFull = event?.capacity && (event?.registrationCount || 0) >= event?.capacity;
    const optimisticStatus = isFull ? 'waitlisted' : 'registered';
    const prevStatus = myStatus;
    setMyStatus(optimisticStatus);
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/register`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: answersPayload })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.message === 'Already registered') {
          setMyStatus('registered');
          toast({ title: "You are already registered!" });
          return;
        }
        throw new Error(data.message || 'Registration failed');
      }
      setMyStatus(data.status); 
      setMyRegDetails({});
      setRegQuestionsOpen(false);
      toast({ title: data.status === 'pending' ? "Registration Submitted for Approval" : data.status === 'waitlisted' ? "Added to Waitlist!" : "Successfully Registered!" });
    } catch (err: any) {
      setMyStatus(prevStatus); // revert
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleRegister = async () => {
    if (!user) {
      navigate("/auth");
      return;
    }
    if (Array.isArray(event?.registrationQuestions) && event.registrationQuestions.length > 0 && !regQuestionsOpen) {
      setRegQuestionsOpen(true);
      return;
    }
    await submitRegistration([]);
  };


  const handleCheckIn = async (payload: string) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const body = payload.startsWith('sh_evt.') ? { qrToken: payload } : { registrationId: payload };
      const res = await fetch(`${API_URL}/api/events/${id}/checkin`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to check in");
      toast({ title: "Attendee Checked In!" });
      loadAttendees();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    if (scanModalOpen) {
      const scanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 }, false);
      scanner.render((decodedText) => {
        handleCheckIn(decodedText);
        scanner.clear();
        setScanModalOpen(false);
      }, (err) => {
      });
      return () => { scanner.clear(); };
    }
  }, [scanModalOpen]);

  const handleCancel = async () => {
    if (!window.confirm("Are you sure you want to cancel your registration?")) return;
    
    const prevStatus = myStatus;
    setMyStatus(null);
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/register`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Failed to cancel");
      toast({ title: "Registration cancelled" });
    } catch (err: any) {
      setMyStatus(prevStatus); // revert
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleSubmitFeedback = async () => {
    if (!user) return;
    setSubmittingFeedback(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/feedback`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(feedbackForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to submit feedback");
      
      toast({ title: "Feedback Submitted", description: "Thank you for your feedback!" });
      setFeedbackOpen(false);
      
      fetch(`${API_URL}/api/events/${id}/feedback`)
        .then(r => r.json())
        .then(fData => setFeedbacks(fData.feedbacks || []));
        
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handlePostDiscussion = async () => {
    if (!discussionText.trim()) return;
    setSubmittingDiscussion(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/discussions`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: discussionText })
      });
      if (!res.ok) throw new Error('Failed to post message');
      const data = await res.json();
      setDiscussions(prev => [data, ...prev]);
      setDiscussionText("");
      toast({ title: "Message posted" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSubmittingDiscussion(false);
    }
  };

  const handleDeleteDiscussion = async (discussionId: string) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/events/${id}/discussions/${discussionId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to delete message');
      setDiscussions(prev => prev.filter(d => d._id !== discussionId));
      toast({ title: "Message deleted" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  if (loading) {
    return <div className="min-h-screen flex justify-center items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!event) {
    return <div className="min-h-screen pt-24 text-center">Event not found</div>;
  }

  const isHost = user && (event.hostedBy?._id === user.id || event.hostedBy === user.id);
  const isFull = event.capacity && (event.registrationCount || 0) >= event.capacity;
  const isPast = event.lifecycleStatus === 'completed' || new Date(event.endDate) <= new Date();
  const deadlinePassed = event.registrationDeadline && new Date(event.registrationDeadline) < new Date();
  const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-US", { weekday: 'long', month: "long", day: "numeric", year: "numeric" });
  
  const isExternal = event.source && event.source.provider !== 'INTERNAL';
  const isExternalContent = event.isExternalContent || event.eventType === 'community_content';

  const renderPrimaryAction = (isMobile = false) => {
    if (isExternal) {
      return (
        <>
          {!isMobile && isExternalContent && (
            <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-xl border border-blue-100 dark:border-blue-800 mb-4 text-center">
              <p className="text-sm text-blue-800 dark:text-blue-300 font-medium">
                This is community content discovered from {event.source?.provider}.
              </p>
            </div>
          )}
          {!isMobile && !isExternalContent && (
            <p className="text-sm text-muted-foreground text-center mb-4">
              Registration for this event is handled by the external organizer on {event.source?.provider}.
            </p>
          )}
          <Button 
            size="lg"
            className="w-full font-bold text-md" 
            onClick={() => {
              const url = event.source?.externalUrl || event.externalRegistrationLink;
              if (!safeOpenExternal(url, { allowRelative: false })) {
                toast({ title: "Registration link unavailable", variant: "destructive" });
              }
            }}
          >
            <ExternalLink className="mr-2 h-5 w-5" /> View on {event.source?.provider || "External Site"}
          </Button>
        </>
      );
    }
    if (event.lifecycleStatus === 'cancelled') {
      return (
        <div className="space-y-3 w-full">
          <Button size="lg" variant="destructive" className="w-full font-bold text-md cursor-not-allowed">
            Event Cancelled
          </Button>
          {!isMobile && myStatus && (
             <div className="text-sm text-muted-foreground text-center">
               Your registration ({myStatus}) has been voided.
             </div>
          )}
        </div>
      );
    }
    if (isPast) {
      return (
        <div className="space-y-3 w-full">
          <Button size="lg" variant="secondary" className="w-full font-bold text-md cursor-not-allowed">
            Event has ended
          </Button>
          {!isMobile && myStatus && (
            <div className="text-sm text-success text-center font-medium flex items-center justify-center gap-1">
              <CheckCircle2 className="h-4 w-4" /> You {myStatus === 'waitlisted' ? 'were on the waitlist' : 'attended this event'}
            </div>
          )}
          {myStatus === 'registered' && !isMobile && (
            <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full shadow-sm">
                  <Star className="mr-2 h-4 w-4" /> Rate & Review
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Rate {event.title}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Rating (1-5)</Label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map(star => (
                        <Star 
                          key={star} 
                          className={`h-8 w-8 cursor-pointer transition-colors ${feedbackForm.rating >= star ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground'}`}
                          onClick={() => setFeedbackForm({...feedbackForm, rating: star})}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Review</Label>
                    <Textarea 
                      placeholder="What did you think of the event?" 
                      value={feedbackForm.reviewText} 
                      onChange={e => setFeedbackForm({...feedbackForm, reviewText: e.target.value})}
                      className="min-h-[100px]"
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      id="recommend" 
                      checked={feedbackForm.wouldRecommend} 
                      onCheckedChange={c => setFeedbackForm({...feedbackForm, wouldRecommend: !!c})}
                    />
                    <Label htmlFor="recommend">I would recommend this event</Label>
                  </div>
                  <Button className="w-full" onClick={handleSubmitFeedback} disabled={submittingFeedback}>
                    {submittingFeedback ? "Submitting..." : "Submit Feedback"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      );
    }
    if (myStatus) {
      return (
        <div className="space-y-3 w-full">
          <Button size="lg" variant="success" className="w-full font-bold text-md bg-success/10 text-success hover:bg-success/20 cursor-default border border-success/20">
            <CheckCircle2 className="mr-2 h-5 w-5" /> {myStatus === 'waitlisted' ? 'On Waitlist' : myStatus === 'pending' ? 'Pending Host Approval' : myStatus === 'attended' ? 'Checked In / Attended' : 'Registered'}
          </Button>
          {!isMobile && myStatus !== 'attended' && myStatus !== 'rejected' && (
            <Button variant="ghost" className="w-full text-muted-foreground hover:text-destructive" onClick={handleCancel}>Cancel Registration</Button>
          )}
        </div>
      );
    }
    if (deadlinePassed) {
      return (
        <Button size="lg" variant="secondary" className="w-full font-bold text-md cursor-not-allowed">
          Registration Closed
        </Button>
      );
    }
    return (
      <Button size="lg" className="w-full font-bold text-md" variant={isFull ? "secondary" : "default"} onClick={(e) => {
        e.preventDefault();
        handleRegister();
      }}>
        {isFull ? "Join Waitlist" : "Register Now"}
      </Button>
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-24 pb-32 md:pb-12">
        <Button variant="ghost" onClick={() => navigate("/events")} className="mb-6 -ml-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Events
        </Button>

        {/* EVENT HERO */}
        <div className="relative w-full h-[240px] md:h-[320px] rounded-3xl overflow-hidden mb-12 shadow-sm bg-muted flex items-end">
          {event.bannerImage ? (
            <>
              <img src={event.bannerImage} alt={event.title} className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-90" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-tr from-muted-foreground/20 to-muted flex items-center justify-center">
              <Globe className="w-24 h-24 text-muted-foreground/30" />
            </div>
          )}
          
          <div className="relative z-10 w-full p-6 md:p-10 text-white">
            <div className="flex flex-wrap gap-2 mb-3">
              <Badge variant="outline" className="bg-white/10 backdrop-blur-md border-white/20 text-white uppercase px-2 py-0.5 text-[10px] font-semibold tracking-wider">
                {formatEventType(event.eventType)}
              </Badge>
              <Badge variant="outline" className="bg-white/10 backdrop-blur-md border-white/20 text-white px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase">
                {event.isVirtual ? "Virtual" : "In-Person"}
              </Badge>
              {isExternal && (
                <Badge className="bg-black/50 text-white hover:bg-black/50 border-white/20 px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase">
                  <ExternalLink className="w-3 h-3 mr-1" /> External
                </Badge>
              )}
              {event.lifecycleStatus === 'live' && (
                <Badge variant="destructive" className="animate-pulse px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase">
                  LIVE NOW
                </Badge>
              )}
              {event.lifecycleStatus === 'cancelled' && (
                <Badge variant="destructive" className="px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase">
                  CANCELLED
                </Badge>
              )}
            </div>
            
            <h1 className="text-3xl md:text-5xl font-extrabold mb-3 leading-tight">{event.title}</h1>
            
            <div className="flex items-center gap-2 text-white/80 font-medium text-sm">
              <User className="w-4 h-4" />
              <span>Hosted by <span className="text-white font-semibold">{event.hostName || "Unknown Host"}</span></span>
              {isExternal && <span className="text-white/60 ml-2">• Source: {event.source?.provider}</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 relative">
          
          {/* LEFT COLUMN - MAIN CONTENT */}
          <div className="lg:col-span-2 space-y-12">
            
            {/* ABOUT */}
            <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm space-y-4">
              {event.lifecycleStatus === 'cancelled' && event.cancelledReason && (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-sm text-destructive">
                  <strong>Event Cancelled:</strong> {event.cancelledReason}
                </div>
              )}
              <h2 className="text-2xl font-bold">About this event</h2>
              <p className="text-muted-foreground text-[17px] whitespace-pre-wrap leading-relaxed">
                {event.description || "No description provided for this event."}
              </p>
            </section>

            {/* ANNOUNCEMENTS */}
            {Array.isArray(event.announcements) && event.announcements.length > 0 && (
              <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm space-y-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Megaphone className="h-5 w-5 text-primary" /> Organizer Announcements
                </h2>
                <div className="space-y-3">
                  {[...event.announcements].reverse().map((ann: any, i: number) => (
                    <div key={ann._id || i} className="p-4 rounded-xl border bg-muted/20 space-y-1">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">{ann.authorName || "Organizer"}</span>
                        <span>{ann.createdAt ? new Date(ann.createdAt).toLocaleString() : ""}</span>
                      </div>
                      <p className="text-sm">{ann.message}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* AGENDA & SPEAKERS */}
            {((Array.isArray(event.agenda) && event.agenda.length > 0) || (Array.isArray(event.speakers) && event.speakers.length > 0)) && (
              <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm space-y-6">
                {Array.isArray(event.agenda) && event.agenda.length > 0 && (
                  <div>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                      <Clock className="h-5 w-5 text-primary" /> Schedule &amp; Agenda
                    </h2>
                    <div className="space-y-3">
                      {event.agenda.map((item: any, idx: number) => (
                        <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 p-3.5 rounded-xl border bg-muted/15">
                          <Badge variant="outline" className="w-fit font-mono text-xs">{item.time || "TBA"}</Badge>
                          <div className="flex-1">
                            <p className="font-semibold text-sm">{item.title}</p>
                            {item.description && <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>}
                          </div>
                          {item.speakerName && (
                            <span className="text-xs text-muted-foreground font-medium">{item.speakerName}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {Array.isArray(event.speakers) && event.speakers.length > 0 && (
                  <div>
                    <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                      <Users className="h-5 w-5 text-primary" /> Speakers
                    </h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {event.speakers.map((sp: any, idx: number) => (
                        <div key={idx} className="p-4 rounded-xl border bg-muted/15 space-y-1">
                          <p className="font-semibold text-sm">{sp.name}</p>
                          {sp.role && <p className="text-xs text-primary font-medium">{sp.role}</p>}
                          {sp.bio && <p className="text-xs text-muted-foreground">{sp.bio}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* PARTICIPATION & PRIZES */}
            {((event.prizes && event.prizes.length > 0) || event.capacity) && (
              <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm space-y-6">
                {event.prizes && event.prizes.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Trophy className="h-5 w-5 text-amber-500" /> Prizes & Awards</h3>
                    <ul className="list-disc pl-5 space-y-2 text-muted-foreground">
                      {event.prizes.map((p, i) => <li key={i}>{p}</li>)}
                    </ul>
                  </div>
                )}
                
                {event.capacity && (
                  <div>
                    <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Participation Limits</h3>
                    <p className="text-muted-foreground">This event is strictly limited to {event.capacity} total attendees.</p>
                  </div>
                )}
              </section>
            )}

            {/* ORGANIZER / HOST */}
            <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm">
              <h2 className="text-2xl font-bold mb-4">Organizer</h2>
              <div className="flex items-center gap-4 p-4 rounded-xl border bg-muted/20">
                <div className="h-12 w-12 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold text-lg">
                  {(event.hostName || "H")[0]}
                </div>
                <div>
                  <div className="font-bold text-lg">{event.hostName || "Unknown Host"}</div>
                  {event.source && event.source.provider !== 'INTERNAL' && (
                    <div className="text-sm text-muted-foreground">Sourced from {event.source.provider}</div>
                  )}
                </div>
              </div>
            </section>

            {isHost && (
              <section className="border-t pt-8">
                <div className="flex justify-between items-center bg-primary/5 border border-primary/20 p-6 rounded-2xl">
                  <div>
                    <h2 className="text-xl font-bold mb-1">Host Dashboard</h2>
                    <p className="text-muted-foreground text-sm">Manage your attendees, edit details, and export data.</p>
                  </div>
                  <Button onClick={() => navigate(`/events/${event.id}/manage`)}>Manage Event</Button>
                </div>
              </section>
            )}

            {/* ATTENDEE FEEDBACK / REVIEWS */}
            {feedbacks.length > 0 && (
              <section className="bg-card p-6 md:p-8 rounded-2xl border shadow-sm space-y-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Star className="h-5 w-5 text-amber-500" /> Attendee Reviews ({feedbacks.length})
                </h2>
                <div className="space-y-3">
                  {feedbacks.map((fb: any, idx: number) => (
                    <div key={fb._id || idx} className="p-4 rounded-xl border bg-muted/15 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">{fb.userId?.full_name || fb.userId?.username || "Attendee"}</span>
                        <span className="text-amber-500 font-bold">{fb.rating}/5 ★</span>
                      </div>
                      {fb.reviewText && <p className="text-sm text-muted-foreground">{fb.reviewText}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* EVENT DISCUSSION */}
            <section className="border-t pt-8">
              <h2 className="text-2xl font-bold mb-6 flex items-center gap-2"><MessageSquare className="h-5 w-5" /> Discussion</h2>
              {user ? (
                <div className="mb-8 bg-muted/30 p-6 rounded-2xl border">
                  <Textarea 
                    placeholder="Ask a question or share a thought about this event..." 
                    value={discussionText}
                    onChange={e => setDiscussionText(e.target.value)}
                    className="mb-4 bg-background resize-none"
                    rows={3}
                  />
                  <div className="flex justify-end">
                    <Button onClick={handlePostDiscussion} disabled={submittingDiscussion || !discussionText.trim()}>
                      {submittingDiscussion ? "Posting..." : "Post Message"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mb-8 p-6 bg-muted/30 border rounded-2xl text-center">
                  <p className="text-muted-foreground mb-4">Log in to participate in the discussion.</p>
                  <Button variant="outline" onClick={() => navigate("/auth")}>Login to Post</Button>
                </div>
              )}
              
              <div className="space-y-4">
                {discussions.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground bg-muted/10 rounded-2xl border border-dashed">
                    No discussions yet. Be the first to post!
                  </div>
                ) : (
                  discussions.map(d => (
                    <div key={d._id} className="p-5 rounded-2xl border bg-card flex gap-4 shadow-sm transition-all hover:shadow-md">
                      <img src={d.userId.avatar_url || "https://ui-avatars.com/api/?name="+encodeURIComponent(d.userId.full_name || d.userId.username)} alt="" className="w-10 h-10 rounded-full" />
                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-semibold text-sm">{d.userId.full_name || d.userId.username}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">{new Date(d.createdAt).toLocaleString()}</div>
                          </div>
                          {(user?.id === d.userId._id || isHost) && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={() => handleDeleteDiscussion(d._id)}>
                              &times;
                            </Button>
                          )}
                        </div>
                        <p className="mt-3 text-sm leading-relaxed">{d.content}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN - STICKY LOGISTICS CARD */}
          <div className="space-y-6">
            <Card className="sticky top-24 shadow-lg border-muted/60 rounded-2xl overflow-hidden">
              <div className="bg-primary/5 px-6 py-4 border-b">
                <div className="text-sm font-semibold text-primary uppercase tracking-wider mb-1">
                  {countdown}
                </div>
                <h3 className="font-bold text-xl">Logistics</h3>
              </div>
              <CardContent className="p-6 space-y-6">
                
                {!isExternalContent && (
                  <div className="flex gap-4">
                    <div className="mt-1 bg-muted p-2 rounded-lg shrink-0 h-min text-foreground">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-semibold text-foreground">{isValidDate(event.startDate) ? fmtDate(event.startDate) : 'Date TBA'}</div>
                      <div className="text-sm text-muted-foreground mt-1">{(event.startTime || event.endTime) ? `${event.startTime || ''} - ${event.endTime || ''}` : ""} {event.timezone ? `(${event.timezone})` : ""}</div>
                    </div>
                  </div>
                )}
                
                <div className="flex gap-4">
                  <div className="mt-1 bg-muted p-2 rounded-lg shrink-0 h-min text-foreground">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">
                      {event.eventMode === 'hybrid'
                        ? `${event.venue || "Campus"} + Live Online`
                        : event.isVirtual || event.eventMode === 'online'
                        ? "Virtual Event"
                        : event.venue || "Location TBA"}
                    </div>
                    {event.venueInstructions && (
                      <div className="text-xs text-muted-foreground mt-1">{event.venueInstructions}</div>
                    )}
                    {event.meetingUrl && safeHref(event.meetingUrl, { allowRelative: false }) !== '#' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 h-8 text-xs"
                        onClick={() => safeOpenExternal(event.meetingUrl, { allowRelative: false })}
                      >
                        <Video className="w-3.5 h-3.5 mr-1.5" /> Join Live Stream
                      </Button>
                    )}
                    {event.classroomId && (
                      <Button size="sm" variant="outline" asChild className="mt-2 h-8 text-xs">
                        <Link to={`/classroom/${event.classroomId}`}>
                          <Video className="w-3.5 h-3.5 mr-1.5" /> Open StudentHub Classroom
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>

                {event.registrationRequired && !isExternal && (
                  <div className="pt-6 border-t">
                    <div className="flex justify-between text-sm mb-3">
                      <span className="text-muted-foreground">Registration</span>
                      <span className="font-semibold">{event.registrationCount || 0} / {event.capacity || '∞'} spots filled</span>
                    </div>
                    {event.capacity && (
                      <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                        <div 
                          className="bg-primary h-full transition-all duration-500 ease-out" 
                          style={{ width: `${Math.min(((event.registrationCount || 0) / event.capacity) * 100, 100)}%` }} 
                        />
                      </div>
                    )}
                    {event.registrationDeadline && (
                      <div className="text-xs text-muted-foreground mt-3 text-right">
                        Closes {new Date(event.registrationDeadline).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-6 border-t space-y-3 hidden md:block">
                  {renderPrimaryAction(false)}
                </div>

                {/* Add to Calendar & Invite Peer Utilities */}
                <div className="pt-4 border-t grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    onClick={() => exportCalendarIcs()}
                  >
                    <Calendar className="w-3.5 h-3.5 mr-1.5" /> Export .ics
                  </Button>
                  {user ? (
                    <Button variant="outline" size="sm" className="text-xs" onClick={handleShareInvite}>
                      <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Invite Peer
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" className="text-xs" asChild>
                      <Link to="/calendar">Campus Calendar</Link>
                    </Button>
                  )}
                </div>

                {user && !isHost && (
                  <ReportContentButton
                    targetType="event"
                    targetId={event.id}
                    targetTitle={event.title}
                    defaultCategory="policy_violation"
                    label="Report Event Concern"
                    className="w-full text-xs"
                  />
                )}

                {shareUrl && (
                  <div className="p-2.5 rounded-lg bg-muted/50 border text-[11px] flex items-center justify-between gap-2">
                    <span className="truncate font-mono">{shareUrl}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 shrink-0"
                      onClick={() => {
                        navigator.clipboard?.writeText(shareUrl);
                        toast({ title: "Copied!" });
                      }}
                    >
                      <Copy className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* SIGNED CRYPTOGRAPHIC QR CHECK-IN PASS */}
            {ticketQr && ['registered', 'approved', 'attended'].includes(myStatus || '') && (
              <Card className="border-primary/20 bg-primary/5 shadow-sm rounded-2xl">
                <CardHeader className="pb-2">
                  <h3 className="font-bold text-base flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-primary" /> Verified Check-In Pass
                  </h3>
                </CardHeader>
                <CardContent className="flex flex-col items-center space-y-3">
                  <div className="bg-white p-3 rounded-xl border shadow-xs">
                    <QRCode value={ticketQr} size={140} />
                  </div>
                  <p className="text-[11px] text-center text-muted-foreground">
                    {myStatus === 'attended'
                      ? "Your attendance has been verified!"
                      : "Present this signed QR pass to the organizer at entry."}
                  </p>
                </CardContent>
              </Card>
            )}

            {myStatus === 'registered' && (event.eventType === 'hackathon' || event.eventType === 'competition') && (
              <Card className="border-primary/20 bg-primary/5 shadow-sm rounded-2xl">
                <CardHeader className="pb-2">
                  <h3 className="font-bold text-lg flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Team Status</h3>
                </CardHeader>
                <CardContent className="space-y-4">
                  {myRegDetails?.teamId ? (
                     <div className="flex flex-col gap-3">
                       <p className="text-sm text-muted-foreground">You are part of a team for this event.</p>
                       <Button onClick={() => navigate(`/team-hunt/${myRegDetails.teamId}`)}>Manage Team</Button>
                     </div>
                  ) : (
                     <div className="flex flex-col gap-3">
                       <p className="text-sm text-muted-foreground">Join or Create a Team for this Event to participate fully.</p>
                       <Button onClick={() => navigate(`/team-hunt?eventId=${id}`)}>Go to Team Hunt</Button>
                     </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Registration Questions Dialog */}
      <Dialog open={regQuestionsOpen} onOpenChange={setRegQuestionsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Complete Registration</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {(event.registrationQuestions || []).map((q: any, idx: number) => {
              const label = typeof q === 'string' ? q : q.question;
              return (
                <div key={idx} className="space-y-1.5">
                  <Label>{label}</Label>
                  <Input
                    value={questionAnswers[label] || ""}
                    onChange={(e) => setQuestionAnswers((prev) => ({ ...prev, [label]: e.target.value }))}
                    placeholder="Your response..."
                  />
                </div>
              );
            })}
            <Button
              className="w-full"
              onClick={() =>
                submitRegistration(
                  (event.registrationQuestions || []).map((q: any) => {
                    const label = typeof q === 'string' ? q : q.question;
                    return { question: label, answer: questionAnswers[label] || "" };
                  })
                )
              }
            >
              Submit Registration
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* MOBILE STICKY ACTION BAR */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 p-4 bg-background/80 backdrop-blur-xl border-t shadow-[0_-8px_30px_rgb(0,0,0,0.08)] z-50 animate-in slide-in-from-bottom-full duration-300">
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <div className="font-bold text-lg leading-tight">{isValidDate(event.startDate) ? fmtDate(event.startDate) : 'Date TBA'}</div>
            <div className="text-xs text-primary font-semibold uppercase tracking-wider">{countdown}</div>
          </div>
          {myStatus && (
             <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground hover:text-destructive px-2" onClick={handleCancel}>
               Cancel
             </Button>
          )}
        </div>
        {renderPrimaryAction(true)}
      </div>
    </div>
  );
};

export default EventDetail;
