# StudentHub — Reusable Component Library Inventory (Phase 3)

**Foundation:** Phase 2 **Focus Slate & Cobalt** design tokens (`src/tokens.css`, `src/index.css`, `tailwind.config.ts`) atop React 18, TypeScript, Tailwind CSS, and Radix UI primitives. Zero new npm dependencies added.

---

## 1. Library Inventory by Group

### A. Basic Components (`src/components/ui/`)
| Component | Status in Phase 3 | Source File | Highlights |
|---|---|---|---|
| **Button** | Improved | `button.tsx` | `default`, `secondary`, `outline`, `ghost`, `destructive`, `link`, `hero`, `success`; sizes `sm`, `default` (`h-9`), `lg`, `xl`, `icon`; `isLoading`, `loadingText`, `aria-busy`, `disabled`. |
| **IconButton** | Improved | `icon-button.tsx` | Enforces `aria-label={ariaLabel || label}`, optional tooltip (`showTooltip`), `min-h-10 min-w-10 sm:min-h-9 sm:min-w-9` mobile target sizing. |
| **Typography** | **Created** | `typography.tsx` | Decoupled `Typography` + `DisplayHeading`, `PageHeading`, `SectionHeading`, `CardHeading`, `Text`, `Caption`, `NumericText`, `CodeText` mapped to `.type-*` CSS classes. |
| **Avatar** | Improved | `avatar.tsx` | Added `size="xs | sm | md | lg | xl"`, `object-cover`, Cobalt fallback contrast (`bg-primary/10 text-primary`). |
| **Badge & StatusBadge** | Improved | `badge.tsx` | Added semantic `StatusBadge` (`success`, `warning`, `error`, `info`, `neutral`) pairing color + Lucide icon + text label. |
| **Divider (`Separator`)** | Improved | `separator.tsx` | Re-exported `Separator` and added centered-label `Divider` (`role="separator"`). |
| **Tooltip** | Reused | `tooltip.tsx` | Integrated smoothly with `IconButton` & `NavigationItem` (`collapsed`). |
| **Breadcrumb** | Improved | `breadcrumb.tsx` | Kept composable primitives + added `SimpleBreadcrumbs` (`items: { label, href }[]`) with React Router `<Link>`. |
| **Spinner** | **Created** | `spinner.tsx` | Accessible `<Spinner size="xs|sm|md|lg" label />` with `role="status"`, `sr-only` announcement, and `motion-reduce:animate-none`. |

### B. Form Components (`src/components/ui/`)
| Component | Status in Phase 3 | Source File | Highlights |
|---|---|---|---|
| **Input** | Improved | `input.tsx` | Added `error?: boolean`, `aria-invalid`, `bg-surface`, `text-base md:text-sm` mobile anti-zoom, error focus ring. |
| **Textarea** | Improved | `textarea.tsx` | Added `error?: boolean`, `aria-invalid`, `min-h-[88px]`, `bg-surface`. |
| **Select** | Reused | `select.tsx` | Existing Radix Select verified against Phase 2 `bg-popover` & `border-input`. |
| **Checkbox / Radio / Switch** | Reused | `checkbox.tsx`, `radio-group.tsx`, `switch.tsx` | Existing Radix controls verified in light/dark interactive tests (`aria-checked`, focus rings). |
| **DatePicker** | **Created** | `date-picker.tsx` | Composes existing `Calendar` + `Popover` + `Button` with `minDate`/`maxDate`, `error`, and accessible `Clear selected date` button. |
| **FormField & FormValidationMessage** | **Created** | `form-field.tsx` | Pairs `<Label htmlFor>`, required asterisk (`aria-hidden`), automatic `aria-invalid` / `aria-describedby` wiring, and `role="alert"` inline validation errors. Complementary to `react-hook-form`'s `form.tsx`. |

### C. Content Components (`src/components/ui/`)
| Component | Status in Phase 3 | Source File | Highlights |
|---|---|---|---|
| **Card** | Improved | `card.tsx` | Added `variant="default | subtle | interactive"`, unified `12px` (`rounded-xl`) radius & clean padding. |
| **StatCard** | **Created** | `stat-card.tsx` | Metric card (`label`, `value`, `icon`, `delta`, `helper`, `loading` skeleton, `href` / `onClick`, `type-numeric`). |
| **ProfileCard** | **Created** | `profile-card.tsx` | Student/mentor/creator card (`Avatar`, `Badge`/`StatusBadge`, `tags`, `meta`, `actions`). |
| **SectionHeader** | **Created** | `section-header.tsx` | Unified page/section header (`eyebrow`, `title`, `description`, `breadcrumbs`, `actions`, `as="h1|h2|h3"`). |
| **ListItem** | **Created** | `list-item.tsx` | Semantic `<Link>` or `<button>` row item (replacing clickable `<div>` patterns) with `leading`, `trailing`, `meta`, `showChevron`. |
| **Progress & ProgressIndicator** | Improved | `progress.tsx` | Added `variant="default|success|warning|destructive"`, `size="sm|md|lg"`, plus labeled `ProgressIndicator` with `tabular-nums` percentage. |
| **Tabs & Accordion** | Improved / Reused | `tabs.tsx`, `accordion.tsx` | Horizontal overflow-safe `TabsList`, `bg-surface` active tab contrast; existing Radix `Accordion` preserved. |

### D. Feedback Components (`src/components/ui/`)
| Component | Status in Phase 3 | Source File | Highlights |
|---|---|---|---|
| **Alert** | Improved | `alert.tsx` | Added `success`, `warning`, `info` variants mapped to semantic `--status-*` tokens (`role="alert"`). |
| **Toast Notifications** | Reused | `sonner.tsx`, `toaster.tsx` | Preserved both mounts cleanly so existing modules (`use-toast` & `sonner`) continue working untouched. |
| **ConfirmationDialog** | **Created** | `confirmation-dialog.tsx` | Standardized confirm/delete prompt atop `AlertDialog` with `destructive` variant and loading guard. |
| **Modal** | **Created** | `modal.tsx` | Standardized responsive `Dialog` (`sm|md|lg|xl`), sticky header/footer, scrollable body, and Radix `aria-describedby` safety. Also updated `dialog.tsx` scrim & surface. |
| **Loading Skeleton** | Improved | `skeleton.tsx` | Added `aria-hidden="true"`, `motion-reduce:animate-none`, plus `SkeletonCard`, `SkeletonList`, and `SkeletonTable`. |
| **EmptyState / ErrorState / SuccessState** | Improved / **Created** | `EmptyState.tsx` | Backwards-compatible `EmptyState` + semantic `variant="empty|error|success|offline"`, secondary CTA, and dedicated `<ErrorState onRetry />` & `<SuccessState />`. |

### E. Data & Navigation Components (`src/components/ui/`)
| Component | Status in Phase 3 | Source File | Highlights |
|---|---|---|---|
| **Table** | Improved | `table.tsx` | Upgraded header bar (`bg-surface-muted/40`) and uppercase tabular `TableHead` styling. |
| **Pagination & SimplePagination** | Improved | `pagination.tsx` | Fixed active styling (`default` Cobalt fill) + added `<SimplePagination currentPage totalPages onPageChange />` using native `<button>`s with disabled bounds. |
| **DropdownMenu** | Reused | `dropdown-menu.tsx` | Clean `bg-popover` & border alignment verified in `/events` Sort menu. |
| **SearchInput** | **Created** | `search-input.tsx` | `role="searchbox"`, leading icon, inline loading spinner, `Enter` submit, and accessible Clear (`X`) + `Escape` reset. |
| **FilterGroup & FilterPillBar** | **Created** | `filter-controls.tsx` | Accessible `<fieldset>` sidebar filters & horizontal filter pills with `aria-pressed`, optional item counts, and Reset. |
| **NavigationItem** | **Created** | `navigation-item.tsx` | Semantic `<Link>` / `<button>` item with `aria-current="page"`, numeric badge, and optional collapsed tooltip. |

---

## 2. Representative Integrations Completed
1. **Application Shell (`src/components/layout/Header.tsx`):** Integrated `<IconButton>` (theme toggle & mobile menu toggle with `aria-label`s) and `<SearchInput>` (with proper clear/close spacing inside Dialog), and eliminated `1280px` horizontal overflow and signed-in nav overlap.
2. **Main Dashboard (`src/pages/Dashboard.tsx`, `src/components/dashboard/DashboardOverview.tsx`):** Integrated `<NavigationItem>`, `<StatCard>`, `<StatusBadge>`, `<ListItem>`, `<SectionHeader>`, and `<PageHeading>`; fixed pre-existing `ProfileManager.tsx` crash rendering object `quizStreak`.
3. **Events Module (`src/pages/Events.tsx`, `src/hooks/useEvents.ts`):** Integrated `<SearchInput>`, `<FilterGroup>`, `<SectionHeader>`, `<SkeletonCard>`, `<ErrorState>`, `<EmptyState>`, and `<SimplePagination>`; removed unused top gap (`pt-28 -> py-5`) and authenticated the Events socket listener cleanly.
