import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { Building2, Calendar, MapPin, Search, ShieldCheck, ArrowUpRight, Layers } from 'lucide-react';
import { EligibilityBadge } from '@/components/opportunities/OpportunityHelpers';

export const PlacementDrivesPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'active' | 'closed'>('active');
  const [drives, setDrives] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDrives = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/placement-drives', { params: { search, status: statusTab } });
      setDrives(res.data?.drives || []);
    } catch {
      setDrives([]);
    } finally {
      setLoading(false);
    }
  }, [search, statusTab]);

  useEffect(() => {
    loadDrives();
  }, [loadDrives]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Campus Placements"
          title="Placement Drives & Recruitment Rounds"
          description="View structured campus placement drives, verify department & CGPA eligibility, register, and track your own round progress."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: 'Placement Drives' },
          ]}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/career/preparation">Prep Workspace</Link>
              </Button>
              {user?.role === 'admin' && (
                <Button size="sm" asChild>
                  <Link to="/placement/admin/drives">
                    <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                    Placement Admin
                  </Link>
                </Button>
              )}
            </div>
          }
        />

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              aria-label="Search placement drives"
              placeholder="Search company or role..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button variant={statusTab === 'active' ? 'default' : 'outline'} size="sm" onClick={() => setStatusTab('active')}>
              Open & In Progress
            </Button>
            <Button variant={statusTab === 'closed' ? 'default' : 'outline'} size="sm" onClick={() => setStatusTab('closed')}>
              Completed / Closed
            </Button>
          </div>
        </div>

        {loading ? (
          <SkeletonList rows={3} />
        ) : drives.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No placement drives match your filter"
            description="Check back soon for upcoming campus recruitment announcements or browse off-campus opportunities."
            actionLabel="Browse Opportunities"
            onAction={() => navigate('/opportunities')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drives.map((drive) => (
              <Card key={drive._id} className="hover:border-primary/40 transition cursor-pointer flex flex-col justify-between" onClick={() => navigate(`/placement/drives/${drive._id}`)}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <Badge variant="secondary" className="capitalize">{drive.status.replace('_', ' ')}</Badge>
                    {drive.eligibility && <EligibilityBadge eligibility={drive.eligibility} />}
                    {drive.myRegistration && (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 capitalize">
                        My Status: {drive.myRegistration.status.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-lg">{drive.company} — {drive.role}</CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {drive.location}</span>
                    {drive.compensation?.display && <span>· {drive.compensation.display}</span>}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p className="line-clamp-2">{drive.description}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {drive.eligibleDepartments?.length > 0 && (
                      <Badge variant="outline" className="text-[11px]">Depts: {drive.eligibleDepartments.join(', ')}</Badge>
                    )}
                    {typeof drive.minCgpa === 'number' && (
                      <Badge variant="outline" className="text-[11px]">Min CGPA: {drive.minCgpa}</Badge>
                    )}
                    <Badge variant="outline" className="text-[11px] gap-1">
                      <Layers className="h-3 w-3" /> {drive.rounds?.length || 0} Stages
                    </Badge>
                  </div>
                </CardContent>
                <CardFooter className="border-t pt-2.5 text-xs text-muted-foreground flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" /> Deadline: {new Date(drive.applicationDeadline).toLocaleDateString()}
                  </span>
                  <span className="inline-flex items-center gap-1 text-primary font-medium">
                    View Drive <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default PlacementDrivesPage;
