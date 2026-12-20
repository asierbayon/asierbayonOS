import { useLayoutEffect, useRef, type RefObject } from "react";
import type { MotionValue } from "motion/react";

export const STRETCH_LIMIT = 76;

// Encode the lens normal in red/green. Mid-gray samples straight through.
// Refraction increases towards the bevel and then falls away at the lip.
function lensMap(grid: HTMLElement, tiles: Iterable<HTMLElement>) {
  const canvas = document.createElement("canvas");
  canvas.width = grid.offsetWidth;
  canvas.height = grid.offsetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const field = ctx.createImageData(canvas.width, canvas.height);
  for (const tile of tiles) {
    const w = tile.offsetWidth;
    const h = tile.offsetHeight;
    const x0 = tile === grid ? 0 : tile.offsetLeft;
    const y0 = tile === grid ? 0 : tile.offsetTop;
    const radius = Math.min(w / 2, h / 2, parseFloat(getComputedStyle(tile).borderTopLeftRadius));
    const bevel = radius * 0.58;
    for (let y = 0; y < h; y++) {
      const dy = y + 0.5 - h / 2;
      const ny = Math.sign(dy) * Math.max(0, Math.abs(dy) - h / 2 + radius);
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - w / 2;
        const nx = Math.sign(dx) * Math.max(0, Math.abs(dx) - w / 2 + radius);
        const length = Math.sqrt(nx * nx + ny * ny);
        const depth = (radius - length) / bevel;
        if (depth < 0 || depth >= 1) continue;
        const bend = (1 - depth) ** 2 * Math.min(1, depth * 7);
        const i = ((y0 + y) * canvas.width + x0 + x) * 4;
        field.data[i] = 128 - 127 * bend * nx / length;
        field.data[i + 1] = 128 - 127 * bend * ny / length;
        field.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(field, 0, 0);
  return canvas.toDataURL();
}

export function ControlGlass({
  gridRef,
  desktopRef,
  progress,
  stretch,
  reduced,
}: {
  gridRef: RefObject<HTMLDivElement | null>;
  desktopRef: RefObject<HTMLElement | null>;
  progress: MotionValue<number>;
  stretch: MotionValue<number>;
  reduced: boolean;
}) {
  const mapRef = useRef<SVGFEImageElement>(null);
  const lensRef = useRef<SVGFEDisplacementMapElement>(null);

  useLayoutEffect(() => {
    const desktop = desktopRef.current;
    const scene = desktop?.parentElement;
    const grid = gridRef.current;
    const map = mapRef.current;
    const lens = lensRef.current;
    if (!grid || !map || !desktop || !scene || !lens) return;
    let left = 0, top = 0, width = 0, height = 0, room = 0;
    let lastFrost = -1;
    // The map and the controls share a transform, with no layout reads or
    // canvas drawing on animation frames.
    const position = () => {
      if (!height) return;
      const p = progress.get();
      const frost = Math.min(1, Math.max(0, p * 1.35));
      if (lastFrost !== frost) {
        desktop.style.setProperty("--cc-frost", String(frost));
        lastFrost = frost;
      }
      const reveal = reduced ? 1 : p;
      const pull = reduced ? 0 : stretch.get() * Math.min(1, room / STRETCH_LIMIT);
      const y = (reveal - 1) * 54 + pull * 0.18;
      const sx = 1 + (reveal - 1) * 0.08;
      const sy = 1 + (reveal - 1) * 0.22 + (pull * 0.82) / height;
      grid.style.transform = `translateY(${y}px) scale(${sx}, ${sy})`;
      map.setAttribute("x", String(left + width * (1 - sx) / 2));
      map.setAttribute("y", String(top + y));
      map.setAttribute("width", String(width * sx));
      map.setAttribute("height", String(height * sy));
      lens.setAttribute("scale", String(112 * frost * frost * sy));
      // WebKit caches the SVG image bounds until the CSS filter changes.
      // Vary its saturation with the stretch to keep the lens in registration.
      scene.style.setProperty("--cc-saturation", String(1 + 0.65 * frost * sy));
    };
    const resize = () => {
      width = grid.offsetWidth;
      height = grid.offsetHeight;
      if (!width || !height) return;
      left = grid.offsetLeft;
      top = grid.offsetTop;
      room = Math.max(0, (grid.parentElement?.clientHeight ?? 0) - top - height - 32);
      const field = lensMap(grid, grid.querySelectorAll<HTMLElement>(".cc-tile"));
      if (field) map.setAttribute("href", field);
      position();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(grid);
    if (grid.parentElement) observer.observe(grid.parentElement);
    const stopReveal = progress.on("change", position);
    const stopStretch = stretch.on("change", position);
    return () => {
      desktop.style.removeProperty("--cc-frost");
      scene.style.removeProperty("--cc-saturation");
      observer.disconnect();
      stopReveal();
      stopStretch();
    };
  }, [desktopRef, gridRef, progress, reduced, stretch]);

  return <GlassFilter id="cc-lenses" mapRef={mapRef} lensRef={lensRef} scale={0} />;
}

// The dock has a fixed view of the wallpaper. Refract just that strip, leaving
// the app artwork and its touch targets outside the filter.
export function DockGlass() {
  const surfaceRef = useRef<HTMLSpanElement>(null);
  const mapRef = useRef<SVGFEImageElement>(null);
  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const map = mapRef.current;
    if (!surface || !map) return;
    const observer = new ResizeObserver(() => {
      if (!surface.offsetWidth) return;
      const field = lensMap(surface, [surface]);
      if (field) map.setAttribute("href", field);
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <span ref={surfaceRef} className="dock-lens" aria-hidden="true" />
      <GlassFilter id="dock-lens" mapRef={mapRef} scale={48} />
    </>
  );
}

function GlassFilter({ id, mapRef, lensRef, scale }: {
  id: string;
  mapRef: RefObject<SVGFEImageElement | null>;
  lensRef?: RefObject<SVGFEDisplacementMapElement | null>;
  scale: number;
}) {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute pointer-events-none">
      <defs>
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feFlood floodColor="#808080" result="flat" />
          <feImage ref={mapRef} width="100%" height="100%" preserveAspectRatio="none" result="lenses" />
          <feComposite in="lenses" in2="flat" operator="over" result="field" />
          <feDisplacementMap ref={lensRef} in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" scale={scale} />
          {/* Restore edge opacity where the blur samples beyond the viewport. */}
          <feComponentTransfer>
            <feFuncA type="linear" slope="4" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
}
