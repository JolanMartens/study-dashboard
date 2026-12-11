"use client";

import { useEffect, useState } from "react";

/**
 * A help text you only need to read once: shown until you click "Got it", then remembered in this browser
 * (not in your account, so it costs no database write).
 */
export function useHint(id: string): [boolean, () => void] {
  const key = `hint-seen:${id}`;
  // Hidden until the browser says otherwise, so the server render never flashes it.
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShow(localStorage.getItem(key) !== "1");
    } catch {
      setShow(true);
    }
  }, [key]);
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* private mode: it just shows again next time */
    }
  };
  return [show, dismiss];
}
