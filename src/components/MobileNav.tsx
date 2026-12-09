"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, Search, X, type LucideIcon } from "lucide-react";
import { OPEN_PALETTE_EVENT } from "./CommandPalette";

export type NavItem = { href: string; label: string; icon: LucideIcon };

const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path.startsWith(href));

/**
 * Phones only (hidden from md up): a tab bar along the bottom of the screen with the first four
 * pages, and a "More" sheet with the rest. The top bar keeps the logo, search and your avatar.
 */
export function MobileNav({ items, emoji }: { items: NavItem[]; emoji?: Record<string, string> }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const main = items.slice(0, 4);
  const rest = items.slice(4);
  const moreActive = rest.some((i) => isActive(i.href, path));

  // Close the sheet when you go to another page
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setMore(false);
  }

  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [more]);

  const tab = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] leading-tight";

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur print:hidden md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex h-14 items-stretch px-1">
          {main.map(({ href, label, icon: Icon }) => {
            const active = isActive(href, path);
            return (
              <Link
                key={href}
                href={href}
                data-tour={`nav-${href}`}
                aria-current={active ? "page" : undefined}
                className={`${tab} ${active ? "font-medium text-accent" : "text-muted"}`}
              >
                <span className={`rounded-full px-3 py-0.5 ${active ? "bg-hover" : ""}`}>
                  {emoji?.[href] ? <span className="text-[19px] leading-5">{emoji[href]}</span> : <Icon size={20} />}
                </span>
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            data-tour="nav-more"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            className={`${tab} ${moreActive || more ? "font-medium text-accent" : "text-muted"}`}
          >
            <span className={`rounded-full px-3 py-0.5 ${moreActive ? "bg-hover" : ""}`}>
              <MoreHorizontal size={20} />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>
      {more &&
        createPortal(
          <div className="fixed inset-0 z-[35] bg-black/30 md:hidden" onClick={() => setMore(false)}>
            <div
              className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-line bg-surface p-3 shadow-xl"
              style={{ paddingBottom: "calc(4.5rem + env(safe-area-inset-bottom))" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-sm font-semibold">More</span>
                <button className="icon-btn" onClick={() => setMore(false)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {rest.map(({ href, label, icon: Icon }) => {
                  const active = isActive(href, path);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-xs ${
                        active ? "border-accent font-medium text-accent" : "border-line text-text"
                      }`}
                    >
                      {emoji?.[href] ? (
                        <span className="text-[21px] leading-[22px]">{emoji[href]}</span>
                      ) : (
                        <Icon size={22} />
                      )}
                      <span className="max-w-full truncate">{label}</span>
                    </Link>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn mt-3 w-full justify-center"
                onClick={() => {
                  setMore(false);
                  window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
                }}
              >
                <Search size={15} /> Search or run a command
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
