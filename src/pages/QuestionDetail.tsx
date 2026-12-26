import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ChevronUp, ChevronDown, CheckCircle2, AlertTriangle, ArrowLeft, Send, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

interface QAAuthor {
  _id?: string;
  full_name?: string;
  username?: string;
  avatar_url?: string;
  isSenior?: boolean;
}

interface QACommentItem {
  _id: string;
  body: string;
  createdAt?: string;
  author?: QAAuthor | null;
}

interface QAAnswerItem {
  _id: string;
  user_id: string;
  body: string;
  upvotes: number;
  is_accepted?: boolean;
  createdAt?: string;
  author?: QAAuthor | null;
  comments?: QACommentItem[];
}

interface QAQuestionDetail {
  _id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  company?: string;
  upvotes: number;
  createdAt?: string;
  author?: QAAuthor | null;
}

export default function QuestionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [question, setQuestion] = useState<QAQuestionDetail | null>(null);
  const [answers, setAnswers] = useState<QAAnswerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newAnswer, setNewAnswer] = useState('');
  const [postingAnswer, setPostingAnswer] = useState(false);
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});

  const loadThread = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [qRes, aRes] = await Promise.all([
        api.get<QAQuestionDetail>(`/qa/questions/${id}`),
        api.get<QAAnswerItem[]>(`/qa/questions/${id}/answers`),
      ]);
      setQuestion(qRes.data);
      const rawAnswers = Array.isArray(aRes.data) ? aRes.data : [];
      const withComments = await Promise.all(
        rawAnswers.map(async (ans) => {
          try {
            const cRes = await api.get<QACommentItem[]>(`/qa/answers/${ans._id}/comments`);
            return { ...ans, comments: Array.isArray(cRes.data) ? cRes.data : [] };
          } catch {
            return { ...ans, comments: [] };
          }
        })
      );
      setAnswers(withComments);
    } catch {
      setError('Question could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadThread();
    if (id) {
      api.post(`/qa/questions/${id}/view`).catch(() => {});
    }
  }, [id, loadThread]);

  const isAsker = Boolean(
    user?.id && question?.user_id && String(question.user_id) === String(user.id)
  );

  const handleVoteQuestion = async (vote: 1 | -1) => {
    if (!id) return;
    try {
      await api.post(`/qa/questions/${id}/vote`, { vote });
      loadThread();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Vote failed');
    }
  };

  const handleVoteAnswer = async (answerId: string, vote: 1 | -1) => {
    try {
      await api.post(`/qa/answers/${answerId}/vote`, { vote });
      loadThread();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Vote failed');
    }
  };

  const handleAccept = async (answerId: string) => {
    try {
      await api.post(`/qa/answers/${answerId}/accept`);
      toast.success('Answer marked as accepted');
      loadThread();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to accept answer');
    }
  };

  const handlePostAnswer = async () => {
    if (!id || !newAnswer.trim()) return;
    setPostingAnswer(true);
    try {
      await api.post(`/qa/questions/${id}/answers`, { body: newAnswer.trim() });
      setNewAnswer('');
      toast.success('Answer posted');
      loadThread();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to post answer');
    } finally {
      setPostingAnswer(false);
    }
  };

  const handleReplySubmit = async (answerId: string) => {
    const text = (replyInputs[answerId] || '').trim();
    if (!text) return;
    try {
      await api.post(`/qa/answers/${answerId}/comments`, { body: text });
      setReplyInputs((prev) => ({ ...prev, [answerId]: '' }));
      loadThread();
    } catch {
      toast.error('Failed to add comment');
    }
  };

  const handleReport = async (type: 'questions' | 'answers', targetId: string) => {
    try {
      await api.post(`/qa/${type}/${targetId}/report`);
      toast.success('Report submitted for moderation review');
    } catch {
      toast.error('Could not submit report');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 mt-16 flex justify-center" role="status" aria-label="Loading question">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </main>
      </div>
    );
  }

  if (error || !question) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-16 mt-16 max-w-xl text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-destructive mx-auto" />
          <h1 className="text-xl font-bold">{error || 'Question not found'}</h1>
          <Button variant="outline" onClick={() => navigate('/placement/doubt-solving')}>
            Back to Q&A Feed
          </Button>
        </main>
      </div>
    );
  }

  const askerName = question.author?.full_name || question.author?.username || 'Student';

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 mt-16">
        <Button variant="ghost" className="mb-6 -ml-4" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Feed
        </Button>

        {/* Question Section */}
        <div className="flex gap-6 mb-8">
          <div className="flex flex-col items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 text-muted-foreground hover:text-primary"
              aria-label="Upvote question"
              onClick={() => handleVoteQuestion(1)}
            >
              <ChevronUp className="w-6 h-6" />
            </Button>
            <span className="font-bold text-xl">{question.upvotes ?? 0}</span>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 text-muted-foreground hover:text-destructive"
              aria-label="Downvote question"
              onClick={() => handleVoteQuestion(-1)}
            >
              <ChevronDown className="w-6 h-6" />
            </Button>
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-3xl font-bold mb-4">{question.title}</h1>
            <div className="flex gap-2 mb-6">
              <Badge variant="secondary">{question.category}</Badge>
              {question.company && <Badge variant="outline">{question.company}</Badge>}
            </div>

            <div className="prose dark:prose-invert max-w-none mb-6 whitespace-pre-wrap">
              <p>{question.body}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 mt-8 border-t pt-4">
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => handleReport('questions', question._id)}>
                  <AlertTriangle className="w-4 h-4 mr-2" /> Report
                </Button>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg flex items-center gap-3">
                <Avatar>
                  <AvatarImage src={question.author?.avatar_url} />
                  <AvatarFallback>{askerName.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium">{askerName}</p>
                  {question.createdAt && (
                    <p className="text-xs text-muted-foreground">
                      Asked {formatDistanceToNow(new Date(question.createdAt), { addSuffix: true })}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Answers Section */}
        <div className="mt-12">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">{answers.length} {answers.length === 1 ? 'Answer' : 'Answers'}</h2>
          </div>

          <div className="space-y-6">
            {answers.map(answer => {
              const answerAuthor = answer.author?.full_name || answer.author?.username || 'Contributor';
              const canAcceptThis = isAsker && String(answer.user_id) !== String(user?.id);
              return (
                <Card key={answer._id} className={answer.is_accepted ? 'border-green-500/50 bg-green-500/5' : ''}>
                  <CardContent className="p-6">
                    <div className="flex gap-6">
                      <div className="flex flex-col items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground"
                          aria-label="Upvote answer"
                          onClick={() => handleVoteAnswer(answer._id, 1)}
                        >
                          <ChevronUp className="w-5 h-5" />
                        </Button>
                        <span className="font-bold text-lg">{answer.upvotes ?? 0}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground"
                          aria-label="Downvote answer"
                          onClick={() => handleVoteAnswer(answer._id, -1)}
                        >
                          <ChevronDown className="w-5 h-5" />
                        </Button>

                        {answer.is_accepted && (
                          <CheckCircle2 className="w-6 h-6 text-green-500 mt-2" aria-label="Accepted Answer" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="prose dark:prose-invert max-w-none text-sm whitespace-pre-wrap font-sans">
                          {answer.body}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 mt-6">
                          <div className="flex gap-2">
                            {canAcceptThis && (
                              <Button
                                variant={answer.is_accepted ? 'secondary' : 'outline'}
                                size="sm"
                                className={answer.is_accepted ? 'text-green-600 border-green-200' : ''}
                                onClick={() => handleAccept(answer._id)}
                              >
                                <CheckCircle2 className="w-4 h-4 mr-2" />
                                {answer.is_accepted ? 'Accepted' : 'Accept Answer'}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-muted-foreground"
                              onClick={() => handleReport('answers', answer._id)}
                            >
                              <AlertTriangle className="w-4 h-4 mr-2" /> Report
                            </Button>
                          </div>

                          <div className="flex items-center gap-3 text-sm">
                            {answer.createdAt && (
                              <span className="text-muted-foreground">
                                Answered {formatDistanceToNow(new Date(answer.createdAt), { addSuffix: true })}
                              </span>
                            )}
                            <div className="bg-primary/10 p-2 rounded-lg flex items-center gap-2">
                              <Avatar className="w-6 h-6">
                                <AvatarFallback>{answerAuthor.charAt(0).toUpperCase()}</AvatarFallback>
                              </Avatar>
                              <span className="font-medium text-primary">{answerAuthor}</span>
                              {answer.author?.isSenior && (
                                <Badge className="h-5 px-1 text-[10px] bg-blue-500">Senior</Badge>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Comments */}
                        {answer.comments && answer.comments.length > 0 && (
                          <div className="mt-6 border-t pt-4 space-y-3">
                            {answer.comments.map(c => (
                              <div key={c._id} className="text-sm flex gap-2">
                                <span className="font-semibold text-primary">
                                  {c.author?.full_name || c.author?.username || 'Student'}:
                                </span>
                                <span className="text-muted-foreground">{c.body}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-4 flex gap-2">
                          <Input
                            placeholder="Add a comment..."
                            className="h-8 text-sm"
                            value={replyInputs[answer._id] || ''}
                            onChange={(e) => setReplyInputs((prev) => ({ ...prev, [answer._id]: e.target.value }))}
                          />
                          <Button size="sm" className="h-8" onClick={() => handleReplySubmit(answer._id)}>
                            Reply
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Your Answer Form */}
          <div className="mt-12">
            <h3 className="text-xl font-bold mb-4">Your Answer</h3>
            <Card>
              <CardContent className="p-4 space-y-4">
                <Textarea
                  placeholder="Write your answer here. You can use markdown for code snippets."
                  className="min-h-[150px]"
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button disabled={postingAnswer || !newAnswer.trim()} onClick={handlePostAnswer}>
                    <Send className="w-4 h-4 mr-2" /> {postingAnswer ? 'Posting...' : 'Post Answer'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
