"use client";

/** The timeline in focus mode, with widgets above and under it: their own set, added and arranged like on the dashboard. */
import { useEffect, useRef } from "react";
import { useData } from "@/lib/data";
import { isFocusZone } from "@/lib/types";
import { TimelineCard } from "./Timeline";
import { WidgetBoard, WidgetZone } from "../widgets/Sidebar";

export default function FocusPanel() {
  const { profile, widgets, loading, addWidget, setProfile } = useData();
  // It starts with who's studying now (above the timeline) and the focus sounds, once. After that it's yours: what
  // you remove stays removed.
  const seeded = useRef(false);
  useEffect(() => {
    if (loading || !profile || (profile.focus_widgets && profile.focus_studying) || seeded.current) return;
    seeded.current = true;
    if (!profile.focus_widgets && !widgets.some((w) => w.zone === "focus")) addWidget("ambient", {}, { zone: "focus" });
    if (!profile.focus_studying && !widgets.some((w) => w.type === "studying" && isFocusZone(w.zone)))
      addWidget("studying", {}, { zone: "focustop" });
    setProfile({ focus_widgets: true, focus_studying: true });
  }, [loading, profile, widgets, addWidget, setProfile]);
  return (
    <WidgetBoard>
      <WidgetZone zone="focustop" />
      <TimelineCard />
      <WidgetZone zone="focus" />
    </WidgetBoard>
  );
}
