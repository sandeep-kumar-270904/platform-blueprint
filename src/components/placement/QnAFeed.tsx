import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, ChevronUp, MessageSquare, Clock, Loader2, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

export interface QAFeedQuestion {
  _id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  company?: string;
  upvotes: number;
  answer_count: number;
  status?: string;
  createdAt?: string;
  author?: {
    _id?: string;
    full_name?: string;
    username?: string;
    avatar_url?: string;
    isSenior?: boolean;
    isAlumni?: boolean;
  } | null;
}

export function QnAFeed({ mode = 'feed', refreshKey = 0 }: { mode?: 'feed' | 'activity'; refreshKey?: number }) {
  const [questions, setQuestions] = useState<QAFeedQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [activityTab, setActivityTab] = useState<'mine' | 'bookmarked'>('mine');

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (mode === 'feed') {
        if (categoryFilter !== 'All') params.category = categoryFilter;
        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (sortBy === 'upvoted') params.sort = 'upvoted';
        if (sortBy === 'unanswered') params.unanswered = 'true';
      } else {
        if (activityTab === 'mine') params.mine = 'true';
        else params.bookmarked = 'true';
      }
      const res = await api.get<QAFeedQuestion[]>('/qa/questions', { params });
      setQuestions(Array.isArray(res.data) ? res.data : []);
    } catch {
      setError('Failed to load Q&A feed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [mode, categoryFilter, searchQuery, sortBy, activityTab]);

  useEffect(() => {
    const timer = setTimeout(fetchQuestions, searchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [fetchQuestions, refreshKey, searchQuery]);

  const handleVote = async (questionId: string) => {
    try {
      await api.post(`/qa/questions/${questionId}/vote`, { vote: 1 });
      fetchQuestions();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to register vote');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* Main Feed */}
      <div className="flex-1 space-y-6">
        {mode === 'feed' && (
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search questions..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search placement questions"
              />
            </div>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full sm:w-[160px]" aria-label="Sort questions">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Most Recent</SelectItem>
                <SelectItem value="upvoted">Most Upvoted</SelectItem>
                <SelectItem value="unanswered">Unanswered</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-[160px]" aria-label="Filter by category">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Categories</SelectItem>
                <SelectItem value="DSA">DSA</SelectItem>
                <SelectItem value="Interview Prep">Interview Prep</SelectItem>
                <SelectItem value="Resume">Resume</SelectItem>
                <SelectItem value="Company-specific">Company-specific</SelectItem>
                <SelectItem value="General">General</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {mode === 'activity' && (
          <div className="flex flex-wrap gap-3 mb-6 border-b pb-4">
            <Button
              variant={activityTab === 'mine' ? 'default' : 'ghost'}
              onClick={() => setActivityTab('mine')}
            >
              My Questions
            </Button>
            <Button
              variant={activityTab === 'bookmarked' ? 'default' : 'ghost'}
              onClick={() => setActivityTab('bookmarked')}
            >
              Saved / Bookmarks
            </Button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-12" role="status" aria-label="Loading questions">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <Card className="p-6 text-center space-y-3 border-destructive/30">
            <AlertCircle className="w-7 h-7 text-destructive mx-auto" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchQuestions}>Retry</Button>
          </Card>
        ) : (
          <div className="space-y-4">
            {questions.map(q => {
              const authorName = q.author?.full_name || q.author?.username || 'Student';
              const isAnswered = q.status === 'Answered' || (q.answer_count || 0) > 0;
              return (
                <Card key={q._id} className="hover:border-primary/50 transition-colors">
                  <CardContent className="p-4 sm:p-6 flex gap-4">
                    {/* Vote Column */}
                    <div className="flex flex-col items-center gap-1 min-w-[50px]">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        aria-label={`Upvote ${q.title}`}
                        onClick={() => handleVote(q._id)}
                      >
                        <ChevronUp className="w-5 h-5" />
                      </Button>
                      <span className="font-bold text-lg">{q.upvotes ?? 0}</span>
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap gap-2 mb-2">
                        <Badge variant="secondary">{q.category}</Badge>
                        {q.company && <Badge variant="outline">{q.company}</Badge>}
                      </div>

                      <Link to={`/placement/doubt-solving/${q._id}`} className="hover:underline">
                        <h3 className="text-xl font-bold text-primary mb-2 leading-tight">{q.title}</h3>
                      </Link>
                      <p className="text-sm text-muted-foreground mb-4 line-clamp-2">{q.body}</p>

                      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <Avatar className="w-6 h-6">
                            <AvatarImage src={q.author?.avatar_url} />
                            <AvatarFallback>{authorName.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium text-foreground">{authorName}</span>
                          {q.createdAt && (
                            <span className="flex items-center">
                              <Clock className="w-3 h-3 mr-1 inline" />
                              {formatDistanceToNow(new Date(q.createdAt), { addSuffix: true })}
                            </span>
                          )}
                        </div>

                        <div className={`flex items-center gap-1 font-medium px-2 py-1 rounded-md ${isAnswered ? 'bg-green-500/10 text-green-700 dark:text-green-400' : 'bg-muted text-muted-foreground'}`}>
                          <MessageSquare className="w-4 h-4" />
                          {q.answer_count ?? 0} {q.answer_count === 1 ? 'Answer' : 'Answers'}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {questions.length === 0 && (
              <div className="text-center py-12 text-muted-foreground border rounded-lg bg-muted/20">
                No questions found matching your criteria.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
