import { DataProvider } from "@/lib/data";
import { AppShell } from "@/components/AppShell";
import { isConfigured } from "@/lib/supabase/env";
import { SetupNotice } from "@/components/SetupNotice";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured) return <SetupNotice />;
  return (
    <DataProvider>
      <AppShell>{children}</AppShell>
    </DataProvider>
  );
}
