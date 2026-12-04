import { TOKENS as C } from "../../styles/tokens.js";
import { coastlines, plotNodes } from "./home-mesh-data.js";

let mainland: Path2D | undefined;

function peninsula(): Path2D {
  if (mainland) return mainland;
  const path = new Path2D();
  for (const { active, rings } of coastlines) {
    if (!active) continue;
    for (const [first, ...rest] of rings) {
      if (!first) continue;
      path.moveTo(...first);
      for (const point of rest) path.lineTo(...point);
      path.closePath();
    }
  }
  mainland = path;
  return path;
}

export function paintMeshHeat(ctx: CanvasRenderingContext2D, levels: readonly number[]) {
  ctx.save();
  ctx.clip(peninsula(), "evenodd");
  plotNodes.forEach(({ position: [x, y] }, index) => {
    const reporting = levels[index] ?? 1;
    const stable = reporting >= 0.5;
    const ink = stable ? C["--stable"] : C["--confirmed"];
    const radius = 72;
    ctx.save();
    ctx.globalAlpha = stable ? (reporting - 0.5) * 0.12 : (0.5 - reporting) * 0.17;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * 0.86, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}
