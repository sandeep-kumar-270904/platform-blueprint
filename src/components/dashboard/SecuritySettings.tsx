import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Eye, EyeOff, KeyRound, Laptop, Loader2, LogOut, Mail, ShieldCheck, Clock } from "lucide-react";
import api from "@/lib/api";
import {
  fetchSecurityOverview,
  revokeOtherSessions,
  revokeSession,
  SecurityOverviewResponse,
} from "@/hooks/usePhase9Ux";

export const SecuritySettings = () => {
  const { user, fetchUser } = useAuth();
  const [overview, setOverview] = useState<SecurityOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const [newEmail, setNewEmail] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const isSocialOnly = user && !user.password && user.authProvider !== "local";

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await fetchSecurityOverview();
      setOverview(data);
    } catch {
      // Fallback silently if unauthenticated
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailLoading(true);
    try {
      await api.post("/settings/request-email-change", {
        newEmail,
        currentPassword: emailCurrentPassword,
      });
      toast.success("Confirmation link sent to your new email address.");
      setNewEmail("");
      setEmailCurrentPassword("");
      loadOverview();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to request email change");
    } finally {
      setEmailLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    setPasswordLoading(true);
    try {
      await api.post("/settings/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully.");
      await fetchUser();
      await loadOverview();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update password");
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await revokeSession(sessionId);
      toast.success("Session revoked.");
      loadOverview();
    } catch {
      toast.error("Failed to revoke session");
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const res = await revokeOtherSessions();
      toast.success(`Revoked ${res.revokedCount} other active session(s).`);
      loadOverview();
    } catch {
      toast.error("Failed to revoke other sessions");
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Security Status & Connected Providers */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" /> Account Security Status
            </span>
            <Badge variant={overview?.accountStatus === "active" ? "secondary" : "destructive"} className="capitalize">
              {overview?.accountStatus || "active"}
            </Badge>
          </CardTitle>
          <CardDescription>
            Authentication provider: <span className="font-medium capitalize text-foreground">{overview?.authProvider || user?.authProvider || "local"}</span>
            {" · "}Email verification:{" "}
            <span className="font-medium text-foreground">{overview?.isEmailVerified ? "Verified" : "Unverified"}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-xs">
          <Badge variant={overview?.connectedProviders.google ? "default" : "outline"}>
            Google {overview?.connectedProviders.google ? "Connected" : "Not linked"}
          </Badge>
          <Badge variant={overview?.connectedProviders.github ? "default" : "outline"}>
            GitHub {overview?.connectedProviders.github ? "Connected" : "Not linked"}
          </Badge>
          <Badge variant={overview?.connectedProviders.linkedin ? "default" : "outline"}>
            LinkedIn {overview?.connectedProviders.linkedin ? "Connected" : "Not linked"}
          </Badge>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Laptop className="h-4 w-4 text-primary" /> Active Sessions ({overview?.sessions?.length || 0})
            </CardTitle>
            <CardDescription>Real authenticated devices with active refresh sessions.</CardDescription>
          </div>
          {(overview?.sessions?.length || 0) > 1 && (
            <Button size="sm" variant="outline" onClick={handleRevokeOthers}>
              <LogOut className="h-3.5 w-3.5 mr-1.5" /> Sign Out Other Devices
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loadingOverview ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading sessions...
            </div>
          ) : (overview?.sessions || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No tracked device sessions yet for this login.</p>
          ) : (
            overview!.sessions.map((s) => (
              <div key={s.sessionId} className="rounded-md border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-medium flex items-center gap-2">
                    {s.deviceBrowser} on {s.deviceOs}
                    {s.isCurrent && <Badge variant="secondary" className="text-[10px]">Current Session</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Region: {s.region} · Last active {new Date(s.lastUsedAt).toLocaleString()}
                  </div>
                </div>
                {!s.isCurrent && (
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleRevokeSession(s.sessionId)}>
                    Revoke
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Password Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" /> {isSocialOnly ? "Set Password" : "Change Password"}
          </CardTitle>
          <CardDescription>Re-authentication is required for local accounts and rolls active session tokens.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md">
            {!isSocialOnly && (
              <div className="space-y-1.5">
                <Label htmlFor="sec-current-pw">Current Password</Label>
                <div className="relative">
                  <Input
                    id="sec-current-pw"
                    type={showCurrent ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-label={showCurrent ? "Hide current password" : "Show current password"}
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-muted-foreground"
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="sec-new-pw">New Password (min 8 chars)</Label>
              <div className="relative">
                <Input
                  id="sec-new-pw"
                  type={showNew ? "text" : "password"}
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showNew ? "Hide new password" : "Show new password"}
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-2.5 text-muted-foreground"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sec-confirm-pw">Confirm New Password</Label>
              <Input
                id="sec-confirm-pw"
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={passwordLoading}>
              {passwordLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Change Email */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" /> Request Email Change
          </CardTitle>
          <CardDescription>Current email: {overview?.email || user?.email || "—"}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleEmailChange} className="space-y-3 max-w-md">
            <div className="space-y-1.5">
              <Label htmlFor="sec-new-email">New Email Address</Label>
              <Input id="sec-new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            </div>
            {!isSocialOnly && (
              <div className="space-y-1.5">
                <Label htmlFor="sec-email-pw">Current Password</Label>
                <Input
                  id="sec-email-pw"
                  type="password"
                  value={emailCurrentPassword}
                  onChange={(e) => setEmailCurrentPassword(e.target.value)}
                  required
                />
              </div>
            )}
            <Button type="submit" variant="outline" disabled={emailLoading}>
              {emailLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Send Confirmation Email
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Recent Security & Login Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" /> Recent Login &amp; Security Activity
          </CardTitle>
          <CardDescription>Recorded security events from your account history.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(overview?.recentActivity || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No security events recorded yet.</p>
          ) : (
            overview!.recentActivity.map((ev) => (
              <div key={ev._id} className="flex items-center justify-between rounded-md border p-2.5">
                <div>
                  <span className="font-medium capitalize">{ev.eventType.replace(/_/g, " ")}</span>
                  <div className="text-muted-foreground line-clamp-1">{ev.userAgent || "Web client"}</div>
                </div>
                <span className="text-muted-foreground shrink-0">{new Date(ev.createdAt).toLocaleString()}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
