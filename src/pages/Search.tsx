import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { CollegeCard } from "@/components/colleges/CollegeCard";
import { EventCard } from "@/components/events/EventCard";
import { SkeletonCollegeCard } from "@/components/colleges/SkeletonCollegeCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search as SearchIcon, ArrowRight, BookOpen, UserPlus, UsersRound, Layers, MessageSquare, HelpCircle, FolderOpen, Briefcase, Award, FileText } from "lucide-react";

const safeExternalHref = (url?: string) => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

const Search = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<{
    colleges: any[];
    events: any[];
    courses: any[];
    providers?: any[];
    roommateProfiles?: any[];
    roommateGroups?: any[];
    communities?: any[];
    spaces?: any[];
    discussions?: any[];
    questions?: any[];
    resources?: any[];
    opportunities?: any[];
    placementDrives?: any[];
    interviewExperiences?: any[];
    careerResources?: any[];
    alumniProfiles?: any[];
    subjects?: any[];
    workspaceNotes?: any[];
    academicTasks?: any[];
    learningGoals?: any[];
    workspaceResources?: any[];
  }>({ colleges: [], events: [], courses: [] });
  
  useEffect(() => {
    if (!query) {
      setResults({ colleges: [], events: [], courses: [], communities: [], spaces: [], discussions: [], questions: [], resources: [] });
      setLoading(false);
      return;
    }

    setLoading(true);
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/search?q=${encodeURIComponent(query)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then(res => res.json())
      .then(data => {
        setResults({ 
          colleges: data.colleges || [], 
          events: data.events || [], 
          courses: data.courses || [], 
          providers: data.providers || [],
          roommateProfiles: data.roommateProfiles || [],
          roommateGroups: data.roommateGroups || [],
          communities: data.communities || [],
          spaces: data.spaces || [],
          discussions: data.discussions || [],
          questions: data.questions || [],
          resources: data.resources || [],
          opportunities: data.opportunities || [],
          placementDrives: data.placementDrives || [],
          interviewExperiences: data.interviewExperiences || [],
          careerResources: data.careerResources || [],
          alumniProfiles: data.alumniProfiles || [],
          subjects: data.subjects || [],
          workspaceNotes: data.workspaceNotes || [],
          academicTasks: data.academicTasks || [],
          learningGoals: data.learningGoals || [],
          workspaceResources: data.workspaceResources || [],
        });
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [query]);

  const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  
  const typeColorClass = (t: string) => {
    return t === 'hackathon' ? 'bg-blue-600 text-white' :
           t === 'competition' ? 'bg-orange-600 text-white' :
           t === 'workshop' ? 'bg-purple-600 text-white' :
           'bg-green-600 text-white';
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 pt-24 pb-12">
        <div className="mb-8 border-b pb-6">
          <h1 className="text-3xl font-bold mb-2">Search Results</h1>
          {query ? (
            <div className="flex gap-2 flex-wrap">
              <div className="text-muted-foreground">Showing results for</div>
              <div className="font-semibold px-2 bg-secondary rounded text-foreground">"{query}"</div>
            </div>
          ) : (
            <p className="text-muted-foreground">Enter a search term above to find colleges, events, courses and more.</p>
          )}
        </div>

        {(query.toLowerCase().includes('roommate') || query.toLowerCase().includes('flatmate') || query.toLowerCase().includes('connections')) && (
          <div className="mb-12">
            <h2 className="text-2xl font-bold mb-6">Quick Links</h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden border-primary/20 bg-primary/5" onClick={() => navigate('/roommate-finder')}>
                <CardContent className="p-6 flex flex-col flex-1 items-center text-center">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                    <UserPlus className="h-8 w-8 text-primary" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">Find Roommates</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Search and match with compatible roommates based on your preferences.
                  </p>
                  <div className="mt-auto w-full pt-4 flex items-center justify-center text-primary font-medium text-sm">
                    Open Finder <ArrowRight className="h-4 w-4 ml-1" />
                  </div>
                </CardContent>
              </Card>

              <Card className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden border-indigo-500/20 bg-indigo-500/5" onClick={() => navigate('/roommate-finder')}>
                <CardContent className="p-6 flex flex-col flex-1 items-center text-center">
                  <div className="h-16 w-16 rounded-full bg-indigo-500/10 flex items-center justify-center mb-4">
                    <UsersRound className="h-8 w-8 text-indigo-500" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">My Connections</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Manage your saved profiles, active requests, and current connections.
                  </p>
                  <div className="mt-auto w-full pt-4 flex items-center justify-center text-indigo-500 font-medium text-sm">
                    Open Connections <ArrowRight className="h-4 w-4 ml-1" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-12">
            <div>
              <h2 className="text-2xl font-bold mb-6">Colleges</h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map(i => <SkeletonCollegeCard key={i} />)}
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold mb-6">Events</h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map(i => (
                  <Card key={i} className="animate-pulse">
                    <div className="h-40 bg-muted"></div>
                    <CardHeader><div className="h-6 bg-muted rounded w-3/4"></div></CardHeader>
                    <CardContent className="space-y-3">
                      <div className="h-4 bg-muted rounded w-1/2"></div>
                      <div className="h-4 bg-muted rounded w-2/3"></div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        ) : !query ? (
          <div className="text-center py-20 text-muted-foreground border rounded-lg border-dashed">
            <SearchIcon className="h-12 w-12 mx-auto mb-4 opacity-20" />
            <p>Ready to search.</p>
          </div>
        ) : (
          results.colleges.length === 0 &&
          results.events.length === 0 &&
          results.courses.length === 0 &&
          (!results.providers || results.providers.length === 0) &&
          (!results.roommateProfiles || results.roommateProfiles.length === 0) &&
          (!results.roommateGroups || results.roommateGroups.length === 0) &&
          (!results.communities || results.communities.length === 0) &&
          (!results.spaces || results.spaces.length === 0) &&
          (!results.discussions || results.discussions.length === 0) &&
          (!results.questions || results.questions.length === 0) &&
          (!results.resources || results.resources.length === 0)
        ) ? (
          <div className="text-center py-24 text-muted-foreground border rounded-lg border-dashed">
            <SearchIcon className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-semibold mb-2">No results for "{query}"</h3>
            <p className="mb-6">We couldn't find anything matching your search. Try adjusting your spelling or searching for something else.</p>
            <div className="flex justify-center gap-4">
              <button onClick={() => navigate('/college-insights')} className="flex items-center gap-2 hover:text-primary transition-colors">
                Browse Colleges <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={() => navigate('/events')} className="flex items-center gap-2 hover:text-primary transition-colors">
                Browse Events <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {results.colleges.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Colleges</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.colleges.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.colleges.map(college => (
                    <div
                      key={college._id}
                      onClick={() => navigate(`/college-insights/${college._id}`)}
                      className="cursor-pointer"
                    >
                      <CollegeCard 
                        college={{...college, id: college._id}} 
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {results.events.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Events</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.events.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.events.map(event => (
                    <EventCard 
                      key={event._id} 
                      event={{...event, id: event._id}} 
                      registered={false} // Would need a hook to check, but search view can just hide it or say "See details"
 
                      typeColorClass={typeColorClass}
                      onClick={() => navigate(`/events/${event._id}`)}
                    />
                  ))}
                </div>
              </div>
            )}

            {results.providers && results.providers.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Local Services</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.providers.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.providers.map(provider => (
                    <Card key={provider._id} className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden" onClick={() => navigate(`/repair?provider=${provider._id}`)}>
                      <div className="h-32 bg-muted relative">
                        {provider.imageUrl ? (
                          <img src={provider.imageUrl} alt={provider.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-secondary/30">
                            <span className="text-muted-foreground capitalize font-medium">{provider.category}</span>
                          </div>
                        )}
                        <div className="absolute top-2 right-2 bg-background/90 backdrop-blur-sm px-2 py-1 rounded text-xs font-semibold flex items-center gap-1">
                          <span className="text-amber-500">★</span> {provider.rating}
                        </div>
                      </div>
                      <CardContent className="p-4 flex flex-col flex-1">
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-semibold line-clamp-1 flex-1">{provider.name}</h3>
                        </div>
                        <div className="flex items-center text-sm text-muted-foreground mb-4">
                          <span className="capitalize">{provider.category}</span>
                        </div>
                        <div className="mt-auto pt-4 flex items-center text-primary font-medium text-sm">
                          View Details <ArrowRight className="h-4 w-4 ml-1" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.courses.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Courses & Learning Paths</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.courses.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.courses.map(course => (
                    <Card key={course._id} className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden" onClick={() => navigate(course.searchType === 'path' ? `/learning-paths/${course._id}` : `/courses/${course._id}`)}>
                      <div className="aspect-video bg-muted relative">
                        {course.thumbnailImage ? (
                          <img src={course.thumbnailImage} alt={course.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-primary/5 text-primary">
                            <BookOpen className="h-12 w-12 opacity-50" />
                          </div>
                        )}
                        <div className="absolute top-2 right-2 bg-background/90 backdrop-blur-sm px-2 py-1 rounded text-xs font-semibold uppercase">
                          {course.searchType === 'path' ? 'Learning Path' : 'Course'}
                        </div>
                      </div>
                      <CardContent className="p-5 flex flex-col flex-1">
                        <div className="text-xs text-primary font-semibold mb-2 uppercase tracking-wider">{course.category}</div>
                        <h3 className="font-bold text-lg mb-2 line-clamp-2">{course.title}</h3>
                        <div className="mt-auto pt-4 flex items-center justify-between text-sm text-muted-foreground">
                          {course.provider && <span>By {course.provider}</span>}
                          <span className="capitalize">{course.level || 'All Levels'}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.roommateProfiles && results.roommateProfiles.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Roommate Profiles</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.roommateProfiles.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.roommateProfiles.map(profile => (
                    <Card key={profile._id} className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden" onClick={() => navigate(`/roommates?profile=${profile._id}`)}>
                      <CardContent className="p-4 flex flex-col flex-1 items-center text-center mt-4">
                        <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden mb-4">
                          {profile.user?.avatar_url || profile.user?.profilePicture ? (
                            <img src={profile.user.avatar_url || profile.user.profilePicture} alt="User" className="h-full w-full object-cover" />
                          ) : (
                            <UserPlus className="h-10 w-10 text-primary" />
                          )}
                        </div>
                        <h3 className="font-semibold line-clamp-1 mb-1">{profile.user?.name || profile.user?.full_name || 'Roommate'}</h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                          {profile.bio || `Budget: $${profile.budgetRange?.min || 0} - $${profile.budgetRange?.max || 0}`}
                        </p>
                        <div className="mt-auto w-full pt-4 flex items-center justify-center text-primary font-medium text-sm border-t">
                          View Profile <ArrowRight className="h-4 w-4 ml-1" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.roommateGroups && results.roommateGroups.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Roommate Groups</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.roommateGroups.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.roommateGroups.map(group => (
                    <Card key={group._id} className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full overflow-hidden" onClick={() => navigate(`/roommates?group=${group._id}`)}>
                      <CardContent className="p-4 flex flex-col flex-1 items-center text-center mt-4">
                        <div className="h-20 w-20 rounded-full bg-indigo-500/10 flex items-center justify-center mb-4">
                          <UsersRound className="h-10 w-10 text-indigo-500" />
                        </div>
                        <h3 className="font-semibold line-clamp-1 mb-1">{group.name}</h3>
                        <p className="text-sm text-muted-foreground mb-4 flex-1">
                          {group.status} • {group.targetSize} members
                        </p>
                        <div className="mt-auto w-full pt-4 flex items-center justify-center text-indigo-500 font-medium text-sm border-t">
                          View Group <ArrowRight className="h-4 w-4 ml-1" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.communities && results.communities.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <Layers className="h-5 w-5 text-primary" />
                    Communities
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.communities.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.communities.map(comm => (
                    <Card key={comm._id} className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full" onClick={() => navigate(`/communities/${comm.slug}`)}>
                      <CardContent className="p-5 flex flex-col flex-1 gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary">{comm.category}</Badge>
                          <Badge variant="outline" className="capitalize">{comm.visibility}</Badge>
                        </div>
                        <h3 className="font-semibold text-lg line-clamp-1">{comm.name}</h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{comm.description || 'Subject community & collaborative spaces'}</p>
                        <div className="pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                          <span>{comm.memberCount || 0} members · {comm.spaceCount || 0} spaces</span>
                          <span className="text-primary font-medium inline-flex items-center gap-1">Open <ArrowRight className="h-3.5 w-3.5" /></span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.spaces && results.spaces.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Community Spaces</h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.spaces.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.spaces.map(sp => (
                    <Card
                      key={sp._id}
                      className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full"
                      onClick={() => navigate(`/communities/${sp.communityId?.slug || sp.communityId?._id}?space=${sp.slug}`)}
                    >
                      <CardContent className="p-5 flex flex-col flex-1 gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="capitalize">{sp.type}</Badge>
                          <span className="text-xs text-muted-foreground truncate">{sp.communityId?.name}</span>
                        </div>
                        <h3 className="font-semibold text-base line-clamp-1"># {sp.name}</h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{sp.description || 'Community space'}</p>
                        <div className="pt-3 border-t flex items-center justify-end text-xs text-primary font-medium">
                          Enter Space <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.questions && results.questions.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <HelpCircle className="h-5 w-5 text-amber-500" />
                    Community Q&amp;A
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.questions.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.questions.map(q => (
                    <Card
                      key={q._id}
                      className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full"
                      onClick={() => navigate(`/communities/${q.communityId?.slug || q.communityId?._id}?space=${q.spaceId?.slug || ''}&post=${q._id}`)}
                    >
                      <CardContent className="p-5 flex flex-col flex-1 gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={q.isAnswered ? 'default' : 'outline'}>
                            {q.isAnswered ? 'Answered' : 'Open Question'}
                          </Badge>
                          <span className="text-xs text-muted-foreground truncate">{q.communityId?.name}</span>
                        </div>
                        <h3 className="font-semibold text-base line-clamp-2">{q.title || q.content}</h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{q.content}</p>
                        <div className="pt-3 border-t flex items-center justify-end text-xs text-primary font-medium">
                          View Thread <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.discussions && results.discussions.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-primary" />
                    Community Discussions
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.discussions.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.discussions.map(disc => (
                    <Card
                      key={disc._id}
                      className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full"
                      onClick={() => navigate(`/communities/${disc.communityId?.slug || disc.communityId?._id}?space=${disc.spaceId?.slug || ''}&post=${disc._id}`)}
                    >
                      <CardContent className="p-5 flex flex-col flex-1 gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary" className="capitalize">{disc.postType || 'discussion'}</Badge>
                          <span className="text-xs text-muted-foreground truncate">{disc.communityId?.name}</span>
                        </div>
                        <h3 className="font-semibold text-base line-clamp-2">{disc.title || disc.content}</h3>
                        <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{disc.content}</p>
                        <div className="pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                          <span>By {disc.author?.name || disc.author?.full_name || 'Student'}</span>
                          <span className="text-primary font-medium inline-flex items-center gap-1">Read <ArrowRight className="h-3.5 w-3.5" /></span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.resources && results.resources.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <FolderOpen className="h-5 w-5 text-emerald-600" />
                    Community Resources
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.resources.length} found</span>
                </div>
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {results.resources.map(res => {
                    const extHref = safeExternalHref(res.url);
                    return (
                      <Card
                        key={res._id}
                        className="hover:shadow-md transition-shadow cursor-pointer flex flex-col h-full"
                        onClick={() => {
                          if (res.learningResourceId?._id) {
                            navigate(`/learning-resources/${res.learningResourceId._id}`);
                          } else if (res.communityId?.slug) {
                            navigate(`/communities/${res.communityId.slug}?tab=resources`);
                          }
                        }}
                      >
                        <CardContent className="p-5 flex flex-col flex-1 gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline" className="capitalize">{res.resourceType || 'resource'}</Badge>
                            <span className="text-xs text-muted-foreground truncate">{res.communityId?.name}</span>
                          </div>
                          <h3 className="font-semibold text-base line-clamp-1">{res.title}</h3>
                          <p className="text-sm text-muted-foreground line-clamp-2 flex-1">{res.description || 'Shared community resource'}</p>
                          <div className="pt-3 border-t flex items-center justify-between text-xs">
                            {extHref ? (
                              <a
                                href={extHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-primary font-medium hover:underline"
                              >
                                Open External Link
                              </a>
                            ) : (
                              <span className="text-muted-foreground">Shared in workspace</span>
                            )}
                            <span className="text-primary font-medium inline-flex items-center gap-1">Open <ArrowRight className="h-3.5 w-3.5" /></span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {results.opportunities && results.opportunities.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-primary" />
                    Career Opportunities
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.opportunities.length} found</span>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {results.opportunities.map((opp: any) => (
                    <Card key={opp._id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/opportunities/${opp._id}`)}>
                      <CardContent className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary" className="capitalize text-xs">{opp.jobType}</Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {opp.verification?.level === 'verified_organization' ? 'Verified Org' : 'Organizer Listing'}
                          </Badge>
                        </div>
                        <h3 className="font-semibold text-base line-clamp-1">{opp.title}</h3>
                        <p className="text-sm text-muted-foreground">{opp.company?.name} · {opp.location}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.placementDrives && results.placementDrives.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <Award className="h-5 w-5 text-indigo-600" />
                    Placement Drives
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.placementDrives.length} found</span>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {results.placementDrives.map((d: any) => (
                    <Card key={d._id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/placement/drives/${d._id}`)}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="capitalize text-xs">{d.status}</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{d.company} — {d.role}</h3>
                        <p className="text-sm text-muted-foreground">{d.location}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.interviewExperiences && results.interviewExperiences.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <FileText className="h-5 w-5 text-amber-600" />
                    Interview Experiences
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.interviewExperiences.length} found</span>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {results.interviewExperiences.map((exp: any) => (
                    <Card key={exp._id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/career/interview-experiences')}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="text-[10px]">User-Submitted</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{exp.title}</h3>
                        <p className="text-sm text-muted-foreground">{exp.companyName} · {exp.role}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {results.alumniProfiles && results.alumniProfiles.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <UserPlus className="h-5 w-5 text-sky-600" />
                    Alumni Career Profiles
                  </h2>
                  <span className="text-sm text-muted-foreground font-medium bg-muted px-2 py-1 rounded-md">{results.alumniProfiles.length} found</span>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {results.alumniProfiles.map((alum: any) => (
                    <Card key={alum._id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/alumni/connections/profile/${alum._id}`)}>
                      <CardContent className="p-5 space-y-1.5">
                        <h3 className="font-semibold text-base line-clamp-1">{alum.userId?.full_name || 'Verified Alumni'}</h3>
                        <p className="text-sm text-muted-foreground">{alum.currentRole || 'Alumni'} at {alum.currentCompany || 'Industry'}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {((results.subjects && results.subjects.length > 0) ||
              (results.workspaceNotes && results.workspaceNotes.length > 0) ||
              (results.academicTasks && results.academicTasks.length > 0) ||
              (results.learningGoals && results.learningGoals.length > 0) ||
              (results.workspaceResources && results.workspaceResources.length > 0)) && (
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-blue-600" />
                    My Learning Workspace
                  </h2>
                  <Badge variant="outline">Private Workspace Matches</Badge>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {(results.subjects || []).map((sub: any) => (
                    <Card key={`sub-${sub._id}`} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/learning/subjects/${sub._id}`)}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="text-[10px]">Subject</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{sub.name}</h3>
                        <p className="text-sm text-muted-foreground">{[sub.code, sub.semester].filter(Boolean).join(' · ') || 'Coursework'}</p>
                      </CardContent>
                    </Card>
                  ))}
                  {(results.workspaceNotes || []).map((note: any) => (
                    <Card key={`wnote-${note._id}`} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/learning/notes?noteId=${note._id}`)}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="secondary" className="text-[10px]">Workspace Note</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{note.title}</h3>
                        <p className="text-sm text-muted-foreground">{note.folder || 'General'}</p>
                      </CardContent>
                    </Card>
                  ))}
                  {(results.academicTasks || []).map((task: any) => (
                    <Card key={`atask-${task._id}`} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/learning/tasks')}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="text-[10px] capitalize">{task.taskType} · Student-Entered</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{task.title}</h3>
                      </CardContent>
                    </Card>
                  ))}
                  {(results.learningGoals || []).map((goal: any) => (
                    <Card key={`goal-${goal._id}`} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/learning/planner')}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="text-[10px] capitalize">{goal.planPeriod} Goal</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{goal.title}</h3>
                      </CardContent>
                    </Card>
                  ))}
                  {(results.workspaceResources || []).map((resItem: any) => (
                    <Card key={`wres-${resItem._id}`} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate('/learning/resources')}>
                      <CardContent className="p-5 space-y-1.5">
                        <Badge variant="outline" className="text-[10px] capitalize">{resItem.resourceType}</Badge>
                        <h3 className="font-semibold text-base line-clamp-1">{resItem.title}</h3>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Search;
