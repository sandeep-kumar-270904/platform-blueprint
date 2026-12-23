# StudentHub — Responsive Design Plan

**Scope:** Purpose-built layouts across all target form factors rather than naively shrinking desktop columns.  
**Verified Breakpoint Failures Fixed:**
* `1280×800` Desktop: Inner-page `Header.tsx` overflow pushing `"Sign In"` offscreen (`x = 1349.5px`); `/creators` clipping `"For You"` tab (`"For Yo"`).
* `390×844` Mobile: Hero mockup pushing headline/CTA down; header icon buttons (`34×34px`, `38.25×38.25px`) and `/events` filter/view controls (`35.6–38.25px`) failing `44×44px` target rules; mobile menu `max-h-[80vh]` slicing `"Roadmaps"` at `y = 755px`; back-to-top button overlapping footer `"Terms of Service"`.
* `src/index.css` line 415 `.container { max-width: 100% !important; }` breaking centered editorial widths on wide monitors.

---

## 1. Six Target Viewport Profiles

| Tier | Width Range | Layout Pattern | Navigation & Chrome |
|---|---|---|---|
| **Small Mobile** | `320px–374px` (e.g., iPhone SE) | Single column (`px-3`), stacked cards, concise labels | Bottom utility bar (`4` icons + `More`) + compact sticky `56px` header (`44×44px` touch targets) |
| **Standard Mobile** | `375px–639px` (e.g., `390×844`) | Single column (`px-4`), horizontal scroll pills (`scroll-snap`), bottom filter sheets | Bottom `56px` nav bar + full-height `Sheet` menu (no `80vh` cutoff) |
| **Tablet** | `640px–1023px` (portrait & landscape iPad) | `2`-column card grids, split detail/filter sheets (`Sheet` overlay sidebar) | Collapsible drawer sidebar + full top utility search pill |
| **Laptop** | `1024px–1279px` | Compact persistent sidebar (`64px` collapsed icon rail default or `224px` toggleable) + `2`-column dashboard | Top `56px` bar with breadcrumbs + `Cmd/Ctrl+K` trigger (`max-w-xs`, overflow-safe) |
| **Standard Desktop** | `1280px–1535px` (e.g., `1280×800`) | Expanded `248px` sidebar + `12`-column main canvas (`max-w-7xl`), `3`-column directory cards | Full `PublicShell` (`<= 820px` used of `1280px` -> `0px` horizontal overflow) |
| **Large Monitor** | `>= 1536px` (`2xl`, Ultrawide) | Capped reading containers (`max-w-3xl` forms/articles, `max-w-7xl` grids) centered cleanly | Remove `.container { max-width: 100% !important; }` so content never stretches uncomfortably past `1440px` |

---

## 2. Element-by-Element Responsive Strategy

### 2.1 Navigation (`PublicShell` & `AppShell`)
* **Never Overflow `1280px`:** Apply `min-w-0` on flex children in `Header.tsx` and cap nav items at `4` public categories + utility group.
* **Mobile Menu Drawer:** Replace `max-h-[80vh]` scrollable box with Shadcn full-height `Sheet` (`h-dvh overflow-y-auto pb-safe`), grouping links cleanly inside accordions so `"Roadmaps"` and footer actions are 100% reachable.
* **Floating Utility Buttons:** Move any `"Back to Top"` button above the footer or integrate it at bottom-right with `bottom-20 md:bottom-6` + clear safe margin so it never overlaps footer links like `"Terms of Service"`.

### 2.2 Landing Hero (`/`)
* **Mobile (`< 768px`):** Headline, value proposition, and primary/secondary CTAs appear **first above the fold** (`order-1`), placing any compact feature preview below (`order-2`) instead of burying CTAs underneath decorative art.

### 2.3 Dashboards & Analytics
* **Mobile (`< 768px`):** Vertical stack strictly ordered by immediate utility: (1) Greeting + Next Action -> (2) Today's Deadlines -> (3) Continue Activity -> (4) Collapsible Prep Checklist. KPI row uses horizontal swipe or `2+1` compact stat pills.
* **Desktop (`>= 1024px`):** `8+4` asymmetrical Command Center (`DashboardProposal`) without forcing 26 equal cards.

### 2.4 Forms & Multi-Step Flows (`Auth`, `HostelFormModal`, `RoomRentalFormModal`, `ResumeEditor`, `RoommateQuiz`)
* **Mobile (`< 640px`):** Inputs enforce `min-h-11` (`44px`), font size `16px` (`text-base`) on mobile inputs to prevent iOS Safari zoom-on-focus, sticky bottom Submit/Next footer inside drawers/sheets.
* **Desktop / Ultrawide:** Forms sit inside `max-w-2xl` centered cards or `2`-column logical field rows (e.g., First/Last Name, Start/End Date), never 1400px-wide inputs.

### 2.5 Data Tables & Directories (`Admin`, `ApplicationTracker`, `Events`, `Colleges`, `Hostels`)
* **Tables on Mobile:** Either render purpose-built stacked summary rows (primary title + key status + action kebab) below `md:` or wrap wide admin tables in `overflow-x-auto` with a sticky first identifier column and visual scroll shadow.
* **Tabs (`Creators`, `Placement`, `Profile`):** Wrap horizontally scrollable tabs in `px-4 overflow-x-auto` without negative center transforms that clip the first tab (`"For You"` clipped to `"For Yo"` at `1280px`).
* **Filter Bars (`/events`, `/notes`, `/hostels`):** Desktop shows inline horizontal filter strip (`Category`, `Mode`, `Timeframe`, `Sort`); mobile shows a crisp `44px`-tall `[Filters (active count)]` + `[View Toggle]` trigger bar opening a full-width bottom `Drawer` with sticky `Clear` + `Show Results` footer.

### 2.6 Rich Editors & Split Workspaces (`ResumeEditorPage`, `DSAPractice`, `OASimulator`, `VirtualClassroom`)
* **Desktop (`>= 1024px`):** True dual-pane split (`50%` editor / problem statement, `50%` live PDF preview / code draft / classroom stage) using `resizable.tsx`.
* **Mobile / Tablet (`< 1024px`):** Segmented top toggle (`[Edit | Preview]` for Resume, `[Problem | Code]` for DSA, `[Stage | Chat]` for Virtual Classroom) so neither pane shrinks into an unusable 180px sliver.

### 2.7 Dialogs, Drawers & Charts
* **Modals -> Drawers on Mobile:** Complex creation dialogs (`HostelFormModal`, `RoomRentalFormModal`, `NoteUploadDialog`, `EventCreate`) use `max-h-[90dvh]` scrollable body + sticky header/footer (`Close` `44×44px` top-right).
* **Charts (`chart.tsx`):** Wrapped in `ResponsiveContainer` with minimum height `220px`, simplified X-axis tick density on `< 640px` (`interval="preserveStartEnd"`), and horizontal tooltip placement guard so tooltips never clip offscreen edges.
