"use client";

/** The widgets under the timeline in focus mode: their own set, added and arranged like on the dashboard. */
import { useEffect, useRef } from "react";
import { useData } from "@/lib/data";
import { WidgetBoard, WidgetZone } from "../widgets/Sidebar";

export default function FocusPanel() {
  const { profile, widgets, loading, addWidget, setProfile } = useData();
  // It starts with the focus sounds, once. After that it's yours: empty stays empty.
  const seeded = useRef(false);
  useEffect(() => {
    if (loading || !profile || profile.focus_widgets || seeded.current) return;
    seeded.current = true;
    if (!widgets.some((w) => w.zone === "focus")) addWidget("ambient", {}, { zone: "focus" });
    setProfile({ focus_widgets: true });
  }, [loading, profile, widgets, addWidget, setProfile]);
  return (
    <WidgetBoard>
      <WidgetZone zone="focus" />
    </WidgetBoard>
  );
}
