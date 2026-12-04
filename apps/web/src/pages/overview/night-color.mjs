/* global document */
export const nightColors = [
  [0, "#040b18"],
  [13, "#08152b"],
  [31, "#10264a"],
  [50, "#214673"],
  [72, "#606477"],
  [94, "#a45b25"],
  [132, "#e99136"],
  [185, "#ffcb6c"],
  [232, "#fff0bc"],
  [255, "#fffbed"],
];

let palette;

/** Map displayed radiance to a fixed palette, preserving the original image's alpha mask. */
export function colorizeNight(ctx, frame) {
  if (!palette) {
    const strip = document.createElement("canvas");
    strip.width = 256;
    strip.height = 1;
    const swatch = strip.getContext("2d");
    if (!swatch) return false;
    const gradient = swatch.createLinearGradient(0.5, 0, 255.5, 0);
    for (const [value, color] of nightColors) gradient.addColorStop(value / 255, color);
    swatch.fillStyle = gradient;
    swatch.fillRect(0, 0, 256, 1);
    palette = swatch.getImageData(0, 0, 256, 1).data;
  }
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const brightness = Math.round(
      0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2],
    );
    const color = brightness * 4;
    pixels[i] = palette[color];
    pixels[i + 1] = palette[color + 1];
    pixels[i + 2] = palette[color + 2];
  }
  ctx.putImageData(frame, 0, 0);
  return true;
}

export function paintNightImage(image, canvas) {
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  try {
    ctx.drawImage(image, 0, 0);
    return colorizeNight(ctx, ctx.getImageData(0, 0, canvas.width, canvas.height));
  } catch {
    return false;
  }
}
