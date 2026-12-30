import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import api from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, SubjectItem, WorkspaceNoteItem } from '@/services/learningWorkspaceApi';
import { sanitizeHtml } from '@/utils/sanitizeHtml';
import { sanitizeUrl } from '@/lib/safeUrl';
import {
  AlertTriangle,
  Archive,
  Bold,
  Bookmark,
  Check,
  Code,
  Download,
  Eye,
  FileText,
  Heading2,
  Italic,
  Link2,
  List,
  Lock,
  Paperclip,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

type SaveState = 'idle' | 'saving' | 'saved' | 'conflict' | 'error';

export const WorkspaceNotesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [notes, setNotes] = useState<WorkspaceNoteItem[]>([]);
  const [taxonomy, setTaxonomy] = useState<{ folders: string[]; collections: string[]; tags: string[] }>({
    folders: [],
    collections: [],
    tags: [],
  });
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [myGroups, setMyGroups] = useState<Array<{ _id: string; name: string; category?: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [selectedNote, setSelectedNote] = useState<WorkspaceNoteItem | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [folder, setFolder] = useState('General');
  const [collectionName, setCollectionName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [subjectId, setSubjectId] = useState('none');
  const [revision, setRevision] = useState(1);

  const [previewMode, setPreviewMode] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [conflictNote, setConflictNote] = useState<WorkspaceNoteItem | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const hydratedNoteIdRef = useRef<string | null>(null);

  const hydrateEditor = useCallback((note: WorkspaceNoteItem | null) => {
    hydratedNoteIdRef.current = note?._id || null;
    setSelectedNote(note);
    setTitle(note?.title || '');
    setContent(note?.content || '');
    setFolder(note?.folder || 'General');
    setCollectionName(note?.collectionName || '');
    setTagsInput((note?.tags || []).join(', '));
    setSubjectId(note?.subjectId?._id || 'none');
    setRevision(note?.revision || 1);
    setSaveState(note ? 'saved' : 'idle');
    setConflictNote(null);
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [notesRes, subjRes, groupsRes] = await Promise.all([
        learningWorkspaceApi.listNotes({
          archived: showArchived ? 'true' : 'false',
          folder: folderFilter,
          tag: tagFilter,
          search,
        }),
        learningWorkspaceApi.listSubjects({ archived: 'false' }),
        api.get('/study-groups/dashboard/summary').catch(() => ({ data: [] })),
      ]);

      const fetchedNotes: WorkspaceNoteItem[] = notesRes.notes || [];
      setNotes(fetchedNotes);
      setTaxonomy(notesRes.taxonomy || { folders: [], collections: [], tags: [] });
      setSubjects(subjRes.subjects || []);
      setMyGroups(Array.isArray(groupsRes.data) ? groupsRes.data : []);

      const paramNoteId = searchParams.get('noteId');
      if (paramNoteId) {
        const match = fetchedNotes.find((n) => n._id === paramNoteId);
        if (match) {
          const full = await learningWorkspaceApi.getNote(match._id);
          hydrateEditor(full.note);
        }
      } else if (!selectedNote && fetchedNotes.length > 0 && searchParams.get('new') !== '1') {
        const full = await learningWorkspaceApi.getNote(fetchedNotes[0]._id);
        hydrateEditor(full.note);
      }
    } catch {
      toast.error('Failed to load workspace notes');
    } finally {
      setLoading(false);
    }
  }, [showArchived, folderFilter, tagFilter, search]);

  useEffect(() => {
    loadData();
  }, [showArchived, folderFilter, tagFilter]);

  const handleCreateNote = useCallback(async (initialSubjectId?: string) => {
    try {
      const subParam = initialSubjectId || searchParams.get('subjectId');
      const res = await learningWorkspaceApi.createNote({
        title: 'Untitled Study Note',
        content: '<p></p>',
        folder: 'General',
        subjectId: subParam && subParam !== 'none' ? subParam : null,
      });
      setSearchParams({});
      await loadData();
      hydrateEditor(res.note);
      setPreviewMode(false);
      toast.success('Created private note');
    } catch {
      toast.error('Could not create note');
    }
  }, [searchParams, loadData, hydrateEditor]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      handleCreateNote(searchParams.get('subjectId') || undefined);
    }
  }, [searchParams, handleCreateNote]);

  const persistNote = useCallback(
    async (forceOverwrite = false) => {
      if (!selectedNote) return;
      try {
        setSaveState('saving');
        const tags = tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const res = await learningWorkspaceApi.updateNote(selectedNote._id, {
          title: title.trim() || 'Untitled Note',
          content,
          folder: folder.trim() || 'General',
          collectionName: collectionName.trim(),
          tags,
          subjectId: subjectId !== 'none' ? subjectId : null,
          expectedRevision: revision,
          forceOverwrite,
        });
        setRevision(res.note.revision);
        setSelectedNote(res.note);
        setConflictNote(null);
        setSaveState('saved');
        setNotes((prev) => prev.map((n) => (n._id === res.note._id ? { ...n, ...res.note } : n)));
      } catch (err: any) {
        if (err?.response?.status === 409) {
          setSaveState('conflict');
          setConflictNote(err.response.data.latestNote || null);
          toast.warning('A newer version of this note exists on the server');
        } else {
          setSaveState('error');
        }
      }
    },
    [selectedNote, title, content, folder, collectionName, tagsInput, subjectId, revision]
  );

  // Debounced autosave when user edits an active note
  useEffect(() => {
    if (!selectedNote || hydratedNoteIdRef.current !== selectedNote._id || saveState === 'conflict') {
      return;
    }
    const dirty =
      title !== (selectedNote.title || '') ||
      content !== (selectedNote.content || '') ||
      folder !== (selectedNote.folder || 'General') ||
      collectionName !== (selectedNote.collectionName || '') ||
      tagsInput !== (selectedNote.tags || []).join(', ') ||
      subjectId !== (selectedNote.subjectId?._id || 'none');

    if (!dirty) return;

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      persistNote(false);
    }, 900);

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [title, content, folder, collectionName, tagsInput, subjectId, selectedNote, saveState, persistNote]);

  const selectNoteItem = async (id: string) => {
    try {
      const full = await learningWorkspaceApi.getNote(id);
      hydrateEditor(full.note);
    } catch {
      toast.error('Failed to open note');
    }
  };

  const applyMarkup = (prefix: string, suffix: string, fallbackText = 'text') => {
    const el = editorRef.current;
    if (!el) {
      setContent((c) => `${c}\n${prefix}${fallbackText}${suffix}`);
      return;
    }
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const selected = content.slice(start, end) || fallbackText;
    const next = content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    setContent(next);
  };

  const handleInsertSafeLink = () => {
    const safe = sanitizeUrl(linkUrl, { allowRelative: false });
    if (!safe) {
      toast.error('Enter a valid http:// or https:// URL');
      return;
    }
    const label = (linkText.trim() || safe).replace(/[<>&"]/g, '');
    setContent((prev) => `${prev}\n<p><a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a></p>`);
    setLinkDialogOpen(false);
    setLinkText('');
    setLinkUrl('');
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedNote) return;
    try {
      setUploadingFile(true);
      const res = await learningWorkspaceApi.uploadNoteAttachment(selectedNote._id, file);
      hydrateEditor(res.note);
      toast.success('Attachment added privately to note');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Attachment upload failed');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleShareToGroup = async (groupId: string) => {
    if (!selectedNote) return;
    try {
      const res = await learningWorkspaceApi.shareNoteWithGroup(selectedNote._id, groupId);
      setSelectedNote(res.note);
      toast.success('Shared note with study group members');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to share note');
    }
  };

  const handleUnshareGroup = async (groupId: string) => {
    if (!selectedNote) return;
    try {
      const res = await learningWorkspaceApi.unshareNoteWithGroup(selectedNote._id, groupId);
      setSelectedNote(res.note);
      toast.success('Removed group sharing');
    } catch {
      toast.error('Failed to revoke sharing');
    }
  };

  const handlePinToggle = async () => {
    if (!selectedNote) return;
    const res = await learningWorkspaceApi.updateNote(selectedNote._id, {
      isPinned: !selectedNote.isPinned,
      expectedRevision: revision,
    });
    hydrateEditor(res.note);
    loadData();
  };

  const handleBookmarkToggle = async () => {
    if (!selectedNote) return;
    const res = await learningWorkspaceApi.updateNote(selectedNote._id, {
      isBookmarked: !selectedNote.isBookmarked,
      expectedRevision: revision,
    });
    hydrateEditor(res.note);
    loadData();
  };

  const handleArchiveOrRestore = async () => {
    if (!selectedNote) return;
    if (selectedNote.isArchived) {
      await learningWorkspaceApi.restoreNote(selectedNote._id);
      toast.success('Note restored');
    } else {
      await learningWorkspaceApi.archiveNote(selectedNote._id);
      toast.success('Note archived');
    }
    hydrateEditor(null);
    loadData();
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <SectionHeader
            title="Notes & Knowledge Library"
            description="Private structured notes organized by folders, tags, and subjects with Study Group sharing."
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowArchived((v) => !v)}>
              <Archive className="h-4 w-4 mr-1.5" /> {showArchived ? 'Active Notes' : 'Archive'}
            </Button>
            <Button size="sm" onClick={() => handleCreateNote()}>
              <Plus className="h-4 w-4 mr-1.5" /> New Note
            </Button>
          </div>
        </div>

        <LearningSubNav />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Notes Sidebar */}
          <Card className="lg:col-span-4 border-slate-200/90 bg-white dark:bg-card h-fit">
            <CardHeader className="pb-3 space-y-2.5">
              <div className="relative">
                <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                <Input
                  placeholder="Search notes & tags..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadData()}
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Select value={folderFilter} onValueChange={setFolderFilter}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Folder" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Folders</SelectItem>
                    {taxonomy.folders.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={tagFilter} onValueChange={setTagFilter}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Tag" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Tags</SelectItem>
                    {taxonomy.tags.map((t) => <SelectItem key={t} value={t}>#{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="max-h-[65vh] overflow-y-auto space-y-2">
              {loading ? (
                <SkeletonList rows={4} />
              ) : notes.length === 0 ? (
                <EmptyState
                  title="No notes match"
                  description="Create a private study note or adjust folder/tag filters."
                  actionLabel="Create Note"
                  onAction={() => handleCreateNote()}
                />
              ) : (
                notes.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => selectNoteItem(n._id)}
                    className={`w-full text-left rounded-xl border p-3 transition-colors ${
                      selectedNote?._id === n._id
                        ? 'border-primary bg-primary/5'
                        : 'border-slate-200/80 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate flex items-center gap-1.5">
                        {n.isPinned && <Pin className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                        {n.title}
                      </span>
                      {n.isBookmarked && <Bookmark className="h-3.5 w-3.5 text-primary fill-primary shrink-0" />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                      {n.plainText || 'Empty note'}
                    </p>
                    <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
                      <span>{n.folder || 'General'}{n.subjectId ? ` · ${n.subjectId.name}` : ''}</span>
                      <span>{n.lastEditedAt ? format(new Date(n.lastEditedAt), 'MMM d') : ''}</span>
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Right Note Editor */}
          <Card className="lg:col-span-8 border-slate-200/90 bg-white dark:bg-card">
            {!selectedNote ? (
              <CardContent className="py-16">
                <EmptyState
                  title="Select or create a personal note"
                  description="Notes support rich formatting, subject linking, file attachments, revision-safe autosave, and explicit Study Group sharing."
                  actionLabel="Create New Note"
                  onAction={() => handleCreateNote()}
                />
              </CardContent>
            ) : (
              <>
                <CardHeader className="border-b pb-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant="outline" className="gap-1">
                        <Lock className="h-3 w-3" />
                        {(selectedNote.sharedWithGroups?.length || 0) > 0
                          ? `Shared with ${selectedNote.sharedWithGroups?.length} group(s)`
                          : 'Private'}
                      </Badge>
                      {saveState === 'saving' && <span className="text-muted-foreground">Saving...</span>}
                      {saveState === 'saved' && (
                        <span className="text-emerald-600 inline-flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> Saved · rev {revision}
                        </span>
                      )}
                      {saveState === 'conflict' && (
                        <span className="text-amber-600 inline-flex items-center gap-1 font-medium">
                          <AlertTriangle className="h-3.5 w-3.5" /> Revision conflict
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="ghost" onClick={handlePinToggle} aria-label="Pin note">
                        <Pin className={`h-4 w-4 ${selectedNote.isPinned ? 'text-amber-500 fill-amber-500' : ''}`} />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={handleBookmarkToggle} aria-label="Bookmark note">
                        <Bookmark className={`h-4 w-4 ${selectedNote.isBookmarked ? 'text-primary fill-primary' : ''}`} />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setPreviewMode((p) => !p)}>
                        <Eye className="h-4 w-4 mr-1.5" /> {previewMode ? 'Edit' : 'Preview'}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setShareOpen(true)}>
                        <Share2 className="h-4 w-4 mr-1.5" /> Share
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => persistNote(false)}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={handleArchiveOrRestore}>
                        {selectedNote.isArchived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>

                  {conflictNote && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                      <span>A newer revision (rev {conflictNote.revision}) exists on the server.</span>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => hydrateEditor(conflictNote)}>
                          Load Latest
                        </Button>
                        <Button size="sm" onClick={() => persistNote(true)}>
                          Overwrite with Mine
                        </Button>
                      </div>
                    </div>
                  )}

                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Note title..."
                    className="text-lg font-semibold"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <Input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Folder (e.g. Lectures)" className="h-8 text-xs" />
                    <Input value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="Collection" className="h-8 text-xs" />
                    <Input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Tags (comma-separated)" className="h-8 text-xs" />
                    <Select value={subjectId} onValueChange={setSubjectId}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Subject" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Subject Linked</SelectItem>
                        {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4">
                  {/* Rich Formatting Toolbar */}
                  {!previewMode && (
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-slate-50 p-1.5">
                      <Button type="button" size="sm" variant="ghost" onClick={() => applyMarkup('<h2>', '</h2>', 'Section Heading')}>
                        <Heading2 className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => applyMarkup('<strong>', '</strong>', 'bold text')}>
                        <Bold className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => applyMarkup('<em>', '</em>', 'italic text')}>
                        <Italic className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => applyMarkup('<ul><li>', '</li></ul>', 'List item')}>
                        <List className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => applyMarkup('<pre><code>', '</code></pre>', 'code snippet')}>
                        <Code className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setLinkDialogOpen(true)}>
                        <Link2 className="h-4 w-4" />
                      </Button>
                      <label className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white border cursor-pointer hover:bg-slate-100">
                        <Paperclip className="h-3.5 w-3.5" />
                        {uploadingFile ? 'Uploading...' : 'Attach File'}
                        <input type="file" className="hidden" onChange={handleUploadAttachment} disabled={uploadingFile} />
                      </label>
                    </div>
                  )}

                  {previewMode ? (
                    <div
                      className="prose prose-sm max-w-none min-h-[260px] rounded-xl border p-4 bg-slate-50/40"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(content || '<p>No content yet.</p>') }}
                    />
                  ) : (
                    <Textarea
                      ref={editorRef}
                      rows={13}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Write structured study notes, formulas, summaries, or HTML snippets..."
                      className="font-mono text-sm leading-relaxed"
                    />
                  )}

                  {/* Private Attachments */}
                  {selectedNote.attachments && selectedNote.attachments.length > 0 && (
                    <div className="border-t pt-3">
                      <p className="text-xs font-semibold text-muted-foreground mb-2">Attached Files ({selectedNote.attachments.length})</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedNote.attachments.map((att) => (
                          <Button
                            key={att.docId}
                            size="sm"
                            variant="outline"
                            onClick={() => learningWorkspaceApi.downloadNoteAttachment(selectedNote._id, att.docId, att.originalName)}
                          >
                            <Download className="h-3.5 w-3.5 mr-1.5" /> {att.originalName}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </>
            )}
          </Card>
        </div>

        {/* Safe Link Modal */}
        <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Insert Reference Link</DialogTitle>
              <DialogDescription>Only safe http:// and https:// URLs are permitted.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Link Text</Label>
                <Input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Documentation or Lecture URL" />
              </div>
              <div>
                <Label>URL</Label>
                <Input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLinkDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleInsertSafeLink}>Insert Link</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Share Note to Study Group Modal */}
        <Dialog open={shareOpen} onOpenChange={setShareOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Share Note with a Study Group</DialogTitle>
              <DialogDescription>
                Notes stay strictly private until you explicitly choose an active study group below.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 max-h-72 overflow-y-auto">
              {myGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground">Join an active study group first to share notes.</p>
              ) : (
                myGroups.map((g) => {
                  const already = (selectedNote?.sharedWithGroups || []).some(
                    (sg) => (typeof sg.groupId === 'string' ? sg.groupId : sg.groupId?._id) === g._id
                  );
                  return (
                    <div key={g._id} className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <p className="font-medium text-sm">{g.name}</p>
                        <p className="text-xs text-muted-foreground">{g.category}</p>
                      </div>
                      {already ? (
                        <Button size="sm" variant="outline" onClick={() => handleUnshareGroup(g._id)}>
                          Revoke
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => handleShareToGroup(g._id)}>
                          Share Note
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShareOpen(false)}>Done</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default WorkspaceNotesPage;
