import React, { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { API_ORIGIN } from "@/lib/api";
import { RefreshCcw, AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    const msg = error?.message || "";
    const isChunkError =
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("ChunkLoadError");
    if (typeof window !== "undefined") {
      try {
        fetch(`${API_ORIGIN}/api/monitoring/client-error`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            route: window.location?.pathname || "/",
            name: error?.name || "Error",
            message: String(msg || "Unexpected error").slice(0, 180),
            componentHint: String(errorInfo?.componentStack || "").trim().split("\n")[0]?.slice(0, 80) || null,
          }),
        }).catch(() => {});
      } catch {
        // Never allow telemetry failures to interfere with fallback UI
      }
    }
    if (isChunkError && typeof window !== "undefined") {
      try {
        const lastReload = Number(sessionStorage.getItem("sh_chunk_reload_at") || "0");
        if (Date.now() - lastReload > 10000) {
          sessionStorage.setItem("sh_chunk_reload_at", String(Date.now()));
          window.location.reload();
        }
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 bg-red-100 dark:bg-red-900/20 text-red-600 rounded-2xl flex items-center justify-center mb-6">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-3xl font-black tracking-tight mb-3">Something went wrong</h2>
          <p className="text-muted-foreground max-w-md mb-8">
            An unexpected error occurred while loading this page. Our team has been notified.
          </p>
          <Button 
            onClick={() => window.location.reload()}
            className="flex items-center gap-2"
          >
            <RefreshCcw className="h-4 w-4" /> Try Again
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
