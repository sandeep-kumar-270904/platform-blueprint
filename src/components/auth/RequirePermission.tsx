import React from "react";
import { useAdmin } from "@/hooks/useAdmin";

interface RequirePermissionProps {
  permission: string | string[];
  requireAll?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Permission-aware UI gate driven by backend-resolved governance permissions.
 * Suppls/matches backend `requirePermission(...)`; never acts as the security boundary alone.
 */
export const RequirePermission: React.FC<RequirePermissionProps> = ({
  permission,
  requireAll = true,
  fallback = null,
  children,
}) => {
  const { isAdmin, hasPermission, loading } = useAdmin();

  if (loading) return null;
  if (!isAdmin) return <>{fallback}</>;

  const list = Array.isArray(permission) ? permission : [permission];
  const allowed = requireAll
    ? list.every((perm) => hasPermission(perm))
    : list.some((perm) => hasPermission(perm));

  if (!allowed) return <>{fallback}</>;
  return <>{children}</>;
};
