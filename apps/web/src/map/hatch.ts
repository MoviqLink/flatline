// Hatch pattern for a covered zone with no usable witness. Generated in code, no PNG asset.
import { TOKENS } from "../styles/tokens.js";

export const HATCH_SIZE = 8;
export const HATCH_IMAGE_ID = "stale-hatch";

export interface HatchImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** The subset of a 2D canvas context that the pattern needs. */
export interface HatchContext {
  createImageData(width: number, height: number): HatchImage;
  putImageData(image: HatchImage, x: number, y: number): void;
  getImageData(x: number, y: number, width: number, height: number): HatchImage;
}

export interface HatchCanvas {
  getContext(kind: "2d"): HatchContext | null;
}

export type CanvasFactory = (width: number, height: number) => HatchCanvas;

const hex = (token: string, at: number): number => parseInt(token.slice(at, at + 2), 16);

/**
 * 8 x 8 px, diagonal lines in --stale. A pixel is on when (x + y) mod 4 is 0, which draws a
 * 45 degree line every 4 px that tiles without a seam on an 8 px cell.
 */
export function hatchPixels(): Uint8ClampedArray {
  const color = TOKENS["--stale"];
  const rgb = [hex(color, 1), hex(color, 3), hex(color, 5)] as const;
  const data = new Uint8ClampedArray(HATCH_SIZE * HATCH_SIZE * 4);
  for (let y = 0; y < HATCH_SIZE; y++) {
    for (let x = 0; x < HATCH_SIZE; x++) {
      if ((x + y) % 4 !== 0) continue;
      const i = (y * HATCH_SIZE + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  return data;
}

/** The canvas of the page, for the browser. Tests pass their own factory. */
export const domCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as ReturnType<CanvasFactory>;
};

/** Draws the pattern into a canvas made by `canvasFactory` and returns its pixels. */
export function drawHatchPattern(canvasFactory: CanvasFactory): HatchImage {
  const ctx = canvasFactory(HATCH_SIZE, HATCH_SIZE).getContext("2d");
  if (ctx === null) throw new Error("No 2D canvas context for the hatch pattern");
  const image = ctx.createImageData(HATCH_SIZE, HATCH_SIZE);
  image.data.set(hatchPixels());
  ctx.putImageData(image, 0, 0);
  const out = ctx.getImageData(0, 0, HATCH_SIZE, HATCH_SIZE);
  return { width: out.width, height: out.height, data: new Uint8ClampedArray(out.data) };
}

export interface ImageHost {
  hasImage(id: string): boolean;
  addImage(id: string, image: HatchImage): void;
  on(type: string, handler: () => void): void;
}

/** Adds the image once. Called before any layer uses it, and again when the library reports it missing. */
export function ensureHatch(map: ImageHost, image: HatchImage): void {
  if (!map.hasImage(HATCH_IMAGE_ID)) map.addImage(HATCH_IMAGE_ID, image);
}
