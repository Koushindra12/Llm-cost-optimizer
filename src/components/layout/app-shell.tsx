"use client";

import * as React from "react";
import { Sidebar } from "./sidebar";
import { TopNav } from "./top-nav";
import { MobileNav } from "./mobile-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleClose = React.useCallback(() => {
    setMobileOpen(false);
  }, []);

  return (
    <div className="flex min-h-screen w-full bg-[#FFFFFF] text-[#111827]">
      <Sidebar />
      <MobileNav open={mobileOpen} onClose={handleClose} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav onOpenMobile={() => setMobileOpen(true)} />
        <main className="flex-1 bg-[#F8FAFC]/50">
          <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
