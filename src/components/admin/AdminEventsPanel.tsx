import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, CheckCircle, XCircle, MoreVertical, Eye, Calendar, MapPin, Users, Megaphone, Edit3, Search } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  fetchGovernanceEvents,
  fetchGovernanceEventRegistrations,
  publishGovernanceEventAnnouncement,
  updateGovernanceEvent,
} from '@/hooks/useAdminGovernance';

export function AdminEventsPanel() {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending_approval');
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Reject dialog
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Edit & capacity/registration dialog
  const [editTarget, setEditTarget] = useState<any>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editMode, setEditMode] = useState<'online' | 'in_person' | 'hybrid'>('in_person');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editRegRequired, setEditRegRequired] = useState(true);
  const [editApprovalRequired, setEditApprovalRequired] = useState(false);
  const [editWaitlistEnabled, setEditWaitlistEnabled] = useState(true);
  const [editAttendanceEnabled, setEditAttendanceEnabled] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Attendance & registrations oversight dialog
  const [regModalData, setRegModalData] = useState<any>(null);

  // Event announcement dialog
  const [announceTarget, setAnnounceTarget] = useState<any>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchGovernanceEvents({
        status: statusFilter,
        q: search.trim() || undefined,
        limit: 40,
      });
      setEvents(data.events || []);
    } catch {
      toast.error("Failed to fetch events");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleStatusUpdate = async (eventId: string, newStatus: 'approved' | 'rejected' | 'cancelled', reason = '') => {
    try {
      setProcessingId(eventId);
      await updateGovernanceEvent(eventId, { status: newStatus, rejectionReason: reason, reason });
      toast.success(`Event ${newStatus.replace('_', ' ')}`);
      await fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update event status");
    } finally {
      setProcessingId(null);
    }
  };

  const openEditModal = (evt: any) => {
    setEditTarget(evt);
    setEditTitle(evt.title || '');
    setEditVenue(evt.venue || '');
    setEditMode(evt.eventMode || (evt.isVirtual ? 'online' : 'in_person'));
    setEditStartDate(evt.startDate ? new Date(evt.startDate).toISOString().slice(0, 10) : '');
    setEditEndDate(evt.endDate ? new Date(evt.endDate).toISOString().slice(0, 10) : '');
    setEditCapacity(evt.capacity !== null && evt.capacity !== undefined ? String(evt.capacity) : '');
    setEditRegRequired(evt.registrationRequired !== false);
    setEditApprovalRequired(Boolean(evt.approvalRequired));
    setEditWaitlistEnabled(evt.waitlistEnabled !== false);
    setEditAttendanceEnabled(evt.attendanceEnabled !== false);
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      await updateGovernanceEvent(editTarget._id, {
        title: editTitle,
        venue: editVenue,
        eventMode: editMode,
        startDate: editStartDate || undefined,
        endDate: editEndDate || undefined,
        capacity: editCapacity.trim() ? Number(editCapacity) : null,
        registrationRequired: editRegRequired,
        approvalRequired: editApprovalRequired,
        waitlistEnabled: editWaitlistEnabled,
        attendanceEnabled: editAttendanceEnabled,
      });
      toast.success("Event configuration updated");
      setEditTarget(null);
      await fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update event configuration");
    } finally {
      setSavingEdit(false);
    }
  };

  const openRegistrationsModal = async (evt: any) => {
    try {
      const data = await fetchGovernanceEventRegistrations(evt._id);
      setRegModalData(data);
    } catch {
      toast.error("Failed to load event registrations");
    }
  };

  const handlePublishAnnouncement = async () => {
    if (!announceTarget || !annTitle.trim() || !annMessage.trim()) {
      toast.error("Title and message are required");
      return;
    }
    try {
      const res = await publishGovernanceEventAnnouncement(announceTarget._id, {
        title: annTitle.trim(),
        message: annMessage.trim(),
      });
      toast.success(`Official event announcement sent to ${res.notifiedCount} attendees`);
      setAnnounceTarget(null);
      setAnnTitle('');
      setAnnMessage('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to publish event announcement");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Approved</Badge>;
      case 'rejected':
        return <Badge variant="destructive">Rejected</Badge>;
      case 'cancelled':
        return <Badge variant="secondary">Cancelled</Badge>;
      default:
        return <Badge className="bg-yellow-100 text-yellow-700 hover:bg-yellow-100">Pending Approval</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <CardTitle>Campus Events Governance</CardTitle>
          <CardDescription>
            Review event submissions, configure capacity &amp; registration rules, oversee attendance, and send official announcements.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              className="pl-8 w-52"
              placeholder="Search title, venue..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending_approval">Pending Approval</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="all">All Events</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground border rounded-lg bg-slate-50">
            <Calendar className="h-10 w-10 mx-auto mb-2 opacity-50" />
            <p>No events found matching this filter.</p>
          </div>
        ) : (
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event Details</TableHead>
                  <TableHead>Host</TableHead>
                  <TableHead>Schedule &amp; Mode</TableHead>
                  <TableHead>Capacity &amp; Regs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event._id}>
                    <TableCell>
                      <div className="font-semibold">{event.title}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        <Badge variant="outline" className="text-[10px] py-0">{event.eventType}</Badge>
                        {event.department && <Badge variant="secondary" className="text-[10px] py-0">{event.department}</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{event.hostName || event.hostedBy?.full_name || 'Student Host'}</div>
                      <div className="text-xs text-muted-foreground">@{event.hostedBy?.username || 'user'}</div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {event.startDate ? format(new Date(event.startDate), 'MMM d, yyyy') : 'TBD'}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3" /> {event.isVirtual ? 'Online' : (event.venue || 'Campus')}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{event.registrationCount || 0}{event.capacity ? ` / ${event.capacity}` : ' registered'}</div>
                      <div className="text-muted-foreground">
                        {event.approvalRequired ? 'Approval req.' : 'Open'} · {event.waitlistEnabled !== false ? 'Waitlist' : 'No waitlist'}
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(event.status)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={processingId === event._id}>
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => window.open(`/events/${event._id}`, '_blank')}>
                            <Eye className="h-4 w-4 mr-2" /> View Public Page
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openEditModal(event)}>
                            <Edit3 className="h-4 w-4 mr-2" /> Edit &amp; Capacity Config
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openRegistrationsModal(event)}>
                            <Users className="h-4 w-4 mr-2" /> Attendance &amp; Roster
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => { setAnnounceTarget(event); setAnnTitle(''); setAnnMessage(''); }}>
                            <Megaphone className="h-4 w-4 mr-2" /> Send Event Announcement
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {event.status !== 'approved' && (
                            <DropdownMenuItem onClick={() => handleStatusUpdate(event._id, 'approved')} className="text-green-600 focus:text-green-600">
                              <CheckCircle className="h-4 w-4 mr-2" /> Approve &amp; Publish
                            </DropdownMenuItem>
                          )}
                          {event.status !== 'rejected' && (
                            <DropdownMenuItem onClick={() => { setRejectTarget(event); setRejectReason(''); }} className="text-red-600 focus:text-red-600">
                              <XCircle className="h-4 w-4 mr-2" /> Reject Submission
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {/* Edit & Capacity Configuration Modal */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Event &amp; Registration Configuration</DialogTitle>
            <DialogDescription>{editTarget?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Event Title</Label>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Mode</Label>
                <Select value={editMode} onValueChange={(v) => setEditMode(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_person">In Person</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Capacity (blank = unlimited)</Label>
                <Input type="number" min="1" value={editCapacity} onChange={(e) => setEditCapacity(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Start Date</Label>
                <Input type="date" value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>End Date</Label>
                <Input type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Venue / Location</Label>
              <Input value={editVenue} onChange={(e) => setEditVenue(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t text-xs">
              <label className="flex items-center justify-between gap-2">
                <span>Registration Required</span>
                <Switch checked={editRegRequired} onCheckedChange={setEditRegRequired} />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span>Organizer Approval Required</span>
                <Switch checked={editApprovalRequired} onCheckedChange={setEditApprovalRequired} />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span>Waitlist Enabled</span>
                <Switch checked={editWaitlistEnabled} onCheckedChange={setEditWaitlistEnabled} />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span>Attendance Tracking</span>
                <Switch checked={editAttendanceEnabled} onCheckedChange={setEditAttendanceEnabled} />
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button disabled={savingEdit} onClick={handleSaveEdit}>{savingEdit ? "Saving..." : "Save Configuration"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Reason Modal */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Event Submission</DialogTitle>
            <DialogDescription>Provide the rejection reason for "{rejectTarget?.title}".</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Missing venue permissions or incomplete schedule details..." />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!rejectReason.trim()) {
                  toast.error("Rejection reason is required");
                  return;
                }
                const target = rejectTarget;
                setRejectTarget(null);
                await handleStatusUpdate(target._id, 'rejected', rejectReason.trim());
              }}
            >
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attendance & Registration Oversight Modal */}
      <Dialog open={Boolean(regModalData)} onOpenChange={(o) => !o && setRegModalData(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Attendance &amp; Registrations — {regModalData?.event?.title}</DialogTitle>
            <DialogDescription>Live registration capacity and check-in summary.</DialogDescription>
          </DialogHeader>
          {regModalData && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                {[
                  ['Total', regModalData.summary.total],
                  ['Confirmed', regModalData.summary.confirmed],
                  ['Waitlisted', regModalData.summary.waitlisted],
                  ['Pending', regModalData.summary.pending],
                  ['Attended', regModalData.summary.attended],
                  ['No-Show', regModalData.summary.noShow],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-md border p-2">
                    <div className="text-lg font-bold">{val}</div>
                    <div className="text-[11px] text-muted-foreground">{label}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(regModalData.registrations || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No registrations recorded yet.</p>
                ) : (
                  regModalData.registrations.map((r: any) => (
                    <div key={r._id} className="rounded-md border p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium">{r.userId?.full_name || r.userId?.username || 'Student'}</p>
                        <p className="text-muted-foreground">{r.userId?.email} · {r.userId?.department || 'General'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">{r.status}</Badge>
                        {r.checkedIn && <Badge>Checked In</Badge>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Official Event Announcement Modal */}
      <Dialog open={Boolean(announceTarget)} onOpenChange={(o) => !o && setAnnounceTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Official Event Announcement</DialogTitle>
            <DialogDescription>Notify confirmed &amp; waitlisted participants of "{announceTarget?.title}".</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Announcement Title</Label>
              <Input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="e.g. Check-in Desk & Room Change" />
            </div>
            <div className="space-y-1">
              <Label>Message</Label>
              <Textarea rows={3} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} placeholder="Important update for all registered attendees..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnnounceTarget(null)}>Cancel</Button>
            <Button onClick={handlePublishAnnouncement}>Publish Announcement</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
