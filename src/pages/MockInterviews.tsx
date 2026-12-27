import React, { useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { SectionHeader } from '@/components/ui/section-header';
import { safeHref } from '@/lib/safeUrl';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/skeleton';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Calendar, Star, Clock, Video, User } from 'lucide-react';
import {
  useMentors,
  useMyMockBookings,
  useMentorAvailability,
  useBookMockInterview,
  useCancelMockBooking,
  MentorProfile,
  BookingSlot,
  MockBooking,
} from '@/hooks/useMockInterviews';
import { format, parseISO } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';

const MockInterviews = () => {
  const [activeTab, setActiveTab] = useState<'browse' | 'my-bookings'>('browse');
  const [filter, setFilter] = useState('');

  const { data: interviewers, isLoading, isError, refetch } = useMentors(filter);
  const { data: myBookings, isLoading: isBookingsLoading, isError: isBookingsError, refetch: refetchBookings } = useMyMockBookings();

  const [selectedMentor, setSelectedMentor] = useState<MentorProfile | null>(null);
  const [isBookingModalOpen, setBookingModalOpen] = useState(false);

  const upcomingBookings = myBookings?.filter(b => ['requested', 'confirmed'].includes(b.status)) || [];
  const pastBookings = myBookings?.filter(b => ['completed', 'cancelled', 'no-show'].includes(b.status)) || [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Placement Preparation"
          title="Mock Interviews"
          description="Schedule 1-on-1 practice sessions with industry professionals and review upcoming bookings."
          breadcrumbs={[
            { label: 'Placement Hub', href: '/placement' },
            { label: 'Mock Interviews' },
          ]}
        />

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'browse' | 'my-bookings')}>
          <TabsList>
            <TabsTrigger value="browse">Find a Mentor</TabsTrigger>
            <TabsTrigger value="my-bookings">
              My Bookings {myBookings && myBookings.length > 0 ? `(${myBookings.length})` : ''}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="browse" className="space-y-6 mt-6">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {[
                { value: '', label: 'All Tracks' },
                { value: 'Technical Interview', label: 'Technical' },
                { value: 'HR Interview', label: 'HR / Behavioral' },
                { value: 'System Design', label: 'System Design' },
              ].map((item) => (
                <Button
                  key={item.label}
                  variant={filter === item.value ? 'default' : 'outline'}
                  onClick={() => setFilter(item.value)}
                  size="sm"
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : isError ? (
              <ErrorState
                title="Unable to load mentors"
                description="Sign in and verify your backend connection, then retry."
                onRetry={() => refetch()}
              />
            ) : !interviewers?.length ? (
              <EmptyState
                icon={User}
                title="No mentors found"
                description={
                  filter
                    ? `No mentors are listed under "${filter}" right now.`
                    : 'No verified interview mentors are available yet.'
                }
                actionLabel={filter ? 'Show all tracks' : undefined}
                onAction={filter ? () => setFilter('') : undefined}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {interviewers.map((interviewer) => (
                  <Card key={interviewer._id} variant="interactive" className="flex flex-col overflow-hidden">
                    <div className="p-5 flex-1">
                      <div className="flex items-start gap-3.5">
                        <img
                          src={
                            interviewer.profile?.avatar_url ||
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(interviewer.profile?.full_name || 'Mentor')}&background=random`
                          }
                          alt={interviewer.profile?.full_name || 'Mentor'}
                          className="w-14 h-14 rounded-full object-cover border border-border shrink-0"
                        />
                        <div className="min-w-0">
                          <h2 className="font-semibold text-base text-foreground truncate">
                            {interviewer.profile?.full_name}
                          </h2>
                          <p className="text-muted-foreground text-sm truncate">
                            {interviewer.title} at {interviewer.company}
                          </p>
                          <div className="flex items-center gap-1 mt-1 text-xs text-warning type-numeric">
                            <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span className="font-medium text-foreground">
                              {interviewer.rating?.toFixed(1) || 'New'}
                            </span>
                            <span className="text-muted-foreground">
                              ({interviewer.reviewsCount || 0} reviews)
                            </span>
                          </div>
                        </div>
                      </div>

                      {interviewer.bio && (
                        <p className="mt-4 text-muted-foreground text-sm line-clamp-2">{interviewer.bio}</p>
                      )}

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {interviewer.expertise?.slice(0, 3).map((exp, i) => (
                          <Badge key={i} variant="secondary">
                            {exp}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 bg-surface-muted/40 border-t border-border flex justify-between items-center">
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>60 min session</span>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedMentor(interviewer);
                          setBookingModalOpen(true);
                        }}
                      >
                        Book Session
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="my-bookings" className="space-y-8 mt-6">
            {isBookingsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : isBookingsError ? (
              <ErrorState
                title="Unable to load your bookings"
                description="Sign in and verify your connection to view scheduled mock interviews."
                onRetry={() => refetchBookings()}
              />
            ) : (
              <>
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Upcoming Sessions</h2>
                  {upcomingBookings.length === 0 ? (
                    <EmptyState
                      icon={Calendar}
                      title="No upcoming sessions"
                      description="Browse verified mentors and book an available 60-minute slot."
                      actionLabel="Find a Mentor"
                      onAction={() => setActiveTab('browse')}
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {upcomingBookings.map((booking) => (
                        <BookingCard key={booking._id} booking={booking} />
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Past Sessions</h2>
                  {pastBookings.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No past mock interview sessions recorded.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 opacity-85">
                      {pastBookings.map((booking) => (
                        <BookingCard key={booking._id} booking={booking} />
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        {/* Booking Modal */}
        <Dialog open={isBookingModalOpen} onOpenChange={setBookingModalOpen}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Book Mock Interview</DialogTitle>
              <DialogDescription>
                Select an available time slot with {selectedMentor?.profile?.full_name}.
              </DialogDescription>
            </DialogHeader>

            {selectedMentor && (
              <BookingFlow
                mentor={selectedMentor}
                onClose={() => setBookingModalOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

// Booking Flow Component
const BookingFlow = ({ mentor, onClose }: { mentor: MentorProfile; onClose: () => void }) => {
  const { data: slots, isLoading } = useMentorAvailability(mentor._id);
  const bookMutation = useBookMockInterview();

  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const groupedSlots =
    slots?.reduce((acc, slot) => {
      if (slot.is_booked) return acc;
      const day = format(parseISO(slot.starts_at), 'MMM d, yyyy');
      if (!acc[day]) acc[day] = [];
      acc[day].push(slot);
      return acc;
    }, {} as Record<string, BookingSlot[]>) || {};

  const handleBook = () => {
    if (!selectedSlot) return;
    bookMutation.mutate(
      {
        mentorId: mentor._id,
        scheduledAt: selectedSlot,
        menteeNotes: notes,
      },
      {
        onSuccess: () => {
          toast.success('Session booked successfully!');
          onClose();
        },
        onError: (err: any) => {
          toast.error(err.response?.data?.message || 'Failed to book session');
        },
      },
    );
  };

  return (
    <div className="mt-2 space-y-5">
      {isLoading ? (
        <div className="py-6 text-center text-sm text-muted-foreground">Loading mentor availability...</div>
      ) : Object.keys(groupedSlots).length === 0 ? (
        <div className="text-center p-6 border border-dashed border-border rounded-lg text-sm text-muted-foreground">
          No open slots available in the next 14 days.
        </div>
      ) : (
        <div className="space-y-4 max-h-[280px] overflow-y-auto pr-1">
          {Object.entries(groupedSlots).map(([day, daySlots]) => (
            <div key={day}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 sticky top-0 bg-background py-1">
                {day}
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {daySlots.map((slot) => (
                  <Button
                    key={slot.id}
                    type="button"
                    size="sm"
                    variant={selectedSlot === slot.starts_at ? 'default' : 'outline'}
                    className="text-xs"
                    onClick={() => setSelectedSlot(slot.starts_at)}
                  >
                    {format(parseISO(slot.starts_at), 'h:mm a')}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedSlot && (
        <div className="space-y-4 pt-2 border-t border-border">
          <div className="space-y-1.5">
            <Label htmlFor="mock-notes">Focus areas for interviewer (optional)</Label>
            <Textarea
              id="mock-notes"
              placeholder="E.g., Dynamic programming, REST API design, behavioral questions..."
              className="resize-none"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="bg-info-subtle border border-info-border p-3.5 rounded-lg flex justify-between items-center gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Selected Time</p>
              <p className="font-semibold text-sm text-foreground">
                {format(parseISO(selectedSlot), 'MMM d, h:mm a')}
              </p>
            </div>
            <Button onClick={handleBook} disabled={bookMutation.isPending}>
              {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

// Booking Card Component
const BookingCard = ({ booking }: { booking: MockBooking }) => {
  const cancelMutation = useCancelMockBooking();
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const date = typeof booking.scheduledAt === 'string' ? parseISO(booking.scheduledAt) : new Date(booking.scheduledAt);
  const isUpcoming = ['requested', 'confirmed'].includes(booking.status);

  const statusTone =
    booking.status === 'confirmed'
      ? 'success'
      : booking.status === 'cancelled'
      ? 'error'
      : booking.status === 'completed'
      ? 'info'
      : 'neutral';

  const handleConfirmCancel = () => {
    cancelMutation.mutate(
      { bookingId: booking._id, reason: 'Mentee cancelled' },
      {
        onSuccess: () => {
          setConfirmCancelOpen(false);
          toast.success('Session cancelled');
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || 'Failed to cancel session');
        },
      },
    );
  };

  return (
    <>
      <ConfirmationDialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        variant="destructive"
        title="Cancel Mock Interview"
        description={`Cancel your session with ${booking.mentor_profile?.full_name || 'this mentor'}?`}
        confirmLabel="Cancel Session"
        isLoading={cancelMutation.isPending}
        onConfirm={handleConfirmCancel}
      />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex justify-between items-start gap-2">
            <div className="min-w-0">
              <CardTitle className="text-base truncate">{booking.mentor_profile?.full_name}</CardTitle>
              <CardDescription className="truncate">
                {booking.mentor?.title} at {booking.mentor?.company}
              </CardDescription>
            </div>
            <StatusBadge status={statusTone} label={booking.status} className="capitalize shrink-0" />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              {format(date, 'MMM d, yyyy')} at {format(date, 'h:mm a')}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>{booking.durationMinutes} minutes</span>
          </div>

          {booking.meetingLink && isUpcoming && (
            <div className="flex items-center gap-2 p-2.5 bg-success-subtle rounded-lg border border-success-border">
              <Video className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <a
                href={safeHref(booking.meetingLink, { allowRelative: false })}
                target="_blank"
                rel="noopener noreferrer"
                className="text-success font-medium hover:underline truncate"
              >
                Join Meeting Link
              </a>
            </div>
          )}

          {isUpcoming && (
            <div className="pt-3 border-t border-border">
              <Button
                variant="destructive"
                size="sm"
                className="w-full"
                onClick={() => setConfirmCancelOpen(true)}
                disabled={cancelMutation.isPending}
              >
                Cancel Session
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
};

export default MockInterviews;
