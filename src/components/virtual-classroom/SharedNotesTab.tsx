import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { FileText, Save, Download, Loader2 } from "lucide-react";
import type { Socket } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const getHeaders = (json = false): Record<string, string> => {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (token && token !== "null" && token !== "undefined") h["Authorization"] = `Bearer ${token}`;
  return h;
};

interface SharedNotesTabProps {
  classroomId: string;
  socket: Socket | null;
}

export const SharedNotesTab: React.FC<SharedNotesTabProps> = ({ classroomId, socket }) => {
  const [notes, setNotes] = useState("");
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch(`${API_URL}/api/classrooms/${classroomId}/notes`, {
      headers: getHeaders(),
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : { sharedNotes: "" }))
      .then((data) => {
        if (mounted) {
          const content = data.sharedNotes || "";
          setNotes(content);
          setSavedSnapshot(content);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [classroomId]);

  useEffect(() => {
    if (!socket) return;
    const onUpdated = (payload: { classroomId: string; sharedNotes: string }) => {
      if (payload.classroomId !== classroomId) return;
      setNotes(payload.sharedNotes || "");
      setSavedSnapshot(payload.sharedNotes || "");
    };
    socket.on("session:notes-updated", onUpdated);
    return () => {
      socket.off("session:notes-updated", onUpdated);
    };
  }, [classroomId, socket]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/notes`, {
        method: "PUT",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify({ sharedNotes: notes }),
      });
      if (!res.ok) throw new Error("Failed to save notes");
      setSavedSnapshot(notes);
      toast({ title: "Session notes saved" });
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleExportMarkdown = () => {
    const blob = new Blob([notes || "# Session Notes\n"], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `classroom-notes-${classroomId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isDirty = notes !== savedSnapshot;

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center text-muted-foreground text-sm">
        <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading shared notes...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <FileText className="h-4 w-4 text-primary" /> Shared Session Notes
        </div>
        <span className="text-[11px] text-muted-foreground">
          {isDirty ? "Unsaved changes" : "Synced"}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Capture collaborative key points, links, and action items. Saved notes remain accessible on the post-session recap page.
      </p>
      <Textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Write structured notes, summary bullet points, or homework links..."
        className="flex-1 min-h-[260px] resize-none text-sm font-mono leading-relaxed"
      />
      <div className="flex items-center justify-between gap-2 pt-1">
        <Button type="button" size="sm" variant="outline" onClick={handleExportMarkdown}>
          <Download className="h-3.5 w-3.5 mr-1.5" /> Export .md
        </Button>
        <Button type="button" size="sm" onClick={handleSave} disabled={saving || !isDirty}>
          <Save className="h-3.5 w-3.5 mr-1.5" /> {saving ? "Saving..." : "Save Notes"}
        </Button>
      </div>
    </div>
  );
};
