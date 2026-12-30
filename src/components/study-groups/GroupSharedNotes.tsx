import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import api from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { sanitizeHtml } from '@/utils/sanitizeHtml';
import { FileText, Lock, Users } from 'lucide-react';

export const GroupSharedNotes: React.FC<{ groupId: string }> = ({ groupId }) => {
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/study-groups/${groupId}/shared-notes`)
      .then((res) => {
        if (active) setNotes(res.data?.notes || []);
      })
      .catch(() => {
        if (active) setNotes([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId]);

  return (
    <Card className="bg-white dark:bg-card border-slate-200/90">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" /> Shared Workspace Notes
          </CardTitle>
          <CardDescription>
            Notes explicitly shared with this study group from members' Learning Workspaces.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/learning/notes">My Notes</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonList rows={3} />
        ) : notes.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No workspace notes shared yet"
            description="Open a personal note in your Learning Workspace Notes Library and click Share to post study notes here."
            actionLabel="Open Notes Library"
            onAction={() => { window.location.assign('/learning/notes'); }}
          />
        ) : (
          <div className="space-y-3">
            {notes.map((n) => {
              const isExpanded = expandedId === n._id;
              return (
                <div key={n._id} className="rounded-xl border border-slate-200/80 p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-sm">{n.title}</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Shared by {n.ownerId?.full_name || n.ownerId?.username || 'Member'}
                        {n.subjectId ? ` · ${n.subjectId.name}` : ''}
                        {n.updatedAt ? ` · Updated ${format(new Date(n.updatedAt), 'MMM d')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!n.isSharedCopy && (
                        <Button size="sm" variant="ghost" asChild>
                          <Link to={`/learning/notes?noteId=${n._id}`}>Edit Mine</Link>
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setExpandedId(isExpanded ? null : n._id)}>
                        {isExpanded ? 'Collapse' : 'Read Note'}
                      </Button>
                    </div>
                  </div>
                  {!isExpanded && n.plainText && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{n.plainText}</p>
                  )}
                  {isExpanded && (
                    <div
                      className="prose prose-sm max-w-none rounded-lg border bg-slate-50/70 p-3 mt-2"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(n.content || '<p></p>') }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
