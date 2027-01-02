import React, { useEffect, useState } from "react";
import { SettingsLayout } from "./SettingsLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Download, Eye, EyeOff, Loader2, Lock, Shield, UserX } from "lucide-react";
import {
  fetchBlockedUsers,
  fetchPrivacySettings,
  PrivacySettingsState,
  toggleBlockUser,
  updatePrivacySettings,
} from "@/hooks/usePhase1Social";
import { useAuth } from "@/hooks/useAuth";

export default function PrivacySettings() {
  const { user, fetchUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<"peer" | "connection">("peer");
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [privacy, setPrivacy] = useState<PrivacySettingsState>({
    profileVisibility: "public",
    searchable: true,
    showDepartmentYear: true,
    showConnections: true,
    showActivity: true,
    showOnlineStatus: true,
    showContactInfo: false,
    showLearningProgress: true,
    showSharedResources: true,
    showCommunityMemberships: true,
    showSkillsProfile: true,
    allowProductAnalytics: true,
    allowMessagesFrom: "everyone",
  });

  const userId = user?.id || (user as any)?._id;

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    Promise.all([
      fetchPrivacySettings()
        .then((res) => setPrivacy((prev) => ({ ...prev, ...res.privacySettings })))
        .catch(() => {}),
      fetchBlockedUsers().then(setBlockedUsers).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [userId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updatePrivacySettings(privacy);
      await fetchUser();
      toast.success("Privacy & data visibility settings saved.");
    } catch {
      toast.error("Failed to update privacy settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (targetId: string) => {
    try {
      await toggleBlockUser(targetId);
      setBlockedUsers((prev) => prev.filter((u) => u._id !== targetId));
      toast.success("User unblocked.");
    } catch {
      toast.error("Failed to unblock user.");
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const res = await fetch(`${API_URL}/api/users/me/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "studenthub-my-data.json";
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Personal data export downloaded.");
    } catch {
      toast.error("Could not export your data.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" />
            Privacy &amp; Data Visibility Controls
          </h3>
          <p className="text-sm text-muted-foreground">
            Control what parts of your profile, academic details, learning progress, and activity are visible across search, communities, and profiles.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profile &amp; Search Discoverability</CardTitle>
            <CardDescription>
              Private profiles and hidden search settings are strictly enforced on the backend across People Discovery and Global Search.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading privacy preferences...
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-vis">Profile Visibility</Label>
                    <Select
                      value={privacy.profileVisibility}
                      onValueChange={(v) => setPrivacy((p) => ({ ...p, profileVisibility: v as any }))}
                    >
                      <SelectTrigger id="profile-vis"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="public">Public (Campus &amp; Peers)</SelectItem>
                        <SelectItem value="connections">Connections Only</SelectItem>
                        <SelectItem value="private">Private (Hidden from others)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="dm-perm">Direct Messages</Label>
                    <Select
                      value={privacy.allowMessagesFrom}
                      onValueChange={(v) => setPrivacy((p) => ({ ...p, allowMessagesFrom: v as any }))}
                    >
                      <SelectTrigger id="dm-perm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="everyone">Everyone</SelectItem>
                        <SelectItem value="connections">Accepted Connections Only</SelectItem>
                        <SelectItem value="none">No One (Disable DMs)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-4 pt-2 border-t">
                  {[
                    ["searchable", "Allow Search Discoverability", "Let students find your profile in People Discovery and Global Search."],
                    ["showDepartmentYear", "Show Department, Degree & Graduation Year", "Display your academic department and year on your profile and search cards."],
                    ["showContactInfo", "Show Contact Email to Viewers", "Keep off by default to protect your email address from other students."],
                    ["showConnections", "Show Connections Count & Preview", "Allow viewers to see your accepted campus connections."],
                    ["showActivity", "Show Recent Activity", "Show active study groups and team collaborations on your profile."],
                    ["showCommunityMemberships", "Show Community & Study Group Memberships", "Control whether your public group memberships appear on your profile."],
                    ["showLearningProgress", "Show Learning Streak & Quiz Points", "Share your study streak and quiz badges on your student profile."],
                    ["showSharedResources", "Show Shared Notes & Resources", "Display your publicly shared study notes and resources."],
                    ["showSkillsProfile", "Public Skills & Verified Badges", "Allow others to inspect your skill badges and certificates."],
                    ["allowProductAnalytics", "Privacy-Conscious Product Analytics", "Allow anonymous feature-usage counts to help improve StudentHub (zero message content or personal tracking)."],
                    ["showOnlineStatus", "Show Online / Active Status", "Display when you were recently active in StudentHub."],
                  ].map(([key, title, desc]) => (
                    <div key={key} className="flex items-center justify-between gap-4">
                      <div>
                        <Label htmlFor={`priv-${key}`} className="text-sm font-medium">{title}</Label>
                        <p className="text-xs text-muted-foreground">{desc}</p>
                      </div>
                      <Switch
                        id={`priv-${key}`}
                        checked={Boolean((privacy as any)[key])}
                        onCheckedChange={(val) => setPrivacy((p) => ({ ...p, [key]: val }))}
                      />
                    </div>
                  ))}
                </div>

                <Button type="button" onClick={handleSave} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Save Privacy Controls
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Privacy Visibility Preview */}
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary" /> Live Visibility Preview
              </CardTitle>
              <CardDescription>
                Preview what other students see based on your current settings. Defaults keep contact email hidden until enabled.
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={previewAudience === "peer" ? "default" : "outline"}
                onClick={() => setPreviewAudience("peer")}
              >
                Campus Peer
              </Button>
              <Button
                type="button"
                size="sm"
                variant={previewAudience === "connection" ? "default" : "outline"}
                onClick={() => setPreviewAudience("connection")}
              >
                Connected Student
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(() => {
              const canViewFull =
                privacy.profileVisibility === "public" ||
                (privacy.profileVisibility === "connections" && previewAudience === "connection");
              const dmAllowed =
                privacy.allowMessagesFrom === "everyone" ||
                (privacy.allowMessagesFrom === "connections" && previewAudience === "connection");
              const rows = [
                {
                  label: "Discover & Global Search",
                  visible: privacy.profileVisibility !== "private" && privacy.searchable,
                  detail:
                    privacy.profileVisibility === "private" || !privacy.searchable
                      ? "Hidden from People Discovery & Search"
                      : "Discoverable in Search",
                },
                {
                  label: "Department, Degree & Year",
                  visible: canViewFull && privacy.showDepartmentYear,
                  detail: canViewFull && privacy.showDepartmentYear ? "Visible" : "Hidden",
                },
                {
                  label: "Contact Email",
                  visible: canViewFull && privacy.showContactInfo,
                  detail: canViewFull && privacy.showContactInfo ? "Visible (Opt-in)" : "Protected (Hidden)",
                },
                {
                  label: "Connections & Preview",
                  visible: canViewFull && privacy.showConnections,
                  detail: canViewFull && privacy.showConnections ? "Visible" : "Hidden",
                },
                {
                  label: "Activity & Community Memberships",
                  visible: canViewFull && (privacy.showActivity || privacy.showCommunityMemberships),
                  detail:
                    canViewFull && (privacy.showActivity || privacy.showCommunityMemberships)
                      ? "Visible"
                      : "Hidden",
                },
                {
                  label: "Skills & Learning Progress",
                  visible: canViewFull && (privacy.showSkillsProfile || privacy.showLearningProgress),
                  detail:
                    canViewFull && (privacy.showSkillsProfile || privacy.showLearningProgress)
                      ? "Visible"
                      : "Hidden",
                },
                {
                  label: "Online Status & Direct Messages",
                  visible: privacy.showOnlineStatus || dmAllowed,
                  detail: `${privacy.showOnlineStatus ? "Online visible" : "Status hidden"} · ${
                    dmAllowed ? "DMs open" : "DMs restricted"
                  }`,
                },
              ];
              return (
                <div className="grid sm:grid-cols-2 gap-2">
                  {rows.map((r) => (
                    <div key={r.label} className="flex items-center justify-between gap-2 rounded-md border p-2.5">
                      <span className="font-medium text-foreground">{r.label}</span>
                      <span
                        className={
                          r.visible
                            ? "text-emerald-700 dark:text-emerald-300 font-medium"
                            : "text-muted-foreground"
                        }
                      >
                        {r.detail}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <EyeOff className="h-4 w-4 text-muted-foreground" /> Blocked Users ({blockedUsers.length})
            </CardTitle>
            <CardDescription>Blocked users cannot view your profile, send connection requests, or message you.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {blockedUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground">You have not blocked any users.</p>
            ) : (
              blockedUsers.map((bu) => (
                <div key={bu._id} className="flex items-center justify-between rounded-md border p-3 text-sm">
                  <div>
                    <div className="font-medium">{bu.full_name || bu.username || "Student"}</div>
                    <div className="text-xs text-muted-foreground">{bu.university || ""}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleUnblock(bu._id)}>
                    <UserX className="h-3.5 w-3.5 mr-1" /> Unblock
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" /> Data Export &amp; Transparency
            </CardTitle>
            <CardDescription>Download a JSON copy of your profile, posts, bookings, and reviews without exposing secrets.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="outline" onClick={handleExport} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
              Download My Personal Data
            </Button>
          </CardContent>
        </Card>
      </div>
    </SettingsLayout>
  );
}
