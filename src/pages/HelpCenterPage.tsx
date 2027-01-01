import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { SectionHeader } from "@/components/ui/section-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  HelpCircle,
  LifeBuoy,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { fetchHelpArticleBySlug, fetchHelpArticles, voteHelpArticle } from "@/hooks/usePhase9Ux";
import { SimpleBreadcrumbs } from "@/components/ui/breadcrumb";
import { safeHref } from "@/lib/safeUrl";

export default function HelpCenterPage() {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();

  const [articles, setArticles] = useState<any[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; label: string }>>([]);
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(routeSlug || null);
  const [directArticle, setDirectArticle] = useState<any | null>(null);
  const [directRelated, setDirectRelated] = useState<any[]>([]);
  const [detailNotFound, setDetailNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (routeSlug) {
      setSelectedSlug(routeSlug);
      setDetailNotFound(false);
    }
  }, [routeSlug]);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchHelpArticles({
        category: activeCategory,
        q: search.trim() || undefined,
      });
      setArticles(data.articles || []);
      if (data.categories?.length) setCategories(data.categories);
      if (!routeSlug && !selectedSlug && data.articles?.length) {
        setSelectedSlug(data.articles[0].slug);
      }
    } catch {
      setLoadError("Could not load Help Center articles right now.");
      toast.error("Failed to load Help Center documentation.");
    } finally {
      setLoading(false);
    }
  }, [activeCategory, search, selectedSlug, routeSlug]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  useEffect(() => {
    if (!routeSlug) {
      setDirectArticle(null);
      setDirectRelated([]);
      setDetailNotFound(false);
      return;
    }
    let active = true;
    fetchHelpArticleBySlug(routeSlug)
      .then((res) => {
        if (!active) return;
        setDirectArticle(res.article);
        setDirectRelated(res.relatedArticles || []);
        setDetailNotFound(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 404) {
          setDirectArticle(null);
          setDetailNotFound(true);
        }
      });
    return () => {
      active = false;
    };
  }, [routeSlug]);

  const activeArticle = routeSlug
    ? directArticle || articles.find((a) => a.slug === routeSlug) || null
    : articles.find((a) => a.slug === selectedSlug) || articles[0] || null;

  const relatedArticles =
    routeSlug && directRelated.length > 0
      ? directRelated
      : activeArticle
        ? articles.filter((a) => activeArticle.relatedSlugs?.includes(a.slug))
        : [];

  const handleSelectArticle = (slug: string) => {
    setSelectedSlug(slug);
    navigate(`/help/${slug}`);
  };

  const handleVote = async (slug: string, helpful: boolean) => {
    try {
      const res = await voteHelpArticle(slug, helpful);
      setArticles((prev) =>
        prev.map((a) =>
          a.slug === slug
            ? { ...a, helpfulCount: res.helpfulCount, notHelpfulCount: res.notHelpfulCount }
            : a
        )
      );
      if (directArticle && directArticle.slug === slug) {
        setDirectArticle((prev: any) =>
          prev ? { ...prev, helpfulCount: res.helpfulCount, notHelpfulCount: res.notHelpfulCount } : prev
        );
      }
      toast.success("Thank you for your feedback on this guide.");
    } catch {
      toast.error("Could not record article feedback.");
    }
  };

  const featureHref = activeArticle?.routeHref ? safeHref(activeArticle.routeHref, { allowRelative: true }) : null;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 pt-24 space-y-6">
        <SimpleBreadcrumbs
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Help Center", href: "/help" },
            ...(activeArticle && routeSlug ? [{ label: activeArticle.title }] : []),
          ]}
        />
        <SectionHeader
          title="StudentHub Help Center"
          description="Verified guides, FAQs, and troubleshooting for StudentHub modules."
          actions={
            <div className="flex flex-wrap gap-2">
              {routeSlug && (
                <Button variant="ghost" size="sm" onClick={() => navigate("/help")}>
                  <ArrowLeft className="h-4 w-4 mr-1.5" /> All Articles
                </Button>
              )}
              <Button variant="outline" size="sm" asChild>
                <Link to="/support?tab=feedback">
                  <MessageSquarePlus className="h-4 w-4 mr-1.5" /> Share Feedback
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/support">
                  <LifeBuoy className="h-4 w-4 mr-1.5" /> Open Support Ticket
                </Link>
              </Button>
            </div>
          }
        />

        {/* Search & Categories */}
        <Card>
          <CardContent className="pt-5 space-y-4">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
              <Input
                aria-label="Search Help Center articles"
                className="pl-9"
                placeholder="Search help articles, onboarding, privacy, classrooms, placements, or FAQs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Help categories">
              <Button
                size="sm"
                variant={activeCategory === "all" ? "default" : "outline"}
                onClick={() => {
                  setActiveCategory("all");
                  if (routeSlug) navigate("/help");
                }}
              >
                All Topics
              </Button>
              {categories.map((cat) => (
                <Button
                  key={cat.id}
                  size="sm"
                  variant={activeCategory === cat.id ? "default" : "outline"}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    if (routeSlug) navigate("/help");
                  }}
                >
                  {cat.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {loadError ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3">
              <AlertCircle className="h-8 w-8 mx-auto text-destructive" />
              <p className="text-sm text-muted-foreground">{loadError}</p>
              <Button size="sm" variant="outline" onClick={loadArticles}>
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Retry
              </Button>
            </CardContent>
          </Card>
        ) : detailNotFound && routeSlug ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3">
              <HelpCircle className="h-8 w-8 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium">Help article not found</p>
              <p className="text-xs text-muted-foreground">
                This guide does not exist or has not been published yet.
              </p>
              <div className="flex justify-center gap-2">
                <Button size="sm" variant="outline" onClick={() => navigate("/help")}>
                  Browse All Guides
                </Button>
                <Button size="sm" asChild>
                  <Link to="/support">Ask Support Team</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : loading && articles.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Loading Help Center articles...
            </CardContent>
          </Card>
        ) : articles.length === 0 && !directArticle ? (
          <Card>
            <CardContent className="p-8 text-center space-y-3">
              <HelpCircle className="h-8 w-8 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No published articles matched your search query.</p>
              <div className="flex justify-center gap-2">
                {(search || activeCategory !== "all") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setActiveCategory("all");
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
                <Button size="sm" asChild>
                  <Link to="/support">Contact Support Team</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Article List */}
            <div className="space-y-2.5">
              {articles.map((art) => (
                <button
                  key={art.slug}
                  type="button"
                  onClick={() => handleSelectArticle(art.slug)}
                  className={`w-full text-left rounded-lg border p-3.5 transition ${
                    activeArticle?.slug === art.slug
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "hover:bg-muted/40"
                  }`}
                >
                  <Badge variant="outline" className="text-[10px] mb-1.5">
                    {art.categoryLabel}
                  </Badge>
                  <div className="font-medium text-sm">{art.title}</div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{art.summary}</p>
                </button>
              ))}
            </div>

            {/* Active Article & FAQs */}
            {activeArticle && (
              <div className="lg:col-span-2 space-y-5">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary">{activeArticle.categoryLabel}</Badge>
                      {featureHref && featureHref !== "#" && (
                        <Button size="sm" variant="outline" asChild>
                          <Link to={featureHref}>
                            Open Feature <ArrowRight className="h-3.5 w-3.5 ml-1" />
                          </Link>
                        </Button>
                      )}
                    </div>
                    <CardTitle className="text-xl pt-2 flex items-center gap-2">
                      <BookOpen className="h-5 w-5 text-primary shrink-0" />
                      {activeArticle.title}
                    </CardTitle>
                    <CardDescription>{activeArticle.summary}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-3 text-sm leading-relaxed">
                      {(activeArticle.body || []).map((para: string, i: number) => (
                        <p key={i}>{para}</p>
                      ))}
                    </div>

                    {(activeArticle.faqs || []).length > 0 && (
                      <div className="pt-4 border-t space-y-3">
                        <h3 className="text-sm font-semibold">Frequently Asked Questions</h3>
                        {activeArticle.faqs.map((faq: any, i: number) => (
                          <div key={i} className="rounded-md border p-3 space-y-1 bg-muted/20">
                            <div className="text-sm font-medium">{faq.q}</div>
                            <p className="text-xs text-muted-foreground">{faq.a}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs">
                      <span className="text-muted-foreground">Was this article helpful?</span>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleVote(activeArticle.slug, true)}>
                          <ThumbsUp className="h-3.5 w-3.5 mr-1.5" /> Yes ({activeArticle.helpfulCount || 0})
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleVote(activeArticle.slug, false)}>
                          <ThumbsDown className="h-3.5 w-3.5 mr-1.5" /> No ({activeArticle.notHelpfulCount || 0})
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {relatedArticles.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Related Guides</CardTitle>
                    </CardHeader>
                    <CardContent className="grid sm:grid-cols-2 gap-2.5">
                      {relatedArticles.map((rel) => (
                        <button
                          key={rel.slug}
                          type="button"
                          onClick={() => handleSelectArticle(rel.slug)}
                          className="text-left rounded-md border p-2.5 hover:bg-muted/40 text-xs"
                        >
                          <div className="font-medium">{rel.title}</div>
                          <div className="text-muted-foreground mt-0.5">{rel.categoryLabel}</div>
                        </button>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
