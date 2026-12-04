import type { Position } from "./territory-layout.js";
import { useRef, useState, type PointerEvent } from "react";

interface Origin {
  readonly x: number;
  readonly y: number;
}
const INITIAL = { angle: 0, tilt: 12, zoom: 1.15, x: 0, y: 0 };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function useTerritoryNavigation() {
  const [camera, setCamera] = useState(INITIAL);
  const [whole, setWhole] = useState(false);
  const [focus, setFocus] = useState<Position | null>(null);
  const drag = useRef<Origin | null>(null);
  const down = (e: PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("[data-pickable]")))
      return;
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<SVGSVGElement>): void => {
    const origin = drag.current;
    if (!origin) return;
    const ratio = e.currentTarget.viewBox.baseVal.width / e.currentTarget.clientWidth;
    const dx = (e.clientX - origin.x) * ratio;
    const dy = (e.clientY - origin.y) * ratio;
    drag.current = { x: e.clientX, y: e.clientY };
    setCamera((c) => ({ ...c, x: clamp(c.x + dx, -420, 420), y: clamp(c.y + dy, -300, 300) }));
  };
  const stop = (): void => {
    drag.current = null;
  };
  return {
    camera,
    whole,
    focus,
    zoom: (direction: number) =>
      setCamera((c) => ({ ...c, zoom: clamp(c.zoom + direction * 0.18, 0.6, 3.2) })),
    turn: (direction: number) =>
      setCamera((c) => ({ ...c, angle: (c.angle + direction * 12) % 360 })),
    tilt: (direction: number) =>
      setCamera((c) => ({ ...c, tilt: clamp(c.tilt + direction * 8, 0, 68) })),
    fitAll: () => {
      setWhole(true);
      setFocus(null);
      setCamera({ ...INITIAL, zoom: 1 });
    },
    focusOn: (pos: Position | null) => {
      setWhole(false);
      setFocus(pos);
      setCamera(INITIAL);
    },
    reset: () => {
      setWhole(false);
      setFocus(null);
      setCamera(INITIAL);
    },
    controls: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: stop,
      onPointerCancel: stop,
      onLostPointerCapture: stop,
    },
  };
}

export type TerritoryNavigation = ReturnType<typeof useTerritoryNavigation>;
