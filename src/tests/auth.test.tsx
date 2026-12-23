import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import Auth from "@/pages/Auth";

const mockSignIn = vi.fn();
const mockSignUp = vi.fn();

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: null,
    token: null,
    loading: false,
    signIn: mockSignIn,
    signUp: mockSignUp,
    signOut: vi.fn(),
    fetchUser: vi.fn(),
  }),
}));

vi.mock("@/hooks/useThemeToggle", () => ({
  useThemeToggle: () => ({
    isDarkMode: false,
    toggleTheme: vi.fn(),
    applyTheme: vi.fn(),
  }),
}));

describe("Auth Page Interactive UI", () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockSignUp.mockReset();
  });

  it("hides forms initially behind rounded Sign In / Sign Up buttons and reveals Sign In on click", async () => {
    render(
      <MemoryRouter initialEntries={["/auth"]}>
        <TooltipProvider>
          <Auth />
        </TooltipProvider>
      </MemoryRouter>
    );

    const heroImg = screen.getByAltText(/welcome to studenthub/i) as HTMLImageElement;
    expect(heroImg.getAttribute("src")).toBe("/auth-campus-hero.jpg");
    expect(screen.queryByRole("heading", { name: /sign in with email/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByRole("heading", { name: /sign in with email/i })).toBeTruthy();

    const emailInput = screen.getByLabelText(/email address/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(emailInput.type).toBe("email");
    expect(passwordInput.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: /show password/i }));
    expect(passwordInput.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: /hide password/i }));
    expect(passwordInput.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: /close authentication form/i }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: /sign in with email/i })).toBeNull();
    });
  });

  it("switches smoothly between Sign up (with password strength) and Forgot password views", async () => {
    render(
      <MemoryRouter initialEntries={["/auth"]}>
        <TooltipProvider>
          <Auth />
        </TooltipProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /^sign up$/i }));
    expect(await screen.findByRole("heading", { name: /create your account/i })).toBeTruthy();
    expect(screen.getByLabelText(/full name/i)).toBeTruthy();

    const passwordInput = screen.getByLabelText(/^password$/i);
    fireEvent.change(passwordInput, { target: { value: "Student@2026!" } });
    expect(screen.getByText(/strong password/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /^sign in$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /forgot password/i }));
    expect(await screen.findByRole("heading", { name: /reset your password/i })).toBeTruthy();
  });

  it("shows accessible alert when invalid email or failed sign in occurs", async () => {
    mockSignIn.mockRejectedValueOnce(new Error("Invalid email or password"));

    render(
      <MemoryRouter initialEntries={["/auth?mode=signin"]}>
        <TooltipProvider>
          <Auth />
        </TooltipProvider>
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password$/i);
    fireEvent.change(emailInput, { target: { value: "student@example.edu" } });
    fireEvent.change(passwordInput, { target: { value: "WrongPass123" } });
    fireEvent.click(screen.getByRole("button", { name: /get started/i }));

    await waitFor(() => {
      const alertEl = screen.getByRole("alert");
      expect(alertEl.textContent).toContain("Invalid email or password");
    });
  });
});
