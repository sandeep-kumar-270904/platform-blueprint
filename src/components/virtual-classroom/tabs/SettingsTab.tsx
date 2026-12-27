import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Lock, MicOff, MessageSquareOff, UserMinus, Mic, Video, Monitor, PenTool, Smile } from "lucide-react";

import { toast } from "sonner";
import { Input } from "@/components/ui/input";

export const SettingsTab = ({ classroomId, jitsiApi, chatMode, handleChatModeChange, handleEndSession }: { classroomId: string, jitsiApi?: any, chatMode?: string, handleChatModeChange?: any, handleEndSession?: any }) => {
  const [settings, setSettings] = useState<any>({
    chat_enabled: true,
    is_locked: false,
    require_hand_raise: false,
    mute_all: false,
    allow_mic: true,
    allow_camera: true,
    allow_screen_share: true,
    allow_whiteboard: true,
    allow_reactions: true,
  });
  
  const [kickUserId, setKickUserId] = useState("");

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/api/classrooms/${classroomId}`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          credentials: 'include'
        });
        if (res.ok) {
            const data = await res.json();
            if (data?.room_settings) {
              setSettings(data.room_settings);
            }
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchSettings();
  }, [classroomId]);

  const updateSetting = async (key: string, value: boolean) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({ settings: newSettings })
      });
      
      if (!res.ok) throw new Error('Failed to update');
      toast.success("Setting updated");
      
      // Execute Jitsi commands if API is available
      if (jitsiApi) {
        try {
          if (key === 'mute_all' && value) {
            jitsiApi.executeCommand('muteEveryone');
          }
          if (key === 'is_locked') {
            jitsiApi.executeCommand('toggleLobby', value);
          }
        } catch (e) {
          console.error("Jitsi command error", e);
        }
      }
    } catch (error) {
      toast.error("Failed to update setting");
    }
  };
  
  const handleKick = () => {
    if (!kickUserId.trim() || !jitsiApi) return;
    try {
      jitsiApi.executeCommand('kickParticipant', kickUserId);
      toast.success("Participant kicked");
      setKickUserId("");
    } catch (e) {
      toast.error("Failed to kick participant. Ensure ID is correct.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Room Security</h4>
        
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><Lock className="h-4 w-4" /> Lock Room (Lobby)</Label>
            <p className="text-xs text-muted-foreground">Require host approval to join.</p>
          </div>
          <Switch 
            checked={settings.is_locked} 
            onCheckedChange={(v) => updateSetting("is_locked", v)} 
          />
        </div>
      </div>

      <div className="space-y-4">
        <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Participant Controls</h4>
        
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><MessageSquareOff className="h-4 w-4" /> Disable Chat</Label>
            <p className="text-xs text-muted-foreground">Prevent participants from sending messages.</p>
          </div>
          <Switch 
            checked={!settings.chat_enabled} 
            onCheckedChange={(v) => updateSetting("chat_enabled", !v)} 
          />
        </div>
        
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><MicOff className="h-4 w-4" /> Mute Everyone</Label>
            <p className="text-xs text-muted-foreground">Force mute all current participants.</p>
          </div>
          <Switch 
            checked={Boolean(settings.mute_all)} 
            onCheckedChange={(v) => updateSetting("mute_all", v)} 
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><Mic className="h-4 w-4" /> Allow Participant Mic</Label>
            <p className="text-xs text-muted-foreground">Let attendees unmute themselves.</p>
          </div>
          <Switch
            checked={settings.allow_mic !== false}
            onCheckedChange={(v) => updateSetting("allow_mic", v)}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><Video className="h-4 w-4" /> Allow Participant Camera</Label>
            <p className="text-xs text-muted-foreground">Let attendees turn on video.</p>
          </div>
          <Switch
            checked={settings.allow_camera !== false}
            onCheckedChange={(v) => updateSetting("allow_camera", v)}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><Monitor className="h-4 w-4" /> Allow Screen Share</Label>
            <p className="text-xs text-muted-foreground">Allow non-hosts to present their screen.</p>
          </div>
          <Switch
            checked={settings.allow_screen_share !== false}
            onCheckedChange={(v) => updateSetting("allow_screen_share", v)}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><PenTool className="h-4 w-4" /> Allow Whiteboard Drawing</Label>
            <p className="text-xs text-muted-foreground">Allow participants to annotate on the shared board.</p>
          </div>
          <Switch
            checked={settings.allow_whiteboard !== false}
            onCheckedChange={(v) => updateSetting("allow_whiteboard", v)}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-2"><Smile className="h-4 w-4" /> Allow Live Reactions</Label>
            <p className="text-xs text-muted-foreground">Allow emoji reactions on stage.</p>
          </div>
          <Switch
            checked={settings.allow_reactions !== false}
            onCheckedChange={(v) => updateSetting("allow_reactions", v)}
          />
        </div>
      </div>
      
      <div className="space-y-3 pt-4 border-t">
        <h4 className="font-semibold text-sm text-destructive uppercase tracking-wider flex items-center gap-1">
          <UserMinus className="h-4 w-4" /> Moderation
        </h4>
        <p className="text-xs text-muted-foreground">Kick a participant from the room using their Jitsi Participant ID.</p>
        <div className="flex gap-2">
          <Input 
            placeholder="Participant ID" 
            value={kickUserId} 
            onChange={(e) => setKickUserId(e.target.value)} 
            className="flex-1"
          />
          <Button variant="destructive" size="sm" onClick={handleKick}>Kick</Button>
        </div>
      </div>
            <div className="pt-4 border-t">
        <h4 className="font-semibold mb-3">Chat Permissions</h4>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input type="radio" id="chat-everyone" name="chatMode" checked={chatMode === 'everyone'} onChange={() => handleChatModeChange('everyone')} />
            <Label htmlFor="chat-everyone">Everyone can chat</Label>
          </div>
          <div className="flex items-center gap-2">
            <input type="radio" id="chat-hosts" name="chatMode" checked={chatMode === 'hosts_only'} onChange={() => handleChatModeChange('hosts_only')} />
            <Label htmlFor="chat-hosts">Hosts only (Attendees can Direct Message)</Label>
          </div>
          <div className="flex items-center gap-2">
            <input type="radio" id="chat-disabled" name="chatMode" checked={chatMode === 'disabled'} onChange={() => handleChatModeChange('disabled')} />
            <Label htmlFor="chat-disabled">Disabled for Attendees</Label>
          </div>
        </div>
      </div>
      
      <div className="pt-8 mt-4 border-t space-y-4">
        <h4 className="font-semibold text-destructive flex items-center gap-2">Danger Zone</h4>
        <p className="text-sm text-muted-foreground">Ending the session will instantly disconnect all participants and finalize analytics.</p>
        <Button variant="destructive" className="w-full" onClick={handleEndSession}>
          End Session for Everyone
        </Button>
      </div>
    </div>
  );
};
