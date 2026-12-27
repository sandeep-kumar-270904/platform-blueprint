import { useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import api from '@/lib/api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export interface NewsArticle {
  _id: string;
  title: string;
  summary: string;
  contentSnippet?: string;
  sourceLink: string;
  sourceName: string;
  category: string;
  tags: string[];
  imageUrl?: string;
  publishedAt: string;
  status: 'live' | 'pending' | 'rejected' | 'archived';
  submissionType: 'automatic' | 'user_submitted';
  viewCount: number;
  saveCount: number;
  shareCount: number;
  submittedBy?: {
    _id: string;
    username: string;
    full_name: string;
  };
  isFeatured: boolean;
  createdAt: string;
  isNew?: boolean; 
}

// MAIN FEED HOOK
const EMPTY_TAGS: string[] = [];

export function useNews(category: string = 'All', tags: string[] = EMPTY_TAGS, forYou: boolean = false, searchQuery: string = '') {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const tagsKey = tags.join(',');

  const filtersRef = useRef({ category, tags, forYou, searchQuery });
  filtersRef.current = { category, tags, forYou, searchQuery };

  // Single persistent Socket.IO connection for live articles (no reconnect storm on filter/render)
  useEffect(() => {
    const socket: Socket = io(API_URL, {
      transports: ['websocket', 'polling'],
    });

    socket.on('new_article', (newArticle: NewsArticle) => {
      const { category: cat, tags: curTags, forYou: curForYou, searchQuery: qStr } = filtersRef.current;
      if (curForYou) return;

      if (cat === 'All' || newArticle.category === cat) {
        if (curTags.length > 0 && !curTags.some(t => newArticle.tags?.includes(t))) return;

        if (qStr) {
          const q = qStr.toLowerCase();
          if (!newArticle.title.toLowerCase().includes(q) && !newArticle.summary.toLowerCase().includes(q)) {
            return;
          }
        }

        setArticles(prev => {
          if (prev.some(a => a._id === newArticle._id)) return prev;
          return [{ ...newArticle, isNew: true }, ...prev];
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const fetchNews = useCallback(async (pageNum: number = 1, append: boolean = false) => {
    if (pageNum === 1) setLoading(true);
    else setLoadingMore(true);

    try {
      const queryParams = new URLSearchParams({
        page: pageNum.toString(),
        limit: '15'
      });
      if (category !== 'All') queryParams.append('category', category);
      if (tagsKey) queryParams.append('tags', tagsKey);
      if (searchQuery) queryParams.append('search', searchQuery);
      if (forYou) queryParams.append('forYou', 'true');

      const token = localStorage.getItem('token');
      const headers: any = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${API_URL}/api/news?${queryParams.toString()}`, { headers });
      if (res.ok) {
        const data = await res.json();

        if (append) {
          setArticles(prev => [...prev, ...data.articles]);
        } else {
          setArticles(data.articles);
        }

        setHasMore(data.currentPage < data.totalPages);
        setPage(data.currentPage);
      }
    } catch (err) {
      console.error('Error fetching news:', err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [category, tagsKey, forYou, searchQuery]);

  useEffect(() => {
    setPage(1);
    fetchNews(1, false);
  }, [fetchNews]);

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) {
      fetchNews(page + 1, true);
    }
  }, [loadingMore, hasMore, page, fetchNews]);

  const refetch = useCallback(() => fetchNews(1, false), [fetchNews]);

  return { articles, loading, loadingMore, hasMore, loadMore, refetch };
}

// TRENDING NEWS HOOK
export function useTrendingNews() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const res = await fetch(`${API_URL}/api/news/trending`);
        if (res.ok) setArticles(await res.json());
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTrending();
  }, []);

  return { articles, loading };
}

// RELATED NEWS HOOK
export function useRelatedNews(articleId: string | null) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!articleId) return;
    const fetchRelated = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/api/news/${articleId}/related`);
        if (res.ok) setArticles(await res.json());
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRelated();
  }, [articleId]);

  return { articles, loading };
}

// SAVED ARTICLE IDs HOOK
export function useSavedArticleIds(userId?: string) {
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const fetchIds = useCallback(async () => {
    if (!userId) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/news/saved/ids`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data: string[] = await res.json();
        setSavedIds(new Set(data));
      }
    } catch (err) {
      console.error(err);
    }
  }, [userId]);

  useEffect(() => {
    fetchIds();
  }, [fetchIds]);

  const toggleLocalSavedId = (id: string, isSaved: boolean) => {
    setSavedIds(prev => {
      const next = new Set(prev);
      if (isSaved) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return { savedIds, toggleLocalSavedId, refetch: fetchIds };
}

// MUTATIONS
export async function trackArticleView(id: string) {
  const token = localStorage.getItem('token');
  const headers: any = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  
  await fetch(`${API_URL}/api/news/${id}/view`, { method: 'POST', headers });
}

export async function toggleBookmark(id: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/${id}/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error('Failed to toggle bookmark');
  return res.json();
}

export async function updateNewsPreferences(
  followedCategoriesOrPrefs: string[] | Record<string, any>,
  followedTags?: string[]
) {
  const token = localStorage.getItem('token');
  const body = Array.isArray(followedCategoriesOrPrefs)
    ? { followedCategories: followedCategoriesOrPrefs, followedTags: followedTags || [] }
    : followedCategoriesOrPrefs;
  const res = await fetch(`${API_URL}/api/news/preferences`, {
    method: 'PUT',
    headers: { 
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}` 
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('Failed to update preferences');
  return res.json();
}


// ADMIN/SUBMIT HOOKS
export function useAdminNews(status: string = 'all', page: number = 1, enabled: boolean = true) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(enabled);

  const fetchAdminNews = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch(`${API_URL}/api/news/admin?status=${status}&page=${page}&limit=50`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setArticles(data.articles);
      }
    } catch (err) {
      console.error('Error fetching admin news:', err);
    } finally {
      setLoading(false);
    }
  }, [status, page, enabled]);

  useEffect(() => {
    fetchAdminNews();
  }, [fetchAdminNews]);

  return { articles, loading, refetch: fetchAdminNews };
}

export async function submitNewsArticle(data: Partial<NewsArticle> | (Omit<Partial<NewsArticle>, 'tags'> & { tags?: string | string[] })) {
  const token = localStorage.getItem('token');
  const normalizedData = {
    ...data,
    tags: typeof data.tags === 'string'
      ? data.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : data.tags
  };
  const res = await fetch(`${API_URL}/api/news`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` })
    },
    body: JSON.stringify(normalizedData)
  });

  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(errorData.message || 'Failed to submit article');
  }

  return await res.json();
}

export async function updateNewsStatus(id: string, status: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/${id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ status })
  });
  if (!res.ok) throw new Error('Failed to update status');
  return res.json();
}

export async function toggleFeatured(id: string, isFeatured: boolean) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/${id}/feature`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ isFeatured })
  });
  if (!res.ok) throw new Error('Failed to update feature status');
  return res.json();
}

export async function deleteNews(id: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error('Failed to delete article');
  return res.json();
}

// REPORTING & LOGGING HOOKS
export async function reportArticle(id: string, reason: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/${id}/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` })
    },
    body: JSON.stringify({ reason })
  });

  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(errorData.message || 'Failed to report article');
  }

  return await res.json();
}

export function useNewsReports() {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/news/admin/reports`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setReports(await res.json());
      }
    } catch (err) {
      console.error('Error fetching reports:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  return { reports, loading, refetch: fetchReports };
}

export async function updateReportStatus(id: string, status: string, adminNote?: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/news/admin/reports/${id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` })
    },
    body: JSON.stringify({ status, adminNote })
  });

  if (!res.ok) throw new Error('Failed to update report status');
  return await res.json();
}

export function useIngestionLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/news/admin/ingestion-logs`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setLogs(await res.json());
      }
    } catch (err) {
      console.error('Error fetching ingestion logs:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return { logs, loading, refetch: fetchLogs };
}


export function useSourceHealth() {
  const [health, setHealth] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/news/admin/source-health`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setHealth(await res.json());
      }
    } catch (err) {
      console.error('Error fetching source health:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  return { health, loading, refetch: fetchHealth };
}


export const useTrendingTags = () => {
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTags = async () => {
      try {
        const res = await api.get('/news/trending-tags');
        setTags(res.data);
      } catch (err) {
        console.error('Error fetching trending tags', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTags();
  }, []);

  return { tags, loading };
};

export const useCollections = (autoFetch: boolean = true) => {
  const [collections, setCollections] = useState<any[]>([]);

  const fetchCollections = useCallback(async () => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) return;
    try {
      const res = await api.get('/news/collections');
      setCollections(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching collections', err);
    }
  }, []);

  useEffect(() => {
    if (autoFetch) fetchCollections();
  }, [autoFetch, fetchCollections]);

  return { collections, fetchCollections };
};

export const useComments = (articleId: string) => {
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchComments = async (sort = 'top') => {
    setLoading(true);
    try {
      const res = await api.get(`/news/${articleId}/comments?sort=${sort}`);
      setComments(res.data);
    } catch (err) {
      console.error('Error fetching comments', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (articleId) fetchComments();
  }, [articleId]);

  return { comments, loading, fetchComments };
};

export const submitComment = async (articleId: string, text: string, parentCommentId?: string) => {
  const res = await api.post(`/news/${articleId}/comments`, { text, parentCommentId });
  return res.data;
};

export const voteComment = async (commentId: string, action: 'upvote' | 'downvote') => {
  const res = await api.put(`/news/comments/${commentId}/vote`, { action });
  return res.data;
};

export const reportComment = async (commentId: string, reason: string) => {
  const res = await api.post(`/news/comments/${commentId}/report`, { reason });
  return res.data;
};

export const createCollection = async (name: string) => {
  const res = await api.post('/news/collections', { name });
  return res.data;
};

export const deleteCollection = async (id: string) => {
  const res = await api.delete(`/news/collections/${id}`);
  return res.data;
};

export const saveToCollection = async (articleId: string, collectionId: string) => {
  const res = await api.post(`/news/${articleId}/bookmark`, { collectionId });
  return res.data;
};
