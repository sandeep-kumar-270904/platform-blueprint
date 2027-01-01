import React from "react";
import { Header } from "@/components/layout/Header";
import { Link, useLocation } from "react-router-dom";
import { User, Bell, Shield, Sparkles, Code2, Lock, SlidersHorizontal, LifeBuoy, UserCog } from "lucide-react";
import { SimpleBreadcrumbs } from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";

const sidebarNavItems = [
  {
    title: "Profile",
    href: "/settings",
    icon: User,
  },
  {
    title: "Privacy & Data",
    href: "/settings/privacy",
    icon: Lock,
  },
  {
    title: "Preferences & Dashboard",
    href: "/settings/preferences",
    icon: SlidersHorizontal,
  },
  {
    title: "Notifications",
    href: "/settings/notifications",
    icon: Bell,
  },
  {
    title: "Security",
    href: "/settings/security",
    icon: Shield,
  },
  {
    title: "Account & Lifecycle",
    href: "/settings/account",
    icon: UserCog,
  },
  {
    title: "AI & Key Vault",
    href: "/ai?tab=settings",
    icon: Sparkles,
  },
  {
    title: "Developer Tools",
    href: "/resume/developer",
    icon: Code2,
  },
  {
    title: "Help & Support",
    href: "/support",
    icon: LifeBuoy,
  },
];

interface SettingsLayoutProps {
  children: React.ReactNode;
}

export function SettingsLayout({ children }: SettingsLayoutProps) {
  const location = useLocation();
  const currentTarget = `${location.pathname}${location.search}`;
  const activeNavItem = sidebarNavItems.find(
    (item) => currentTarget === item.href || location.pathname === item.href
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 pt-24">
        <div className="mb-8 space-y-2">
          <SimpleBreadcrumbs
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Settings", href: "/settings" },
              ...(activeNavItem && activeNavItem.href !== "/settings"
                ? [{ label: activeNavItem.title }]
                : []),
            ]}
          />
          <h2 className="text-3xl font-bold tracking-tight">Settings</h2>
          <p className="text-muted-foreground mt-2">
            Manage your profile, privacy, notifications, AI preferences, and developer settings.
          </p>
        </div>
        <div className="flex flex-col space-y-8 lg:flex-row lg:space-x-12 lg:space-y-0">
          <aside className="-mx-4 lg:w-1/5 overflow-x-auto pb-2 lg:pb-0 scrollbar-hide">
            <nav className="flex space-x-2 lg:flex-col lg:space-x-0 lg:space-y-1 px-4 lg:px-0">
              {sidebarNavItems.map((item) => {
                const isActive = currentTarget === item.href || location.pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-all",
                      isActive
                        ? "bg-primary/10 text-primary hover:bg-primary/15"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <item.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
                    {item.title}
                  </Link>
                );
              })}
            </nav>
          </aside>
          <div className="flex-1 lg:max-w-2xl">{children}</div>
        </div>
      </div>
    </div>
  );
}
