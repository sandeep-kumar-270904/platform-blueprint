# StudentHub — Component API Reference (Phase 3)

Quick reference of public props, variants, and defaults for the Phase 3 component system under `src/components/ui/`.

---

## Basic Components

### `Button` (`src/components/ui/button.tsx`)
- `variant`: `"default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "hero" | "success"` (default `"default"`)
- `size`: `"default"` (`h-9`) | `"sm"` (`h-8`) | `"lg"` (`h-11`) | `"xl"` (`h-12`) | `"icon"` (`h-9 w-9`)
- `isLoading?: boolean` — sets `disabled`, `aria-busy="true"`, renders inline spinner
- `loadingText?: string` — optional label displayed while `isLoading` is true
- `asChild?: boolean`

### `IconButton` (`src/components/ui/icon-button.tsx`)
- Extends `ButtonProps`
- `label: string` *(required)* — sets `aria-label={ariaLabel || label}` and tooltip text
- `showTooltip?: boolean` (default `true`)
- `tooltipSide?: "top" | "right" | "bottom" | "left"` (default `"bottom"`)

### `Typography` & Helpers (`src/components/ui/typography.tsx`)
- `variant`: `"display" | "h1" | "h2" | "h3" | "body" | "supporting" | "label" | "caption" | "meta" | "numeric" | "code"`
- `as?: React.ElementType`
- Convenience exports: `DisplayHeading`, `PageHeading`, `SectionHeading`, `CardHeading`, `Text`, `Caption`, `NumericText`, `CodeText`

### `Avatar` (`src/components/ui/avatar.tsx`)
- `size`: `"xs"` (`24px`) | `"sm"` (`32px`, default) | `"md"` (`36px`) | `"lg"` (`48px`) | `"xl"` (`64px`)

### `Badge` & `StatusBadge` (`src/components/ui/badge.tsx`)
- `Badge variant`: `"default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "accent" | "hackathon" | "competition" | "workshop" | "seminar"`
- `StatusBadge`: `status: "success" | "warning" | "error" | "info" | "neutral"`, `label: string`, `icon?: LucideIcon`, `hideIcon?: boolean`

### `Divider` & `Separator` (`src/components/ui/separator.tsx`)
- `Separator`: `orientation?: "horizontal" | "vertical"`, `decorative?: boolean`
- `Divider`: `label?: string`, `orientation?: "horizontal" | "vertical"`

### `SimpleBreadcrumbs` (`src/components/ui/breadcrumb.tsx`)
- `items: { label: string; href?: string }[]`, `className?: string`

### `Spinner` (`src/components/ui/spinner.tsx`)
- `size?: "xs" | "sm" | "md" | "lg"` (default `"md"`), `label?: string` (default `"Loading..."`)

---

## Form Components

### `Input` (`src/components/ui/input.tsx`) & `Textarea` (`src/components/ui/textarea.tsx`)
- All native attributes + `error?: boolean` (sets `aria-invalid` and destructive border/focus ring)

### `DatePicker` (`src/components/ui/date-picker.tsx`)
- `value?: Date`
- `onChange: (date: Date | undefined) => void`
- `placeholder?: string` (default `"Pick a date"`), `disabled?: boolean`, `error?: boolean`, `clearable?: boolean` (default `true`), `minDate?: Date`, `maxDate?: Date`, `id?: string`, `"aria-label"?: string`

### `FormField` & `FormValidationMessage` (`src/components/ui/form-field.tsx`)
- `FormField`: `label: string`, `id?: string`, `required?: boolean`, `hint?: string`, `error?: string | null`, `successMessage?: string | null`, `children: React.ReactElement`
- `FormValidationMessage`: `id?: string`, `message?: string | null`, `variant?: "error" | "hint" | "success"`

---

## Content Components

### `Card` (`src/components/ui/card.tsx`)
- `variant?: "default" | "subtle" | "interactive"`

### `StatCard` (`src/components/ui/stat-card.tsx`)
- `label: string`, `value: React.ReactNode`, `icon?: LucideIcon`, `helper?: string`, `delta?: string`, `deltaTone?: "positive" | "negative" | "neutral"`, `loading?: boolean`, `href?: string`, `onClick?: () => void`

### `ProfileCard` (`src/components/ui/profile-card.tsx`)
- `name: string`, `subtitle?: string`, `bio?: string`, `avatarUrl?: string | null`, `badges?: { label: string; status?: StatusType }[]`, `tags?: string[]`, `meta?: React.ReactNode`, `actions?: React.ReactNode`, `href?: string`

### `SectionHeader` (`src/components/ui/section-header.tsx`)
- `title: string`, `description?: string`, `eyebrow?: string`, `breadcrumbs?: SimpleBreadcrumbItem[]`, `actions?: React.ReactNode`, `as?: "h1" | "h2" | "h3"` (default `"h2"`)

### `ListItem` (`src/components/ui/list-item.tsx`)
- `title: string`, `description?: string`, `icon?: LucideIcon`, `leading?: React.ReactNode`, `trailing?: React.ReactNode`, `meta?: string`, `to?: string`, `onClick?: () => void`, `active?: boolean`, `disabled?: boolean`, `showChevron?: boolean`

### `Progress` & `ProgressIndicator` (`src/components/ui/progress.tsx`)
- `Progress`: `value?: number`, `size?: "sm" | "md" | "lg"`, `variant?: "default" | "success" | "warning" | "destructive"`
- `ProgressIndicator`: adds `label?: string`, `showValue?: boolean` (default `true`), `helperText?: string`

---

## Feedback Components

### `Alert` (`src/components/ui/alert.tsx`)
- `variant?: "default" | "destructive" | "success" | "warning" | "info"`

### `ConfirmationDialog` (`src/components/ui/confirmation-dialog.tsx`)
- `open: boolean`, `onOpenChange: (open: boolean) => void`, `title: string`, `description: string`, `confirmLabel?: string`, `cancelLabel?: string`, `variant?: "default" | "destructive"`, `isLoading?: boolean`, `onConfirm: () => void | Promise<void>`

### `Modal` (`src/components/ui/modal.tsx`)
- `open: boolean`, `onOpenChange: (open: boolean) => void`, `title: string`, `description?: string`, `size?: "sm" | "md" | "lg" | "xl"`, `footer?: React.ReactNode`, `children: React.ReactNode`

### `Skeleton` Presets (`src/components/ui/skeleton.tsx`)
- `Skeleton`, `SkeletonCard`, `SkeletonList` (`rows?: number`), `SkeletonTable` (`rows?: number`, `columns?: number`)

### `EmptyState`, `ErrorState` & `SuccessState` (`src/components/ui/EmptyState.tsx`)
- `EmptyState`: `title: string`, `description: string`, `icon?: LucideIcon`, `variant?: "empty" | "error" | "success" | "offline"`, `actionLabel?: string`, `onAction?: () => void`, `actionIcon?: LucideIcon`, `secondaryActionLabel?: string`, `onSecondaryAction?: () => void`
- `ErrorState`: `title?`, `description?`, `actionLabel?` (default `"Retry"`), `onRetry?: () => void`
- `SuccessState`: `title`, `description`, `actionLabel?`, `onAction?`

---

## Data & Navigation Components

### `SimplePagination` (`src/components/ui/pagination.tsx`)
- `currentPage: number`, `totalPages: number`, `onPageChange: (page: number) => void`

### `SearchInput` (`src/components/ui/search-input.tsx`)
- `value: string`, `onChange: (value: string) => void`, `onClear?: () => void`, `onSubmitSearch?: () => void`, `isLoading?: boolean`, `size?: "sm" | "md" | "lg"`

### `FilterGroup` & `FilterPillBar` (`src/components/ui/filter-controls.tsx`)
- `FilterGroup`: `title: string`, `options: { id: string; label: string; count?: number }[]`, `value: string`, `onChange: (id: string) => void`
- `FilterPillBar`: `options`, `value`, `onChange`, `onReset?`, `showReset?: boolean`

### `NavigationItem` (`src/components/ui/navigation-item.tsx`)
- `label: string`, `icon?: LucideIcon`, `to?: string`, `onClick?: () => void`, `active?: boolean`, `collapsed?: boolean`, `badge?: string | number`, `disabled?: boolean`
