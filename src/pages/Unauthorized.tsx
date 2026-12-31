import React from "react";
import { Link } from "react-router-dom";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface UnauthorizedProps {
  title?: string;
  message?: string;
}

export const Unauthorized: React.FC<UnauthorizedProps> = ({
  title = "Access Restricted",
  message = "Your account does not hold the required administrative role or permissions to view this area.",
}) => {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-md w-full text-center space-y-4 rounded-xl border bg-card p-8 shadow-sm">
        <ShieldAlert className="h-12 w-12 text-destructive mx-auto" aria-hidden="true" />
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">{message}</p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Button asChild variant="outline">
            <Link to="/dashboard">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Return to Dashboard
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">Home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
};

export default Unauthorized;
