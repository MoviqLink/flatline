import { TOKENS as C } from "../../styles/tokens.js";
import {
  cityLabels,
  coastlines,
  HEIGHT,
  links,
  plotNodes,
  project,
  WIDTH,
  type Point,
} from "./home-mesh-data.js";
import { paintMeshHeat } from "./home-mesh-heat.js";

const duration = 2350;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
export const MESH_DURATION = duration;

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, point: Point, radius: number, fill: boolean) {
  ctx.beginPath();
  ctx.arc(...point, radius, 0, Math.PI * 2);
  if (fill) ctx.fill();
  else ctx.stroke();
}

function drawGeography(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = C["--land"];
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (const { active, rings } of coastlines) {
    ctx.beginPath();
    for (const [first, ...rest] of rings) {
      if (!first) continue;
      ctx.moveTo(...first);
      for (const node of rest) ctx.lineTo(...node);
      ctx.closePath();
    }
    ctx.lineWidth = 1.2;
    ctx.fillStyle = active ? C["--card"] : C["--panel"];
    ctx.fill("evenodd");
    ctx.strokeStyle = C["--signal"];
    ctx.globalAlpha = active ? 0.38 : 0.24;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = C["--signal"];
  ctx.lineWidth = 0.65;
  ctx.globalAlpha = 0.15;
  for (let lon = -10; lon <= 6; lon += 2) {
    line(ctx, project(lon, 35), project(lon, 45));
  }
  for (let lat = 36; lat <= 44; lat += 2) {
    line(ctx, project(-12, lat), project(6, lat));
  }
  ctx.globalAlpha = 1;
}

export function paintMesh(
  ctx: CanvasRenderingContext2D,
  from: readonly number[],
  silent: readonly number[],
  returning: readonly number[],
  elapsed: number,
  fontScale: number,
) {
  drawGeography(ctx);
  const levels = plotNodes.map((_, index) => {
    const age = Math.max(0, elapsed - (index % 6) * 45);
    const progress = 1 - (1 - clamp(age / 435)) ** 3;
    return (
      (from.includes(index) ? 0 : 1) * (1 - progress) + (silent.includes(index) ? 0 : 1) * progress
    );
  });
  paintMeshHeat(ctx, levels);
  const travelling = clamp(elapsed / 200) * clamp((duration - elapsed) / 420);
  links.forEach(([a, b], index) => {
    const start = plotNodes[a]!.position;
    const end = plotNodes[b]!.position;
    const active = Math.min(levels[a]!, levels[b]!);
    const bothSilent = Math.max(levels[a]!, levels[b]!) < 0.5;
    const connected = active > 0.5;
    ctx.strokeStyle = connected ? C["--signal"] : C["--confirmed"];
    ctx.lineWidth = bothSilent ? 1.9 : 1.15;
    ctx.globalAlpha = bothSilent ? 0.88 : 0.3 + 0.29 * active;
    ctx.setLineDash(connected ? [] : [6, 4]);
    line(ctx, start, end);
    ctx.setLineDash([]);
    if (travelling > 0 && active > 0.5 && index % 2 === 0) {
      const t = (elapsed / (975 + (index % 4) * 170) + index * 0.267) % 1;
      const at: Point = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
      ctx.globalAlpha = travelling * active;
      ctx.fillStyle = C["--light"];
      dot(ctx, at, 2, true);
    }
  });
  plotNodes.forEach(({ position }, index) => {
    const level = levels[index]!;
    const restored = returning.includes(index);
    const ink = level < 0.45 ? C["--confirmed"] : restored ? C["--stable"] : C["--signal"];
    ctx.fillStyle = C["--land"];
    ctx.globalAlpha = 1;
    dot(ctx, position, 5, true);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.55;
    ctx.globalAlpha = 0.92;
    dot(ctx, position, 4.5, false);
    ctx.fillStyle = ink;
    ctx.globalAlpha = level;
    dot(ctx, position, 2.15, true);
    ctx.globalAlpha = 0.2 + travelling * 0.12;
    ctx.lineWidth = 1;
    dot(ctx, position, level < 0.45 ? 9 : 8, false);
    if (travelling && restored) {
      ctx.globalAlpha = travelling * 0.6;
      dot(ctx, position, 9 + (elapsed % 850) / 54, false);
    }
  });
  ctx.globalAlpha = 1;
  ctx.font = "500 " + 14 * fontScale + 'px "IBM Plex Sans", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  for (const label of cityLabels) {
    const {
      name,
      position: [x, y],
    } = plotNodes[label.node]!;
    ctx.textAlign = label.align;
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.25 * fontScale;
    ctx.strokeStyle = C["--land"];
    ctx.strokeText(name, x + label.x, y + label.y);
    ctx.fillStyle = C["--ink"];
    ctx.fillText(name, x + label.x, y + label.y);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}
