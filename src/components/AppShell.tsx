"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LayoutDashboard, LogOut, Settings } from "lucide-react";
import { useData } from "@/lib/data";
import { Popover, MenuItem } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, notAllowed, user, signOut, error, clearError } = useData();
  const path = usePathname();

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-muted">Loading…</div>;
  }
  if (notAllowed) {
    return (
      <main className="mx-auto max-w-md p-10 text-center">
        <h1 className="mb-2 text-xl font-semibold">Not invited yet</h1>
        <p className="mb-6 text-muted">
          {user?.email} isn&apos;t on the list for this dashboard. Ask the owner to add you.
        </p>
        <button className="btn" onClick={signOut}>
          Sign out
        </button>
      </main>
    );
  }

  const avatar = user?.user_metadata?.avatar_url as string | undefined;
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? "";

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1600px] items-center gap-1 px-4 sm:px-6">
          <span className="mr-4 font-semibold">📚 Study Dashboard</span>
          <nav className="flex gap-1">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${
                    active ? "bg-hover font-medium" : "text-muted hover:bg-hover hover:text-text"
                  }`}
                >
                  <Icon size={15} />
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto">
            <Popover
              align="right"
              trigger={({ toggle }) => (
                <button onClick={toggle} className="flex items-center rounded-full" title={name}>
                  {avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-hover text-xs font-semibold">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </button>
              )}
            >
              {() => (
                <>
                  <div className="truncate px-2 py-1.5 text-xs text-muted">{user?.email}</div>
                  <MenuItem onClick={signOut}>
                    <LogOut size={14} /> Sign out
                  </MenuItem>
                </>
              )}
            </Popover>
          </div>
        </div>
      </header>
      {error && (
        <div className="mx-auto mt-3 flex max-w-[1600px] items-center justify-between rounded-md bg-[var(--st-todo-bg)] px-4 py-2 text-sm text-[var(--st-todo-fg)]">
          <span>{error}</span>
          <button className="underline" onClick={clearError}>
            Dismiss
          </button>
        </div>
      )}
      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
