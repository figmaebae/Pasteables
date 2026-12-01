export const PNG_MIN = 16;
export const PNG_MAX = 4096;

/** Natural size of an SVG, from its viewBox or width and height. */
export function svgSize(svg: string): { w: number; h: number } {
  const open = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
  const vb = open.match(/viewBox="\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)\s*"/);
  if (vb) return { w: parseFloat(vb[1]), h: parseFloat(vb[2]) };
  const w = open.match(/\swidth="([\d.]+)/);
  const h = open.match(/\sheight="([\d.]+)/);
  return { w: w ? parseFloat(w[1]) : 100, h: h ? parseFloat(h[1]) : 100 };
}

/** Pixel size of the PNG for a requested longest side. */
export function pngDims(svg: string, size: number) {
  const { w, h } = svgSize(svg);
  const px = Math.min(PNG_MAX, Math.max(PNG_MIN, Math.round(size)));
  const k = px / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Draws an SVG onto a transparent canvas whose longest side is `size` pixels. */
export async function svgToCanvas(svg: string, size: number): Promise<HTMLCanvasElement> {
  const { w, h } = pngDims(svg, size);
  const sized = svg.replace(/<svg\b([^>]*)>/, (_m, attrs: string) => {
    const a = attrs.replace(/\s(?:width|height)="[^"]*"/g, "");
    return `<svg${/xmlns=/.test(a) ? "" : ' xmlns="http://www.w3.org/2000/svg"'}${a} width="${w}" height="${h}">`;
  });
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("The sticker could not be drawn."));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
  });
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't make images.");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/** Draws an SVG to a transparent PNG whose longest side is `size` pixels. */
export async function svgToPng(svg: string, size: number): Promise<Blob> {
  const canvas = await svgToCanvas(svg, size);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The image could not be saved."))), "image/png"));
}
