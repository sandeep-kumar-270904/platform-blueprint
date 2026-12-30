import React, { createContext, useContext, useState } from "react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { AIAssistantDrawer } from "@/components/ai/AIAssistantDrawer";
import { useRecentModules } from "@/hooks/useRecentModules";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { useRoutePageMotion } from "@/hooks/useRoutePageMotion";

interface AssistantDrawerOptions {
  contextModule?: string;
  contextLabel?: string;
  initialPrompt?: string;
}

interface AppShellContextValue {
  insideAppShell: boolean;
  openCommandPalette: () => void;
  openAssistant: (opts?: AssistantDrawerOptions) => void;
}

const AppShellContext = createContext<AppShellContextValue>({
  insideAppShell: false,
  openCommandPalette: () => {},
  openAssistant: () => {},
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
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantOpts, setAssistantOpts] = useState<AssistantDrawerOptions>({
    contextModule: "general",
    contextLabel: "",
    initialPrompt: "",
  });

  useRecentModules();
  useSmoothScroll();
  useRoutePageMotion();

  const openAssistant = (opts: AssistantDrawerOptions = {}) => {
    setAssistantOpts({
      contextModule: opts.contextModule || "general",
      contextLabel: opts.contextLabel || "",
      initialPrompt: opts.initialPrompt || "",
    });
    setAssistantOpen(true);
  };

  return (
    <AppShellContext.Provider
      value={{
        insideAppShell: false,
        openCommandPalette: () => setPaletteOpen(true),
        openAssistant,
      }}
    >
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <AIAssistantDrawer
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        contextModule={assistantOpts.contextModule}
        contextLabel={assistantOpts.contextLabel}
        initialPrompt={assistantOpts.initialPrompt}
      />
      <div id="main-content" tabIndex={-1} className="min-h-screen focus:outline-none">
        {children}
      </div>
    </AppShellContext.Provider>
  );
}
