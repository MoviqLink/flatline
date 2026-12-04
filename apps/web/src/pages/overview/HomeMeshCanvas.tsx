import { useEffect, useRef, type ReactElement } from "react";
import { HEIGHT, WIDTH } from "./home-mesh-data.js";
import { MESH_DURATION, paintMesh } from "./home-mesh-draw.js";

export function HomeMeshCanvas({
  silent,
  returning,
}: {
  readonly silent: readonly number[];
  readonly returning: readonly number[];
}): ReactElement {
  const surface = useRef<HTMLCanvasElement>(null);
  const previous = useRef(silent);
  useEffect(() => {
    const canvas = surface.current;
    if (!canvas || typeof CanvasRenderingContext2D === "undefined") return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const from = previous.current;
    previous.current = silent;
    let frame = 0;
    let seen = false;
    const motion = () =>
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
      document.documentElement.dataset.reducedMotion !== "true";
    const draw = (elapsed: number) => {
      const width = canvas.clientWidth || WIDTH;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round((pixelWidth * HEIGHT) / WIDTH);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(pixelWidth / WIDTH, 0, 0, pixelHeight / HEIGHT, 0, 0);
      paintMesh(context, from, silent, returning, elapsed, Math.max(1, 485 / width));
    };
    const play = () => {
      window.cancelAnimationFrame(frame);
      if (!motion()) {
        draw(MESH_DURATION);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.min(MESH_DURATION, now - start);
        draw(elapsed);
        if (elapsed < MESH_DURATION) frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    };
    draw(motion() ? 0 : MESH_DURATION);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !seen) {
        seen = true;
        play();
      }
      if (!entry?.isIntersecting) {
        window.cancelAnimationFrame(frame);
        draw(MESH_DURATION);
      }
    });
    observer.observe(canvas);
    const resize = new ResizeObserver(() => draw(MESH_DURATION));
    resize.observe(canvas);
    return () => {
      observer.disconnect();
      resize.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [silent, returning]);
  return (
    <canvas
      className="home-mesh-map"
      ref={surface}
      width={WIDTH}
      height={HEIGHT}
      aria-hidden="true"
    />
  );
}
