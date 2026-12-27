import React, { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MessageSquare, BarChart2, Link as LinkIcon, Settings, AlertTriangle, Bot, Activity, Users, FileText, Maximize2, Minimize2, PanelRightClose } from "lucide-react";
import { ResourcesTab } from "./tabs/ResourcesTab";
import { PollsTab } from "./tabs/PollsTab";
import { QATab } from "./tabs/QATab";
import { SettingsTab } from "./tabs/SettingsTab";
import { AITab } from "./tabs/AITab";
import { ChatTab } from "./tabs/ChatTab";
import { ParticipantsTab } from "./ParticipantsTab";
import { SharedNotesTab } from "./SharedNotesTab";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export const MeetingSidebar = ({
  classroomId,
  isHost,
  isWebinar,
  jitsiApi,
  socket,
  onDuplicate,
  activeTab,
  onTabChange,
  style,
  isExpanded,
  onToggleExpand,
  onCollapse,
}: {
  classroomId: string;
  isHost: boolean;
  isWebinar: boolean;
  jitsiApi?: any;
  socket?: any;
  onDuplicate?: () => void;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  style?: React.CSSProperties;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
}) => {
  const { user } = useAuth();

  const [elapsed, setElapsed] = useState("");
  React.useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setElapsed(`${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [isReporting, setIsReporting] = useState(false);
  const [chatMode, setChatMode] = useState('everyone');

  React.useEffect(() => {
    if (!socket) return;

    const handleAlreadyConnected = () => {
      if (onDuplicate) onDuplicate();
    };
    const handleChatPermissionsChanged = (mode: string) => {
      setChatMode(mode);
    };
    const handleSessionEnded = () => {
      if (!isHost) {
        window.location.href = `/classroom/${classroomId}/recap`;
      }
    };

    socket.on('already_connected', handleAlreadyConnected);
    socket.on('chat_permissions_changed', handleChatPermissionsChanged);
    socket.on('session_ended', handleSessionEnded);

    return () => {
      socket.off('already_connected', handleAlreadyConnected);
      socket.off('chat_permissions_changed', handleChatPermissionsChanged);
      socket.off('session_ended', handleSessionEnded);
    };
  }, [socket, classroomId, isHost, onDuplicate]);

  const handleChatModeChange = (mode: string) => {
    setChatMode(mode);
    if (socket && isHost) {
      socket.emit('update_chat_mode', { classroomId, mode });
    }
  };

  const handleEndSession = () => {
    if (!isHost) return;
    if (socket) {
      socket.emit('end_classroom_session', { classroomId });
    }
    window.location.href = `/classroom/${classroomId}/recap`;
  };

  const handleReport = async () => {
    if (!reportReason.trim() || !user) return;
    setIsReporting(true);
    
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/report`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ reason: reportReason })
      });
      
      if (res.ok) {
        toast.success("Report submitted successfully");
        setReportOpen(false);
        setReportReason("");
      } else {
        toast.error("Failed to submit report");
      }
    } catch {
      toast.error("Failed to submit report");
    } finally {
      setIsReporting(false);
    }
  };

  return (
    <div
      style={style}
      className="w-full h-[var(--sidebar-vh,44vh)] lg:w-[var(--sidebar-width,360px)] lg:h-full border-t lg:border-t-0 lg:border-l bg-background text-foreground flex flex-col shrink-0 transition-[width,height] duration-75"
    >
      <div className="p-3 sm:p-4 border-b shrink-0 flex items-center justify-between gap-2">
        <h3 className="font-semibold flex items-center gap-2 text-sm sm:text-base">
          Session <span className="text-xs bg-muted px-2 py-0.5 rounded border">{elapsed}</span>
        </h3>
        <div className="flex items-center gap-1">
          {onToggleExpand && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={onToggleExpand}
              title={isExpanded ? "Restore compact sidebar size" : "Expand Session & Chat panel"}
            >
              {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
          )}
          {onCollapse && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={onCollapse}
              title="Collapse sidebar to expand video"
            >
              <PanelRightClose className="h-3.5 w-3.5" />
            </Button>
          )}
          {isHost && (
            <Button variant="ghost" size="sm" className="h-7 px-2 text-green-500 hover:text-green-600 hover:bg-green-500/10" title="Engagement Level: High (Based on chat velocity)">
              <Activity className="h-3.5 w-3.5 mr-1 animate-pulse" /> Good
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-7 px-2 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setReportOpen(true)}>
            <AlertTriangle className="h-3.5 w-3.5 mr-1" />
            Report
          </Button>
        </div>
      </div>
      
      <Tabs value={activeTab || undefined} defaultValue="chat" onValueChange={onTabChange} className="flex-1 flex flex-col min-h-0">
        <TabsList className="w-full justify-start rounded-none border-b shrink-0 px-2 h-12 bg-transparent overflow-x-auto hide-scrollbar">
          <TabsTrigger value="chat" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <MessageSquare className="h-4 w-4" /> Chat
          </TabsTrigger>
          <TabsTrigger value="participants" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <Users className="h-4 w-4" /> People
          </TabsTrigger>
          <TabsTrigger value="notes" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <FileText className="h-4 w-4" /> Notes
          </TabsTrigger>
          <TabsTrigger value="ai" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <Bot className="h-4 w-4" /> AI
          </TabsTrigger>
          <TabsTrigger value="resources" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <LinkIcon className="h-4 w-4" /> Resources
          </TabsTrigger>
          <TabsTrigger value="polls" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
            <BarChart2 className="h-4 w-4" /> Polls
          </TabsTrigger>
          {isWebinar && (
            <TabsTrigger value="qa" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
              <MessageSquare className="h-4 w-4" /> Q&A
            </TabsTrigger>
          )}
          {isHost && (
            <TabsTrigger value="settings" className="flex-1 min-w-fit gap-1.5 data-[state=active]:shadow-none data-[state=active]:bg-muted">
              <Settings className="h-4 w-4" /> Settings
            </TabsTrigger>
          )}
        </TabsList>
        
        <div className="flex-1 overflow-y-auto p-4">
          <TabsContent value="chat" className="mt-0 h-full">
            <ChatTab classroomId={classroomId} isHost={isHost} socket={socket} chatMode={chatMode} />
          </TabsContent>
          <TabsContent value="participants" className="mt-0 h-full">
            <ParticipantsTab classroomId={classroomId} isHost={isHost} socket={socket} />
          </TabsContent>
          <TabsContent value="notes" className="mt-0 h-full">
            <SharedNotesTab classroomId={classroomId} socket={socket} />
          </TabsContent>
          <TabsContent value="ai" className="mt-0 h-full">
            <AITab classroomId={classroomId} isHost={isHost} />
          </TabsContent>
          <TabsContent value="resources" className="mt-0 h-full">
            <ResourcesTab classroomId={classroomId} isHost={isHost} />
          </TabsContent>
          <TabsContent value="polls" className="mt-0 h-full">
            <PollsTab classroomId={classroomId} isHost={isHost} />
          </TabsContent>
          {isWebinar && (
            <TabsContent value="qa" className="mt-0 h-full">
              <QATab classroomId={classroomId} isHost={isHost} />
            </TabsContent>
          )}
          {isHost && (
            <TabsContent value="settings" className="mt-0 h-full">
              <SettingsTab
                classroomId={classroomId}
                jitsiApi={jitsiApi}
                chatMode={chatMode}
                handleChatModeChange={handleChatModeChange}
                handleEndSession={handleEndSession}
              />
            </TabsContent>
          )}
        </div>
      </Tabs>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report an Issue</DialogTitle>
            <DialogDescription>Describe any safety or conduct issue to notify platform moderators.</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground mb-4">
              If you are experiencing inappropriate behavior or safety issues in this session, please describe the situation below.
            </p>
            <Textarea 
              placeholder="What happened?" 
              value={reportReason} 
              onChange={e => setReportReason(e.target.value)} 
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)} disabled={isReporting}>Cancel</Button>
            <Button variant="destructive" onClick={handleReport} disabled={isReporting || !reportReason.trim()}>
              {isReporting ? "Submitting..." : "Submit Report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
