import type { ReactNode } from "react";
import { AppProvider } from "@/components/app/app-context";
import { AppShell, ShellSkeleton } from "@/components/app/app-shell";

/**
 * The signed-in screens. The proxy sends signed-out visitors to /login; the
 * profile, language and balance load in the browser from /api/me.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppProvider fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
