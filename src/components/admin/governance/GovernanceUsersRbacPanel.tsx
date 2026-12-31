import React, { useCallback, useEffect, useState } from "react";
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
  Eye,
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
  fetchGovernanceUserDetail,
  fetchGovernanceUsers,
  fetchRbacMatrix,
  GovernanceUserRow,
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
  const [departmentFilter, setDepartmentFilter] = useState("");

  // Inspect account modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspected, setInspected] = useState<any>(null);

  // Suspend & Revoke modals
  const [suspendTarget, setSuspendTarget] = useState<GovernanceUserRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<GovernanceUserRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  // RBAC Matrix & Role Assignment modal
  const [rbacData, setRbacData] = useState<any>(null);
  const [roleModalUser, setRoleModalUser] = useState<GovernanceUserRow | null>(null);
  const [selectedRole, setSelectedRole] = useState("student");
  const [selectedCustomPerms, setSelectedCustomPerms] = useState<string[]>([]);
  const [assignedDepartment, setAssignedDepartment] = useState("");

  const loadUsers = useCallback(async (targetPage = 1) => {
    try {
      setLoading(true);
      const res = await fetchGovernanceUsers({
        q,
        status: statusFilter,
        verification: verificationFilter,
        governanceRole: roleFilter,
        department: departmentFilter || undefined,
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
  }, [q, statusFilter, verificationFilter, roleFilter, departmentFilter]);

  useEffect(() => {
    loadUsers(1);
    fetchRbacMatrix().then(setRbacData).catch(() => {});
  }, [loadUsers]);

  const handleInspect = async (userId: string) => {
    try {
      const detail = await fetchGovernanceUserDetail(userId);
      setInspected(detail);
      setInspectOpen(true);
    } catch {
      toast.error("Failed to inspect user account.");
    }
  };

  const handleVerify = async (u: GovernanceUserRow, verifyHost = false) => {
    try {
      await verifyGovernanceUser(u._id, verifyHost);
      toast.success(`Verified ${u.email}`);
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

  const handleReactivate = async (u: GovernanceUserRow) => {
    try {
      await reactivateGovernanceUser(u._id);
      toast.success(`Reactivated ${u.email}`);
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
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Role update blocked");
    }
  };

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
          </TabsList>
        </div>

        <TabsContent value="directory" className="space-y-4 mt-4">
          {/* Filters */}
          <Card>
            <CardContent className="pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <Input
                  placeholder="Name, email, reg #, or role..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadUsers(1)}
                  className="lg:col-span-2"
                />
                <Input
                  placeholder="Department (e.g. CSE)"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && loadUsers(1)}
                />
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
                <div className="flex gap-2">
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
                  <Button variant="outline" size="icon" onClick={() => loadUsers(1)} title="Apply Filters">
                    <RefreshCw className="h-4 w-4" />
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
                    <th className="p-3 text-left font-medium">Governance Role</th>
                    <th className="p-3 text-left font-medium">Verification</th>
                    <th className="p-3 text-left font-medium">Status</th>
                    <th className="p-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        Loading accounts...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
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
                            <Button size="sm" variant="ghost" onClick={() => handleInspect(u._id)}>
                              <Eye className="h-3.5 w-3.5 mr-1" /> Inspect
                            </Button>
                            {hasPermission("verify_profiles") && !u.institutionVerified && (
                              <Button size="sm" variant="outline" onClick={() => handleVerify(u)}>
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
                            {hasPermission("manage_users") && (
                              u.banned ? (
                                <Button size="sm" variant="secondary" onClick={() => handleReactivate(u)}>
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
                              )
                            )}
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

        <TabsContent value="rbac" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Governance Role &amp; Permission Matrix
              </CardTitle>
              <CardDescription>
                Role assignments are enforced server-side on every request. Administrators cannot assign roles equal to or
                above their own rank, or grant permissions they do not possess. Super Admin recovery is preserved via CLI
                provisioning (`backend/scripts/provisionAdmin.js`).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {rbacData?.roles ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.values(rbacData.roles).map((role: any) => (
                    <div key={role.key} className="rounded-xl border p-4 space-y-2">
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
                        {role.permissions.slice(0, 8).map((p: string) => (
                          <Badge key={p} variant="outline" className="text-[10px]">
                            {p}
                          </Badge>
                        ))}
                        {role.permissions.length > 8 && (
                          <Badge variant="outline" className="text-[10px]">
                            +{role.permissions.length - 8} more
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Loading RBAC matrix...</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Account Detail & Capability Drawer/Dialog */}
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
                  <div>{inspected.user.department || "—"} {inspected.user.academicYear ? `(${inspected.user.academicYear})` : ""}</div>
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
            </div>
          )}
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
              <Input
                value={assignedDepartment}
                onChange={(e) => setAssignedDepartment(e.target.value)}
                placeholder="e.g. CSE, ECE"
              />
            </div>

            {rbacData?.permissions && selectedRole !== "student" && (
              <div className="space-y-1.5">
                <Label>Additional Custom Permissions</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto rounded-lg border p-2.5">
                  {rbacData.permissions.map((perm: any) => {
                    const checked = selectedCustomPerms.includes(perm.key);
                    return (
                      <label key={perm.key} className="flex items-center gap-2 text-xs cursor-pointer">
                        <Checkbox
                          checked={checked}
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
