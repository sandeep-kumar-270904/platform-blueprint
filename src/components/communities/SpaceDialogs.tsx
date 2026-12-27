import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import {
  SpaceItem,
  createCommunitySpace,
  updateCommunitySpace,
  shareCommunityResource,
} from '@/hooks/usePhase2Communities';
import { toast } from 'sonner';

interface SpaceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  communityId: string;
  editingSpace?: SpaceItem | null;
  onSaved: () => void;
}

export function SpaceFormDialog({
  open,
  onOpenChange,
  communityId,
  editingSpace,
  onSaved,
}: SpaceModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<SpaceItem['type']>('general');
  const [visibility, setVisibility] = useState<SpaceItem['visibility']>('all_members');
  const [allowedRoles, setAllowedRoles] = useState<string[]>(['owner', 'admin', 'moderator']);
  const [postingPermission, setPostingPermission] = useState<'all_members' | 'staff_only'>('all_members');
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingSpace) {
      setName(editingSpace.name);
      setDescription(editingSpace.description || '');
      setType(editingSpace.type);
      setVisibility(editingSpace.visibility);
      setAllowedRoles(editingSpace.allowedRoles || ['owner', 'admin']);
      setPostingPermission(editingSpace.postingPermission);
      setIsPinned(Boolean(editingSpace.isPinned));
    } else {
      setName('');
      setDescription('');
      setType('general');
      setVisibility('all_members');
      setAllowedRoles(['owner', 'admin', 'moderator']);
      setPostingPermission('all_members');
      setIsPinned(false);
    }
  }, [editingSpace, open]);

  const toggleRole = (role: string) => {
    setAllowedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setSaving(true);
      const payload = {
        name: name.trim(),
        description: description.trim(),
        type,
        visibility,
        allowedRoles,
        postingPermission,
        isPinned,
      };
      if (editingSpace) {
        await updateCommunitySpace(communityId, editingSpace._id, payload);
        toast.success('Space updated');
      } else {
        await createCommunitySpace(communityId, payload);
        toast.success('Space created');
      }
      onOpenChange(false);
      onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save space');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingSpace ? 'Edit Space' : 'Create Space'}</DialogTitle>
          <DialogDescription>
            Configure space topic, channel type, and member access permissions.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="space-name">Space Name *</Label>
            <Input
              id="space-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. React & Next.js"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="space-desc">Description</Label>
            <Textarea
              id="space-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What belongs in this space?"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Space Type</Label>
              <Select
                value={type}
                onValueChange={(v) => {
                  const next = v as SpaceItem['type'];
                  setType(next);
                  if (next === 'announcements') setPostingPermission('staff_only');
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General Discussion</SelectItem>
                  <SelectItem value="announcements">Announcements</SelectItem>
                  <SelectItem value="qa">Q&amp;A Help</SelectItem>
                  <SelectItem value="resources">Resources</SelectItem>
                  <SelectItem value="showcase">Project Showcase</SelectItem>
                  <SelectItem value="events">Events &amp; Sessions</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Who Can Post</Label>
              <Select
                value={postingPermission}
                onValueChange={(v) => setPostingPermission(v as 'all_members' | 'staff_only')}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all_members">All Active Members</SelectItem>
                  <SelectItem value="staff_only">Admins &amp; Moderators Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Space Access</Label>
            <Select
              value={visibility}
              onValueChange={(v) => setVisibility(v as SpaceItem['visibility'])}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all_members">All Community Members</SelectItem>
                <SelectItem value="roles">Restricted by Role</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {visibility === 'roles' && (
            <div className="rounded-lg border p-3 space-y-2 bg-muted/30">
              <Label className="text-xs font-semibold">Allowed Roles</Label>
              <div className="grid grid-cols-2 gap-2">
                {['owner', 'admin', 'moderator', 'member'].map((r) => (
                  <label key={r} className="flex items-center gap-2 text-xs capitalize cursor-pointer">
                    <Checkbox
                      checked={allowedRoles.includes(r)}
                      onCheckedChange={() => toggleRole(r)}
                    />
                    {r}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <Label htmlFor="space-pinned" className="text-sm font-normal">
              Pin space near top of sidebar
            </Label>
            <Switch id="space-pinned" checked={isPinned} onCheckedChange={setIsPinned} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              {editingSpace ? 'Save Changes' : 'Create Space'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ShareResourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  communityId: string;
  spaces: SpaceItem[];
  defaultSpaceId?: string;
  linkOptions: { learningResources: any[]; notes: any[] };
  onShared: () => void;
}

export function ShareCommunityResourceDialog({
  open,
  onOpenChange,
  communityId,
  spaces,
  defaultSpaceId,
  linkOptions,
  onShared,
}: ShareResourceModalProps) {
  const [resourceType, setResourceType] = useState<'link' | 'learning_resource' | 'note'>('link');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Guide');
  const [tags, setTags] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedRefId, setSelectedRefId] = useState('');
  const [spaceId, setSpaceId] = useState(defaultSpaceId || 'none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (defaultSpaceId) setSpaceId(defaultSpaceId);
  }, [defaultSpaceId, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      setSaving(true);
      await shareCommunityResource(communityId, {
        spaceId: spaceId !== 'none' ? spaceId : null,
        title: title.trim(),
        description: description.trim(),
        category,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        resourceType,
        externalUrl: resourceType === 'link' ? externalUrl.trim() : '',
        learningResourceId: resourceType === 'learning_resource' ? selectedRefId : null,
        noteId: resourceType === 'note' ? selectedRefId : null,
      });
      toast.success('Resource shared with community');
      setTitle('');
      setDescription('');
      setExternalUrl('');
      setTags('');
      onOpenChange(false);
      onShared();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to share resource');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share Learning Resource</DialogTitle>
          <DialogDescription>
            Link a StudentHub resource, note, or verified external guide into this community.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Resource Source</Label>
              <Select
                value={resourceType}
                onValueChange={(v) => {
                  setResourceType(v as any);
                  setSelectedRefId('');
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="link">External Article / Docs URL</SelectItem>
                  <SelectItem value="learning_resource">StudentHub Learning Resource</SelectItem>
                  <SelectItem value="note">NotesHub Study Note</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Target Space</Label>
              <Select value={spaceId} onValueChange={setSpaceId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">General Community Library</SelectItem>
                  {spaces.filter((s) => !s.isArchived).map((sp) => (
                    <SelectItem key={sp._id} value={sp._id}>{sp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {resourceType === 'learning_resource' && (
            <div className="space-y-1.5">
              <Label>Select Learning Resource</Label>
              <Select
                value={selectedRefId}
                onValueChange={(id) => {
                  setSelectedRefId(id);
                  const found = linkOptions.learningResources.find((r) => r._id === id);
                  if (found && !title) setTitle(found.title);
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose a curated resource..." /></SelectTrigger>
                <SelectContent>
                  {linkOptions.learningResources.map((r) => (
                    <SelectItem key={r._id} value={r._id}>
                      {r.title} ({r.technology})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {resourceType === 'note' && (
            <div className="space-y-1.5">
              <Label>Select Study Note</Label>
              <Select
                value={selectedRefId}
                onValueChange={(id) => {
                  setSelectedRefId(id);
                  const found = linkOptions.notes.find((n) => n._id === id);
                  if (found && !title) setTitle(found.title);
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose a study note..." /></SelectTrigger>
                <SelectContent>
                  {linkOptions.notes.map((n) => (
                    <SelectItem key={n._id} value={n._id}>
                      {n.title} ({n.subject})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {resourceType === 'link' && (
            <div className="space-y-1.5">
              <Label htmlFor="res-url">URL *</Label>
              <Input
                id="res-url"
                type="url"
                required
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="res-title">Title *</Label>
            <Input
              id="res-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Complete React Server Components Guide"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="res-cat">Category</Label>
              <Input
                id="res-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Guide, Cheatsheet, Video"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="res-tags">Tags (comma-separated)</Label>
              <Input
                id="res-tags"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="React, Performance"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="res-desc">Description</Label>
            <Textarea
              id="res-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Why is this useful?"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Share Resource
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
