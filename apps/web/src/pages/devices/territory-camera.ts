import { TERRITORY_H, TERRITORY_W } from "./territory-layout.js";

export function viewTransform(
  angle: number,
  tilt: number,
  zoom: number,
  offset: { x: number; y: number },
) {
  const rad = (angle * Math.PI) / 180;
  const pitch = (tilt * Math.PI) / 180;
  const centerX = TERRITORY_W / 2;
  const centerY = TERRITORY_H / 2;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  const flatten = Math.cos(pitch);
  const w = TERRITORY_W - 46;
  const h = TERRITORY_H - 54;
  const gain =
    zoom *
    Math.min(
      1,
      w / (w * Math.abs(cos) + h * Math.abs(sin)),
      h / ((w * Math.abs(sin) + h * Math.abs(cos)) * flatten),
    );
  const flat = `translate(${centerX + offset.x} ${centerY + offset.y}) scale(${gain} ${gain * flatten}) rotate(${angle}) translate(${-centerX} ${-centerY})`;
  const place = ([x, y]: readonly [number, number]) => {
    const dx = x - centerX;
    const dy = y - centerY;
    return [
      centerX + offset.x + gain * (dx * cos - dy * sin),
      centerY + offset.y + gain * flatten * (dx * sin + dy * cos),
    ] as const;
  };
  return { flat, place, rise: 10 * Math.sin(pitch) };
}
