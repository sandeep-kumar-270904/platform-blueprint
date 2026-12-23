import { useState } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { Plus, Flame, Users } from "lucide-react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { StatusBadge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { SearchInput } from "@/components/ui/search-input";
import { FilterGroup, FilterPillBar } from "@/components/ui/filter-controls";
import { SimplePagination } from "@/components/ui/pagination";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Modal } from "@/components/ui/modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, SuccessState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/stat-card";
import { ProgressIndicator } from "@/components/ui/progress";
import { NavigationItem } from "@/components/ui/navigation-item";
import { ProfileCard } from "@/components/ui/profile-card";

describe("StudentHub Phase 3 Reusable Component System", () => {
  it("executes Button clicks and blocks clicks when disabled or loading", () => {
    const onActive = vi.fn();
    const onDisabled = vi.fn();
    const onLoading = vi.fn();

    render(
      <>
        <Button onClick={onActive}>Save</Button>
        <Button disabled onClick={onDisabled}>Disabled</Button>
        <Button isLoading loadingText="Saving..." onClick={onLoading}>Submit</Button>
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
    fireEvent.click(screen.getByRole("button", { name: "Saving..." }));

    expect(onActive).toHaveBeenCalledTimes(1);
    expect(onDisabled).not.toHaveBeenCalled();
    expect(onLoading).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Saving..." }).getAttribute("aria-busy")).toBe("true");
  });

  it("provides accessible aria-label on IconButton and status role on Spinner", () => {
    render(
      <TooltipProvider>
        <IconButton label="Add item" showTooltip={false}>
          <Plus />
        </IconButton>
        <Spinner label="Fetching records" />
        <StatusBadge status="success" label="Verified" />
      </TooltipProvider>,
    );

    expect(screen.getByRole("button", { name: "Add item" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Fetching records");
    expect(screen.getByText("Verified")).toBeTruthy();
  });

  it("wires FormField label, aria-invalid, alert error message, Checkbox, Switch, Textarea, DatePicker, and Select", () => {
    const Wrapper = () => {
      const [checked, setChecked] = useState(false);
      const [enabled, setEnabled] = useState(false);
      const [role, setRole] = useState("student");
      const [date, setDate] = useState<Date | undefined>(new Date(2026, 11, 24));
      return (
        <>
          <FormField label="Email" required error="Valid email is required">
            <Input type="email" value="bad" onChange={() => {}} />
          </FormField>
          <FormField label="Bio">
            <Textarea value="CS Student" onChange={() => {}} />
          </FormField>
          <Checkbox aria-label="Accept rules" checked={checked} onCheckedChange={(v) => setChecked(Boolean(v))} />
          <Switch aria-label="Email alerts" checked={enabled} onCheckedChange={setEnabled} />
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger aria-label="Role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="student">Student</SelectItem>
              <SelectItem value="mentor">Mentor</SelectItem>
            </SelectContent>
          </Select>
          <DatePicker aria-label="Event date" value={date} onChange={setDate} />
        </>
      );
    };

    render(<Wrapper />);
    const input = screen.getByRole("textbox", { name: /Email/i });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("Valid email is required");

    const checkbox = screen.getByRole("checkbox", { name: "Accept rules" });
    fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe("true");

    const sw = screen.getByRole("switch", { name: "Email alerts" });
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Clear selected date" }));
    expect(screen.getByText("Pick a date")).toBeTruthy();
  });

  it("supports SearchInput entry, Enter submit, Escape clear, and clear button", () => {
    const onSubmit = vi.fn();
    const Wrapper = () => {
      const [val, setVal] = useState("");
      return <SearchInput value={val} onChange={setVal} onSubmitSearch={onSubmit} placeholder="Search events" />;
    };

    render(<Wrapper />);
    const searchbox = screen.getByRole("searchbox", { name: "Search events" }) as HTMLInputElement;
    fireEvent.change(searchbox, { target: { value: "Hackathon" } });
    fireEvent.keyDown(searchbox, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(searchbox.value).toBe("");

    fireEvent.change(searchbox, { target: { value: "AI" } });
    fireEvent.keyDown(searchbox, { key: "Escape" });
    expect(searchbox.value).toBe("");
  });

  it("toggles FilterGroup and FilterPillBar selections with aria-pressed", () => {
    const Wrapper = () => {
      const [cat, setCat] = useState("all");
      return (
        <>
          <FilterGroup
            title="Category"
            value={cat}
            onChange={setCat}
            options={[
              { id: "all", label: "All" },
              { id: "hackathon", label: "Hackathons", count: 4 },
            ]}
          />
          <FilterPillBar
            value={cat}
            onChange={setCat}
            showReset={cat !== "all"}
            onReset={() => setCat("all")}
            options={[
              { id: "all", label: "All" },
              { id: "hackathon", label: "Hackathons" },
            ]}
          />
        </>
      );
    };

    render(<Wrapper />);
    const hackButtons = screen.getAllByRole("button", { name: /Hackathons/i });
    fireEvent.click(hackButtons[0]);
    expect(hackButtons[0].getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(hackButtons[0].getAttribute("aria-pressed")).toBe("false");
  });

  it("changes page via SimplePagination and disables out-of-range navigation", () => {
    const Wrapper = () => {
      const [page, setPage] = useState(1);
      return <SimplePagination currentPage={page} totalPages={4} onPageChange={setPage} />;
    };

    render(<Wrapper />);
    const prev = screen.getByRole("button", { name: "Go to previous page" }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    expect(screen.getByRole("button", { name: "Page 2" }).getAttribute("aria-current")).toBe("page");
    expect(prev.disabled).toBe(false);
  });

  it("opens, confirms, and escapes ConfirmationDialog and Modal", async () => {
    const onConfirm = vi.fn();
    const Wrapper = () => {
      const [confirmOpen, setConfirmOpen] = useState(true);
      const [modalOpen, setModalOpen] = useState(false);
      return (
        <>
          <ConfirmationDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete item?"
            description="This action cannot be undone."
            variant="destructive"
            confirmLabel="Delete"
            onConfirm={() => {
              onConfirm();
              setConfirmOpen(false);
            }}
          />
          <Button onClick={() => setModalOpen(true)}>Open Modal</Button>
          <Modal open={modalOpen} onOpenChange={setModalOpen} title="Details Modal">
            <p>Modal body content</p>
          </Modal>
        </>
      );
    };

    render(<Wrapper />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Open Modal" }));
    expect(screen.getByText("Modal body content")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByText("Modal body content")).toBeNull();
    });
  });

  it("renders Tabs, Feedback states (Empty/Error/Success), StatCard, ProgressIndicator, ProfileCard, and NavigationItem", () => {
    const onRetry = vi.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TooltipProvider>
          <Tabs defaultValue="first">
            <TabsList>
              <TabsTrigger value="first">First</TabsTrigger>
              <TabsTrigger value="second">Second</TabsTrigger>
            </TabsList>
            <TabsContent value="first">Panel One</TabsContent>
            <TabsContent value="second">Panel Two</TabsContent>
          </Tabs>

          <ErrorState title="Network error" description="Backend down" onRetry={onRetry} />
          <SuccessState title="Saved" description="Profile updated" />
          <EmptyState title="Empty list" description="Nothing here" />
          <StatCard label="Streak" value={12} icon={Flame} />
          <ProgressIndicator label="Syllabus" value={75} />
          <ProfileCard name="Aarav Sharma" subtitle="CSE 3rd Year" tags={["React", "Node"]} />
          <NavigationItem label="Teams" icon={Users} to="/team-hunt" active badge={3} />
        </TooltipProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Panel One")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Network error");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toContain("Saved");
    expect(screen.getByText("75%")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Teams/i }).getAttribute("aria-current")).toBe("page");
  });
});
