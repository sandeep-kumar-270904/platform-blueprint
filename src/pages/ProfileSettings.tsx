import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { SettingsLayout } from "./SettingsLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2, Camera, Shield, ShieldAlert, ShieldCheck, UserX } from "lucide-react";
import { AlumniOptInForm } from "@/components/colleges/AlumniOptInForm";
import { TagChipInput } from "@/components/profile/TagChipInput";
import { ProfileCompletionCard } from "@/components/profile/ProfileCompletionCard";
import { fetchProfileCompletion, ProfileCompletionSummary } from "@/hooks/usePhase9Ux";
import {
  fetchPrivacySettings,
  updatePrivacySettings,
  fetchBlockedUsers,
  toggleBlockUser,
  PrivacySettingsState,
} from "@/hooks/usePhase1Social";
import api from "@/lib/api";

export default function ProfileSettings() {
  const { user, fetchUser } = useAuth();
  const routeLocation = useLocation();
  const [loading, setLoading] = useState(false);
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const [completion, setCompletion] = useState<ProfileCompletionSummary | null>(null);
  const [institutionVerified, setInstitutionVerified] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    full_name: "",
    username: "",
    bio: "",
    location: "",
    university: "",
    department: "",
    degree: "",
    academicYear: "",
    semester: "",
    section: "",
    batch: "",
    graduation_year: "",
    avatar_url: "",
    targetRole: "",
  });
  const [technicalSkills, setTechnicalSkills] = useState<string[]>([]);
  const [nonTechnicalSkills, setNonTechnicalSkills] = useState<string[]>([]);
  const [preferredTechnologies, setPreferredTechnologies] = useState<string[]>([]);
  const [learningInterests, setLearningInterests] = useState<string[]>([]);
  const [careerInterests, setCareerInterests] = useState<string[]>([]);
  const [domainsOfInterest, setDomainsOfInterest] = useState<string[]>([]);

  const [privacy, setPrivacy] = useState<PrivacySettingsState>({
    profileVisibility: "public",
    showDepartmentYear: true,
    showConnections: true,
    showActivity: true,
    showOnlineStatus: true,
    allowMessagesFrom: "everyone",
  });
  const [blockedUsers, setBlockedUsers] = useState<Array<{
    _id: string;
    username?: string;
    full_name?: string;
    avatar_url?: string;
    university?: string;
  }>>([]);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (user) {
      const skillsArr = Array.isArray(user.skills)
        ? user.skills.map((s: any) => (typeof s === "string" ? s : s?.skillName)).filter(Boolean)
        : [];
      const interestsArr = Array.isArray(user.interestTags) ? user.interestTags : [];
      setFormData({
        full_name: user.full_name || user.name || "",
        username: user.username || "",
        bio: user.bio || "",
        location: user.location || "",
        university: user.university || "",
        department: user.department || "",
        degree: user.degree || "",
        academicYear: user.academicYear || "",
        semester: user.semester || "",
        section: user.section || "",
        batch: user.batch || "",
        graduation_year: user.graduation_year ? String(user.graduation_year) : "",
        avatar_url: user.avatar_url || "",
        targetRole: user.careerGoal?.targetRole || "",
      });
      setTechnicalSkills(skillsArr);
      setNonTechnicalSkills(Array.isArray(user.nonTechnicalSkills) ? user.nonTechnicalSkills : []);
      setPreferredTechnologies(Array.isArray(user.preferredTechnologies) ? user.preferredTechnologies : []);
      setLearningInterests(interestsArr);
      setCareerInterests(Array.isArray(user.careerInterests) ? user.careerInterests : []);
      setDomainsOfInterest(Array.isArray(user.domainsOfInterest) ? user.domainsOfInterest : []);
      setInstitutionVerified(Boolean(user.institutionVerified));
    }
  }, [user]);

  useEffect(() => {
    if (routeLocation.hash) {
      const targetEl = document.getElementById(routeLocation.hash.replace(/^#/, ""));
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [routeLocation.hash]);

  useEffect(() => {
    if (!user) return;
    fetchProfileCompletion()
      .then((res) => {
        setCompletion(res.completion);
        setInstitutionVerified(Boolean(res.institutionVerified));
      })
      .catch(() => {});

    fetchPrivacySettings()
      .then((res) => {
        setPrivacy(res.privacySettings);
        setFormData((prev) => ({
          ...prev,
          department: res.department || prev.department,
        }));
        if (res.interestTags?.length) {
          setLearningInterests((prev) => (prev.length > 0 ? prev : res.interestTags));
        }
      })
      .catch(() => {});

    fetchBlockedUsers()
      .then(setBlockedUsers)
      .catch(() => {});
  }, [user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|gif|webp)$/i.test(file.type)) {
      toast.error("Only JPEG, PNG, GIF, or WEBP images are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar image must be 2MB or smaller.");
      return;
    }

    setUploadingAvatar(true);
    const formPayload = new FormData();
    formPayload.append("file", file);

    try {
      const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
      const res = await fetch(`${API_URL}/api/uploads`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        body: formPayload,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Upload failed");
      setFormData((prev) => ({ ...prev, avatar_url: data.url }));
      toast.success("Avatar uploaded. Click Save Profile to apply.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload avatar");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    const errs: Record<string, string> = {};
    if (formData.full_name.trim() && formData.full_name.trim().length < 2) {
      errs.full_name = "Full name must be at least 2 characters.";
    }
    if (formData.username.trim() && !/^[a-zA-Z0-9_.-]{3,30}$/.test(formData.username.trim())) {
      errs.username = "Username must be 3-30 characters (letters, numbers, dots, hyphens, underscores).";
    }
    if (formData.graduation_year.trim()) {
      const yr = Number(formData.graduation_year);
      if (!Number.isInteger(yr) || yr < 1980 || yr > 2050) {
        errs.graduation_year = "Graduation year must be between 1980 and 2050.";
      }
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error(Object.values(errs)[0]);
      return;
    }

    setLoading(true);
    try {
      const res = await api.put("/users/me", {
        full_name: formData.full_name,
        username: formData.username,
        bio: formData.bio,
        location: formData.location,
        university: formData.university,
        department: formData.department,
        degree: formData.degree,
        academicYear: formData.academicYear,
        semester: formData.semester,
        section: formData.section,
        batch: formData.batch,
        graduation_year: formData.graduation_year ? Number(formData.graduation_year) : null,
        avatar_url: formData.avatar_url,
        skills: technicalSkills,
        nonTechnicalSkills,
        preferredTechnologies,
        interestTags: learningInterests,
        careerInterests,
        domainsOfInterest,
        careerGoal: {
          targetRole: formData.targetRole.trim(),
          targetSkills: preferredTechnologies,
        },
      });
      if (res.data?.completion) {
        setCompletion(res.data.completion);
      } else {
        fetchProfileCompletion().then((c) => setCompletion(c.completion)).catch(() => {});
      }
      await fetchUser();
      toast.success("Profile updated successfully!");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  const handleSavePrivacy = async () => {
    try {
      setPrivacyLoading(true);
      await updatePrivacySettings(privacy);
      await fetchUser();
      toast.success("Privacy controls updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update privacy settings");
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleUnblock = async (targetId: string) => {
    try {
      await toggleBlockUser(targetId);
      setBlockedUsers((prev) => prev.filter((u) => u._id !== targetId));
      toast.success("User unblocked");
    } catch {
      toast.error("Failed to unblock user");
    }
  };

  return (
    <SettingsLayout>
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-medium">Profile &amp; Privacy Settings</h3>
          <p className="text-sm text-muted-foreground">
            Manage how your academic profile, skills, and availability appear across StudentHub.
          </p>
        </div>

        <ProfileCompletionCard completion={completion} institutionVerified={institutionVerified} />

        <Card id="section-basic">
          <CardHeader>
            <CardTitle>Public Profile</CardTitle>
            <CardDescription>Update your public facing student details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-6">
              <Avatar className="h-24 w-24 border">
                <AvatarImage src={formData.avatar_url || ""} />
                <AvatarFallback className="text-2xl bg-primary text-primary-foreground font-semibold">
                  {(formData.full_name || formData.username || "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-2">
                <Label htmlFor="avatar-upload" className="cursor-pointer">
                  <div className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors bg-secondary text-secondary-foreground hover:bg-secondary/80 h-10 py-2 px-4 gap-2">
                    {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                    Change Avatar
                  </div>
                </Label>
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar}
                />
                <p className="text-xs text-muted-foreground">JPG, GIF or PNG. Max size of 2MB.</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="full_name">Full Name</Label>
                <Input id="full_name" name="full_name" value={formData.full_name} onChange={handleChange} placeholder="John Doe" />
                {fieldErrors.full_name && <p className="text-xs text-destructive">{fieldErrors.full_name}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" value={formData.username} onChange={handleChange} placeholder="johndoe123" />
                {fieldErrors.username && <p className="text-xs text-destructive">{fieldErrors.username}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={user?.email || ""} disabled className="bg-muted" />
              <p className="text-[0.8rem] text-muted-foreground">Your email address cannot be changed directly here.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Bio</Label>
              <Textarea
                id="bio"
                name="bio"
                value={formData.bio}
                onChange={handleChange}
                placeholder="Tell classmates about your interests, coursework, and goals"
                className="resize-none"
                rows={4}
              />
            </div>

            <div id="section-academic" className="space-y-4 pt-3 border-t">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold">Academic Information</h4>
                  <p className="text-xs text-muted-foreground">College, department, year, semester, section, and batch.</p>
                </div>
                <Badge
                  variant="outline"
                  className={
                    institutionVerified
                      ? "gap-1 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                      : "gap-1 text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10"
                  }
                >
                  {institutionVerified ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" /> Verified Official
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" /> Self-Reported
                    </>
                  )}
                </Badge>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="university">University / College</Label>
                  <Input id="university" name="university" value={formData.university} onChange={handleChange} placeholder="Stanford University" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Department / Branch</Label>
                  <Input id="department" name="department" value={formData.department} onChange={handleChange} placeholder="Computer Science & Engineering" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="degree">Degree</Label>
                  <Input id="degree" name="degree" value={formData.degree} onChange={handleChange} placeholder="B.Tech / B.S." />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="academicYear">Academic Year</Label>
                  <Input id="academicYear" name="academicYear" value={formData.academicYear} onChange={handleChange} placeholder="3rd Year" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="semester">Semester</Label>
                  <Input id="semester" name="semester" value={formData.semester} onChange={handleChange} placeholder="Sem 5" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="section">Section</Label>
                  <Input id="section" name="section" value={formData.section} onChange={handleChange} placeholder="A" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="batch">Batch (Where Applicable)</Label>
                  <Input id="batch" name="batch" value={formData.batch} onChange={handleChange} placeholder="2023-2027" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="graduation_year">Graduation Year</Label>
                  <Input id="graduation_year" name="graduation_year" type="number" value={formData.graduation_year} onChange={handleChange} placeholder="2027" />
                  {fieldErrors.graduation_year && <p className="text-xs text-destructive">{fieldErrors.graduation_year}</p>}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input id="location" name="location" value={formData.location} onChange={handleChange} placeholder="Bengaluru, IN" />
            </div>

            <div id="section-skills" className="space-y-4 pt-3 border-t">
              <div>
                <h4 className="text-sm font-semibold">Skills, Technologies &amp; Learning Interests</h4>
                <p className="text-xs text-muted-foreground">Used for peer matching, study group recommendations, and discovery.</p>
              </div>
              <TagChipInput
                id="profile-tech-skills"
                label="Technical Skills"
                value={technicalSkills}
                onChange={setTechnicalSkills}
                placeholder="TypeScript, React, Python..."
                suggestions={["TypeScript", "React", "Python", "SQL", "Node.js"]}
              />
              <TagChipInput
                id="profile-soft-skills"
                label="Non-Technical Skills"
                value={nonTechnicalSkills}
                onChange={setNonTechnicalSkills}
                placeholder="Communication, Leadership..."
                suggestions={["Communication", "Leadership", "Technical Writing", "Problem Solving"]}
              />
              <TagChipInput
                id="profile-pref-tech"
                label="Preferred Technologies"
                value={preferredTechnologies}
                onChange={setPreferredTechnologies}
                placeholder="Docker, MongoDB, AWS..."
                suggestions={["Docker", "MongoDB", "PostgreSQL", "AWS", "Next.js"]}
              />
              <TagChipInput
                id="profile-learning-interests"
                label="Learning Interests"
                value={learningInterests}
                onChange={setLearningInterests}
                placeholder="System Design, AI Research..."
                suggestions={["System Design", "AI & Data Science", "Open Source", "Cloud & DevOps"]}
              />
            </div>

            <div id="section-career" className="space-y-4 pt-3 border-t">
              <div>
                <h4 className="text-sm font-semibold">Career Interests &amp; Domains</h4>
                <p className="text-xs text-muted-foreground">Power personalized internship, placement, and mentorship matches.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="targetRole">Target Role</Label>
                <Input
                  id="targetRole"
                  name="targetRole"
                  value={formData.targetRole}
                  onChange={handleChange}
                  placeholder="e.g., Full-Stack Engineer"
                />
              </div>
              <TagChipInput
                id="profile-career-interests"
                label="Career Interests"
                value={careerInterests}
                onChange={setCareerInterests}
                placeholder="Backend Engineering, ML Engineering..."
                suggestions={["Software Engineering", "Full-Stack Development", "Data Science / ML", "Product Management"]}
              />
              <TagChipInput
                id="profile-domains"
                label="Domains of Interest"
                value={domainsOfInterest}
                onChange={setDomainsOfInterest}
                placeholder="FinTech, EdTech, Developer Tools..."
                suggestions={["FinTech", "EdTech", "HealthTech", "Cloud Infrastructure", "Developer Tools"]}
              />
            </div>

            <div className="pt-2">
              <Button onClick={handleSave} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Profile
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Privacy Controls */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Privacy &amp; Messaging Controls
            </CardTitle>
            <CardDescription>
              Control who can discover your profile, see your details, or send direct messages. For full searchability and granular visibility controls, open <Link to="/settings/privacy" className="text-primary underline underline-offset-2">Privacy &amp; Data Settings</Link>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Profile Visibility</Label>
                <Select
                  value={privacy.profileVisibility}
                  onValueChange={(v) => setPrivacy((p) => ({ ...p, profileVisibility: v as any }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public (Discoverable by students)</SelectItem>
                    <SelectItem value="connections">Connections Only (Limited preview otherwise)</SelectItem>
                    <SelectItem value="private">Private (Hidden from Discover People)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Who Can Message You</Label>
                <Select
                  value={privacy.allowMessagesFrom}
                  onValueChange={(v) => setPrivacy((p) => ({ ...p, allowMessagesFrom: v as any }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="everyone">Anyone on StudentHub</SelectItem>
                    <SelectItem value="connections">Connected Students Only</SelectItem>
                    <SelectItem value="none">Disable Direct Messages</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Show Department &amp; Graduation Year</Label>
                  <p className="text-xs text-muted-foreground">Hide academic department and year in discovery &amp; profile views.</p>
                </div>
                <Switch
                  checked={privacy.showDepartmentYear}
                  onCheckedChange={(checked) => setPrivacy((p) => ({ ...p, showDepartmentYear: checked }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Show Connections List</Label>
                  <p className="text-xs text-muted-foreground">Display your connection count and connections preview on your profile.</p>
                </div>
                <Switch
                  checked={privacy.showConnections}
                  onCheckedChange={(checked) => setPrivacy((p) => ({ ...p, showConnections: checked }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Show Study Group &amp; Team Activity</Label>
                  <p className="text-xs text-muted-foreground">Allow peers to see your public study groups and team participation.</p>
                </div>
                <Switch
                  checked={privacy.showActivity}
                  onCheckedChange={(checked) => setPrivacy((p) => ({ ...p, showActivity: checked }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Show Online Presence</Label>
                  <p className="text-xs text-muted-foreground">Show when you are actively online in People and Direct Messages.</p>
                </div>
                <Switch
                  checked={privacy.showOnlineStatus}
                  onCheckedChange={(checked) => setPrivacy((p) => ({ ...p, showOnlineStatus: checked }))}
                />
              </div>
            </div>

            <div className="pt-2">
              <Button onClick={handleSavePrivacy} disabled={privacyLoading}>
                {privacyLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Privacy Settings
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Blocked Users Management */}
        {blockedUsers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserX className="h-4 w-4 text-muted-foreground" />
                Blocked Users ({blockedUsers.length})
              </CardTitle>
              <CardDescription>
                Blocked users cannot send you messages or connection requests.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {blockedUsers.map((bu) => (
                <div key={bu._id} className="flex items-center justify-between gap-3 p-3 rounded-lg border">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={bu.avatar_url} />
                      <AvatarFallback>{(bu.full_name || bu.username || "U").charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{bu.full_name || bu.username || "User"}</p>
                      {bu.university && <p className="text-xs text-muted-foreground truncate">{bu.university}</p>}
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleUnblock(bu._id)}>
                    Unblock
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Alumni Opt-In Section */}
        <AlumniOptInForm />
      </div>
    </SettingsLayout>
  );
}
