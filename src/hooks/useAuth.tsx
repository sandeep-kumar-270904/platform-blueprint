import { useState, useEffect, createContext, useContext } from "react";
import { clearAllRecentModulesStorage } from "@/hooks/useRecentModules";
import { API_ORIGIN } from "@/lib/api";
import { applyClientUxPreferences, DashboardPreferencesState, OnboardingProgressState, UserUxPreferencesState } from "@/hooks/usePhase9Ux";

export interface User {
  id: string;
  _id?: string;
  email: string;
  username?: string;
  name?: string;
  full_name?: string;
  avatar_url?: string;
  profilePicture?: string;
  role?: 'user' | 'student' | 'recruiter' | 'admin' | string;
  adminRole?: 'super' | 'moderator' | null | string;
  governanceRole?: string | null;
  banned?: boolean;
  isEmailVerified?: boolean;
  university?: string;
  department?: string;
  degree?: string;
  graduation_year?: string;
  bio?: string;
  location?: string;
  interestTags?: string[];
  nonTechnicalSkills?: string[];
  preferredTechnologies?: string[];
  careerInterests?: string[];
  domainsOfInterest?: string[];
  skills?: any[];
  privacySettings?: {
    profileVisibility?: 'public' | 'connections' | 'private';
    showDepartmentYear?: boolean;
    showConnections?: boolean;
    showActivity?: boolean;
    showOnlineStatus?: boolean;
    allowMessagesFrom?: 'everyone' | 'connections' | 'none';
  };
  institutionId?: string | { _id?: string; name?: string } | any;
  recruiterProfile?: {
    verificationStatus?: string;
    companyName?: string;
    [key: string]: any;
  };
  newsPreferences?: {
    categories?: string[];
    sources?: string[];
    keywords?: string[];
    frequency?: string;
    [key: string]: any;
  };
  is_verified_host?: boolean;
  host_verification_status?: string;
  gamification_badges?: any[];
  academicYear?: string;
  semester?: string;
  section?: string;
  batch?: string;
  institutionVerified?: boolean;
  hasCompletedOnboarding?: boolean;
  onboardingPreferences?: any;
  onboardingProgress?: OnboardingProgressState;
  dashboardPreferences?: DashboardPreferencesState;
  userPreferences?: UserUxPreferencesState;
  careerGoal?: any;
  password?: string;
  authProvider?: string;
  created_at?: string;
  user_metadata?: Record<string, any>;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  signIn: (credentials: any) => Promise<any>;
  signUp: (userData: any) => Promise<void>;
  signOut: () => Promise<void>;
  fetchUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = `${API_ORIGIN}/api/auth`;

async function clearOfflineUserState() {
  try {
    if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_AUTH_CACHES" });
    }
    if (typeof window !== "undefined" && "caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((name) =>
            ["upcoming-bookings-cache", "team-hunt-cache", "skill-swap-cache"].includes(name)
          )
          .map((name) => window.caches.delete(name))
      );
    }
    if (typeof indexedDB !== "undefined") {
      // Clear Workbox background sync queue database on logout so queued mutations never replay under another account
      indexedDB.deleteDatabase("workbox-background-sync");
    }
  } catch {
    // Best-effort cleanup
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? window.localStorage.getItem("token") : null
  );
  const [loading, setLoading] = useState(true);

  const fetchUser = async (retryAttempt = 0) => {
    try {
      // Catch token from URL hash (preferred) or query param fallback after OAuth redirect
      let urlToken: string | null = null;
      if (window.location.hash && window.location.hash.includes("token=")) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        urlToken = hashParams.get("token");
      } else if (window.location.search) {
        const urlParams = new URLSearchParams(window.location.search);
        urlToken = urlParams.get("token");
      }

      if (urlToken) {
        localStorage.setItem("token", urlToken);
        setToken(urlToken);
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      const activeToken = urlToken || localStorage.getItem("token");
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (activeToken) headers["Authorization"] = `Bearer ${activeToken}`;

      // Always probe /session so stale/expired tokens fail softly (200 authenticated:false) without 401 console noise
      const res = await fetch(`${API_URL}/session`, {
        headers,
        credentials: "include"
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.user && data?.authenticated !== false) {
          if (data.token) {
            localStorage.setItem("token", data.token);
            setToken(data.token);
          }
          setUser({
            ...data.user,
            id: data.user._id || data.user.id
          });
          if (data.user.userPreferences) {
            applyClientUxPreferences(data.user.userPreferences);
          }
        } else {
          if (activeToken) {
            localStorage.removeItem("token");
            setToken(null);
          }
          setUser(null);
        }
      } else {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("token");
          setToken(null);
        }
        setUser(null);
      }
    } catch (err) {
      if (err instanceof TypeError) {
        if (import.meta.env.MODE !== "test" && retryAttempt < 3) {
          setTimeout(() => {
            fetchUser(retryAttempt + 1);
          }, 2000);
          return;
        }
        console.warn("Auth check skipped: backend server unreachable.");
      } else {
        console.error("Auth check failed", err);
      }
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const signIn = async (credentials: any) => {
    const res = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(credentials)
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 429) throw new Error(data.message || "Too many attempts. Try again later.");
      const err: any = new Error(data.message || "Login failed");
      if (data?.needsReactivation) err.needsReactivation = true;
      throw err;
    }
    if (data.token) {
      localStorage.setItem("token", data.token);
      setToken(data.token);
    }
    setUser(data.user ? { ...data.user, id: data.user._id || data.user.id } : null);
    if (data.user?.userPreferences) {
      applyClientUxPreferences(data.user.userPreferences);
    }
    return data;
  };

  const signUp = async (userData: any) => {
    const res = await fetch(`${API_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(userData)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Registration failed");
    if (data.token) {
      localStorage.setItem("token", data.token);
      setToken(data.token);
    }
    setUser(data.user ? { ...data.user, id: data.user._id || data.user.id } : null);
  };

  const signOut = async () => {
    try {
      await fetch(`${API_URL}/logout`, { method: "POST", credentials: "include" });
    } catch {
      // ignore network failure on logout
    }
    localStorage.removeItem("token");
    sessionStorage.removeItem("email_banner_dismissed");
    clearAllRecentModulesStorage();
    setToken(null);
    setUser(null);
    await clearOfflineUserState();
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, signIn, signUp, signOut, fetchUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
