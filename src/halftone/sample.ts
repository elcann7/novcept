// phone: skia decodes the pictures and reads the pixels back (works in expo go).
// a 4-picture cover is a 2x2 mosaic, one picture fills the whole grid.
import { AlphaType, ColorType, FilterMode, MipmapMode, Skia } from "@shopify/react-native-skia";
import { OVERSAMPLE, averageCells, cropRect, type GridSpec } from "./core";

async function decode(uri: string) {
  const data = await Skia.Data.fromURI(uri);
  return Skia.Image.MakeImageFromEncoded(data);
}

/** averaged rgb hex per cell, or null when a picture cannot be read */
export async function sampleCells(sources: string[], spec: GridSpec): Promise<string | null> {
  try {
    const width = spec.cols * OVERSAMPLE;
    const height = spec.rows * OVERSAMPLE;
    const surface = Skia.Surface.Make(width, height);
    if (!surface) return null;
    const canvas = surface.getCanvas();
    const paint = Skia.Paint();
    canvas.drawColor(Skia.Color("#121212"));
    const mosaic = sources.length >= 4;
    const used = mosaic ? sources.slice(0, 4) : sources.slice(0, 1);
    const images = await Promise.all(used.map(decode));
    if (images.some((image) => !image)) return null;
    images.forEach((image, i) => {
      const dw = mosaic ? width / 2 : width;
      const dh = mosaic ? height / 2 : height;
      const dx = mosaic ? (i % 2) * dw : 0;
      const dy = mosaic ? Math.floor(i / 2) * dh : 0;
      const { sx, sy, sw, sh } = cropRect(used[i]!, image!.width(), image!.height(), dw / dh);
      canvas.drawImageRectOptions(
        image!,
        Skia.XYWHRect(sx, sy, sw, sh),
        Skia.XYWHRect(dx, dy, dw, dh),
        FilterMode.Linear,
        MipmapMode.None,
        paint,
      );
    });
    surface.flush();
    const pixels = surface.makeImageSnapshot().readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
    return pixels ? averageCells(pixels, spec) : null;
  } catch {
    return null;
  }
}
