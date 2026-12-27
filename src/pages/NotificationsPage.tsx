import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useSocket } from '@/hooks/useSocket';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import {
  Bell,
  CheckCheck,
  UserPlus,
  MessageSquare,
  Users,
  Settings,
  Info,
  MailCheck,
  ChevronRight,
  Layers,
  Video,
  Calendar,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

interface NotificationItem {
  _id: string;
  type: string;
  message: string;
  actionUrl?: string;
  isRead: boolean;
  relatedContentId?: string;
  relatedCollegeId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

function resolveNotificationRoute(n: NotificationItem): string {
  if (n.actionUrl) return n.actionUrl;
  const t = n.type || '';
  if (t === 'connection_request' || t === 'new_connection_request') return '/people?tab=requests';
  if (t === 'connection_accepted' || t === 'connection_declined') return '/people?tab=connections';
  if (t === 'invitation_accepted') return '/people?tab=invitations';
  if (t === 'direct_message') return '/messages';
  if (t.startsWith('group_') || t === 'study_group_invite') {
    return n.relatedContentId ? `/study-groups/${n.relatedContentId}` : '/study-groups';
  }
  if (t === 'community_invite') return n.metadata?.token ? `/invite/${n.metadata.token}` : '/communities?tab=invitations';
  if (t.startsWith('community_')) {
    return n.relatedContentId ? `/communities/${n.relatedContentId}` : '/communities';
  }
  if (t === 'classroom_invite' || t === 'study_room_invite') {
    return n.metadata?.token ? `/invite/${n.metadata.token}` : (n.relatedContentId ? `/classroom/${n.relatedContentId}` : '/classrooms');
  }
  if (t.startsWith('classroom_') || t.startsWith('study_room_')) {
    return n.relatedContentId ? `/classroom/${n.relatedContentId}` : '/classrooms';
  }
  if (t === 'event_invite') return n.metadata?.token ? `/invite/${n.metadata.token}` : (n.relatedContentId ? `/events/${n.relatedContentId}` : '/events');
  if (t === 'personal_reminder_due') return '/calendar';
  if (t.startsWith('event_')) return n.relatedContentId ? `/events/${n.relatedContentId}` : '/events';
  if (t.startsWith('team_')) return n.relatedContentId ? `/team-hunt/${n.relatedContentId}` : '/team-hunt';
  if (t.startsWith('alumni_')) return '/alumni/connections/network';
  if (n.relatedCollegeId) return `/colleges/${n.relatedCollegeId}`;
  return '/dashboard';
}

function getCategoryIcon(type: string) {
  if (type.includes('connection')) return UserPlus;
  if (type === 'direct_message') return MessageSquare;
  if (type.startsWith('classroom_') || type.startsWith('study_room_')) return Video;
  if (type.startsWith('event_') || type === 'personal_reminder_due') return Calendar;
  if (type.startsWith('community_')) return Layers;
  if (type.includes('group')) return Users;
  if (type.includes('invitation')) return MailCheck;
  return Info;
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const socket = useSocket();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'connections' | 'messages' | 'groups' | 'communities' | 'classrooms' | 'events'>('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const res = await api.get('/notifications', { params: { limit: 50 } });
      setNotifications(res.data?.notifications || []);
    } catch {
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (n: NotificationItem) => {
      setNotifications((prev) => {
        const exists = prev.some((item) => item._id === n._id);
        if (exists) return prev.map((item) => (item._id === n._id ? n : item));
        return [n, ...prev];
      });
    };
    socket.on('notification:new', onNew);
    socket.on('notification:created', onNew);
    return () => {
      socket.off('notification:new', onNew);
      socket.off('notification:created', onNew);
    };
  }, [socket]);

  const markRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch {
      // ignore non-blocking read error
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'connections') return n.type.includes('connection') || n.type.includes('invitation');
    if (filter === 'messages') return n.type === 'direct_message';
    if (filter === 'groups') return n.type.includes('group');
    if (filter === 'communities') return n.type.startsWith('community_');
    if (filter === 'classrooms') return n.type.startsWith('classroom_') || n.type.startsWith('study_room_');
    if (filter === 'events') return n.type.startsWith('event_') || n.type === 'personal_reminder_due';
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-5 border-b border-slate-200 dark:border-border">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              <Bell className="h-3.5 w-3.5" />
              Activity Center
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Notifications</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Stay updated on connection requests, messages, study group activity, and invitations.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllRead}>
                <CheckCheck className="h-4 w-4 mr-1.5" />
                Mark all read ({unreadCount})
              </Button>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/settings/notifications">
                <Settings className="h-4 w-4 mr-1.5" />
                Preferences
              </Link>
            </Button>
          </div>
        </div>

        <Tabs value={filter} onValueChange={(v) => setFilter(v as any)} className="mb-5">
          <TabsList className="bg-white dark:bg-card border border-slate-200 dark:border-border p-1 rounded-xl flex-wrap h-auto">
            <TabsTrigger value="all" className="rounded-lg text-xs sm:text-sm">All</TabsTrigger>
            <TabsTrigger value="unread" className="rounded-lg text-xs sm:text-sm">
              Unread
              {unreadCount > 0 && (
                <Badge className="ml-1.5 px-1.5 py-0 text-[10px]">{unreadCount}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="connections" className="rounded-lg text-xs sm:text-sm">Connections</TabsTrigger>
            <TabsTrigger value="messages" className="rounded-lg text-xs sm:text-sm">Messages</TabsTrigger>
            <TabsTrigger value="groups" className="rounded-lg text-xs sm:text-sm">Study Groups</TabsTrigger>
            <TabsTrigger value="communities" className="rounded-lg text-xs sm:text-sm">Communities</TabsTrigger>
            <TabsTrigger value="classrooms" className="rounded-lg text-xs sm:text-sm">Classrooms</TabsTrigger>
            <TabsTrigger value="events" className="rounded-lg text-xs sm:text-sm">Events</TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="You are all caught up"
            description="Notifications for connection requests, messages, study group updates, and invitations will show here."
          />
        ) : (
          <Card className="bg-white dark:bg-card border-slate-200/90 shadow-xs overflow-hidden">
            <CardContent className="p-0 divide-y divide-slate-100 dark:divide-border">
              {filtered.map((n) => {
                const Icon = getCategoryIcon(n.type);
                const dest = resolveNotificationRoute(n);
                return (
                  <Link
                    key={n._id}
                    to={dest}
                    onClick={() => {
                      if (!n.isRead) markRead(n._id);
                    }}
                    className={`flex items-start gap-3.5 p-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-muted/40 ${
                      !n.isRead ? 'bg-primary/[0.03]' : ''
                    }`}
                  >
                    <div
                      className={`mt-0.5 rounded-full p-2 shrink-0 ${
                        !n.isRead
                          ? 'bg-primary/15 text-primary'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${!n.isRead ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                        {n.message}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-primary" />}
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
