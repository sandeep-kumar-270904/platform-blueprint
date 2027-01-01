import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  History,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserX,
} from "lucide-react";
import {
  assignGovernanceRole,
  fetchGovernanceActivity,
  fetchGovernanceDeletionRequests,
  fetchGovernanceUserDetail,
  fetchGovernanceUsers,
  fetchPublicInstitutionalConfig,
  fetchRbacMatrix,
  GovernanceOverviewData,
  GovernanceUserRow,
  InstitutionalStructure,
  processGovernanceDeletionRequest,
  reactivateGovernanceUser,
  revokeAdminAccess,
  suspendGovernanceUser,
  updateUserCapabilities,
  verifyGovernanceUser,
} from "@/hooks/useAdminGovernance";
import { toast } from "sonner";

interface GovernanceUsersRbacPanelProps {
  hasPermission: (perm: string) => boolean;
}

export const GovernanceUsersRbacPanel: React.FC<GovernanceUsersRbacPanelProps> = ({
  hasPermission,
}) => {
  const [subTab, setSubTab] = useState("directory");
  const [users, setUsers] = useState<GovernanceUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verificationFilter, setVerificationFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [academicYearFilter, setAcademicYearFilter] = useState("all");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");

  // Institutional options from MongoDB config (no hardcoding)
  const [instConfig, setInstConfig] = useState<InstitutionalStructure | null>(null);

  // Inspect account modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspected, setInspected] = useState<any>(null);

  // Sensitive action confirmation dialogs
  const [verifyTarget, setVerifyTarget] = useState<GovernanceUserRow | null>(null);
  const [verifyHostToo, setVerifyHostToo] = useState(false);
  const [verifyNote, setVerifyNote] = useState("");

  const [suspendTarget, setSuspendTarget] = useState<GovernanceUserRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  const [reactivateTarget, setReactivateTarget] = useState<GovernanceUserRow | null>(null);
  const [reactivateNote, setReactivateNote] = useState("");

  const [revokeTarget, setRevokeTarget] = useState<GovernanceUserRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  // RBAC Matrix, Expanded Role Permissions, History & Role Assignment modal
  const [rbacData, setRbacData] = useState<any>(null);
  const [deletionRequests, setDeletionRequests] = useState<any[]>([]);
  const [loadingDeletions, setLoadingDeletions] = useState(false);
  const [expandedRoles, setExpandedRoles] = useState<Record<string, boolean>>({});
  const [rbacHistory, setRbacHistory] = useState<GovernanceOverviewData["recentActivity"]>([]);
  const [roleModalUser, setRoleModalUser] = useState<GovernanceUserRow | null>(null);
  const [selectedRole, setSelectedRole] = useState("student");
  const [selectedCustomPerms, setSelectedCustomPerms] = useState<string[]>([]);
  const [assignedDepartment, setAssignedDepartment] = useState("");

  const loadUsers = useCallback(
    async (targetPage = 1) => {
      try {
        setLoading(true);
        const res = await fetchGovernanceUsers({
          q: q.trim() || undefined,
          status: statusFilter,
          verification: verificationFilter,
          governanceRole: roleFilter,
          department: departmentFilter !== "all" ? departmentFilter : undefined,
          academicYear: academicYearFilter !== "all" ? academicYearFilter : undefined,
          registeredFrom: registeredFrom || undefined,
          registeredTo: registeredTo || undefined,
          page: targetPage,
          limit: 15,
        });
        setUsers(res.users);
        setTotal(res.total);
        setPage(res.page);
        setPages(res.pages);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load user directory.");
      } finally {
        setLoading(false);
      }
    },
    [q, statusFilter, verificationFilter, roleFilter, departmentFilter, academicYearFilter, registeredFrom, registeredTo]
  );

  const loadRbacData = useCallback(async () => {
    fetchRbacMatrix().then(setRbacData).catch(() => {});
    fetchGovernanceActivity({ category: "rbac", range: "all", page: 1, limit: 15 })
      .then((res) => setRbacHistory(res.logs || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadUsers(1);
    loadRbacData();
    fetchPublicInstitutionalConfig().then(setInstConfig).catch(() => {});
    if (hasPermission("manage_users")) {
      setLoadingDeletions(true);
      fetchGovernanceDeletionRequests("all")
        .then((res) => setDeletionRequests(res.requests || []))
        .catch(() => {})
        .finally(() => setLoadingDeletions(false));
    }
  }, [loadUsers, loadRbacData, hasPermission]);

  const handleProcessDeletion = async (userId: string, decision: "approve_anonymize" | "reject") => {
    try {
      await processGovernanceDeletionRequest(userId, { decision });
      toast.success(
        decision === "approve_anonymize"
          ? "Account anonymized and deletion completed."
          : "Deletion request cancelled."
      );
      const res = await fetchGovernanceDeletionRequests("all");
      setDeletionRequests(res.requests || []);
      loadUsers(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to process deletion request");
    }
  };

  const handleInspect = async (userId: string) => {
    try {
      const detail = await fetchGovernanceUserDetail(userId);
      setInspected(detail);
      setInspectOpen(true);
    } catch {
      toast.error("Failed to inspect user account.");
    }
  };

  const handleConfirmVerify = async () => {
    if (!verifyTarget) return;
    try {
      await verifyGovernanceUser(verifyTarget._id, verifyHostToo, verifyNote.trim());
      toast.success(`Verified ${verifyTarget.email}`);
      setVerifyTarget(null);
      setVerifyHostToo(false);
      setVerifyNote("");
      loadUsers(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Verification failed");
    }
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget || suspendReason.trim().length < 3) {
      toast.error("Please enter a suspension reason (at least 3 characters).");
      return;
    }
    try {
      await suspendGovernanceUser(suspendTarget._id, suspendReason.trim());
      toast.success(`Suspended ${suspendTarget.email}`);
      setSuspendTarget(null);
      setSuspendReason("");
      loadUsers(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Suspension failed");
    }
  };

  const handleConfirmReactivate = async () => {
    if (!reactivateTarget) return;
    try {
      await reactivateGovernanceUser(reactivateTarget._id, reactivateNote.trim());
      toast.success(`Reactivated ${reactivateTarget.email}`);
      setReactivateTarget(null);
      setReactivateNote("");
      loadUsers(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Reactivation failed");
    }
  };

  const handleCapabilityToggle = async (u: GovernanceUserRow, key: keyof GovernanceUserRow, nextVal: boolean) => {
    try {
      await updateUserCapabilities(u._id, { [key]: nextVal });
      toast.success("Account capability updated");
      if (inspected?.user?._id === u._id) {
        const detail = await fetchGovernanceUserDetail(u._id);
        setInspected(detail);
      }
      loadUsers(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Capability update failed");
    }
  };

  const handleOpenRoleModal = (u: GovernanceUserRow) => {
    setRoleModalUser(u);
    setSelectedRole(u.resolvedGovernanceRole || "student");
    setSelectedCustomPerms(u.customPermissions || []);
    setAssignedDepartment(u.department || "");
  };

  const handleSaveRole = async () => {
    if (!roleModalUser) return;
    try {
      await assignGovernanceRole(roleModalUser._id, {
        governanceRole: selectedRole,
        customPermissions: selectedCustomPerms,
        department: assignedDepartment,
      });
      toast.success(`Updated role for ${roleModalUser.email} to ${selectedRole}`);
      setRoleModalUser(null);
      loadUsers(page);
      loadRbacData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Role update blocked");
    }
  };

  const actorPermSet = new Set<string>(rbacData?.actorPermissions || []);
  const departmentsList = instConfig?.departments || [];
  const academicYearsList = instConfig?.academicYears || [];

  return (
    <div className="space-y-6">
      <Tabs value={subTab} onValueChange={setSubTab}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Users, Capabilities &amp; RBAC Governance</h2>
            <p className="text-sm text-muted-foreground">
              Manage student/staff accounts, verification state, capability restrictions, and least-privilege roles.
            </p>
          </div>
          <TabsList>
            <TabsTrigger value="directory">User Directory ({total})</TabsTrigger>
            <TabsTrigger value="rbac">Roles &amp; Permission Matrix</TabsTrigger>
            {hasPermission("manage_users") && (
              <TabsTrigger value="deletions">
                Deletion Requests ({deletionRequests.filter((r) => r.deletionRequestStatus === "pending").length})
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="directory" className="space-y-4 mt-4">
          {/* Filters */}
          <Card>
            <CardContent className="pt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <Input
                  placeholder="Name, email, reg #, or role..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadUsers(1)}
                  className="lg:col-span-2"
                />
                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {departmentsList.map((d) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={academicYearFilter} onValueChange={setAcademicYearFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Academic Year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Academic Years</SelectItem>
                    {academicYearsList.map((y) => (
                      <SelectItem key={y} value={y}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active Only</SelectItem>
                    <SelectItem value="suspended">Suspended Only</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={verificationFilter} onValueChange={setVerificationFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Verification" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Verification</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                    <SelectItem value="pending">Pending / Unverified</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Governance Role</Label>
                  <Select value={roleFilter} onValueChange={setRoleFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Roles</SelectItem>
                      {rbacData?.roles &&
                        Object.values(rbacData.roles).map((r: any) => (
                          <SelectItem key={r.key} value={r.key}>
                            {r.label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Registered From</Label>
                  <Input
                    type="date"
                    aria-label="Registered From"
                    value={registeredFrom}
                    onChange={(e) => setRegisteredFrom(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Registered To</Label>
                  <Input
                    type="date"
                    aria-label="Registered To"
                    value={registeredTo}
                    onChange={(e) => setRegisteredTo(e.target.value)}
                  />
                </div>
                <div className="flex gap-2 lg:col-span-2 justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQ("");
                      setDepartmentFilter("all");
                      setAcademicYearFilter("all");
                      setStatusFilter("all");
                      setVerificationFilter("all");
                      setRoleFilter("all");
                      setRegisteredFrom("");
                      setRegisteredTo("");
                    }}
                  >
                    Reset
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => loadUsers(1)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Apply Filters
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40">
                  <tr>
                    <th className="p-3 text-left font-medium">User</th>
                    <th className="p-3 text-left font-medium">Dept / Year</th>
                    <th className="p-3 text-left font-medium">Registered</th>
                    <th className="p-3 text-left font-medium">Governance Role</th>
                    <th className="p-3 text-left font-medium">Verification</th>
                    <th className="p-3 text-left font-medium">Status</th>
                    <th className="p-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        Loading accounts...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        No accounts match your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u._id} className="hover:bg-muted/20">
                        <td className="p-3">
                          <div className="font-medium">{u.full_name || u.username || "Unnamed"}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                          {u.registrationNumber && (
                            <div className="text-[11px] font-mono text-muted-foreground">Reg: {u.registrationNumber}</div>
                          )}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">
                          <div>{u.department || "—"}</div>
                          <div>{u.academicYear || u.batch || ""}</div>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">
                          {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                        </td>
                        <td className="p-3">
                          <Badge variant={u.resolvedGovernanceRole !== "student" ? "default" : "secondary"}>
                            {rbacData?.roles?.[u.resolvedGovernanceRole]?.label || u.resolvedGovernanceRole}
                          </Badge>
                        </td>
                        <td className="p-3">
                          {u.institutionVerified ? (
                            <Badge className="bg-emerald-600">Institution Verified</Badge>
                          ) : u.isEmailVerified ? (
                            <Badge variant="outline">Email Verified</Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 border-amber-400">
                              Unverified
                            </Badge>
                          )}
                        </td>
                        <td className="p-3">
                          {u.banned ? (
                            <Badge variant="destructive">Suspended</Badge>
                          ) : (
                            <Badge variant="outline" className="border-emerald-500 text-emerald-700 dark:text-emerald-400">
                              Active
                            </Badge>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button size="sm" variant="ghost" asChild>
                              <Link to={`/admin/users/${u._id}`}>
                                <ExternalLink className="h-3.5 w-3.5 mr-1" /> Details
                              </Link>
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleInspect(u._id)}>
                              <Eye className="h-3.5 w-3.5 mr-1" /> Quick View
                            </Button>
                            {hasPermission("verify_profiles") && !u.institutionVerified && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setVerifyTarget(u);
                                  setVerifyHostToo(false);
                                  setVerifyNote("");
                                }}
                              >
                                <UserCheck className="h-3.5 w-3.5 mr-1" /> Verify
                              </Button>
                            )}
                            {hasPermission("assign_roles") && (
                              <Button size="sm" variant="outline" onClick={() => handleOpenRoleModal(u)}>
                                <KeyRound className="h-3.5 w-3.5 mr-1" /> Role
                              </Button>
                            )}
                            {hasPermission("roles.manage") && u.resolvedGovernanceRole !== "student" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-amber-700 border-amber-400"
                                onClick={() => {
                                  setRevokeTarget(u);
                                  setRevokeReason("");
                                }}
                              >
                                <ShieldOff className="h-3.5 w-3.5 mr-1" /> Revoke
                              </Button>
                            )}
                            {hasPermission("manage_users") &&
                              (u.banned ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setReactivateTarget(u);
                                    setReactivateNote("");
                                  }}
                                >
                                  Reactivate
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => {
                                    setSuspendTarget(u);
                                    setSuspendReason("");
                                  }}
                                >
                                  <UserX className="h-3.5 w-3.5 mr-1" /> Suspend
                                </Button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {page} of {pages} ({total} total users)
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => loadUsers(page - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => loadUsers(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="rbac" className="space-y-6 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Governance Role &amp; Permission Matrix
              </CardTitle>
              <CardDescription>
                Role assignments are enforced server-side on every request. Administrators cannot assign roles equal to or
                above their own rank, or grant permissions they do not possess.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rbacData?.roles ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.values(rbacData.roles).map((role: any) => {
                    const isExpanded = Boolean(expandedRoles[role.key]);
                    const visiblePerms = isExpanded ? role.permissions : role.permissions.slice(0, 8);
                    return (
                      <div key={role.key} className="rounded-xl border p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold">{role.label}</div>
                            <div className="text-xs font-mono text-muted-foreground">
                              {role.key} • rank {role.rank}
                            </div>
                          </div>
                          <Badge variant={role.rank >= 80 ? "default" : "secondary"}>
                            {role.permissions.length} perms
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{role.description}</p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {visiblePerms.map((p: string) => (
                            <Badge key={p} variant="outline" className="text-[10px]">
                              {p}
                            </Badge>
                          ))}
                        </div>
                        {role.permissions.length > 8 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs"
                            onClick={() =>
                              setExpandedRoles((prev) => ({ ...prev, [role.key]: !prev[role.key] }))
                            }
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3 w-3 mr-1" /> Show fewer permissions
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3 w-3 mr-1" /> Inspect all {role.permissions.length} permissions
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Loading RBAC matrix...</p>
              )}
            </CardContent>
          </Card>

          {/* Role Assignment & Privilege Audit History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                Role Assignment History
              </CardTitle>
              <CardDescription>Audited role grants, permission modifications, revocations, and blocked escalation attempts.</CardDescription>
            </CardHeader>
            <CardContent>
              {rbacHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">No RBAC role modifications recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {rbacHistory.map((item) => (
                    <div
                      key={item._id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-2.5 text-xs bg-muted/20"
                    >
                      <div>
                        <span className="font-semibold">{item.action}</span>
                        {item.targetLabel && <span className="text-muted-foreground ml-1.5">→ {item.targetLabel}</span>}
                        <p className="text-muted-foreground mt-0.5">
                          Actor: {item.actorEmail || item.actorRole} • Outcome: {item.outcome}
                        </p>
                      </div>
                      <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                        <Clock className="h-3 w-3" /> {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {hasPermission("manage_users") && (
          <TabsContent value="deletions" className="space-y-4 mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Account Deletion Requests</CardTitle>
                <CardDescription>
                  Review user-submitted deletion requests, anonymize eligible accounts, or cancel pending requests. All actions are logged cleanly.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingDeletions ? (
                  <p className="text-sm text-muted-foreground">Loading deletion requests...</p>
                ) : deletionRequests.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No account deletion requests recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {deletionRequests.map((reqItem) => (
                      <div
                        key={reqItem._id}
                        className="rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-sm">
                              {reqItem.full_name || reqItem.username || "User"}
                            </span>
                            <Badge
                              variant={reqItem.deletionRequestStatus === "pending" ? "destructive" : "outline"}
                              className="capitalize text-[10px]"
                            >
                              {reqItem.deletionRequestStatus}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {reqItem.email} · {reqItem.department || "No department"}
                          </p>
                          {reqItem.deletionRequestReason && (
                            <p className="text-xs text-muted-foreground">Reason: {reqItem.deletionRequestReason}</p>
                          )}
                        </div>
                        {reqItem.deletionRequestStatus === "pending" && (
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleProcessDeletion(reqItem._id, "reject")}
                            >
                              Cancel Request
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleProcessDeletion(reqItem._id, "approve_anonymize")}
                            >
                              Approve &amp; Anonymize
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Quick Account Summary & Capability Dialog */}
      <Dialog open={inspectOpen} onOpenChange={setInspectOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Account Summary &amp; Capabilities</DialogTitle>
            <DialogDescription>
              Privacy-scoped administrative profile view. Private DMs and encrypted workspace contents are never exposed.
            </DialogDescription>
          </DialogHeader>
          {inspected && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 text-sm rounded-lg border p-3 bg-muted/20">
                <div>
                  <span className="text-muted-foreground text-xs">Name</span>
                  <div className="font-medium">{inspected.user.full_name || "—"}</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Email</span>
                  <div className="font-medium">{inspected.user.email}</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Department / Year</span>
                  <div>
                    {inspected.user.department || "—"}{" "}
                    {inspected.user.academicYear ? `(${inspected.user.academicYear})` : ""}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Governance Role</span>
                  <div className="font-mono text-xs">{inspected.user.resolvedGovernanceRole}</div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Public Activity</span>
                  <div>
                    {inspected.activitySummary.sharedNotesCount} shared notes •{" "}
                    {inspected.activitySummary.communityPostsCount} community posts
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground text-xs">Created</span>
                  <div>{inspected.user.created_at ? new Date(inspected.user.created_at).toLocaleDateString() : "—"}</div>
                </div>
              </div>

              {hasPermission("manage_users") && (
                <div className="space-y-2">
                  <Label className="text-xs uppercase text-muted-foreground">Platform Capability Controls</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    {[
                      { key: "can_host_classrooms", label: "Can Host Virtual Classrooms", val: inspected.user.can_host_classrooms !== false },
                      { key: "quizBanned", label: "Restricted from Quizzes", val: Boolean(inspected.user.quizBanned) },
                      { key: "teamHuntBanned", label: "Restricted from Team Hunt", val: Boolean(inspected.user.teamHuntBanned) },
                      { key: "community_muted", label: "Muted in Community Feed", val: Boolean(inspected.user.community_muted) },
                      { key: "community_suspended", label: "Suspended from Communities", val: Boolean(inspected.user.community_suspended) },
                    ].map((cap) => (
                      <label key={cap.key} className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer">
                        <Checkbox
                          checked={cap.val}
                          onCheckedChange={(checked) =>
                            handleCapabilityToggle(inspected.user, cap.key as keyof GovernanceUserRow, Boolean(checked))
                          }
                        />
                        <span className="text-xs font-medium">{cap.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-xs uppercase text-muted-foreground">Account Modification &amp; Audit History</Label>
                {!inspected.auditHistory?.length ? (
                  <p className="text-xs text-muted-foreground">No administrative modifications recorded for this account.</p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {inspected.auditHistory.map((h: any) => (
                      <div key={h._id} className="text-xs rounded border p-2 flex justify-between gap-2">
                        <span>
                          <strong>{h.action}</strong> by {h.actorEmail || h.actorRole}
                        </span>
                        <span className="text-muted-foreground">{new Date(h.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" asChild>
                  <Link to={`/admin/users/${inspected.user._id}`}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Full Administration Page
                  </Link>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Verify Confirmation Dialog */}
      <Dialog open={Boolean(verifyTarget)} onOpenChange={(o) => !o && setVerifyTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-emerald-600" />
              Confirm Account Verification
            </DialogTitle>
            <DialogDescription>
              Verify institutional status for <strong>{verifyTarget?.email}</strong> and record this verification in the
              audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={verifyHostToo} onCheckedChange={(v) => setVerifyHostToo(Boolean(v))} />
              <span>Also verify as Virtual Classroom Host</span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="verify-note">Verification Note (Optional)</Label>
              <Input
                id="verify-note"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="e.g. Verified student ID card"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyTarget(null)}>Cancel</Button>
            <Button onClick={handleConfirmVerify}>Confirm Verify</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspend Confirmation Dialog */}
      <Dialog open={Boolean(suspendTarget)} onOpenChange={(o) => !o && setSuspendTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Confirm Account Suspension
            </DialogTitle>
            <DialogDescription>
              Suspending <strong>{suspendTarget?.email}</strong> blocks API authentication immediately and records an
              immutable audit log entry.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">Mandatory Suspension Reason</Label>
            <Textarea
              id="suspend-reason"
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Document the policy violation or security reason..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmSuspend}>
              Confirm Suspend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reactivate Confirmation Dialog */}
      <Dialog open={Boolean(reactivateTarget)} onOpenChange={(o) => !o && setReactivateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Account Reactivation</DialogTitle>
            <DialogDescription>
              Restore StudentHub access for <strong>{reactivateTarget?.email}</strong> and record this action in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reactivate-note">Restoration Note (Optional)</Label>
            <Input
              id="reactivate-note"
              value={reactivateNote}
              onChange={(e) => setReactivateNote(e.target.value)}
              placeholder="e.g. Appeal reviewed and accepted"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReactivateTarget(null)}>Cancel</Button>
            <Button onClick={handleConfirmReactivate}>Confirm Reactivate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Governance Role Modal */}
      <Dialog open={Boolean(roleModalUser)} onOpenChange={(o) => !o && setRoleModalUser(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Assign Governance Role &amp; Scoped Permissions</DialogTitle>
            <DialogDescription>
              Assigning authority to <strong>{roleModalUser?.email}</strong>. Backend validation prevents privilege
              escalation beyond your authority rank ({rbacData?.actorRank ?? 0}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Governance Role</Label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {rbacData?.roles &&
                    Object.values(rbacData.roles).map((r: any) => (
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
              <Label>Department Scope (Optional, for Department Admins)</Label>
              {departmentsList.length > 0 ? (
                <Select
                  value={assignedDepartment || "__none__"}
                  onValueChange={(v) => setAssignedDepartment(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="No department restriction" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No department restriction</SelectItem>
                    {departmentsList.map((d) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={assignedDepartment}
                  onChange={(e) => setAssignedDepartment(e.target.value)}
                  placeholder="e.g. CSE, ECE"
                />
              )}
            </div>

            {rbacData?.permissions && selectedRole !== "student" && (
              <div className="space-y-1.5">
                <Label>Additional Custom Permissions</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto rounded-lg border p-2.5">
                  {rbacData.permissions.map((perm: any) => {
                    const permittedToGrant = rbacData.actorRole === "super_admin" || actorPermSet.has(perm.key);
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
            <Button variant="outline" onClick={() => setRoleModalUser(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveRole}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save Role Assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Admin Access Dialog */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <ShieldOff className="h-5 w-5" />
              Revoke Administrative Access
            </DialogTitle>
            <DialogDescription>
              Revoking administrative access from <strong>{revokeTarget?.email}</strong> immediately returns them to standard
              Student privileges and invalidates admin refresh tokens.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="revoke-reason">Audit Note / Reason</Label>
            <Input
              id="revoke-reason"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Role rotation completed"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!revokeTarget) return;
                try {
                  await revokeAdminAccess(revokeTarget._id, revokeReason.trim());
                  toast.success(`Revoked admin access for ${revokeTarget.email}`);
                  setRevokeTarget(null);
                  loadUsers(page);
                  loadRbacData();
                } catch (err: any) {
                  toast.error(err?.response?.data?.message || "Failed to revoke admin access");
                }
              }}
            >
              Confirm Revoke Access
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
