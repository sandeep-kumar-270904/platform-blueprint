import React, { useState, useEffect, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/skeleton";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Loader2, FileText, Download, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const PlacementResources = () => {
  const { toast } = useToast();
  const [resources, setResources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [filterCategory, setFilterCategory] = useState("All");

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "General",
    file: null as File | null,
  });

  const fetchResources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/placement-resources`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
      });
      if (!res.ok) {
        throw new Error("Unable to load placement resources.");
      }
      setResources(await res.json());
    } catch (e: any) {
      setError(e?.message || "Failed to fetch resources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.file) {
      toast({ title: "Missing file", description: "Please select a document to upload.", variant: "destructive" });
      return;
    }

    setUploading(true);
    const data = new FormData();
    data.append("title", formData.title);
    data.append("description", formData.description);
    data.append("category", formData.category);
    data.append("file", formData.file);

    try {
      const res = await fetch(`${API_URL}/api/placement-resources`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
        body: data,
      });

      if (!res.ok) {
        throw new Error("Failed to upload resource");
      }

      toast({ title: "Uploaded", description: "Resource shared successfully." });
      setShowUpload(false);
      setFormData({ title: "", description: "", category: "General", file: null });
      fetchResources();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const filteredResources =
    filterCategory === "All" ? resources : resources.filter((r) => r.category === filterCategory);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Preparation"
          title="Placement Resource Library"
          description="Official placement handbooks and verified peer study guides organized by topic."
          breadcrumbs={[
            { label: "Placement Hub", href: "/placement" },
            { label: "Resources" },
          ]}
          actions={
            <Button size="sm" onClick={() => setShowUpload((s) => !s)}>
              <Upload className="w-4 h-4 mr-1.5" />
              {showUpload ? "Close Upload" : "Upload Resource"}
            </Button>
          }
        />

        {showUpload && (
          <Card>
            <CardHeader>
              <CardTitle>Share a Study Resource</CardTitle>
              <CardDescription>Upload PDFs or prep documents to help peers prepare.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="resource-title">Title</Label>
                    <Input
                      id="resource-title"
                      required
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. System Design Interview Notes"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="resource-category">Category</Label>
                    <Select
                      value={formData.category}
                      onValueChange={(v) => setFormData({ ...formData, category: v })}
                    >
                      <SelectTrigger id="resource-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DSA">DSA</SelectItem>
                        <SelectItem value="Aptitude">Aptitude</SelectItem>
                        <SelectItem value="HR">HR</SelectItem>
                        <SelectItem value="Company Specific">Company Specific</SelectItem>
                        <SelectItem value="General">General</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resource-desc">Description</Label>
                  <Textarea
                    id="resource-desc"
                    required
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Briefly summarize what this guide covers..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resource-file">Document (PDF / DOC)</Label>
                  <Input
                    id="resource-file"
                    type="file"
                    required
                    onChange={(e) => setFormData({ ...formData, file: e.target.files?.[0] || null })}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setShowUpload(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={uploading}>
                    {uploading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Upload
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {["All", "DSA", "Aptitude", "HR", "Company Specific", "General"].map((cat) => (
            <Button
              key={cat}
              type="button"
              size="sm"
              variant={filterCategory === cat ? "default" : "outline"}
              onClick={() => setFilterCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState title="Failed to load resources" description={error} onRetry={fetchResources} />
        ) : filteredResources.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No resources in this category"
            description="Upload a study document or switch categories to view shared guides."
            actionLabel={filterCategory !== "All" ? "Show all categories" : "Upload Resource"}
            onAction={
              filterCategory !== "All" ? () => setFilterCategory("All") : () => setShowUpload(true)
            }
          />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredResources.map((res: any) => (
              <Card key={res._id} variant="interactive" className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <Badge variant={res.isAdminUpload ? "default" : "secondary"}>{res.category}</Badge>
                    {res.isAdminUpload && <StatusBadge status="info" label="Official" />}
                  </div>
                  <CardTitle className="text-base line-clamp-2" title={res.title}>
                    {res.title}
                  </CardTitle>
                  <CardDescription className="line-clamp-2 mt-1">{res.description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto pt-3 border-t border-border flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-surface-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                      {res.uploadedBy?.avatar_url ? (
                        <img
                          src={`${API_URL}${res.uploadedBy.avatar_url}`}
                          alt={res.uploadedBy?.full_name || "Uploader"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{res.uploadedBy?.full_name?.charAt(0) || "?"}</span>
                      )}
                    </div>
                    <span className="truncate">By {res.uploadedBy?.full_name || "Anonymous"}</span>
                  </div>
                  <Button size="sm" variant="ghost" asChild>
                    <a
                      href={`${API_URL}${res.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      download
                      aria-label={`Download ${res.title}`}
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default PlacementResources;
