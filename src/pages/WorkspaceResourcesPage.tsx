import React, { useEffect, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, SubjectItem, WorkspaceResourceItem } from '@/services/learningWorkspaceApi';
import { sanitizeUrl } from '@/lib/safeUrl';
import { BookmarkPlus, ExternalLink, FolderPlus, Library, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const WorkspaceResourcesPage: React.FC = () => {
  const [resources, setResources] = useState<WorkspaceResourceItem[]>([]);
  const [catalogYoutube, setCatalogYoutube] = useState<any[]>([]);
  const [catalogCommunity, setCatalogCommunity] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');

  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [resourceType, setResourceType] = useState<'website' | 'pdf' | 'video' | 'documentation' | 'notes' | 'practice'>('website');
  const [subjectId, setSubjectId] = useState('none');
  const [collectionName, setCollectionName] = useState('General');
  const [difficulty, setDifficulty] = useState('Beginner');
  const [tagsText, setTagsText] = useState('');

  const loadLibrary = async () => {
    try {
      setLoading(true);
      const [libRes, catRes, subRes] = await Promise.all([
        learningWorkspaceApi.listResources({
          search,
          resourceType: typeFilter,
          collectionName: collectionFilter,
          subjectId: subjectFilter,
        }),
        learningWorkspaceApi.browseCatalog({ search }),
        learningWorkspaceApi.listSubjects({ archived: 'false' }),
      ]);
      setResources(libRes.resources || []);
      setCollections(libRes.collections || []);
      setCatalogYoutube(catRes.youtubeResources || []);
      setCatalogCommunity(catRes.communityResources || []);
      setSubjects(subRes.subjects || []);
    } catch {
      toast.error('Failed to load resource library');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLibrary();
  }, [typeFilter, collectionFilter, subjectFilter]);

  const handleAddPersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (url.trim() && !sanitizeUrl(url, { allowRelative: false })) {
      toast.error('URL must start with http:// or https://');
      return;
    }
    try {
      await learningWorkspaceApi.saveResource({
        title: title.trim(),
        url: url.trim(),
        resourceType,
        subjectId: subjectId !== 'none' ? subjectId : null,
        collectionName: collectionName.trim() || 'General',
        difficulty,
        tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
      });
      toast.success('Material saved to workspace');
      setAddOpen(false);
      setTitle('');
      setUrl('');
      setTagsText('');
      loadLibrary();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save resource');
    }
  };

  const handleBookmarkCatalog = async (learningResourceId: string) => {
    try {
      const res = await learningWorkspaceApi.saveResource({ learningResourceId, collectionName: 'Curated Videos' });
      toast.success(res.alreadySaved ? 'Already in your library' : 'Bookmarked to Workspace Library');
      loadLibrary();
    } catch {
      toast.error('Could not bookmark video');
    }
  };

  const handleOpenResource = async (r: WorkspaceResourceItem) => {
    await learningWorkspaceApi.recordResourceView(r._id).catch(() => {});
  };

  const handleDelete = async (id: string) => {
    try {
      await learningWorkspaceApi.deleteResource(id);
      toast.success('Removed from workspace library');
      loadLibrary();
    } catch {
      toast.error('Failed to remove resource');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <SectionHeader
            title="Study Resource Library"
            description="Organize personal PDFs, docs, links, and bookmark StudentHub curated learning videos."
          />
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4 mr-1.5" /> Add Study Material
          </Button>
        </div>

        <LearningSubNav />

        <Tabs defaultValue="library" className="space-y-4">
          <TabsList>
            <TabsTrigger value="library">My Workspace Library ({resources.length})</TabsTrigger>
            <TabsTrigger value="catalog">Browse StudentHub Catalog ({catalogYoutube.length + catalogCommunity.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="library" className="space-y-4">
            <Card className="border-slate-200/80 bg-white dark:bg-card">
              <CardContent className="pt-4 pb-4 flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    placeholder="Search saved materials, tags, contributors..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadLibrary()}
                    className="pl-9"
                  />
                </div>
                <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                  <SelectTrigger className="w-full md:w-44"><SelectValue placeholder="Subject" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Subjects</SelectItem>
                    {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="video">Video</SelectItem>
                    <SelectItem value="pdf">PDF</SelectItem>
                    <SelectItem value="documentation">Docs</SelectItem>
                    <SelectItem value="website">Website</SelectItem>
                    <SelectItem value="practice">Practice</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={collectionFilter} onValueChange={setCollectionFilter}>
                  <SelectTrigger className="w-full md:w-40"><SelectValue placeholder="Collection" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Collections</SelectItem>
                    {collections.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="secondary" onClick={loadLibrary}>Filter</Button>
              </CardContent>
            </Card>

            {loading ? (
              <SkeletonList rows={4} />
            ) : resources.length === 0 ? (
              <EmptyState
                title="No saved study resources"
                description="Add a personal study link/material or bookmark curated videos from the Platform Catalog tab."
                actionLabel="Add Study Material"
                onAction={() => setAddOpen(true)}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {resources.map((r) => {
                  const safeHref = sanitizeUrl(r.url, { allowRelative: false });
                  return (
                    <Card key={r._id} className="border-slate-200/90 bg-white dark:bg-card flex flex-col justify-between">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <CardTitle className="text-base line-clamp-1">{r.title}</CardTitle>
                            <CardDescription className="mt-0.5">
                              {r.collectionName} · <span className="capitalize">{r.resourceType}</span>
                            </CardDescription>
                          </div>
                          <Badge variant="outline">{r.difficulty || 'Unspecified'}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {r.description && <p className="text-xs text-muted-foreground line-clamp-2">{r.description}</p>}
                        <div className="flex flex-wrap gap-1.5">
                          {r.subjectId && <Badge variant="secondary">{r.subjectId.name}</Badge>}
                          {(r.tags || []).slice(0, 3).map((t) => <Badge key={t} variant="outline" className="text-[11px]">#{t}</Badge>)}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t text-xs text-muted-foreground">
                          <span>Viewed {r.viewCount || 0} time(s)</span>
                          <div className="flex items-center gap-1">
                            {safeHref && (
                              <Button size="sm" variant="outline" asChild onClick={() => handleOpenResource(r)}>
                                <a href={safeHref} target="_blank" rel="noopener noreferrer">
                                  Open <ExternalLink className="h-3.5 w-3.5 ml-1" />
                                </a>
                              </Button>
                            )}
                            <Button size="icon" variant="ghost" onClick={() => handleDelete(r._id)} aria-label={`Remove ${r.title}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="catalog" className="space-y-4">
            {catalogYoutube.length === 0 && catalogCommunity.length === 0 ? (
              <EmptyState title="No platform catalog items matched" description="Try another search query." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {catalogYoutube.map((yt) => (
                  <Card key={yt._id} className="border-slate-200/90 bg-white dark:bg-card">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm line-clamp-2">{yt.title}</CardTitle>
                      <CardDescription>{yt.technology} · {yt.topic} · {yt.difficulty}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between pt-2">
                      <Badge variant="outline">YouTube Video</Badge>
                      <Button size="sm" variant="outline" onClick={() => handleBookmarkCatalog(yt._id)}>
                        <BookmarkPlus className="h-4 w-4 mr-1.5" /> Save to Workspace
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save Personal Study Material</DialogTitle>
              <DialogDescription>Add links to lecture PDFs, docs, repositories, or video tutorials.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddPersonal} className="space-y-3">
              <div>
                <Label>Title *</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Operating Systems Lecture 4 Slides" required />
              </div>
              <div>
                <Label>URL (http:// or https://)</Label>
                <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Resource Type</Label>
                  <Select value={resourceType} onValueChange={(v: any) => setResourceType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="website">Website</SelectItem>
                      <SelectItem value="pdf">PDF</SelectItem>
                      <SelectItem value="video">Video</SelectItem>
                      <SelectItem value="documentation">Documentation</SelectItem>
                      <SelectItem value="notes">Notes</SelectItem>
                      <SelectItem value="practice">Practice Set</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Subject (optional)</Label>
                  <Select value={subjectId} onValueChange={setSubjectId}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Collection</Label>
                  <Input value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="General" />
                </div>
                <div>
                  <Label>Difficulty</Label>
                  <Select value={difficulty} onValueChange={setDifficulty}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Beginner">Beginner</SelectItem>
                      <SelectItem value="Intermediate">Intermediate</SelectItem>
                      <SelectItem value="Advanced">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Tags (comma separated)</Label>
                <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="midterm, algorithms, slides" />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit">Save Material</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default WorkspaceResourcesPage;
