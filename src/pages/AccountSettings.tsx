import React, { useState, useEffect } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Download, AlertTriangle, CheckCircle2, Mail, PauseCircle, ShieldAlert, Clock, RotateCcw } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { SettingsLayout } from "./SettingsLayout";
import { formatRegionalDateTime } from "@/lib/dateFormat";
import {
  AccountLifecycleState,
  cancelAccountDeletionRequest,
  deactivateAccount,
  deleteAccountWithAuth,
  fetchAccountLifecycleStatus,
  requestAccountDeletion,
} from "@/hooks/usePhase9Ux";

export default function AccountSettings() {
  const { user } = useAuth();
  const [exportLoading, setExportLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deactivateLoading, setDeactivateLoading] = useState(false);
  const [deactivateConfirmText, setDeactivateConfirmText] = useState("");
  const [deactivatePassword, setDeactivatePassword] = useState("");
  const [deactivateReason, setDeactivateReason] = useState("");
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);

  // Account Lifecycle & 14-day scheduled deletion request
  const [lifecycle, setLifecycle] = useState<AccountLifecycleState | null>(null);
  const [showScheduleDelForm, setShowScheduleDelForm] = useState(false);
  const [schedEmail, setSchedEmail] = useState("");
  const [schedPassword, setSchedPassword] = useState("");
  const [schedReason, setSchedReason] = useState("");
  const [schedLoading, setSchedLoading] = useState(false);
  const [cancellingDel, setCancellingDel] = useState(false);

  // Referral State
  const [companies, setCompanies] = useState<any[]>([]);
  const [referrerProfiles, setReferrerProfiles] = useState<any[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);

  // New Profile Form State
  const [selectedCompany, setSelectedCompany] = useState("");
  const [role, setRole] = useState("");
  const [batchYear, setBatchYear] = useState(new Date().getFullYear());
  const [note, setNote] = useState("");
  const [limit, setLimit] = useState(5);
  const [isOptingIn, setIsOptingIn] = useState(false);

  useEffect(() => {
    const buildHeaders = (withJson = false): Record<string, string> => {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      return {
        ...(withJson ? { 'Content-Type': 'application/json' } : {}),
        ...(token && token !== 'null' && token !== 'undefined' ? { Authorization: `Bearer ${token}` } : {}),
      };
    };

    const fetchReferralData = async () => {
      try {
        const headers = buildHeaders(false);
        const [compRes, profRes] = await Promise.all([
          fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/interview-prep/companies`, {
            headers,
            credentials: 'include',
          }),
          fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/placement-referrals/my-profile`, {
            headers,
            credentials: 'include',
          })
        ]);
        
        if (compRes.ok) {
          const compData = await compRes.json();
          setCompanies(compData);
        }
        if (profRes.ok) {
          const profData = await profRes.json();
          setReferrerProfiles(profData);
        }
      } catch (err) {
        console.error("Failed to fetch referral data", err);
      } finally {
        setLoadingProfiles(false);
      }
    };
    fetchReferralData();
    fetchAccountLifecycleStatus().then(setLifecycle).catch(() => {});
  }, []);

  const handleOptIn = async () => {
    if (!selectedCompany || !role || !batchYear) {
      toast.error("Please fill required fields (Company, Role, Batch Year)");
      return;
    }
    setIsOptingIn(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token && token !== 'null' && token !== 'undefined' ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/placement-referrals/opt-in`, {
        method: 'POST',
        headers: authHeaders,
        credentials: 'include',
        body: JSON.stringify({
          company: selectedCompany,
          role,
          batch_year: batchYear,
          note,
          limit,
          is_active: true
        })
      });
      if (!res.ok) throw new Error("Failed to opt in");
      const newProfile = await res.json();
      
      // Update local state (if it already exists, replace, else add)
      setReferrerProfiles(prev => {
        const exists = prev.find(p => p.company?._id === selectedCompany || p.company === selectedCompany);
        if (exists) {
          return prev.map(p => (p._id === newProfile._id ? newProfile : p));
        }
        // fetch full company details to mock populate
        const comp = companies.find(c => c._id === selectedCompany);
        return [...prev, { ...newProfile, company: comp }];
      });
      toast.success("Successfully joined the Referral Network!");
      setSelectedCompany("");
      setRole("");
      setNote("");
    } catch (e) {
      toast.error("Failed to opt in");
    } finally {
      setIsOptingIn(false);
    }
  };
  
  const toggleProfileStatus = async (profileId: string, currentStatus: boolean) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      // For simplicity, we can pass the company id to the same route
      const profile = referrerProfiles.find(p => p._id === profileId);
      if (!profile) return;
      
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/placement-referrals/opt-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && token !== 'null' && token !== 'undefined' ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          company: profile.company._id || profile.company,
          is_active: !currentStatus
        })
      });
      if (!res.ok) throw new Error("Failed to update status");
      const updated = await res.json();
      setReferrerProfiles(prev => prev.map(p => p._id === profileId ? { ...p, is_active: !currentStatus } : p));
      toast.success(currentStatus ? "Paused referrals" : "Resumed referrals");
    } catch (err) {
      toast.error("Failed to update status");
    }
  };

  const handleExportData = async () => {
    setExportLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/users/me/export`, {
        headers: token && token !== 'null' && token !== 'undefined' ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error("Export failed");
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-activity.json';
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Data export downloaded successfully");
    } catch (e) {
      toast.error("Failed to export data");
    } finally {
      setExportLoading(false);
    }
  };

  const requiresLocalPassword = (user as any)?.authProvider === "local" || !(user as any)?.authProvider;

  const handleDeactivateAccount = async () => {
    if (deactivateConfirmText.trim().toUpperCase() !== "DEACTIVATE") {
      toast.error("Please type DEACTIVATE to confirm");
      return;
    }
    if (requiresLocalPassword && !deactivatePassword) {
      toast.error("Please enter your current password to deactivate your account");
      return;
    }
    setDeactivateLoading(true);
    try {
      await deactivateAccount({
        confirmText: deactivateConfirmText,
        currentPassword: deactivatePassword || undefined,
        reason: deactivateReason || undefined,
      });
      localStorage.removeItem("token");
      localStorage.removeItem("accessToken");
      toast.success("Account deactivated. You can reactivate anytime by signing back in.");
      setTimeout(() => (window.location.href = "/auth"), 900);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || "Failed to deactivate account");
    } finally {
      setDeactivateLoading(false);
    }
  };

  const handleRequestScheduledDeletion = async () => {
    if (schedEmail !== user?.email) {
      toast.error("Confirmation email does not match");
      return;
    }
    if (requiresLocalPassword && !schedPassword) {
      toast.error("Please enter your current password to schedule account deletion");
      return;
    }
    setSchedLoading(true);
    try {
      const res = await requestAccountDeletion({
        email: schedEmail,
        currentPassword: schedPassword || undefined,
        reason: schedReason.trim() || undefined,
      });
      setLifecycle((prev) => ({
        accountStatus: "deletion_requested",
        deactivatedAt: prev?.deactivatedAt || null,
        deactivationReason: prev?.deactivationReason || "",
        deletionRequestStatus: res.deletionRequestStatus,
        deletionRequestedAt: res.deletionRequestedAt,
        deletionScheduledFor: res.deletionScheduledFor,
        deletionRequestReason: res.deletionRequestReason,
      }));
      setShowScheduleDelForm(false);
      setSchedEmail("");
      setSchedPassword("");
      setSchedReason("");
      toast.success("Deletion request submitted with a 14-day recovery window.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to request deletion");
    } finally {
      setSchedLoading(false);
    }
  };

  const handleCancelScheduledDeletion = async () => {
    setCancellingDel(true);
    try {
      await cancelAccountDeletionRequest();
      setLifecycle((prev) =>
        prev
          ? {
              ...prev,
              accountStatus: prev.deactivatedAt ? "deactivated" : "active",
              deletionRequestStatus: "cancelled",
              deletionScheduledFor: null,
            }
          : prev
      );
      toast.success("Scheduled deletion request cancelled. Your account remains active.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to cancel deletion request");
    } finally {
      setCancellingDel(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteEmail !== user?.email) {
      toast.error("Email does not match");
      return;
    }
    if (requiresLocalPassword && !deletePassword) {
      toast.error("Please enter your current password to confirm permanent deletion");
      return;
    }
    setDeleteLoading(true);
    try {
      await deleteAccountWithAuth({
        email: deleteEmail,
        currentPassword: deletePassword || undefined,
      });
      localStorage.removeItem("token");
      localStorage.removeItem("accessToken");
      toast.success("Account anonymized successfully");
      setTimeout(() => (window.location.href = "/"), 1000);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || "Failed to delete account");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/auth/resend-verification`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to resend verification email");
      toast.success(data.message || "Verification email sent!");
    } catch (e: any) {
      toast.error(e?.message || "Failed to send verification email");
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium">Account Settings</h3>
          <p className="text-sm text-muted-foreground">
            Manage your account security, email verification, and data.
          </p>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-2"><Mail className="h-4 w-4 text-primary" /> Email Verification</span>
                {user?.isEmailVerified ? (
                  <Badge variant="secondary" className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-amber-600 border-amber-400">
                    Pending Verification
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                Primary account email: <span className="font-medium text-foreground">{user?.email || "—"}</span>
              </CardDescription>
            </CardHeader>
            {!user?.isEmailVerified && (
              <CardContent>
                <p className="text-xs text-muted-foreground mb-3">
                  Confirm your email address to receive session reminders, classroom invitations, and security alerts.
                </p>
                <Button variant="outline" size="sm" onClick={handleResendVerification} disabled={resendLoading}>
                  {resendLoading && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
                  Resend Verification Email
                </Button>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Data Export</CardTitle>
              <CardDescription>Download a copy of your community activity and repair & maintenance requests.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={handleExportData} disabled={exportLoading}>
                {exportLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
                Download My Activity
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Placement Referral Program</CardTitle>
              <CardDescription>Opt-in to refer students for roles at your current or past companies.</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingProfiles ? (
                <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading profiles...</div>
              ) : (
                <div className="space-y-6">
                  {referrerProfiles.length > 0 && (
                    <div className="space-y-4">
                      <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Your Active Profiles</h3>
                      <div className="grid gap-4">
                        {referrerProfiles.map(profile => (
                          <div key={profile._id} className="p-4 border rounded-lg flex justify-between items-center bg-gray-50/50">
                            <div>
                              <div className="font-bold text-lg">{profile.company?.name || 'Company'}</div>
                              <div className="text-sm text-muted-foreground">{profile.role} • Batch of {profile.batch_year}</div>
                              <div className="text-xs text-muted-foreground mt-1">Limit: {profile.limit} requests at a time</div>
                            </div>
                            <Button 
                              variant={profile.is_active ? "default" : "secondary"}
                              onClick={() => toggleProfileStatus(profile._id, profile.is_active)}
                            >
                              {profile.is_active ? "Active" : "Paused"}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-4 border rounded-lg space-y-4 bg-primary/5">
                    <h3 className="font-semibold">Add New Referral Profile</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Company</label>
                        <select 
                          className="w-full p-2 border rounded-md"
                          value={selectedCompany}
                          onChange={e => setSelectedCompany(e.target.value)}
                        >
                          <option value="">Select a company</option>
                          {companies.map(c => (
                            <option key={c._id} value={c._id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Role (e.g. SDE I)</label>
                        <Input value={role} onChange={e => setRole(e.target.value)} placeholder="Software Engineer" />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Batch Year</label>
                        <Input type="number" value={batchYear} onChange={e => setBatchYear(parseInt(e.target.value) || 2024)} />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Max Active Requests</label>
                        <Input type="number" value={limit} onChange={e => setLimit(parseInt(e.target.value) || 5)} />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium">Note to Students (Optional)</label>
                      <Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Happy to refer, please include your portfolio." />
                    </div>

                    <Button onClick={handleOptIn} disabled={isOptingIn || !selectedCompany || !role}>
                      {isOptingIn && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Opt-in as Referrer
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Deactivate Account (Reversible) */}
          <Card className="border-amber-500/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <PauseCircle className="h-5 w-5" /> Temporary Account Deactivation
              </CardTitle>
              <CardDescription>
                Take a break from StudentHub. Your profile is hidden from discovery and search, and all active sessions are signed out. Sign in again anytime to reactivate cleanly.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!showDeactivateConfirm ? (
                <Button variant="outline" onClick={() => setShowDeactivateConfirm(true)}>
                  Deactivate Account
                </Button>
              ) : (
                <div className="space-y-4 p-4 border rounded-lg bg-amber-500/5 border-amber-500/20">
                  <p className="text-sm font-medium">
                    Type <strong>DEACTIVATE</strong> to pause your account cleanly.
                  </p>
                  <Input
                    value={deactivateConfirmText}
                    onChange={(e) => setDeactivateConfirmText(e.target.value)}
                    placeholder="Type DEACTIVATE"
                  />
                  {requiresLocalPassword && (
                    <Input
                      type="password"
                      value={deactivatePassword}
                      onChange={(e) => setDeactivatePassword(e.target.value)}
                      placeholder="Current password (required)"
                    />
                  )}
                  <Input
                    value={deactivateReason}
                    onChange={(e) => setDeactivateReason(e.target.value)}
                    placeholder="Optional reason (e.g., Taking a semester break)"
                  />
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setShowDeactivateConfirm(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={handleDeactivateAccount}
                      disabled={deactivateLoading || deactivateConfirmText.trim().toUpperCase() !== "DEACTIVATE"}
                    >
                      {deactivateLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Confirm Deactivation
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Scheduled Deletion Request (14-Day Cancellation Period) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-primary" /> Account Lifecycle &amp; Deletion Requests
                </span>
                <Badge
                  variant={lifecycle?.deletionRequestStatus === "pending" ? "destructive" : "secondary"}
                  className="capitalize"
                >
                  {lifecycle?.deletionRequestStatus === "pending"
                    ? "Deletion Pending (14-Day Window)"
                    : (lifecycle?.accountStatus || "active").replace(/_/g, " ")}
                </Badge>
              </CardTitle>
              <CardDescription>
                Request permanent account deletion with a 14-day cancellation and recovery period, or cancel an active request.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {lifecycle?.deletionRequestStatus === "pending" ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3 text-sm">
                  <p className="font-medium text-destructive">
                    Account Deletion Scheduled
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Requested:{" "}
                    {lifecycle.deletionRequestedAt
                      ? formatRegionalDateTime(lifecycle.deletionRequestedAt)
                      : "Recently"}{" "}
                    · Scheduled completion:{" "}
                    {lifecycle.deletionScheduledFor
                      ? formatRegionalDateTime(lifecycle.deletionScheduledFor)
                      : "In 14 days"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    When finalized, personal identifiers are anonymized while shared community discussions remain attributed to "Deleted User". You can cancel anytime before completion.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancelScheduledDeletion}
                    disabled={cancellingDel}
                  >
                    {cancellingDel ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4 mr-2" />
                    )}
                    Cancel Deletion Request
                  </Button>
                </div>
              ) : !showScheduleDelForm ? (
                <Button variant="outline" onClick={() => setShowScheduleDelForm(true)}>
                  Request Scheduled Deletion (14-Day Grace)
                </Button>
              ) : (
                <div className="space-y-3 rounded-lg border p-4 bg-muted/20">
                  <p className="text-xs text-muted-foreground">
                    Your account remains accessible during the 14-day grace window so you can cancel if you change your mind, or administrators can review pending deletion requests.
                  </p>
                  <Input
                    value={schedEmail}
                    onChange={(e) => setSchedEmail(e.target.value)}
                    placeholder={`Confirm email (${user?.email || "your@email"})`}
                  />
                  {requiresLocalPassword && (
                    <Input
                      type="password"
                      value={schedPassword}
                      onChange={(e) => setSchedPassword(e.target.value)}
                      placeholder="Current password (required)"
                    />
                  )}
                  <Input
                    value={schedReason}
                    onChange={(e) => setSchedReason(e.target.value)}
                    placeholder="Optional reason for leaving"
                  />
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setShowScheduleDelForm(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={handleRequestScheduledDeletion}
                      disabled={schedLoading || schedEmail !== user?.email}
                    >
                      {schedLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Submit Deletion Request
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Delete Account (Immediate Permanent Closure + Anonymization) */}
          <Card className="border-destructive/30">
            <CardHeader>
              <CardTitle className="text-destructive flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Danger Zone — Delete Account</CardTitle>
              <CardDescription>
                Permanently close your account. Your login, personal credentials, and active sessions are revoked. Shared community discussions, study group records, and mentorship attribution are anonymized as "Deleted User" to preserve campus integrity.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!showDeleteConfirm ? (
                <Button variant="destructive" onClick={() => setShowDeleteConfirm(true)}>Delete Account Permanently</Button>
              ) : (
                <div className="space-y-4 p-4 border rounded-lg bg-destructive/5 border-destructive/20">
                  <div className="flex items-start gap-2 text-xs text-muted-foreground">
                    <ShieldAlert className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                    <span>This action cannot be undone. Re-authentication is required before closure.</span>
                  </div>
                  <p className="text-sm font-medium">Please type <strong>{user?.email}</strong> to confirm.</p>
                  <Input 
                    value={deleteEmail} 
                    onChange={e => setDeleteEmail(e.target.value)} 
                    placeholder="Enter your email"
                  />
                  {requiresLocalPassword && (
                    <Input
                      type="password"
                      value={deletePassword}
                      onChange={e => setDeletePassword(e.target.value)}
                      placeholder="Enter your current password"
                    />
                  )}
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>Cancel</Button>
                    <Button variant="destructive" onClick={handleDeleteAccount} disabled={deleteLoading || deleteEmail !== user?.email}>
                      {deleteLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Confirm Permanent Deletion
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </SettingsLayout>
  );
}
