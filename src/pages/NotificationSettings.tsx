import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { SettingsLayout } from "./SettingsLayout";

export default function NotificationSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState({
    job_board: {
      application_submitted: true,
      application_status_changed: true,
      new_applicant: true,
      job_deleted_by_admin: true,
      job_auto_hidden: true,
      recruiter_verified: true,
      recruiter_rejected: true,
      recruiter_banned: true,
      application_deadline_approaching: true,
    },
    liveSessionReminders: { inApp: true, email: true, push: false },
    liveSessionResults: { inApp: true, email: true, push: false },
    quizModeration: { inApp: true, email: true, push: false },
    leaderboardActivity: { inApp: true, email: true, push: false },
    gamification: { inApp: true, email: true, push: false },
    mentorUpdates: { inApp: true, email: true, push: false },
    subscriptions: { inApp: true, email: true, push: false },
    communityForums: { inApp: true, email: true, push: false },
    cohorts: { inApp: true, email: true, push: false },
    learningPaths: { inApp: true, email: true, push: false },
    scholarships: {
      deadline_reminders: true,
      weekly_digest: true,
      recommendation_updates: true,
      review_outcomes: true,
      compliance_reminders: true,
      award_updates: true
    },
    community: {
      likes: { inApp: true, email: true, push: false },
      comments: { inApp: true, email: true, push: false },
      mentions: { inApp: true, email: true, push: false },
      follows: { inApp: true, email: true, push: false }
    },
    quiet_hours: {
      enabled: false,
      start_time: "22:00",
      end_time: "08:00"
    },
    channels: {
      in_app: true,
      email: true
    },
    frequency: 'instant' as 'instant' | 'daily_digest',
    alumniConnections: {
      connection_requests: true,
      connection_responses: true,
      session_reminders: true,
      qa_responses: false,
      mentorship_updates: true
    },
    phase1: {
      connection_requests: true,
      connection_accepted: true,
      direct_messages: true,
      group_invites: true,
      group_updates: true,
      invitation_accepted: true
    },
    phase2: {
      community_invites: true,
      community_join_decisions: true,
      community_announcements: true,
      community_mentions: true,
      community_replies: true,
      community_answers: true,
      community_moderation: true
    },
    phase3: {
      classroom_invites: true,
      session_reminders: true,
      admission_updates: true,
      study_room_invites: true,
      session_updates: true
    },
    phase4: {
      event_invites: true,
      registration_updates: true,
      event_reminders: true,
      event_announcements: true,
      personal_reminders: true
    },
    phase5: {
      new_opportunity: true,
      opportunity_deadline: true,
      placement_drive: true,
      application_update: true,
      assessment_reminder: true,
      interview_reminder: true,
      mentorship_referral: true,
      preparation_reminder: true
    },
    phase6: {
      academic_deadlines: true,
      study_reminders: true,
      learning_goals: true,
      shared_notes: true,
      group_activity: true
    },
    phase7: {
      ai_study_reminders: false,
      ai_document_analysis: true,
      ai_goal_suggestions: false
    },
    phase8: {
      official_announcements: true,
      moderation_updates: true,
      support_ticket_updates: true
    },
    roommateConnections: {
      new_requests: 'instant',
      accepted: 'instant',
      declined: 'instant',
      disconnected: 'instant'
    },
    roomRentals_booking: 'instant',
    roomRentals_inquiry: 'instant',
    roomRentals_priceDrop: 'instant',
    roomRentals_message: 'instant'
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
        const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
        const res = await fetch(`${API_URL}/api/settings/notifications`, {
          headers: token && token !== 'null' && token !== 'undefined' ? { 'Authorization': `Bearer ${token}` } : {},
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          if (data.preferences?.job_board) {
            setPreferences(prev => ({
              ...prev,
              job_board: { ...prev.job_board, ...data.preferences.job_board }
            }));
          }
          const p3 = ['liveSessionReminders', 'liveSessionResults', 'quizModeration', 'leaderboardActivity', 'mentorUpdates', 'subscriptions', 'communityForums', 'cohorts', 'learningPaths'];
          p3.forEach(field => {
            const fieldPref = (data.preferences as Record<string, any>)?.[field];
            if (fieldPref && typeof fieldPref === 'object') {
              setPreferences(prev => ({
                ...prev,
                [field]: { ...(prev[field as keyof typeof prev] as Record<string, any>), ...fieldPref }
              }));
            }
          });
          
          if (data.preferences?.scholarships) {
            setPreferences(prev => ({
              ...prev,
              scholarships: { ...prev.scholarships, ...data.preferences.scholarships }
            }));
          }
          if (data.preferences?.community) {
            setPreferences(prev => ({
              ...prev,
              community: { ...prev.community, ...data.preferences.community }
            }));
          }
          if (data.preferences?.quiet_hours) {
            const qh = data.preferences.quiet_hours;
            setPreferences(prev => ({
              ...prev,
              quiet_hours: {
                enabled: Boolean(qh.enabled),
                start_time: qh.start_time || qh.start || prev.quiet_hours.start_time,
                end_time: qh.end_time || qh.end || prev.quiet_hours.end_time,
              }
            }));
          }
          if (data.preferences?.channels) {
            setPreferences(prev => ({
              ...prev,
              channels: { ...prev.channels, ...data.preferences.channels }
            }));
          }
          if (data.preferences?.frequency === 'instant' || data.preferences?.frequency === 'daily_digest') {
            setPreferences(prev => ({
              ...prev,
              frequency: data.preferences.frequency
            }));
          }
          if (data.preferences?.roommateConnections) {
            setPreferences(prev => ({
              ...prev,
              roommateConnections: { ...prev.roommateConnections, ...data.preferences.roommateConnections }
            }));
          }
          if (data.preferences?.alumniConnections) {
            setPreferences(prev => ({
              ...prev,
              alumniConnections: { ...prev.alumniConnections, ...data.preferences.alumniConnections }
            }));
          }
          if (data.preferences?.toggles?.phase1) {
            setPreferences(prev => ({
              ...prev,
              phase1: { ...prev.phase1, ...data.preferences.toggles.phase1 }
            }));
          }
          if (data.preferences?.toggles?.phase2) {
            setPreferences(prev => ({
              ...prev,
              phase2: { ...prev.phase2, ...data.preferences.toggles.phase2 }
            }));
          }
          if (data.preferences?.toggles?.phase3) {
            setPreferences(prev => ({
              ...prev,
              phase3: { ...prev.phase3, ...data.preferences.toggles.phase3 }
            }));
          }
          if (data.preferences?.toggles?.phase4) {
            setPreferences(prev => ({
              ...prev,
              phase4: { ...prev.phase4, ...data.preferences.toggles.phase4 }
            }));
          }
          if (data.preferences?.toggles?.phase5) {
            setPreferences(prev => ({
              ...prev,
              phase5: { ...prev.phase5, ...data.preferences.toggles.phase5 }
            }));
          }
          if (data.preferences?.toggles?.phase6) {
            setPreferences(prev => ({
              ...prev,
              phase6: { ...prev.phase6, ...data.preferences.toggles.phase6 }
            }));
          }
          if (data.preferences?.toggles?.phase7) {
            setPreferences(prev => ({
              ...prev,
              phase7: { ...prev.phase7, ...data.preferences.toggles.phase7 }
            }));
          }
          if (data.preferences?.toggles?.phase8) {
            setPreferences(prev => ({
              ...prev,
              phase8: { ...prev.phase8, ...data.preferences.toggles.phase8 }
            }));
          }
          const roomRentalKeys = ['roomRentals_booking', 'roomRentals_inquiry', 'roomRentals_priceDrop', 'roomRentals_message'] as const;
          roomRentalKeys.forEach(key => {
            if (data.preferences?.[key] !== undefined) {
              setPreferences(prev => ({ ...prev, [key]: data.preferences[key] }));
            }
          });
        }
      } catch (err) {
        console.error("Error fetching notification settings", err);
      }
    };
    if (user) {
      fetchSettings();
    }
  }, [user]);

  const handleToggle = (key: string) => {
    setPreferences(prev => ({
      ...prev,
      job_board: {
        ...prev.job_board,
        [key as keyof typeof prev.job_board]: !prev.job_board[key as keyof typeof prev.job_board]
      }
    }));
  };

  const subscribeToPush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        let publicVapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY || '';
        if (!publicVapidKey) {
          const keyRes = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/push/vapid-public-key`);
          if (!keyRes.ok) {
            toast({ title: "Push unavailable", description: "Web Push notifications are not configured on this server.", variant: "destructive" });
            return;
          }
          const keyData = await keyRes.json();
          publicVapidKey = keyData.publicKey || '';
        }
        if (!publicVapidKey) return;
        const convertedVapidKey = urlBase64ToUint8Array(publicVapidKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey
        });
      }
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const subRes = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/push/subscribe`, {
        method: 'POST',
        headers: {
          ...(token && token !== 'null' && token !== 'undefined' ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(subscription)
      });
      if (!subRes.ok) {
        const err = await subRes.json().catch(() => ({}));
        toast({ title: "Push unavailable", description: err.message || "Could not register push subscription.", variant: "destructive" });
      }
    } catch (err) {
      console.error('Failed to subscribe to push', err);
    }
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const handleQuizToggle = async (category: string, channel: 'inApp' | 'email' | 'push') => {
    if (channel === 'push' && !(preferences as any)[category].push) {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        await subscribeToPush();
      } else {
        toast({ title: "Permission Denied", description: "You must allow notifications in your browser.", variant: "destructive" });
        return;
      }
    }
    setPreferences(prev => ({
      ...prev,
      [category]: {
        ...(prev as any)[category],
        [channel]: !(prev as any)[category][channel]
      }
    }));
  };

  const handleScholarshipToggle = (field: keyof typeof preferences.scholarships) => {
    setPreferences(prev => ({
      ...prev,
      scholarships: {
        ...prev.scholarships,
        [field]: !prev.scholarships[field]
      }
    }));
  };

  const handleAlumniToggle = (field: keyof typeof preferences.alumniConnections) => {
    setPreferences(prev => ({
      ...prev,
      alumniConnections: {
        ...prev.alumniConnections,
        [field]: !prev.alumniConnections[field]
      }
    }));
  };

  const handlePhase1Toggle = (field: keyof typeof preferences.phase1) => {
    setPreferences(prev => ({
      ...prev,
      phase1: {
        ...prev.phase1,
        [field]: !prev.phase1[field]
      }
    }));
  };

  const handlePhase2Toggle = (field: keyof typeof preferences.phase2) => {
    setPreferences(prev => ({
      ...prev,
      phase2: {
        ...prev.phase2,
        [field]: !prev.phase2[field]
      }
    }));
  };

  const handlePhase3Toggle = (field: keyof typeof preferences.phase3) => {
    setPreferences(prev => ({
      ...prev,
      phase3: {
        ...prev.phase3,
        [field]: !prev.phase3[field]
      }
    }));
  };

  const handlePhase4Toggle = (field: keyof typeof preferences.phase4) => {
    setPreferences(prev => ({
      ...prev,
      phase4: {
        ...prev.phase4,
        [field]: !prev.phase4[field]
      }
    }));
  };

  const handlePhase5Toggle = (field: keyof typeof preferences.phase5) => {
    setPreferences(prev => ({
      ...prev,
      phase5: {
        ...prev.phase5,
        [field]: !prev.phase5[field]
      }
    }));
  };

  const handlePhase6Toggle = (field: keyof typeof preferences.phase6) => {
    setPreferences(prev => ({
      ...prev,
      phase6: {
        ...prev.phase6,
        [field]: !prev.phase6[field]
      }
    }));
  };

  const handlePhase7Toggle = (field: keyof typeof preferences.phase7) => {
    setPreferences(prev => ({
      ...prev,
      phase7: {
        ...prev.phase7,
        [field]: !prev.phase7[field]
      }
    }));
  };

  const handlePhase8Toggle = (field: keyof typeof preferences.phase8) => {
    setPreferences(prev => ({
      ...prev,
      phase8: {
        ...prev.phase8,
        [field]: !prev.phase8[field]
      }
    }));
  };

  const handleRoommateToggle = (field: keyof typeof preferences.roommateConnections, value: string) => {
    setPreferences(prev => ({
      ...prev,
      roommateConnections: {
        ...prev.roommateConnections,
        [field]: value
      }
    }));
  };

  const handleRoomRentalsToggle = (field: string, value: string) => {
    setPreferences(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const saveSettings = async () => {
    setIsLoading(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const res = await fetch(`${API_URL}/api/settings/notifications`, {
        method: 'PUT',
        headers: {
          ...(token && token !== 'null' && token !== 'undefined' ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          preferences: {
            ...preferences,
            toggles: {
              ...(preferences as any).toggles,
              phase1: preferences.phase1,
              phase2: preferences.phase2,
              phase3: preferences.phase3,
              phase4: preferences.phase4,
              phase5: preferences.phase5,
              phase6: preferences.phase6,
              phase7: preferences.phase7,
              phase8: preferences.phase8
            }
          }
        })
      });
      if (res.ok) {
        toast({ title: "Settings saved", description: "Your notification preferences have been updated." });
      } else {
        throw new Error("Failed to save settings");
      }
    } catch (err) {
      toast({ title: "Error", description: "Could not save settings.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  if (!user) return null;

  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium">Notification Settings</h3>
          <p className="text-sm text-muted-foreground">
            Manage delivery channels, digest cadence, quiet hours, and category-level alerts. Important account security alerts remain active even when in-app notifications are muted.
          </p>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Delivery Channels, Digest &amp; Quiet Hours</CardTitle>
              <CardDescription>Choose where alerts arrive, delivery cadence, and optional quiet hours</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="channel-inapp" className="cursor-pointer">In-App Notifications</Label>
                  <p className="text-xs text-muted-foreground">Show notifications inside your StudentHub inbox and bell menu</p>
                </div>
                <Switch
                  id="channel-inapp"
                  checked={preferences.channels.in_app}
                  onCheckedChange={(checked) =>
                    setPreferences(prev => ({ ...prev, channels: { ...prev.channels, in_app: checked } }))
                  }
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="channel-email" className="cursor-pointer">Email Notifications</Label>
                  <p className="text-xs text-muted-foreground">Receive alerts and summaries via your verified StudentHub email</p>
                </div>
                <Switch
                  id="channel-email"
                  checked={preferences.channels.email}
                  onCheckedChange={(checked) =>
                    setPreferences(prev => ({ ...prev, channels: { ...prev.channels, email: checked } }))
                  }
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t">
                <div>
                  <Label htmlFor="notif-frequency">Delivery Cadence</Label>
                  <p className="text-xs text-muted-foreground">Receive activity notifications immediately or bundled daily</p>
                </div>
                <select
                  id="notif-frequency"
                  className="p-2 bg-background border rounded-md text-sm"
                  value={preferences.frequency}
                  onChange={(e) =>
                    setPreferences(prev => ({
                      ...prev,
                      frequency: e.target.value === 'daily_digest' ? 'daily_digest' : 'instant'
                    }))
                  }
                >
                  <option value="instant">Instant</option>
                  <option value="daily_digest">Daily Digest</option>
                </select>
              </div>

              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="quiet-hours-enabled" className="cursor-pointer">Quiet Hours</Label>
                    <p className="text-xs text-muted-foreground">Mute non-critical alerts during your focus or sleep window</p>
                  </div>
                  <Switch
                    id="quiet-hours-enabled"
                    checked={preferences.quiet_hours.enabled}
                    onCheckedChange={(checked) =>
                      setPreferences(prev => ({
                        ...prev,
                        quiet_hours: { ...prev.quiet_hours, enabled: checked }
                      }))
                    }
                  />
                </div>
                {preferences.quiet_hours.enabled && (
                  <div className="grid grid-cols-2 gap-3 pl-2">
                    <div className="space-y-1">
                      <Label htmlFor="quiet-start" className="text-xs text-muted-foreground">Start Time</Label>
                      <input
                        id="quiet-start"
                        type="time"
                        className="w-full p-2 bg-background border rounded-md text-sm"
                        value={preferences.quiet_hours.start_time}
                        onChange={(e) =>
                          setPreferences(prev => ({
                            ...prev,
                            quiet_hours: { ...prev.quiet_hours, start_time: e.target.value }
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="quiet-end" className="text-xs text-muted-foreground">End Time</Label>
                      <input
                        id="quiet-end"
                        type="time"
                        className="w-full p-2 bg-background border rounded-md text-sm"
                        value={preferences.quiet_hours.end_time}
                        onChange={(e) =>
                          setPreferences(prev => ({
                            ...prev,
                            quiet_hours: { ...prev.quiet_hours, end_time: e.target.value }
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Campus Announcements &amp; Support Updates</CardTitle>
              <CardDescription>Manage official announcements, moderation notices, and support ticket replies</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'official_announcements', label: 'Official Platform & Campus Announcements' },
                { key: 'moderation_updates', label: 'Content & Report Moderation Updates' },
                { key: 'support_ticket_updates', label: 'Support Ticket Status & Staff Replies' }
              ].map(cat => (
                <div key={`phase8-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase8-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase8-${cat.key}`}
                    checked={preferences.phase8[cat.key as keyof typeof preferences.phase8]}
                    onCheckedChange={() => handlePhase8Toggle(cat.key as keyof typeof preferences.phase8)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>People, Connections &amp; Study Groups</CardTitle>
              <CardDescription>Manage alerts for connection requests, messages, study groups, and invitations</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'connection_requests', label: 'Connection Requests' },
                { key: 'connection_accepted', label: 'Connection Accepted' },
                { key: 'direct_messages', label: 'Direct Messages' },
                { key: 'group_invites', label: 'Study Group Invitations' },
                { key: 'group_updates', label: 'Study Group Membership & Role Updates' },
                { key: 'invitation_accepted', label: 'Invitation Accepted Updates' }
              ].map(cat => (
                <div key={`phase1-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase1-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase1-${cat.key}`}
                    checked={preferences.phase1[cat.key as keyof typeof preferences.phase1]}
                    onCheckedChange={() => handlePhase1Toggle(cat.key as keyof typeof preferences.phase1)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Communities &amp; Spaces</CardTitle>
              <CardDescription>Manage alerts for community invites, join decisions, announcements, mentions, Q&amp;A answers, and moderation</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'community_invites', label: 'Community Invitations' },
                { key: 'community_join_decisions', label: 'Membership Approvals &amp; Join Requests' },
                { key: 'community_announcements', label: 'Community Announcements &amp; Sessions' },
                { key: 'community_mentions', label: '@Mentions in Threads &amp; Comments' },
                { key: 'community_replies', label: 'Discussion Replies' },
                { key: 'community_answers', label: 'Accepted Q&amp;A Answers' },
                { key: 'community_moderation', label: 'Moderation Actions &amp; Role Changes' }
              ].map(cat => (
                <div key={`phase2-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase2-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase2-${cat.key}`}
                    checked={preferences.phase2[cat.key as keyof typeof preferences.phase2]}
                    onCheckedChange={() => handlePhase2Toggle(cat.key as keyof typeof preferences.phase2)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Virtual Classrooms &amp; Live Study Rooms</CardTitle>
              <CardDescription>Manage alerts for classroom invites, session start reminders, waiting room admissions, and study rooms</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'classroom_invites', label: 'Classroom Invitations' },
                { key: 'study_room_invites', label: 'Study Room Invitations' },
                { key: 'session_reminders', label: 'Upcoming Session Reminders (15 min before start)' },
                { key: 'admission_updates', label: 'Waiting Room Requests &amp; Admissions' },
                { key: 'session_updates', label: 'Session Reschedules, Recordings &amp; Status Updates' }
              ].map(cat => (
                <div key={`phase3-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase3-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase3-${cat.key}`}
                    checked={preferences.phase3[cat.key as keyof typeof preferences.phase3]}
                    onCheckedChange={() => handlePhase3Toggle(cat.key as keyof typeof preferences.phase3)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Events, Calendar &amp; Personal Reminders</CardTitle>
              <CardDescription>Manage alerts for event invites, registrations, host broadcasts, schedule changes, and due reminders</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'event_invites', label: 'Event Invitations' },
                { key: 'registration_updates', label: 'Registration Confirmations, Approvals &amp; Waitlist Promotions' },
                { key: 'event_reminders', label: 'Event Starting Soon Reminders (24h &amp; 1h)' },
                { key: 'event_announcements', label: 'Organizer Announcements &amp; Reschedules' },
                { key: 'personal_reminders', label: 'Personal Calendar Reminders' }
              ].map(cat => (
                <div key={`phase4-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase4-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase4-${cat.key}`}
                    checked={preferences.phase4[cat.key as keyof typeof preferences.phase4]}
                    onCheckedChange={() => handlePhase4Toggle(cat.key as keyof typeof preferences.phase4)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Opportunities, Placements &amp; Career Alerts</CardTitle>
              <CardDescription>Control notifications for matching opportunities, deadlines, placement drives, application updates, interviews, and referrals</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'new_opportunity', label: 'New Relevant Opportunities' },
                { key: 'opportunity_deadline', label: 'Approaching Opportunity Deadlines (24h)' },
                { key: 'placement_drive', label: 'Placement Drive Publications & Announcements' },
                { key: 'application_update', label: 'Application & Recruitment Round Status Updates' },
                { key: 'assessment_reminder', label: 'Assessment Reminders (24h)' },
                { key: 'interview_reminder', label: 'Interview Reminders (24h)' },
                { key: 'mentorship_referral', label: 'Alumni Mentorship & Referral Responses' },
                { key: 'preparation_reminder', label: 'Preparation Goal Reminders' }
              ].map(cat => (
                <div key={`phase5-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase5-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase5-${cat.key}`}
                    checked={preferences.phase5[cat.key as keyof typeof preferences.phase5]}
                    onCheckedChange={() => handlePhase5Toggle(cat.key as keyof typeof preferences.phase5)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Learning Workspace &amp; Academic Productivity</CardTitle>
              <CardDescription>Manage reminders for student-entered assignment deadlines, study plans, goal milestones, and study group shared notes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'academic_deadlines', label: 'Assignment & Exam Deadline Reminders (24h)' },
                { key: 'study_reminders', label: 'Scheduled Study Session Reminders (4h)' },
                { key: 'learning_goals', label: 'Learning Goal Completion Updates' },
                { key: 'shared_notes', label: 'Study Group Shared Note Alerts' },
                { key: 'group_activity', label: 'Study Group Resource Sharing Updates' }
              ].map(cat => (
                <div key={`phase6-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase6-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase6-${cat.key}`}
                    checked={preferences.phase6[cat.key as keyof typeof preferences.phase6]}
                    onCheckedChange={() => handlePhase6Toggle(cat.key as keyof typeof preferences.phase6)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>AI Assistant &amp; Smart Study Alerts</CardTitle>
              <CardDescription>Opt-in consent controls for AI-assisted document completion updates, study reminders, and preparation suggestions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'ai_document_analysis', label: 'Document Extraction & Analysis Completion' },
                { key: 'ai_study_reminders', label: 'Opt-In AI Study Plan Reminders' },
                { key: 'ai_goal_suggestions', label: 'Opt-In AI Learning & Preparation Suggestions' }
              ].map(cat => (
                <div key={`phase7-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`phase7-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch
                    id={`phase7-${cat.key}`}
                    checked={preferences.phase7[cat.key as keyof typeof preferences.phase7]}
                    onCheckedChange={() => handlePhase7Toggle(cat.key as keyof typeof preferences.phase7)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Alumni Connections</CardTitle>
              <CardDescription>Manage alerts for connections, mentoring, and Q&A (Emails & In-App)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'connection_requests', label: 'Connection Requests' },
                { key: 'connection_responses', label: 'Connection Responses' },
                { key: 'session_reminders', label: 'Session Reminders' },
                { key: 'qa_responses', label: 'Q&A Responses' },
                { key: 'mentorship_updates', label: 'Mentorship Updates' }
              ].map(cat => (
                <div key={`alumni-${cat.key}`} className="flex items-center justify-between">
                  <Label htmlFor={`alumni-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <Switch 
                    id={`alumni-${cat.key}`} 
                    checked={preferences.alumniConnections[cat.key as keyof typeof preferences.alumniConnections] as boolean} 
                    onCheckedChange={() => handleAlumniToggle(cat.key as keyof typeof preferences.alumniConnections)} 
                  />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Roommate Finder</CardTitle>
              <CardDescription>Manage alerts for roommate connection requests and activity</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'new_requests', label: 'New Connection Requests' },
                { key: 'accepted', label: 'Accepted Requests' },
                { key: 'declined', label: 'Declined Requests' },
                { key: 'disconnected', label: 'Disconnections' }
              ].map(cat => (
                <div key={cat.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <Label htmlFor={`roommate-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <select
                    id={`roommate-${cat.key}`}
                    className="p-2 bg-background border rounded-md text-sm"
                    value={preferences.roommateConnections[cat.key as keyof typeof preferences.roommateConnections]}
                    onChange={(e) => handleRoommateToggle(cat.key as keyof typeof preferences.roommateConnections, e.target.value)}
                  >
                    <option value="instant">Instant</option>
                    <option value="digest">Daily Digest</option>
                    <option value="off">Off</option>
                  </select>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Room Rentals</CardTitle>
              <CardDescription>Manage alerts for bookings, inquiries, and price drops</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'roomRentals_booking', label: 'Booking Confirmations' },
                { key: 'roomRentals_inquiry', label: 'New Inquiries' },
                { key: 'roomRentals_priceDrop', label: 'Price Drops (Saved listings)' },
                { key: 'roomRentals_message', label: 'Direct Messages' }
              ].map(cat => (
                <div key={cat.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <Label htmlFor={`roomrentals-${cat.key}`} className="cursor-pointer">
                    {cat.label}
                  </Label>
                  <select
                    id={`roomrentals-${cat.key}`}
                    className="p-2 bg-background border rounded-md text-sm"
                    value={(preferences as any)[cat.key]}
                    onChange={(e) => handleRoomRentalsToggle(cat.key, e.target.value)}
                  >
                    <option value="instant">Instant</option>
                    <option value="digest">Daily Digest</option>
                    <option value="off">Off</option>
                  </select>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Scholarships</CardTitle>
              <CardDescription>Manage alerts for deadlines, reviews, and compliance</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {Object.entries(preferences.scholarships).map(([key, value]) => (
                <div key={`schol-${key}`} className="flex items-center justify-between">
                  <Label htmlFor={`schol-${key}`} className="cursor-pointer capitalize">
                    {key.replace(/_/g, ' ')}
                  </Label>
                  <Switch 
                    id={`schol-${key}`} 
                    checked={value as boolean} 
                    onCheckedChange={() => handleScholarshipToggle(key as keyof typeof preferences.scholarships)} 
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Job Board Notifications</CardTitle>
              <CardDescription>Manage alerts for jobs and applications</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {Object.entries(preferences.job_board).map(([key, value]) => (
                <div key={key} className="flex items-center justify-between">
                  <Label htmlFor={key} className="cursor-pointer capitalize">
                    {key.replace(/_/g, ' ')}
                  </Label>
                  <Switch 
                    id={key} 
                    checked={value as boolean} 
                    onCheckedChange={() => handleToggle(key)} 
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quiz & Live Sessions</CardTitle>
              <CardDescription>Manage alerts for live quizzes, moderation, and leaderboards</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {[
                { key: 'liveSessionReminders', label: 'Live Session Reminders' },
                { key: 'liveSessionResults', label: 'Live Session Results' },
                { key: 'quizModeration', label: 'Quiz Moderation (Reports/Deletions)' },
                { key: 'leaderboardActivity', label: 'Leaderboard Activity (Overtaken)' }
              ].map(cat => (
                <div key={cat.key} className="space-y-3">
                  <h4 className="font-medium">{cat.label}</h4>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-inApp`} className="cursor-pointer text-muted-foreground">In-App Notification</Label>
                    <Switch 
                      id={`${cat.key}-inApp`} 
                      checked={(preferences as any)[cat.key].inApp} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'inApp')} 
                    />
                  </div>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-email`} className="cursor-pointer text-muted-foreground">Email Notification</Label>
                    <Switch 
                      id={`${cat.key}-email`} 
                      checked={(preferences as any)[cat.key].email} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'email')} 
                    />
                  </div>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-push`} className="cursor-pointer text-muted-foreground flex items-center gap-2">
                      Push Notification <Badge variant="secondary" className="text-[10px] px-1 py-0">New</Badge>
                    </Label>
                    <Switch 
                      id={`${cat.key}-push`} 
                      checked={(preferences as any)[cat.key].push || false} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'push')} 
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mentors & Community</CardTitle>
              <CardDescription>Manage alerts for mentorship, subscriptions, forums, and learning paths</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {[
                { key: 'mentorUpdates', label: 'Mentor Updates (Disputes, Referrals)' },
                { key: 'subscriptions', label: 'Subscription Renewals & Failures' },
                { key: 'communityForums', label: 'Community Forum Replies' },
                { key: 'cohorts', label: 'Cohort Sessions' },
                { key: 'learningPaths', label: 'AI Learning Path Suggestions' }
              ].map(cat => (
                <div key={cat.key} className="space-y-3">
                  <h4 className="font-medium">{cat.label}</h4>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-inApp`} className="cursor-pointer text-muted-foreground">In-App Notification</Label>
                    <Switch 
                      id={`${cat.key}-inApp`} 
                      checked={(preferences as any)[cat.key].inApp} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'inApp')} 
                    />
                  </div>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-email`} className="cursor-pointer text-muted-foreground">Email Notification</Label>
                    <Switch 
                      id={`${cat.key}-email`} 
                      checked={(preferences as any)[cat.key].email} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'email')} 
                    />
                  </div>
                  <div className="flex items-center justify-between ml-4">
                    <Label htmlFor={`${cat.key}-push`} className="cursor-pointer text-muted-foreground flex items-center gap-2">
                      Push Notification <Badge variant="secondary" className="text-[10px] px-1 py-0">New</Badge>
                    </Label>
                    <Switch 
                      id={`${cat.key}-push`} 
                      checked={(preferences as any)[cat.key].push || false} 
                      onCheckedChange={() => handleQuizToggle(cat.key, 'push')} 
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Button onClick={saveSettings} disabled={isLoading}>
            {isLoading ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      </div>
    </SettingsLayout>
  );
}
