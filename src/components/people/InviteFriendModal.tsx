import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Copy, Check, Share2, Mail, MessageCircle, Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { createFriendInvite, InviteRecord } from '@/hooks/usePhase1Social';

interface InviteFriendModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (invite: InviteRecord) => void;
}

export function InviteFriendModal({ open, onOpenChange, onCreated }: InviteFriendModalProps) {
  const [inviteeEmail, setInviteeEmail] = useState('');
  const [note, setNote] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [creating, setCreating] = useState(false);
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreating(true);
      const res = await createFriendInvite({
        inviteeEmail: inviteeEmail.trim() || undefined,
        note: note.trim() || undefined,
        expiresInDays: Number(expiresInDays) || 7,
        maxUses: inviteeEmail.trim() ? 1 : 5,
      });
      const fullUrl = `${window.location.origin}/invite/${res.invite.token}`;
      setCreatedLink(fullUrl);
      toast.success('Personal invitation link created');
      onCreated?.(res.invite);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create invitation link');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink);
      setCopied(true);
      toast.success('Invitation link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed. Please select and copy the link manually.');
    }
  };

  const shareText = `Join me on StudentHub to study together, collaborate on projects, and connect with classmates: ${createdLink || ''}`;

  const handleNativeShare = async () => {
    if (!createdLink || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Join me on StudentHub',
        text: 'Let us study and collaborate together on StudentHub!',
        url: createdLink,
      });
    } catch {
      // User canceled share
    }
  };

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setInviteeEmail('');
      setNote('');
      setCreatedLink(null);
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-primary" />
            Invite a Classmate or Friend
          </DialogTitle>
          <DialogDescription>
            Share a personal StudentHub link. Accepting your invite brings them to StudentHub without automatically connecting your accounts.
          </DialogDescription>
        </DialogHeader>

        {!createdLink ? (
          <form onSubmit={handleGenerate} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Friend&apos;s Email (optional)</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="classmate@university.edu"
                value={inviteeEmail}
                onChange={(e) => setInviteeEmail(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave blank for a multi-use shareable link (up to 5 friends).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-note">Personal Note (optional)</Label>
              <Textarea
                id="invite-note"
                rows={3}
                maxLength={240}
                placeholder="Hey! Join StudentHub so we can collaborate for placements and study groups."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-expiry">Link Expiration</Label>
              <Select value={expiresInDays} onValueChange={setExpiresInDays}>
                <SelectTrigger id="invite-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 days</SelectItem>
                  <SelectItem value="7">7 days</SelectItem>
                  <SelectItem value="14">14 days</SelectItem>
                  <SelectItem value="30">30 days</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => resetAndClose(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Generate Invite Link
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4 pt-2">
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                Your Personal Invite Link
              </Label>
              <div className="flex items-center gap-2">
                <Input value={createdLink} readOnly className="bg-background text-xs font-mono" />
                <Button type="button" size="icon" variant="outline" onClick={handleCopy} aria-label="Copy invite link">
                  {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-center gap-1.5"
                asChild
              >
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  WhatsApp
                </a>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-center gap-1.5"
                asChild
              >
                <a
                  href={`mailto:${encodeURIComponent(inviteeEmail || '')}?subject=${encodeURIComponent('Join me on StudentHub')}&body=${encodeURIComponent(shareText)}`}
                >
                  <Mail className="h-4 w-4 text-primary" />
                  Email
                </a>
              </Button>

              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-center gap-1.5"
                  onClick={handleNativeShare}
                >
                  <Share2 className="h-4 w-4" />
                  Share
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
                  <Copy className="h-4 w-4 mr-1.5" />
                  Copy
                </Button>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreatedLink(null)}>
                Create Another
              </Button>
              <Button type="button" onClick={() => resetAndClose(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
