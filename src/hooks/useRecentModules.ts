import { useState, useEffect, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  APP_NAV_GROUPS,
  QUICK_JUMP_SUBROUTES,
  isAdminUser,
  isStandaloneRoute,
} from "@/config/navigation";

export interface RecentModuleEntry {
  href: string;
  label: string;
  groupLabel: string;
  visitedAt: number;
}

const MAX_RECENT = 3;
const STORAGE_PREFIX = "studenthub_recent_modules_";

const TRACKABLE_ROUTES = new Map<string, { label: string; groupLabel: string }>();

for (const group of APP_NAV_GROUPS) {
  for (const item of group.items) {
    if (item.href !== "/dashboard" && item.href !== "/search") {
      TRACKABLE_ROUTES.set(item.href, { label: item.label, groupLabel: group.label });
    }
  }
}
for (const sub of QUICK_JUMP_SUBROUTES) {
  if (!TRACKABLE_ROUTES.has(sub.href)) {
    TRACKABLE_ROUTES.set(sub.href, { label: sub.label, groupLabel: sub.groupLabel });
  }
}

export function clearAllRecentModulesStorage() {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Tracks up to 3 recently visited workspace modules per authenticated user.
 * Never persists unauthenticated browsing or exposes history across accounts.
 */
export function useRecentModules() {
  const { user } = useAuth();
  const location = useLocation();
  const storageKey = user?.id ? `${STORAGE_PREFIX}${user.id}` : null;
  const userIsAdmin = isAdminUser(user);

  const [recentModules, setRecentModules] = useState<RecentModuleEntry[]>([]);

  // Load for current authenticated user (never surface admin routes to non-admin accounts)
  useEffect(() => {
    if (!storageKey) {
      setRecentModules([]);
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const safeEntries = userIsAdmin
            ? parsed
            : parsed.filter(
                (item) =>
                  typeof item?.href === "string" &&
                  !item.href.startsWith("/admin") &&
                  !item.href.startsWith("/placement/admin")
              );
          setRecentModules(safeEntries.slice(0, MAX_RECENT));
          return;
        }
      }
    } catch {
      // ignore malformed JSON
    }
    setRecentModules([]);
  }, [storageKey, userIsAdmin]);

  // Record route visit
  useEffect(() => {
    if (!storageKey || isStandaloneRoute(location.pathname)) return;
    if (
      !userIsAdmin &&
      (location.pathname.startsWith("/admin") || location.pathname.startsWith("/placement/admin"))
    ) {
      return;
    }
    const meta = TRACKABLE_ROUTES.get(location.pathname);
    if (!meta) return;

    setRecentModules((prev) => {
      const filtered = prev.filter((item) => item.href !== location.pathname);
      const next: RecentModuleEntry[] = [
        {
          href: location.pathname,
          label: meta.label,
          groupLabel: meta.groupLabel,
          visitedAt: Date.now(),
        },
        ...filtered,
      ].slice(0, MAX_RECENT);

      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, [location.pathname, storageKey, userIsAdmin]);

  const clearRecent = useCallback(() => {
    setRecentModules([]);
    if (storageKey) {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
  }, [storageKey]);

  return { recentModules, clearRecent };
}
