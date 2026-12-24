import React, { createContext, useContext, useState } from "react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { useRecentModules } from "@/hooks/useRecentModules";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { useRoutePageMotion } from "@/hooks/useRoutePageMotion";

interface AppShellContextValue {
  insideAppShell: boolean;
  openCommandPalette: () => void;
}

const AppShellContext = createContext<AppShellContextValue>({
  insideAppShell: false,
  openCommandPalette: () => {},
});

export function useAppShell() {
  return useContext(AppShellContext);
}

/**
 * Router-level shell provider.
 * Preserves StudentHub's unified Top Navigation Bar (<Header />) across all pages
 * without forcing a permanent left sidebar, while wiring global Cmd/Ctrl+K
 * CommandPalette, smooth wheel inertia, and per-user Recent Modules tracking cleanly.
 */
export function ShellRouterWrapper({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  useRecentModules();
  useSmoothScroll();
  useRoutePageMotion();

  return (
    <AppShellContext.Provider
      value={{
        insideAppShell: false,
        openCommandPalette: () => setPaletteOpen(true),
      }}
    >
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <div id="main-content" tabIndex={-1} className="min-h-screen focus:outline-none">
        {children}
      </div>
    </AppShellContext.Provider>
  );
}
