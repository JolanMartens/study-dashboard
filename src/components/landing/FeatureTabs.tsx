"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";

export interface Feature {
  id: string;
  tab: string;
  title: string;
  points: string[];
  img: string;
  alt: string;
}

/** The "what you can do" tabs on the landing page. Every panel is in the HTML (search engines read them all). */
export function FeatureTabs({ features }: { features: Feature[] }) {
  const [open, setOpen] = useState(features[0].id);
  return (
    <div>
      <div role="tablist" aria-label="Features" className="mb-6 flex flex-wrap justify-center gap-2">
        {features.map((f) => (
          <button
            key={f.id}
            role="tab"
            id={`tab-${f.id}`}
            aria-selected={open === f.id}
            aria-controls={`panel-${f.id}`}
            onClick={() => setOpen(f.id)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              open === f.id
                ? "border-[#2b2420] bg-[#2b2420] text-white"
                : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--hover)]"
            }`}
          >
            {f.tab}
          </button>
        ))}
      </div>
      {features.map((f) => (
        <div
          key={f.id}
          role="tabpanel"
          id={`panel-${f.id}`}
          aria-labelledby={`tab-${f.id}`}
          hidden={open !== f.id}
          className="grid items-center gap-8 md:grid-cols-[1fr_1.6fr]"
        >
          <div>
            <h3 className="mb-3 text-2xl font-bold">{f.title}</h3>
            <ul className="space-y-2 text-[15px] text-muted">
              {f.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span aria-hidden className="mt-[3px] text-[#c8873a]">●</span>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
          <img
            src={f.img}
            alt={f.alt}
            width={1440}
            height={900}
            loading="lazy"
            className="w-full rounded-xl border border-[var(--line)] shadow-[0_12px_40px_-12px_rgba(60,40,20,0.35)]"
          />
        </div>
      ))}
    </div>
  );
}
