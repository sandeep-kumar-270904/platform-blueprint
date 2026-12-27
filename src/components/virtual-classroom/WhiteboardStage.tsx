import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { Pencil, Square, Circle as CircleIcon, Minus, Type, Eraser, Trash2, Download, Lock } from "lucide-react";
import type { Socket } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const getHeaders = (json = false): Record<string, string> => {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (token && token !== "null" && token !== "undefined") h["Authorization"] = `Bearer ${token}`;
  return h;
};

export interface WhiteboardStroke {
  id: string;
  tool: "pen" | "rect" | "circle" | "line" | "text" | "eraser";
  color: string;
  width: number;
  points?: Array<{ x: number; y: number }>;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;
}

interface WhiteboardStageProps {
  classroomId: string;
  socket: Socket | null;
  isHost: boolean;
  canDraw: boolean;
}

const COLORS = ["#0f172a", "#2563eb", "#059669", "#dc2626", "#d97706", "#7c3aed"];

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  classroomId,
  socket,
  isHost,
  canDraw,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([]);
  const [tool, setTool] = useState<WhiteboardStroke["tool"]>("pen");
  const [color, setColor] = useState("#0f172a");
  const [brushWidth, setBrushWidth] = useState(3);
  const [textInput, setTextInput] = useState("");
  const drawingRef = useRef<WhiteboardStroke | null>(null);

  const renderStrokes = useCallback((list: WhiteboardStroke[], preview?: WhiteboardStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawItem = (s: WhiteboardStroke) => {
      ctx.save();
      ctx.strokeStyle = s.tool === "eraser" ? "#ffffff" : s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.tool === "eraser" ? Math.max(12, s.width * 3) : s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (s.tool === "pen" || s.tool === "eraser") {
        const pts = s.points || [];
        if (pts.length > 0) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
        }
      } else if (s.tool === "line" && s.x1 != null && s.y1 != null && s.x2 != null && s.y2 != null) {
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      } else if (s.tool === "rect" && s.x1 != null && s.y1 != null && s.x2 != null && s.y2 != null) {
        ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
      } else if (s.tool === "circle" && s.x1 != null && s.y1 != null && s.x2 != null && s.y2 != null) {
        const r = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
        ctx.beginPath();
        ctx.arc(s.x1, s.y1, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.tool === "text" && s.text && s.x1 != null && s.y1 != null) {
        ctx.font = `600 ${Math.max(14, s.width * 4)}px sans-serif`;
        ctx.fillText(s.text, s.x1, s.y1);
      }
      ctx.restore();
    };

    list.forEach(drawItem);
    if (preview) drawItem(preview);
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch(`${API_URL}/api/classrooms/${classroomId}/whiteboard`, {
      headers: getHeaders(),
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : { strokes: [] }))
      .then((d) => {
        if (mounted && Array.isArray(d.strokes)) {
          setStrokes(d.strokes);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [classroomId]);

  useEffect(() => {
    renderStrokes(strokes);
  }, [strokes, renderStrokes]);

  useEffect(() => {
    if (!socket) return;
    const onStroke = (payload: { classroomId: string; stroke: WhiteboardStroke }) => {
      if (payload.classroomId !== classroomId || !payload.stroke) return;
      setStrokes((prev) => (prev.some((s) => s.id === payload.stroke.id) ? prev : [...prev.slice(-599), payload.stroke]));
    };
    const onClear = (payload: { classroomId: string }) => {
      if (payload.classroomId !== classroomId) return;
      setStrokes([]);
    };

    socket.on("session:whiteboard-stroke", onStroke);
    socket.on("session:whiteboard-clear", onClear);
    return () => {
      socket.off("session:whiteboard-stroke", onStroke);
      socket.off("session:whiteboard-clear", onClear);
    };
  }, [classroomId, socket]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    return {
      x: Math.round((e.clientX - rect.left) * scaleX),
      y: Math.round((e.clientY - rect.top) * scaleY),
    };
  };

  const persistStroke = async (stroke: WhiteboardStroke) => {
    setStrokes((prev) => [...prev.slice(-599), stroke]);
    socket?.emit("session:whiteboard-stroke", { classroomId, stroke });
    try {
      await fetch(`${API_URL}/api/classrooms/${classroomId}/whiteboard/stroke`, {
        method: "POST",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify({ stroke }),
      });
    } catch {
      // Non-fatal
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const { x, y } = getCoords(e);
    if (tool === "text") {
      const label = textInput.trim();
      if (!label) {
        toast({ title: "Enter label text first", description: "Type text in the whiteboard label box before clicking canvas." });
        return;
      }
      persistStroke({
        id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: "text",
        color,
        width: brushWidth,
        x1: x,
        y1: y,
        text: label,
      });
      setTextInput("");
      return;
    }

    drawingRef.current = {
      id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color,
      width: brushWidth,
      points: [{ x, y }],
      x1: x,
      y1: y,
      x2: x,
      y2: y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canDraw) return;
    const { x, y } = getCoords(e);
    if (drawingRef.current.tool === "pen" || drawingRef.current.tool === "eraser") {
      drawingRef.current.points?.push({ x, y });
    } else {
      drawingRef.current.x2 = x;
      drawingRef.current.y2 = y;
    }
    renderStrokes(strokes, drawingRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !canDraw) return;
    const finished = drawingRef.current;
    drawingRef.current = null;
    persistStroke(finished);
  };

  const handleClear = async () => {
    try {
      const res = await fetch(`${API_URL}/api/classrooms/${classroomId}/whiteboard`, {
        method: "DELETE",
        headers: getHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Only the host can clear the whiteboard");
      setStrokes([]);
      toast({ title: "Whiteboard cleared" });
    } catch (err: any) {
      toast({ title: "Clear blocked", description: err.message, variant: "destructive" });
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `studenthub-whiteboard-${classroomId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-900 rounded-xl overflow-hidden border border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-950 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: "pen", icon: Pencil, label: "Pen" },
            { id: "line", icon: Minus, label: "Line" },
            { id: "rect", icon: Square, label: "Rectangle" },
            { id: "circle", icon: CircleIcon, label: "Circle" },
            { id: "text", icon: Type, label: "Text" },
            { id: "eraser", icon: Eraser, label: "Eraser" },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={tool === item.id ? "default" : "ghost"}
                className="h-8 px-2.5 text-xs"
                disabled={!canDraw}
                onClick={() => setTool(item.id as WhiteboardStroke["tool"])}
                title={item.label}
              >
                <Icon className="h-3.5 w-3.5 mr-1" /> {item.label}
              </Button>
            );
          })}

          {tool === "text" && canDraw && (
            <Input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Label text..."
              className="h-8 w-36 bg-slate-900 border-slate-700 text-xs text-white"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              disabled={!canDraw}
              onClick={() => setColor(swatch)}
              className={`h-5 w-5 rounded-full border-2 transition ${color === swatch ? "border-white scale-110" : "border-slate-600"}`}
              style={{ backgroundColor: swatch }}
              aria-label={`Color ${swatch}`}
            />
          ))}
          <select
            value={brushWidth}
            disabled={!canDraw}
            onChange={(e) => setBrushWidth(Number(e.target.value))}
            className="h-8 rounded bg-slate-900 border border-slate-700 text-xs px-2 text-white"
            aria-label="Brush width"
          >
            <option value={2}>Thin</option>
            <option value={4}>Medium</option>
            <option value={8}>Bold</option>
          </select>

          <Button type="button" size="sm" variant="outline" className="h-8 text-xs border-slate-700 text-slate-200 hover:bg-slate-800" onClick={handleDownloadPng}>
            <Download className="h-3.5 w-3.5 mr-1" /> Export PNG
          </Button>

          {isHost && (
            <Button type="button" size="sm" variant="destructive" className="h-8 text-xs" onClick={handleClear}>
              <Trash2 className="h-3.5 w-3.5 mr-1" /> Clear
            </Button>
          )}
        </div>
      </div>

      <div className="relative flex-1 bg-slate-200 flex items-center justify-center p-2 overflow-hidden">
        {!canDraw && (
          <Badge className="absolute top-3 left-3 z-10 bg-slate-900/80 text-white border-slate-700">
            <Lock className="h-3 w-3 mr-1" /> View-only mode (Host restricted board editing)
          </Badge>
        )}
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`w-full h-full max-w-full max-h-full rounded-lg shadow-inner bg-white touch-none ${
            canDraw ? "cursor-crosshair" : "cursor-default"
          }`}
        />
      </div>
    </div>
  );
};
