import { Navigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--canvas)]" role="status" aria-label="Loading workspace session">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  if (!user) {
    // Redirect them to the /auth page, but save the current location they were trying to go to
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const userRole = (user as { role?: string }).role;
    const adminRole = (user as { adminRole?: string | null }).adminRole;
    const govRole = (user as { governanceRole?: string | null }).governanceRole;
    const hasRole =
      (userRole && allowedRoles.includes(userRole)) ||
      (adminRole && allowedRoles.includes(adminRole)) ||
      (govRole && govRole !== "student" && (allowedRoles.includes(govRole) || allowedRoles.includes("admin")));

    if (!hasRole) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-background px-4">
          <div className="max-w-md w-full text-center space-y-4 rounded-xl border bg-card p-8 shadow-sm">
            <ShieldAlert className="h-10 w-10 text-destructive mx-auto" aria-hidden="true" />
            <h1 className="text-xl font-bold">Access Restricted</h1>
            <p className="text-sm text-muted-foreground">
              Your account does not have permission to view this section.
            </p>
            <Button asChild variant="outline">
              <Link to="/dashboard">Return to Dashboard</Link>
            </Button>
          </div>
        </main>
      );
    }
  }

  return <>{children}</>;
};
