import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { ScrollReveal } from "@/components/animations/ScrollReveal";
import { ParallaxSection } from "@/components/animations/ParallaxSection";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Lightbulb, Heart, Bookmark, Loader2, Award, AlertCircle } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

interface CommunityHackPost {
  _id: string;
  content: string;
  tags?: string[];
  like_count?: number;
  is_liked?: boolean;
  is_saved?: boolean;
  createdAt?: string;
  author?: { full_name?: string; username?: string };
}

const DailyHacks = () => {
  const [selectedTab, setSelectedTab] = useState("hacks");
  const [posts, setPosts] = useState<CommunityHackPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [titleText, setTitleText] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeTag = selectedTab === "achievements" ? "achievement" : "daily-hack";

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/community/posts?tag=${encodeURIComponent(activeTag)}&limit=30`);
      const items = Array.isArray(res.data) ? res.data : res.data?.posts || [];
      setPosts(items);
    } catch {
      setError("Could not load community entries right now.");
    } finally {
      setLoading(false);
    }
  }, [activeTag]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const combined = titleText.trim() ? `${titleText.trim()}\n\n${bodyText.trim()}` : bodyText.trim();
    if (!combined) {
      toast.error("Please enter details before posting.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/community/posts", {
        content: combined,
        tags: [activeTag],
        privacy: "public",
      });
      toast.success(selectedTab === "achievements" ? "Achievement shared!" : "Daily hack posted!");
      setTitleText("");
      setBodyText("");
      setDialogOpen(false);
      fetchPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to publish post. Please sign in and retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      await api.post(`/community/posts/${postId}/like`);
      fetchPosts();
    } catch {
      toast.error("Sign in required to react.");
    }
  };

  const handleSave = async (postId: string) => {
    try {
      await api.post(`/community/posts/${postId}/save`);
      toast.success("Bookmark updated");
      fetchPosts();
    } catch {
      toast.error("Sign in required to bookmark.");
    }
  };

  const renderFeed = () => {
    if (loading) {
      return (
        <div className="flex justify-center py-12" role="status" aria-label="Loading entries">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      );
    }
    if (error) {
      return (
        <Card className="max-w-xl mx-auto p-6 text-center space-y-3 border-destructive/30">
          <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" onClick={fetchPosts}>Retry</Button>
        </Card>
      );
    }
    if (posts.length === 0) {
      return (
        <div className="max-w-2xl mx-auto">
          <EmptyState
            icon={selectedTab === "achievements" ? Award : Lightbulb}
            title={selectedTab === "achievements" ? "No achievements shared yet" : "No daily hacks posted yet"}
            description="Be the first to share a study workflow, tip, or milestone with peers."
            actionLabel="Share Now"
            onAction={() => setDialogOpen(true)}
          />
        </div>
      );
    }

    return (
      <div className="max-w-2xl mx-auto space-y-4">
        {posts.map((post, index) => {
          const [headline, ...rest] = (post.content || "").split("\n\n");
          const hasSplit = rest.length > 0;
          return (
            <ScrollReveal key={post._id} delay={0.05 * (index % 5)}>
              <Card className="hover-lift">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h3 className="font-bold mb-1">{hasSplit ? headline : "Community Tip"}</h3>
                      <p className="text-sm text-muted-foreground">
                        by {post.author?.full_name || post.author?.username || "Student"}
                        {post.createdAt ? ` · ${formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })}` : ""}
                      </p>
                    </div>
                    <Badge variant="secondary">{activeTag}</Badge>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{hasSplit ? rest.join("\n\n") : headline}</p>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3">
                    <Button variant="ghost" size="sm" className="gap-2" onClick={() => handleLike(post._id)}>
                      <Heart className={`h-4 w-4 ${post.is_liked ? "fill-red-500 text-red-500" : ""}`} />
                      <span>{post.like_count ?? 0}</span>
                    </Button>
                    <Button variant="ghost" size="sm" aria-label="Save post" onClick={() => handleSave(post._id)}>
                      <Bookmark className={`h-4 w-4 ${post.is_saved ? "fill-primary text-primary" : ""}`} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </ScrollReveal>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <ParallaxSection speed={0.3}>
        <section className="relative overflow-hidden py-16 md:py-24">
          <div className="container mx-auto px-4 relative z-10">
            <ScrollReveal direction="down">
              <div className="mx-auto max-w-3xl text-center">
                <Badge variant="default" className="mb-6">
                  <Lightbulb className="mr-1 h-3 w-3" />
                  Tips & Achievements
                </Badge>
                <h1 className="mb-6 text-4xl font-bold tracking-tight md:text-6xl">
                  Daily Hacks &{" "}
                  <span className="text-foreground display-font">Showcase</span>
                </h1>
                <p className="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground">
                  Share your daily learnings, celebrate achievements, and inspire the community.
                </p>

                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="lg" className="hover-scale">
                      Share Your Hack
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {selectedTab === "achievements" ? "Share an Achievement" : "Share a Daily Hack"}
                      </DialogTitle>
                      <DialogDescription>
                        Publish a practical workflow tip or learning milestone to the StudentHub community feed.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleShare} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="hack-title">Title (optional)</Label>
                        <Input
                          id="hack-title"
                          placeholder="e.g., Pomodoro + Active Recall sheet"
                          value={titleText}
                          onChange={(e) => setTitleText(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="hack-body">Details</Label>
                        <Textarea
                          id="hack-body"
                          placeholder="Describe your workflow, shortcut, or win..."
                          rows={5}
                          value={bodyText}
                          onChange={(e) => setBodyText(e.target.value)}
                          required
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                        <Button type="submit" disabled={submitting}>
                          {submitting ? "Posting..." : "Publish"}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </ParallaxSection>

      <div className="container mx-auto px-4 py-12">
        <Tabs value={selectedTab} onValueChange={setSelectedTab} className="space-y-8">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-2">
            <TabsTrigger value="hacks">Daily Hacks</TabsTrigger>
            <TabsTrigger value="achievements">Achievements</TabsTrigger>
          </TabsList>

          <TabsContent value="hacks" className="space-y-6">
            {renderFeed()}
          </TabsContent>

          <TabsContent value="achievements" className="space-y-6">
            {renderFeed()}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default DailyHacks;
