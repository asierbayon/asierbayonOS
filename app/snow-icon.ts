// Sample the artwork once at 2x. Reproduce object-fit: contain without the
// enclosing button, selection background, CSS filters or filename.
function traceIcon(image: HTMLImageElement) {
  const mask = document.createElement("canvas");
  mask.width = image.clientWidth * 2;
  mask.height = image.clientHeight * 2;
  const { width, height } = mask;
  const ctx = mask.getContext("2d")!;
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);

  const pixels = ctx.getImageData(0, 0, width, height).data;
  const edge = new Uint16Array(width).fill(height);
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Ignore the soft shadow baked into the folder PNG.
      if (pixels[(y * width + x) * 4 + 3] < 128) continue;
      edge[x] = Math.min(edge[x], y);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = y + 1;
    }
  }
  if (right <= left) return null;
  // Follow the folder shoulder and give square thumbnails 3px of taper.
  const radius = Math.max(6, edge.indexOf(top) - left);
  return { mask, edge, left, right, top, bottom, radius };
}

const outlines = new WeakMap<HTMLImageElement, ReturnType<typeof traceIcon>>();

export function measureSnowIcon(image: HTMLImageElement, box: DOMRect) {
  if (!image.naturalWidth || !image.naturalHeight) return null;
  if (!outlines.has(image)) outlines.set(image, traceIcon(image));
  const outline = outlines.get(image);
  if (!outline) return null;

  const { mask, edge, left, right, top, bottom, radius } = outline;
  const sx = box.width / mask.width;
  const sy = box.height / mask.height;
  const rect = new DOMRect(
    box.left + left * sx,
    box.top + top * sy,
    (right - left) * sx,
    (bottom - top) * sy,
  );
  // Use the same edge for flake collisions and for both sides of the snow cap.
  function offset(fraction: number) {
    const span = right - left - 2 * radius - 1;
    const x = left + radius + Math.round(fraction * span);
    return (edge[x] - top) * sy;
  }
  return { rect, radius: radius * sx, offset, mask, box };
}
