import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Search,
  Send,
  ArrowLeft,
  MoreVertical,
  MessageSquare,
  ExternalLink,
  ShieldAlert,
  RotateCcw,
  Lock,
  Loader2,
  CheckCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { toggleBlockUser } from '@/hooks/usePhase1Social';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '@/lib/api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

interface ChatMessage {
  _id?: string;
  localTempId?: string;
  sender: any;
  content: string;
  readBy?: string[];
  sentAt: string;
  failed?: boolean;
}

export const MessagingPage: React.FC = () => {
  const { user } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetUserId = searchParams.get('userId') || searchParams.get('new') || searchParams.get('recipient');
  const requestedConvId = searchParams.get('conversationId') || searchParams.get('conv');

  const myId = user?.id || user?._id || '';

  const [conversations, setConversations] = useState<any[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [activeConversation, setActiveConversation] = useState<any | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [canMessage, setCanMessage] = useState(true);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeConvIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeConvIdRef.current = activeConversation?._id || null;
  }, [activeConversation?._id]);

  const getOtherParticipant = useCallback(
    (participants: any[]) => {
      if (!Array.isArray(participants) || participants.length === 0) return null;
      return participants.find((p: any) => (p._id || p) !== myId) || participants[0];
    },
    [myId]
  );

  const fetchConversations = useCallback(async (searchTerm = '') => {
    try {
      const res = await api.get('/direct-messages', {
        params: searchTerm ? { q: searchTerm } : undefined,
      });
      const data = Array.isArray(res.data) ? res.data : [];
      setConversations(data);

      if (requestedConvId) {
        const matched = data.find((c: any) => c._id === requestedConvId);
        if (matched) setActiveConversation(matched);
      } else if (targetUserId) {
        const existing = data.find((c: any) =>
          (c.participants || []).some((p: any) => (p._id || p) === targetUserId)
        );
        if (existing) {
          setActiveConversation(existing);
        } else {
          // Fetch target user's public info so new thread header shows real name & avatar
          try {
            const profileRes = await api.get(`/users/${targetUserId}/profile`);
            const prof = profileRes.data;
            setActiveConversation({
              isNew: true,
              participants: [
                {
                  _id: prof._id,
                  username: prof.username,
                  full_name: prof.full_name || prof.username,
                  avatar_url: prof.avatar_url || '',
                  isOnline: prof.isOnline,
                },
              ],
            });
            setCanMessage(prof.canMessage !== false);
            setBlockReason(prof.messageRestrictedReason || null);
            setMessages([]);
          } catch (err: any) {
            setActiveConversation({
              isNew: true,
              participants: [{ _id: targetUserId, full_name: 'Student' }],
            });
            if (err?.response?.status === 403) {
              setCanMessage(false);
              setBlockReason('Messaging is unavailable due to privacy or block settings.');
            }
          }
        }
      } else if (data.length > 0 && !activeConvIdRef.current) {
        setActiveConversation(data[0]);
      }
    } catch (error) {
      console.error('Failed to load conversations', error);
    } finally {
      setLoading(false);
    }
  }, [requestedConvId, targetUserId]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchConversations(convSearch);
    }, convSearch ? 250 : 0);
    return () => clearTimeout(t);
  }, [convSearch, fetchConversations]);

  const markConversationRead = useCallback(async (convId: string) => {
    try {
      await api.post(`/direct-messages/${convId}/read`);
      setConversations((prev) =>
        prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c))
      );
    } catch {
      // ignore read failure
    }
  }, []);

  const fetchConversationDetails = useCallback(
    async (convId: string, before?: string) => {
      if (!convId) return;
      try {
        if (before) setLoadingOlder(true);
        const res = await api.get(`/direct-messages/${convId}`, {
          params: before ? { before, limit: 30 } : { limit: 40 },
        });
        const data = res.data;
        if (before) {
          setMessages((prev) => [...(data.messages || []), ...prev]);
        } else {
          setMessages(data.messages || []);
          setTimeout(() => {
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
          }, 50);
          await markConversationRead(convId);
        }
        setHasMore(Boolean(data.hasMore));
        setCanMessage(data.canMessage !== false);
        setBlockReason(data.blockReason || null);
      } catch (error) {
        console.error('Failed to load messages', error);
        toast.error('Failed to load conversation history');
      } finally {
        setLoadingOlder(false);
      }
    },
    [markConversationRead]
  );

  useEffect(() => {
    setPeerTyping(false);
    if (activeConversation?._id && !activeConversation.isNew) {
      fetchConversationDetails(activeConversation._id);
    }
  }, [activeConversation?._id, activeConversation?.isNew, fetchConversationDetails]);

  // Real-time Socket.IO integration for messages, read receipts, typing, and presence
  useEffect(() => {
    if (!socket) return;

    const handleIncomingMessage = (payload: { conversationId: string; message: ChatMessage }) => {
      const { conversationId, message } = payload || {};
      if (!conversationId || !message) return;

      const senderId = message.sender?._id || message.sender;
      if (activeConvIdRef.current === conversationId) {
        setPeerTyping(false);
        setMessages((prev) => {
          const exists = prev.some(
            (m) => (m._id && m._id === message._id) || (m.sentAt === message.sentAt && m.content === message.content)
          );
          if (exists) return prev;
          return [...prev, message];
        });
        setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        }, 30);
        if (senderId !== myId) {
          markConversationRead(conversationId);
        }
      }

      fetchConversations(convSearch);
    };

    const handleMessageRead = (payload: { conversationId: string; readBy: string }) => {
      if (activeConvIdRef.current !== payload?.conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.readBy?.includes(payload.readBy)
            ? m
            : { ...m, readBy: [...(m.readBy || []), payload.readBy] }
        )
      );
    };

    const handleTypingStart = (payload: { conversationId?: string; userId: string }) => {
      if (payload?.userId === myId) return;
      if (activeConvIdRef.current && payload.conversationId === activeConvIdRef.current) {
        setPeerTyping(true);
      }
    };

    const handleTypingStop = (payload: { conversationId?: string; userId: string }) => {
      if (payload?.userId === myId) return;
      if (activeConvIdRef.current && payload.conversationId === activeConvIdRef.current) {
        setPeerTyping(false);
      }
    };

    const handlePresenceUpdate = (payload: { userId: string; isOnline: boolean }) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: (c.participants || []).map((p: any) =>
            p._id === payload.userId ? { ...p, isOnline: payload.isOnline } : p
          ),
        }))
      );
      setActiveConversation((prev: any) =>
        prev
          ? {
              ...prev,
              participants: (prev.participants || []).map((p: any) =>
                p._id === payload.userId ? { ...p, isOnline: payload.isOnline } : p
              ),
            }
          : prev
      );
    };

    socket.on('new_direct_message', handleIncomingMessage);
    socket.on('message:received', handleIncomingMessage);
    socket.on('message:read', handleMessageRead);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('presence:update', handlePresenceUpdate);

    return () => {
      socket.off('new_direct_message', handleIncomingMessage);
      socket.off('message:received', handleIncomingMessage);
      socket.off('message:read', handleMessageRead);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('presence:update', handlePresenceUpdate);
    };
  }, [socket, myId, convSearch, fetchConversations, markConversationRead]);

  const emitTyping = (text: string) => {
    if (!socket || !activeConversation) return;
    const other = getOtherParticipant(activeConversation.participants);
    const payload = activeConversation._id
      ? { conversationId: activeConversation._id }
      : { recipientId: other?._id };

    if (text.trim().length > 0) {
      socket.emit('typing:start', payload);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing:stop', payload);
      }, 2200);
    } else {
      socket.emit('typing:stop', payload);
    }
  };

  const deliverMessageText = async (contentText: string, retryTempId?: string) => {
    if (!activeConversation) return;
    const other = getOtherParticipant(activeConversation.participants);
    const endpoint = activeConversation.isNew
      ? `${API_URL}/api/direct-messages`
      : `${API_URL}/api/direct-messages/${activeConversation._id}/messages`;

    const body = activeConversation.isNew
      ? { participantIds: [other?._id || targetUserId], content: contentText }
      : { content: contentText };

    const tempId = retryTempId || `temp_${Date.now()}`;
    if (!retryTempId) {
      setMessages((prev) => [
        ...prev,
        {
          localTempId: tempId,
          sender: { _id: myId, username: user?.username, full_name: user?.full_name },
          content: contentText,
          sentAt: new Date().toISOString(),
          readBy: [myId],
        },
      ]);
      setTimeout(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }, 20);
    } else {
      setMessages((prev) => prev.map((m) => (m.localTempId === retryTempId ? { ...m, failed: false } : m)));
    }

    try {
      setSending(true);
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.localTempId !== tempId));
        if (res.status === 403) {
          setCanMessage(false);
          setBlockReason(data.message || 'Messaging restricted.');
        }
        toast.error(data.message || 'Unable to send message');
        return;
      }

      if (socket && activeConversation._id) {
        socket.emit('typing:stop', { conversationId: activeConversation._id });
      }

      const delivered = data.message;
      if (activeConversation.isNew && data._id) {
        await fetchConversations(convSearch);
        const createdConv = {
          _id: data._id,
          participants: activeConversation.participants,
          lastMessage: data.lastMessage,
        };
        setActiveConversation(createdConv);
        await fetchConversationDetails(data._id);
      } else if (delivered) {
        setMessages((prev) =>
          prev.map((m) => (m.localTempId === tempId ? delivered : m))
        );
        fetchConversations(convSearch);
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.localTempId === tempId ? { ...m, failed: true } : m))
      );
      toast.error('Network error sending message. Click retry on the message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMessage.trim();
    if (!trimmed || !canMessage || sending) return;
    setNewMessage('');
    await deliverMessageText(trimmed);
  };

  const handleBlockPeer = async () => {
    const other = activeConversation ? getOtherParticipant(activeConversation.participants) : null;
    if (!other?._id) return;
    try {
      const res = await toggleBlockUser(other._id);
      toast.success(res.message);
      setCanMessage(!res.blocked);
      setBlockReason(res.blocked ? 'You blocked this student.' : null);
      fetchConversations(convSearch);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update block status');
    }
  };

  const getLastMessageText = (conv: any) => {
    if (conv.lastMessage?.content) return conv.lastMessage.content;
    if (!conv.messages || conv.messages.length === 0) return 'Start the conversation';
    return conv.messages[conv.messages.length - 1].content;
  };

  const getLastMessageDate = (conv: any) => {
    const ts = conv.lastMessage?.sentAt || conv.messages?.[conv.messages.length - 1]?.sentAt || conv.updated_at;
    return ts ? new Date(ts).toLocaleDateString() : '';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-background flex flex-col">
        <Header />
        <div className="flex-1 flex items-center justify-center pt-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  const activeOther = activeConversation ? getOtherParticipant(activeConversation.participants) : null;

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background flex flex-col">
      <Header />

      <main className="flex-1 container mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-6 flex flex-col md:flex-row gap-4 h-[calc(100vh-16px)] max-w-7xl">
        {/* Sidebar: Conversation List */}
        <div
          className={`w-full md:w-1/3 lg:w-[340px] bg-white dark:bg-card border border-slate-200/90 dark:border-border rounded-2xl flex flex-col overflow-hidden shadow-xs ${
            activeConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-slate-100 dark:border-border">
            <div className="flex items-center justify-between">
              <h1 className="font-semibold text-lg">Messages</h1>
              <Button size="sm" variant="ghost" className="text-xs text-primary" asChild>
                <Link to="/people">New Chat</Link>
              </Button>
            </div>
            <div className="relative mt-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search conversations..."
                aria-label="Search conversations"
                className="w-full pl-9 pr-4 py-2 bg-[#F6F8FC] dark:bg-background border border-slate-200 dark:border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <ScrollArea className="flex-1">
            {conversations.length === 0 && !activeConversation?.isNew ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center space-y-3">
                <MessageSquare className="w-10 h-10 opacity-20" />
                <div>
                  <p className="text-sm font-medium text-foreground">No conversations yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Connect with classmates in People to start messaging 1:1.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate('/people')}>
                  Discover People
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-border">
                {conversations.map((conv) => {
                  const otherPerson = getOtherParticipant(conv.participants);
                  const unreadCount = conv.unreadCount || 0;
                  const isActive = activeConversation?._id === conv._id;
                  const otherName = otherPerson?.full_name || otherPerson?.username || 'Student';

                  return (
                    <button
                      type="button"
                      key={conv._id}
                      className={`w-full text-left p-4 flex gap-3 cursor-pointer hover:bg-slate-50/80 dark:hover:bg-muted/40 transition-colors ${
                        isActive ? 'bg-primary/[0.06]' : ''
                      }`}
                      onClick={() => setActiveConversation(conv)}
                    >
                      <div className="relative shrink-0">
                        <Avatar className="h-11 w-11 border border-slate-200">
                          <AvatarImage src={otherPerson?.avatar_url} alt={otherName} />
                          <AvatarFallback className="bg-slate-900 text-white text-sm">
                            {otherName.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {otherPerson?.isOnline && !conv.isBlocked && (
                          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline gap-2 mb-0.5">
                          <h4 className={`text-sm truncate ${unreadCount > 0 ? 'font-bold text-foreground' : 'font-medium'}`}>
                            {otherName}
                          </h4>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {getLastMessageDate(conv)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-xs truncate ${unreadCount > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                            {conv.isBlocked ? 'Conversation blocked' : getLastMessageText(conv)}
                          </p>
                          {unreadCount > 0 && (
                            <Badge className="h-5 min-w-5 px-1.5 justify-center text-[10px] rounded-full shrink-0">
                              {unreadCount}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Active Chat Pane */}
        <div
          className={`flex-1 bg-white dark:bg-card border border-slate-200/90 dark:border-border rounded-2xl flex flex-col overflow-hidden shadow-xs ${
            !activeConversation ? 'hidden md:flex' : 'flex'
          }`}
        >
          {activeConversation && activeOther ? (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3 border-b border-slate-100 dark:border-border flex justify-between items-center bg-white dark:bg-card">
                <div className="flex items-center gap-3 min-w-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden -ml-2"
                    aria-label="Back to conversations"
                    onClick={() => setActiveConversation(null)}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </Button>
                  <Link to={`/profile/${activeOther._id}`} className="relative shrink-0">
                    <Avatar className="h-10 w-10 border border-slate-200">
                      <AvatarImage src={activeOther.avatar_url} alt={activeOther.full_name || activeOther.username} />
                      <AvatarFallback className="bg-slate-900 text-white text-sm">
                        {(activeOther.full_name || activeOther.username || 'U').charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {activeOther.isOnline && canMessage && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                    )}
                  </Link>
                  <div className="min-w-0">
                    <Link
                      to={`/profile/${activeOther._id}`}
                      className="font-semibold text-sm hover:text-primary truncate block"
                    >
                      {activeOther.full_name || activeOther.username || 'Student'}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      {peerTyping
                        ? 'Typing...'
                        : activeOther.isOnline
                        ? 'Online'
                        : activeOther.university || (activeOther.username ? `@${activeOther.username}` : 'StudentHub Member')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex text-xs">
                    <Link to={`/profile/${activeOther._id}`}>
                      View Profile
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="Conversation options">
                        <MoreVertical className="w-4 h-4 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link to={`/profile/${activeOther._id}`}>View Student Profile</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleBlockPeer} className="text-destructive">
                        <ShieldAlert className="h-4 w-4 mr-2" />
                        {canMessage ? 'Block User' : 'Toggle Block User'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Messages Feed */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F6F8FC]/40 dark:bg-background/40">
                {hasMore && messages.length > 0 && (
                  <div className="flex justify-center pb-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={loadingOlder}
                      onClick={() =>
                        fetchConversationDetails(activeConversation._id, messages[0].sentAt)
                      }
                    >
                      {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                      Load older messages
                    </Button>
                  </div>
                )}

                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-sm py-12 text-center">
                    <MessageSquare className="h-9 w-9 opacity-20 mb-2" />
                    <p>Say hello to {activeOther.full_name || activeOther.username || 'start the conversation'}.</p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const senderId = msg.sender?._id || msg.sender;
                    const isMe = senderId === myId;
                    const isReadByPeer =
                      isMe &&
                      activeOther?._id &&
                      Array.isArray(msg.readBy) &&
                      msg.readBy.includes(activeOther._id);

                    return (
                      <div key={msg._id || msg.localTempId || idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                            isMe
                              ? 'bg-primary text-primary-foreground rounded-br-sm'
                              : 'bg-white dark:bg-card border border-slate-200/80 text-foreground rounded-bl-sm'
                          } ${msg.failed ? 'opacity-75 border border-destructive' : ''}`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          <div className={`flex items-center gap-1.5 mt-1 text-[10px] opacity-75 ${isMe ? 'justify-end' : 'justify-start'}`}>
                            <span>
                              {new Date(msg.sentAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMe && isReadByPeer && <CheckCheck className="h-3 w-3" aria-label="Read" />}
                          </div>
                        </div>
                        {msg.failed && msg.localTempId && (
                          <button
                            type="button"
                            onClick={() => deliverMessageText(msg.content, msg.localTempId)}
                            className="mt-1 inline-flex items-center gap-1 text-xs text-destructive hover:underline"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry send
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Composer or Privacy/Block Restriction Notice */}
              <div className="p-4 border-t border-slate-100 dark:border-border bg-white dark:bg-card">
                {!canMessage ? (
                  <div className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-muted/60 text-xs text-muted-foreground">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>{blockReason || 'Direct messaging is unavailable for this conversation.'}</span>
                  </div>
                ) : (
                  <form onSubmit={handleSendMessage} className="flex gap-2 items-end">
                    <Textarea
                      value={newMessage}
                      onChange={(e) => {
                        setNewMessage(e.target.value);
                        emitTyping(e.target.value);
                      }}
                      placeholder="Write a message..."
                      className="min-h-[44px] max-h-[120px] resize-none py-2.5 bg-[#F6F8FC] dark:bg-background"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage(e);
                        }
                      }}
                    />
                    <Button
                      type="submit"
                      size="icon"
                      className="h-11 w-11 shrink-0"
                      disabled={!newMessage.trim() || sending}
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
              <MessageSquare className="w-12 h-12 mb-3 opacity-20" />
              <p className="text-sm font-medium text-foreground">Select a conversation</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Choose a chat from the left or discover classmates in People to start a direct conversation.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default MessagingPage;
