"use client";

import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";

/**
 * Drag sensors that work on phones too. With a mouse a drag starts after moving a few pixels.
 * With a finger you press and hold for a moment first, so swiping over a block still scrolls the page.
 */
export function useDragSensors(distance = 4, coordinateGetter?: KeyboardCoordinateGetter) {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, coordinateGetter ? { coordinateGetter } : {}),
  );
}
