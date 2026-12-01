// browser: an offscreen 2d canvas. lh3.googleusercontent.com and i.ytimg.com send
// access-control-allow-origin: *, so getImageData is allowed; a host that does not
// taints the canvas, the read throws and the caller keeps the plain cover.
import { OVERSAMPLE, averageCells, cropRect, type GridSpec } from "./core";

const load = (uri: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = uri;
  });

export async function sampleCells(sources: string[], spec: GridSpec): Promise<string | null> {
  try {
    const width = spec.cols * OVERSAMPLE;
    const height = spec.rows * OVERSAMPLE;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = "#121212";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const used = sources.slice(0, 1);
    const images = await Promise.all(used.map(load));
    images.forEach((img, i) => {
      const dw = width;
      const dh = height;
      const dx = 0;
      const dy = 0;
      const { sx, sy, sw, sh } = cropRect(used[i]!, img.naturalWidth, img.naturalHeight, dw / dh);
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    });
    return averageCells(ctx.getImageData(0, 0, width, height).data, spec);
  } catch {
    return null;
  }
}
