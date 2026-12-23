# StudentHub — Component Usage Guide (Phase 3)

Practical patterns for adopting the Phase 3 component library across future modules without duplicating styles or sacrificing accessibility.

---

## 1. Forms & Validation Pattern
Always wrap standalone controlled inputs in `<FormField>` instead of placing floating/placeholder labels without `<label htmlFor>`:

```tsx
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";

<FormField id="event-title" label="Event Title" required error={errors.title}>
  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hackathon 2026" />
</FormField>

<FormField id="event-date" label="Start Date" hint="Local campus timezone">
  <DatePicker value={date} onChange={setDate} minDate={new Date()} />
</FormField>

<Button isLoading={submitting} loadingText="Saving...">
  Publish Event
</Button>
```

---

## 2. Asynchronous List Pages (Loading / Error / Empty / Pagination)
Never render `"No items found"` or an infinite spinner when an API call fails. Follow the pattern established in `src/pages/Events.tsx`:

```tsx
if (loading) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
    </div>
  );
}

if (error) {
  return <ErrorState title="Unable to load items" description={error} onRetry={refetch} />;
}

if (items.length === 0) {
  return (
    <EmptyState
      title="No matching items"
      description="Try adjusting your search or clearing active filters."
      actionLabel="Clear filters"
      onAction={resetFilters}
    />
  );
}

return (
  <>
    {/* Render cards or <Table> */}
    <SimplePagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
  </>
);
```

---

## 3. Interactive Rows & Navigation (Ban Clickable `<div>`s)
* **For lists / quick shortcuts:** Use `<ListItem to="/events" icon={Calendar} title="Upcoming Events" description="Discover hackathons" showChevron />` instead of clickable `<div onClick={...}>`.
* **For sidebar navigation:** Use `<NavigationItem label="Overview" icon={LayoutDashboard} active={isActive} onClick={...} />`.
* **For icon-only toolbar actions:** Use `<IconButton label="Switch to Dark Mode" onClick={toggleTheme}>...</IconButton>` so screen readers receive an explicit `aria-label` automatically.

---

## 4. Dialogs & Confirmation Prompts
* Use `<ConfirmationDialog variant="destructive" ... />` for deletes, revocations, or leaving teams instead of calling `window.confirm()`.
* Use `<Modal size="lg" title="..." description="..." footer={<Button>Save</Button>} />` for form modals so tall mobile content scrolls inside the modal body rather than clipping actions off-viewport.

---

## 5. Status & Metrics
* Use `<StatusBadge status="warning" label="Draft Mode Only" />` instead of color-only dots or unstyled text colors.
* Use `<StatCard label="Teams" value={count} icon={Users} href="/team-hunt" />` for summary metrics with `tabular-nums` alignment.
