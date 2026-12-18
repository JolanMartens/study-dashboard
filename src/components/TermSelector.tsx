"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useData } from "@/lib/data";
import { MenuItem, MenuLabel, Popover } from "./ui";
import { t } from "@/lib/i18n";

/** Picks which semester (or resit period) the dashboard shows. */
export function TermSelector() {
  const { years, terms, activeTerm, setActiveTerm } = useData();
  const year = years.find((y) => y.id === activeTerm?.year_id);

  return (
    <Popover
      width={240}
      trigger={({ toggle }) => (
        <button className="btn" onClick={toggle}>
          {activeTerm ? (
            <>
              <span className="font-semibold">{activeTerm.name}</span>
              {year && <span className="text-muted">· {year.name}</span>}
            </>
          ) : (
            <span className="text-muted">{t("No semester")}</span>
          )}
          <ChevronDown size={14} className="text-muted" />
        </button>
      )}
    >
      {(close) => (
        <div className="max-h-96 overflow-y-auto">
          {[...years].reverse().map((y) => (
            <div key={y.id}>
              <MenuLabel>{y.name}</MenuLabel>
              {terms
                .filter((t) => t.year_id === y.id)
                .map((t) => (
                  <MenuItem
                    key={t.id}
                    active={t.id === activeTerm?.id}
                    onClick={() => {
                      setActiveTerm(t.id);
                      close();
                    }}
                  >
                    {t.name}
                    {t.id === activeTerm?.id && <Check size={14} className="ml-auto" />}
                  </MenuItem>
                ))}
            </div>
          ))}
          <Link
            href="/courses"
            className="mt-1 block border-t border-line px-2 py-1.5 text-xs text-muted hover:text-text"
          >
            {t("Manage years & semesters →")}
          </Link>
        </div>
      )}
    </Popover>
  );
}
