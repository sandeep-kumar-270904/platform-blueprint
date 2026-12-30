import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { aiAssistantApi, AIDocumentItem, AIProposedAction } from '@/services/aiAssistantApi';
import { ActionProposalCard, AIGeneratedBadge, SafeAIText, StructuredToolOutputView } from '@/components/ai/AIMessageRenderer';
import { AlertTriangle, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';

export const AIDocumentWorkbench: React.FC = () => {
  const [documents, setDocuments] = useState<AIDocumentItem[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<AIDocumentItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [qaQuestion, setQaQuestion] = useState('');
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [proposals, setProposals] = useState<AIProposedAction[]>([]);

  const loadDocuments = async () => {
    try {
      const res = await aiAssistantApi.listDocuments();
      const docs = res.documents || [];
      setDocuments(docs);
      if (!selectedDoc && docs.length > 0) setSelectedDoc(docs[0]);
    } catch {
      toast.error('Failed to load AI documents');
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const res = await aiAssistantApi.uploadDocument(file);
      const uploaded = res.document;
      setSelectedDoc(uploaded);
      setAnalysisResult(null);
      await loadDocuments();
      if (uploaded.extractionStatus === 'completed') {
        toast.success(`Extracted "${uploaded.originalName}" (${uploaded.pageCount || 1} page(s))`);
      } else {
        toast.warning(uploaded.extractionError || 'Document uploaded but text extraction failed');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Document upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const runAnalysis = async (mode: 'summary' | 'concepts' | 'quiz' | 'flashcards' | 'qa') => {
    if (!selectedDoc) return;
    if (mode === 'qa' && !qaQuestion.trim()) {
      toast.error('Enter a question about this document');
      return;
    }
    try {
      setAnalyzing(true);
      const data = await aiAssistantApi.analyzeDocument(selectedDoc._id, {
        mode,
        question: mode === 'qa' ? qaQuestion.trim() : undefined,
      });
      setAnalysisResult(data);
      setProposals(data.proposedActions || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Document analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await aiAssistantApi.deleteDocument(docId);
      if (selectedDoc?._id === docId) {
        setSelectedDoc(null);
        setAnalysisResult(null);
      }
      toast.success('Document removed');
      loadDocuments();
    } catch {
      toast.error('Failed to delete document');
    }
  };

  const handleConfirmProposal = async (idx: number) => {
    const act = proposals[idx];
    if (!act) return;
    try {
      const res = await aiAssistantApi.executeDraftAction({
        actionType: act.actionType,
        title: act.title,
        payload: act.payload,
      });
      setProposals((prev) => prev.map((p, i) => (i === idx ? { ...p, status: 'confirmed', resultRef: res.result } : p)));
      toast.success(`Saved: ${res.result?.title || 'Material'}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not execute action');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <Card className="lg:col-span-4 border-slate-200/90 bg-white dark:bg-card h-fit">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Private Study Documents</CardTitle>
              <CardDescription>PDF, TXT, or CSV up to 10 MB (never public).</CardDescription>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground cursor-pointer hover:opacity-90">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Upload
              <input type="file" accept=".pdf,.txt,.csv" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 max-h-[60vh] overflow-y-auto">
          {documents.length === 0 ? (
            <EmptyState
              title="No uploaded documents"
              description="Upload lecture slides, textbook excerpts, or study PDFs for private AI summarization and Q&A."
            />
          ) : (
            documents.map((doc) => (
              <div
                key={doc._id}
                onClick={() => { setSelectedDoc(doc); setAnalysisResult(null); }}
                className={`rounded-xl border p-3 cursor-pointer transition-colors ${
                  selectedDoc?._id === doc._id ? 'border-primary bg-primary/5' : 'border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-primary shrink-0" />
                      {doc.originalName}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant={doc.extractionStatus === 'completed' ? 'secondary' : 'destructive'} className="text-[10px]">
                        {doc.extractionStatus}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {doc.pageCount || 1} pg · {Math.round((doc.size || 0) / 1024)} KB
                      </span>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0"
                    onClick={(e) => { e.stopPropagation(); handleDelete(doc._id); }}
                    aria-label={`Delete ${doc.originalName}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-8 border-slate-200/90 bg-white dark:bg-card">
        {!selectedDoc ? (
          <CardContent className="py-16">
            <EmptyState
              title="Select or upload a document"
              description="Uploaded documents stay strictly private to your account and are validated before extraction."
            />
          </CardContent>
        ) : (
          <CardContent className="pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
              <div>
                <h3 className="font-semibold text-base">{selectedDoc.originalName}</h3>
                <p className="text-xs text-muted-foreground">
                  {selectedDoc.extractionStatus === 'completed'
                    ? `Extracted ${selectedDoc.charCount || 0} characters across ${selectedDoc.pageCount || 1} page(s).`
                    : selectedDoc.extractionError}
                </p>
              </div>
              <Badge variant={selectedDoc.extractionStatus === 'completed' ? 'outline' : 'destructive'}>
                {selectedDoc.extractionStatus === 'completed' ? 'Ready' : 'Extraction Failed'}
              </Badge>
            </div>

            {selectedDoc.extractionStatus !== 'completed' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-2.5 text-sm text-amber-900">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Document cannot be analyzed</p>
                  <p className="text-xs mt-1">{selectedDoc.extractionError || 'Unsupported, encrypted, or empty document.'}</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={analyzing} onClick={() => runAnalysis('summary')}>Summarize</Button>
                  <Button size="sm" variant="outline" disabled={analyzing} onClick={() => runAnalysis('concepts')}>Key Concepts</Button>
                  <Button size="sm" variant="outline" disabled={analyzing} onClick={() => runAnalysis('quiz')}>Generate Quiz</Button>
                  <Button size="sm" variant="outline" disabled={analyzing} onClick={() => runAnalysis('flashcards')}>Extract Flashcards</Button>
                </div>

                <div className="flex gap-2">
                  <Input
                    value={qaQuestion}
                    onChange={(e) => setQaQuestion(e.target.value)}
                    placeholder="Ask a specific question grounded in this document..."
                  />
                  <Button size="sm" disabled={analyzing} onClick={() => runAnalysis('qa')}>
                    {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ask Document'}
                  </Button>
                </div>

                {analysisResult && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
                    <AIGeneratedBadge model={analysisResult.providerInfo?.model} tokenSource={analysisResult.providerInfo?.tokenSource} />
                    {analysisResult.structuredOutput ? (
                      <StructuredToolOutputView structured={analysisResult.structuredOutput} />
                    ) : (
                      <SafeAIText content={analysisResult.content} />
                    )}

                    {proposals.map((act, idx) => (
                      <ActionProposalCard
                        key={idx}
                        action={act}
                        onConfirm={() => handleConfirmProposal(idx)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
};
