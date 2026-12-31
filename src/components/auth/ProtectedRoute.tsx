import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { Loader2 } from "lucide-react";
import { Unauthorized } from "@/pages/Unauthorized";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
  requiredPermissions?: string[];
  anyPermissions?: string[];
}

const PermissionProtectedGate = ({
  requiredPermissions,
  anyPermissions,
  children,
}: {
  requiredPermissions: string[];
  anyPermissions?: string[];
  children: React.ReactNode;
}) => {
  const { isAdmin, hasPermission, loading } = useAdmin();

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--canvas)]"
        role="status"
        aria-label="Verifying governance permissions"
      >
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  const allOk = requiredPermissions.every((perm) => hasPermission(perm));
  const anyOk = !anyPermissions?.length || anyPermissions.some((perm) => hasPermission(perm));
  const permitted = isAdmin && allOk && anyOk;
  if (!permitted) {
    return <Unauthorized message="You do not hold the specific permission required for this administrative section." />;
  }

  return <>{children}</>;
};

export const ProtectedRoute = ({
  children,
  allowedRoles,
  requiredPermissions,
  anyPermissions,
}: ProtectedRouteProps) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--canvas)]"
        role="status"
        aria-label="Loading workspace session"
      >
        <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  if (!user) {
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
      return <Unauthorized />;
    }
  }

  if ((requiredPermissions && requiredPermissions.length > 0) || (anyPermissions && anyPermissions.length > 0)) {
    return (
      <PermissionProtectedGate requiredPermissions={requiredPermissions || []} anyPermissions={anyPermissions}>
        {children}
      </PermissionProtectedGate>
    );
  }

  return <>{children}</>;
};
