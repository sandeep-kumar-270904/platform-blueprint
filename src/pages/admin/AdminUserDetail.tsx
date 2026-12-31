import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserCog,
  UserX,
} from "lucide-react";
import {
  assignGovernanceRole,
  fetchGovernanceUserDetail,
  fetchPublicInstitutionalConfig,
  fetchRbacMatrix,
  GovernanceUserRow,
  InstitutionalStructure,
  reactivateGovernanceUser,
  revokeAdminAccess,
  suspendGovernanceUser,
  updateGovernanceUserProfile,
  updateUserCapabilities,
  verifyGovernanceUser,
} from "@/hooks/useAdminGovernance";
import { useAdmin } from "@/hooks/useAdmin";
import { toast } from "sonner";

const AdminUserDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useAdmin();

  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchGovernanceUserDetail>> | null>(null);
  const [institutionCfg, setInstitutionCfg] = useState<InstitutionalStructure | null>(null);
  const [rbacData, setRbacData] = useState<Awaited<ReturnType<typeof fetchRbacMatrix>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable administrative profile fields
  const [profileForm, setProfileForm] = useState({
    full_name: "",
    department: "",
    academicYear: "",
    batch: "",
    section: "",
    registrationNumber: "",
    degree: "",
    university: "",
    graduation_year: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Confirmation modals
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyHostToo, setVerifyHostToo] = useState(false);
  const [verifyNote, setVerifyNote] = useState("");

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");

  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [reactivateNote, setReactivateNote] = useState("");

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState("student");
  const [selectedCustomPerms, setSelectedCustomPerms] = useState<string[]>([]);
  const [assignedDepartment, setAssignedDepartment] = useState("");

  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [userRes, instRes, rbacRes] = await Promise.all([
        fetchGovernanceUserDetail(id),
        fetchPublicInstitutionalConfig().catch(() => null),
        fetchRbacMatrix().catch(() => null),
      ]);
      setDetail(userRes);
      if (instRes) setInstitutionCfg(instRes);
      if (rbacRes) setRbacData(rbacRes);

      const u = userRes.user;
      setProfileForm({
        full_name: u.full_name || "",
        department: u.department || "",
        academicYear: u.academicYear || "",
        batch: u.batch || "",
        section: u.section || "",
        registrationNumber: u.registrationNumber || "",
        degree: u.degree || "",
        university: u.university || "",
        graduation_year: u.graduation_year ? String(u.graduation_year) : "",
      });
      setSelectedRole(u.resolvedGovernanceRole || "student");
      setSelectedCustomPerms(u.customPermissions || []);
      setAssignedDepartment(u.department || "");
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to inspect user account.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      setSavingProfile(true);
      await updateGovernanceUserProfile(id, {
        full_name: profileForm.full_name,
        department: profileForm.department,
        academicYear: profileForm.academicYear,
        batch: profileForm.batch,
        section: profileForm.section,
        registrationNumber: profileForm.registrationNumber,
        degree: profileForm.degree,
        university: profileForm.university,
        graduation_year: profileForm.graduation_year ? Number(profileForm.graduation_year) : null,
      });
      toast.success("Administrative profile fields updated.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update profile fields.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmVerify = async () => {
    if (!id) return;
    try {
      await verifyGovernanceUser(id, verifyHostToo, verifyNote.trim());
      toast.success("User verification updated.");
      setVerifyOpen(false);
      setVerifyNote("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Verification failed.");
    }
  };

  const handleConfirmSuspend = async () => {
    if (!id || suspendReason.trim().length < 3) {
      toast.error("Please provide a clear suspension reason (at least 3 characters).");
      return;
    }
    try {
      await suspendGovernanceUser(id, suspendReason.trim());
      toast.success("Account suspended.");
      setSuspendOpen(false);
      setSuspendReason("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Suspension failed.");
    }
  };

  const handleConfirmReactivate = async () => {
    if (!id) return;
    try {
      await reactivateGovernanceUser(id, reactivateNote.trim());
      toast.success("Account reactivated.");
      setReactivateOpen(false);
      setReactivateNote("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Reactivation failed.");
    }
  };

  const handleCapabilityToggle = async (key: keyof GovernanceUserRow, val: boolean) => {
    if (!id) return;
    try {
      await updateUserCapabilities(id, { [key]: val });
      toast.success("Capability updated.");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Capability update failed.");
    }
  };

  const handleSaveRole = async () => {
    if (!id) return;
    try {
      await assignGovernanceRole(id, {
        governanceRole: selectedRole,
        customPermissions: selectedCustomPerms,
        department: assignedDepartment,
      });
      toast.success(`Role updated to ${selectedRole}.`);
      setRoleModalOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Role update blocked.");
    }
  };

  const handleConfirmRevoke = async () => {
    if (!id) return;
    try {
      await revokeAdminAccess(id, revokeReason.trim());
      toast.success("Administrative role revoked.");
      setRevokeOpen(false);
      setRevokeReason("");
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to revoke administrative access.");
    }
  };

  const user = detail?.user;
  const canEditProfile = hasPermission("manage_users");
  const canVerify = hasPermission("verify_profiles");
  const canAssignRoles = hasPermission("assign_roles");
  const actorPerms = new Set(rbacData?.actorPermissions || []);

  const deptOptions = institutionCfg?.departments || [];
  const yearOptions = institutionCfg?.academicYears || [];
  const batchOptions = institutionCfg?.batches || [];
  const sectionOptions = institutionCfg?.sections || [];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-12 space-y-6 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b">
          <div>
            <Button variant="ghost" size="sm" className="-ml-2 mb-1" asChild>
              <Link to="/admin?section=users">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to User Governance Directory
              </Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <UserCog className="h-6 w-6 text-primary" />
              User Administration &amp; Account Inspection
            </h1>
            <p className="text-sm text-muted-foreground">
              Privacy-scoped administrative profile view. Private messages, passwords, and API keys are never exposed.
            </p>
          </div>
          {user && (
            <div className="flex flex-wrap gap-2">
              {canVerify && !user.institutionVerified && (
                <Button size="sm" variant="outline" onClick={() => setVerifyOpen(true)}>
                  <UserCheck className="h-4 w-4 mr-1.5" /> Verify Profile
                </Button>
              )}
              {canAssignRoles && (
                <Button size="sm" variant="outline" onClick={() => setRoleModalOpen(true)}>
                  <KeyRound className="h-4 w-4 mr-1.5" /> Role &amp; Permissions
                </Button>
              )}
              {hasPermission("roles.manage") && user.resolvedGovernanceRole !== "student" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-amber-700 border-amber-400"
                  onClick={() => setRevokeOpen(true)}
                >
                  <ShieldOff className="h-4 w-4 mr-1.5" /> Revoke Role
                </Button>
              )}
              {canEditProfile &&
                (user.banned ? (
                  <Button size="sm" variant="secondary" onClick={() => setReactivateOpen(true)}>
                    Reactivate Account
                  </Button>
                ) : (
                  <Button size="sm" variant="destructive" onClick={() => setSuspendOpen(true)}>
                    <UserX className="h-4 w-4 mr-1.5" /> Suspend Account
                  </Button>
                ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-muted-foreground animate-pulse">
            Loading user governance details...
          </div>
        ) : errorMsg || !user ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
              <p className="font-medium text-destructive">{errorMsg || "User account unavailable."}</p>
              <Button variant="outline" asChild>
                <Link to="/admin?section=users">Return to Directory</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* 1. Profile + 3. Verification + 4. Account Status Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Section 1: Profile */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">1. Profile</CardTitle>
                  <CardDescription>Core identity and governance role</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground block">Full Name</span>
                    <span className="font-semibold">{user.full_name || "Unnamed User"}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Email Address</span>
                    <span className="font-medium break-all">{user.email}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Username / Reg #</span>
                    <span>
                      @{user.username || "unset"} • {user.registrationNumber || "No Reg #"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <Badge variant={user.resolvedGovernanceRole !== "student" ? "default" : "secondary"}>
                      {rbacData?.roles?.[user.resolvedGovernanceRole]?.label || user.resolvedGovernanceRole}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Registered {user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Section 3: Verification */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">3. Verification</CardTitle>
                  <CardDescription>Institutional &amp; host verification status</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Email Verification</span>
                    <Badge variant={user.isEmailVerified ? "default" : "outline"}>
                      {user.isEmailVerified ? "Verified" : "Unverified"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Institution Profile</span>
                    <Badge className={user.institutionVerified ? "bg-emerald-600" : ""} variant={user.institutionVerified ? "default" : "outline"}>
                      {user.institutionVerified ? "Verified" : "Pending / Unverified"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Classroom Host Status</span>
                    <Badge variant="outline" className="capitalize">
                      {user.host_verification_status || (user.is_verified_host ? "verified" : "unverified")}
                    </Badge>
                  </div>
                  {user.institutionVerifiedAt && (
                    <p className="text-xs text-muted-foreground">
                      Verified on {new Date(user.institutionVerifiedAt).toLocaleString()}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Section 4: Account Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">4. Account Status</CardTitle>
                  <CardDescription>Standing &amp; active restrictions</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Account State</span>
                    {user.banned ? (
                      <Badge variant="destructive">Suspended</Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-500 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </div>
                  {user.banned && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-xs">
                      <span className="font-semibold block">Suspension Reason:</span>
                      <span>{user.suspensionReason || "Suspended by governance"}</span>
                      {user.suspendedAt && (
                        <span className="block text-muted-foreground mt-1">
                          At {new Date(user.suspendedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    Last Active: {detail.activitySummary.lastActiveAt ? new Date(detail.activitySummary.lastActiveAt).toLocaleString() : "No recent activity"}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Section 2: Academic Information (Editable Permitted Administrative Fields) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-primary" />
                  2. Academic Information
                </CardTitle>
                <CardDescription>
                  Permitted administrative academic fields backed by configured institutional structures.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-user-fullname">Display / Full Name</Label>
                    <Input
                      id="admin-user-fullname"
                      disabled={!canEditProfile}
                      value={profileForm.full_name}
                      onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-user-regnum">Registration Number</Label>
                    <Input
                      id="admin-user-regnum"
                      disabled={!canEditProfile}
                      value={profileForm.registrationNumber}
                      onChange={(e) => setProfileForm({ ...profileForm, registrationNumber: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Department</Label>
                    {deptOptions.length > 0 ? (
                      <Select
                        disabled={!canEditProfile}
                        value={profileForm.department || "__none__"}
                        onValueChange={(v) => setProfileForm({ ...profileForm, department: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select department" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Unassigned</SelectItem>
                          {deptOptions.map((d) => (
                            <SelectItem key={d.code} value={d.code}>
                              {d.code} — {d.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        disabled={!canEditProfile}
                        value={profileForm.department}
                        onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Academic Year</Label>
                    {yearOptions.length > 0 ? (
                      <Select
                        disabled={!canEditProfile}
                        value={profileForm.academicYear || "__none__"}
                        onValueChange={(v) => setProfileForm({ ...profileForm, academicYear: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select academic year" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Unassigned</SelectItem>
                          {yearOptions.map((y) => (
                            <SelectItem key={y} value={y}>
                              {y}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        disabled={!canEditProfile}
                        value={profileForm.academicYear}
                        onChange={(e) => setProfileForm({ ...profileForm, academicYear: e.target.value })}
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Batch</Label>
                    {batchOptions.length > 0 ? (
                      <Select
                        disabled={!canEditProfile}
                        value={profileForm.batch || "__none__"}
                        onValueChange={(v) => setProfileForm({ ...profileForm, batch: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select batch" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Unassigned</SelectItem>
                          {batchOptions.map((b) => (
                            <SelectItem key={b.label} value={b.label}>
                              {b.label} ({b.graduationYear})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        disabled={!canEditProfile}
                        value={profileForm.batch}
                        onChange={(e) => setProfileForm({ ...profileForm, batch: e.target.value })}
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Section</Label>
                    {sectionOptions.length > 0 ? (
                      <Select
                        disabled={!canEditProfile}
                        value={profileForm.section || "__none__"}
                        onValueChange={(v) => setProfileForm({ ...profileForm, section: v === "__none__" ? "" : v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select section" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Unassigned</SelectItem>
                          {sectionOptions.map((s) => (
                            <SelectItem key={s} value={s}>
                              Section {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        disabled={!canEditProfile}
                        value={profileForm.section}
                        onChange={(e) => setProfileForm({ ...profileForm, section: e.target.value })}
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-user-degree">Program / Degree</Label>
                    <Input
                      id="admin-user-degree"
                      disabled={!canEditProfile}
                      value={profileForm.degree}
                      onChange={(e) => setProfileForm({ ...profileForm, degree: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-user-gradyear">Graduation Year</Label>
                    <Input
                      id="admin-user-gradyear"
                      type="number"
                      disabled={!canEditProfile}
                      value={profileForm.graduation_year}
                      onChange={(e) => setProfileForm({ ...profileForm, graduation_year: e.target.value })}
                    />
                  </div>
                  {canEditProfile && (
                    <div className="flex items-end">
                      <Button type="submit" disabled={savingProfile} className="w-full sm:w-auto">
                        <Save className="h-4 w-4 mr-1.5" />
                        {savingProfile ? "Saving..." : "Save Administrative Fields"}
                      </Button>
                    </div>
                  )}
                </form>

                {canEditProfile && (
                  <div className="mt-6 pt-4 border-t space-y-2">
                    <Label className="text-xs uppercase text-muted-foreground">Platform Capability Restrictions</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {[
                        { key: "can_host_classrooms", label: "Can Host Virtual Classrooms", val: user.can_host_classrooms !== false },
                        { key: "quizBanned", label: "Restricted from Quizzes", val: Boolean(user.quizBanned) },
                        { key: "teamHuntBanned", label: "Restricted from Team Hunt", val: Boolean(user.teamHuntBanned) },
                        { key: "community_muted", label: "Muted in Community Feed", val: Boolean(user.community_muted) },
                        { key: "community_suspended", label: "Suspended from Communities", val: Boolean(user.community_suspended) },
                      ].map((cap) => (
                        <label key={cap.key} className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer text-xs font-medium">
                          <Checkbox
                            checked={cap.val}
                            onCheckedChange={(checked) =>
                              handleCapabilityToggle(cap.key as keyof GovernanceUserRow, Boolean(checked))
                            }
                          />
                          <span>{cap.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Section 5 & 6: Administrative History + Relevant Platform Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Section 5: Administrative History */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    5. Administrative History
                  </CardTitle>
                  <CardDescription>Audited governance changes targeting this account</CardDescription>
                </CardHeader>
                <CardContent>
                  {!detail.auditHistory?.length ? (
                    <p className="text-sm text-muted-foreground py-4">
                      No administrative changes recorded for this user yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {detail.auditHistory.map((h: any) => (
                        <div key={h._id} className="rounded-lg border p-3 text-xs space-y-1 bg-muted/20">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{h.action}</span>
                            <span className="text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {new Date(h.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-muted-foreground">
                            Actor: {h.actorEmail || h.actorRole} • Category: {h.category} • Outcome: {h.outcome}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Section 6: Relevant Platform Activity */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-600" />
                    6. Relevant Platform Activity
                  </CardTitle>
                  <CardDescription>Non-private participation across public &amp; shared campus modules</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground block">Shared Notes</span>
                      <span className="text-lg font-bold">{detail.activitySummary.sharedNotesCount}</span>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground block">Community Posts</span>
                      <span className="text-lg font-bold">{detail.activitySummary.communityPostsCount}</span>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground block">Events Hosted</span>
                      <span className="text-lg font-bold">{detail.activitySummary.eventsHostedCount ?? 0}</span>
                    </div>
                    <div className="rounded-lg border p-3">
                      <span className="text-xs text-muted-foreground block">Active Study Groups</span>
                      <span className="text-lg font-bold">{detail.activitySummary.studyGroupsCount ?? 0}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs uppercase text-muted-foreground">Recent Public Note Uploads</Label>
                    {!detail.activitySummary.recentNotes?.length ? (
                      <p className="text-xs text-muted-foreground">No shared notes uploaded yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detail.activitySummary.recentNotes.map((n) => (
                          <div key={n._id} className="flex items-center justify-between text-xs border rounded-md p-2">
                            <span className="flex items-center gap-1.5 truncate font-medium">
                              <BookOpen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              {n.title}
                            </span>
                            <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                              {n.moderationStatus || "approved"}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Verify Confirmation Dialog */}
      <Dialog open={verifyOpen} onOpenChange={setVerifyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-emerald-600" />
              Confirm Account Verification
            </DialogTitle>
            <DialogDescription>
              Verify institutional status for <strong>{user?.email}</strong> and record this change in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={verifyHostToo} onCheckedChange={(v) => setVerifyHostToo(Boolean(v))} />
              <span>Also verify as Virtual Classroom Host</span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="detail-verify-note">Verification Audit Note (Optional)</Label>
              <Input
                id="detail-verify-note"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="e.g. Verified student ID card against registrar"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmVerify}>Confirm Verification</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspend Confirmation Dialog */}
      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Confirm Account Suspension
            </DialogTitle>
            <DialogDescription>
              Suspending <strong>{user?.email}</strong> immediately blocks sign-in and API access.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="detail-suspend-reason">Mandatory Suspension Reason</Label>
            <Textarea
              id="detail-suspend-reason"
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Document the policy violation or security reason..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmSuspend}>Confirm Suspend</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reactivate Confirmation Dialog */}
      <Dialog open={reactivateOpen} onOpenChange={setReactivateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Account Reactivation</DialogTitle>
            <DialogDescription>
              Restore StudentHub access for <strong>{user?.email}</strong> and record this restoration in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="detail-reactivate-note">Restoration Note (Optional)</Label>
            <Input
              id="detail-reactivate-note"
              value={reactivateNote}
              onChange={(e) => setReactivateNote(e.target.value)}
              placeholder="e.g. Appeal reviewed and resolved"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReactivateOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmReactivate}>Confirm Reactivate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Role & Permissions Modal */}
      <Dialog open={roleModalOpen} onOpenChange={setRoleModalOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Assign Role &amp; Scoped Permissions</DialogTitle>
            <DialogDescription>
              Your authority rank: {rbacData?.actorRank ?? 0}. Permissions you do not hold cannot be granted.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Governance Role</Label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {rbacData?.roles &&
                    Object.values(rbacData.roles).map((r) => (
                      <SelectItem
                        key={r.key}
                        value={r.key}
                        disabled={rbacData.actorRole !== "super_admin" && r.rank >= rbacData.actorRank}
                      >
                        {r.label} (rank {r.rank})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Department Scope (Optional)</Label>
              <Input
                value={assignedDepartment}
                onChange={(e) => setAssignedDepartment(e.target.value)}
                placeholder="e.g. CSE"
              />
            </div>
            {rbacData?.permissions && selectedRole !== "student" && (
              <div className="space-y-1.5">
                <Label>Custom Permissions</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto rounded-lg border p-2.5">
                  {rbacData.permissions.map((perm) => {
                    const permittedToGrant = rbacData.actorRole === "super_admin" || actorPerms.has(perm.key);
                    const checked = selectedCustomPerms.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className={`flex items-center gap-2 text-xs ${permittedToGrant ? "cursor-pointer" : "opacity-50 cursor-not-allowed"}`}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={!permittedToGrant}
                          onCheckedChange={(v) => {
                            if (v) setSelectedCustomPerms((prev) => [...new Set([...prev, perm.key])]);
                            else setSelectedCustomPerms((prev) => prev.filter((k) => k !== perm.key));
                          }}
                        />
                        <span className="truncate">{perm.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveRole}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Admin Access Dialog */}
      <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <ShieldOff className="h-5 w-5" /> Revoke Administrative Access
            </DialogTitle>
            <DialogDescription>
              Reverts <strong>{user?.email}</strong> to standard Student access and invalidates admin refresh tokens.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="detail-revoke-reason">Reason</Label>
            <Input
              id="detail-revoke-reason"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Term ended"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmRevoke}>Confirm Revoke</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminUserDetail;
