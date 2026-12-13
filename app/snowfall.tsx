"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { measureSnowIcon } from "./snow-icon";
import SnowMicButton, { type SnowMicrophone } from "./snow-microphone";

const SURFACES = [
  ".desktop-icon:is(.folder, .picture) > img",
  ".mobile-folder-glyph",
  ".desktop-widget",
  ".window-shell:not(.window-minimized)",
  ".dock",
  ".mobile-home-page > :is(.wx-mobile, .sp-widget, .photo-widget)",
].join(", ");

const random = (min: number, max: number) => min + Math.random() * (max - min);

// Reuse a soft-edged flake at different scales and opacities.
function flakeTexture() {
  const texture = document.createElement("canvas");
  texture.width = texture.height = 32;
  const ctx = texture.getContext("2d")!;
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, "#fff");
  glow.addColorStop(0.45, "#fffffff5");
  glow.addColorStop(0.65, "#f2faffaa");
  glow.addColorStop(1, "#e7f6ff00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return texture;
}

function createFlake(width: number, height: number) {
  const size = Math.random() ** 2;
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    radius: 1.5 + size * 4,
    speed: random(32, 55) + size * 48,
    phase: random(0, Math.PI * 2),
    opacity: random(0.5, 0.8) + size * 0.2,
  };
}

// Local samples stretch with the surface as the dock magnifies or a window resizes.
function createDrift(width: number) {
  const phase = random(0, Math.PI * 2);
  const drift = Array.from({ length: Math.ceil(width / 5) + 1 }, (_, i) => ({
    depth: 0,
    limit: random(8, 11) + 2 * Math.sin(i * 0.34 + phase) + Math.sin(i * 0.8),
    overhang: random(0.6, 2.5),
  }));
  // Space out the longer drips and keep them attached to the same snow as it grows.
  for (let i = Math.floor(random(2, 6)); i < drift.length - 2; i += Math.floor(random(3, 10))) {
    drift[i].overhang = random(5, 10);
    if (Math.random() < 0.45) drift[i + 1].overhang = random(3, 6);
  }
  return drift;
}

type Drift = ReturnType<typeof createDrift>;

function settle(drift: Drift, center: number, radius: number) {
  const spread = 2 + radius / 2;
  const start = Math.max(0, Math.ceil(center - spread));
  const end = Math.min(drift.length - 1, Math.floor(center + spread));
  for (let i = start; i <= end; i++) {
    const point = drift[i];
    const weight = (1 - ((i - center) / spread) ** 2) ** 2;
    point.depth += (point.limit - point.depth) * weight * (0.15 + radius * 0.06);
  }
}

function readSurfaces(desktop: HTMLElement, drifts: WeakMap<Element, Drift>) {
  const surfaces = [];
  for (const element of desktop.querySelectorAll<HTMLElement>(SURFACES)) {
    const box = element.getBoundingClientRect();
    if (!box.width || box.right < 0 || box.left > window.innerWidth) continue;
    // The minimize/restore animation temporarily clips the window into a funnel.
    if (element.style.clipPath) continue;
    const isIcon = element instanceof HTMLImageElement;
    const icon = isIcon ? measureSnowIcon(element, box) : null;
    if (isIcon && !icon) continue;
    const rect = icon?.rect ?? box;
    const style = getComputedStyle(icon ? element.parentElement! : element);
    if (style.visibility === "hidden") continue;
    const radius = icon?.radius ?? parseFloat(style.borderTopLeftRadius);
    const left = rect.left + radius;
    const width = rect.width - 2 * radius;
    if (width <= 0) continue;
    const drift = drifts.get(element) ?? createDrift(width);
    drifts.set(element, drift);
    surfaces.push({ element, icon, rect, radius, left, width, drift, z: Number(style.zIndex) || 0 });
  }
  return surfaces.sort((a, b) => a.z - b.z);
}

type Surface = ReturnType<typeof readSurfaces>[number];

// Settled snow only needs repainting when its surfaces move or change stacking order.
function sameLayout(before: Surface[], after: Surface[]) {
  return before.length === after.length && after.every(({ element, rect }, i) => {
    const previous = before[i];
    return element === previous.element &&
      rect.x === previous.rect.x && rect.y === previous.rect.y &&
      rect.width === previous.rect.width && rect.height === previous.rect.height;
  });
}

type Flake = ReturnType<typeof createFlake>;
type Powder = Flake & { lift: number; life: number };

// Release powder at the actual snow line, including the sloped edges of icons.
function blowOff({ left, width, rect, icon, drift }: Surface, gust: number, dt: number, powder: Powder[]) {
  const erosion = dt * gust * (5 + 22 * gust);
  for (let i = 0; i < drift.length; i++) {
    const point = drift[i];
    if (!point.depth) continue;
    const lost = Math.min(point.depth, erosion);
    point.depth -= lost;
    if (Math.random() >= lost / 5) continue;
    const fraction = i / (drift.length - 1);
    powder.push({
      ...createFlake(0, 0),
      x: left + width * fraction,
      y: rect.top + (icon?.offset(fraction) ?? 0) - point.depth,
      lift: random(100, 160) + gust * random(130, 360),
      life: random(0.65, 1.3),
    });
  }
}

function sheltered(x: number, y: number, surfaces: Surface[]) {
  return surfaces.some(({ rect }) => x >= rect.left && x <= rect.right && y >= rect.top);
}

// Test the bottom of the flake against the piled snow and the curved shoulders.
// Drawing order only breaks ties when two surfaces catch it at the same height.
function land(flake: Flake, previousY: number, surfaces: Surface[]) {
  const { x, y, radius } = flake;
  const bottom = y + radius * 0.65;
  let hit: Surface | undefined;
  let hitIndex = 0;
  let hitY = bottom;
  for (const surface of surfaces) {
    const { rect, left, width, radius: corner, drift } = surface;
    if (x < rect.left || x > rect.right || y > rect.bottom) continue;
    const offset = Math.max(0, left - x, x - left - width);
    const rise = Math.sqrt(Math.max(0, corner * corner - offset * offset));
    const fraction = Math.max(0, Math.min(1, (x - left) / width));
    const index = fraction * (drift.length - 1);
    const depth = drift[Math.round(index)].depth;
    const top = rect.top + (surface.icon?.offset(fraction) ?? 0);
    const crest = top + corner - rise - depth * (corner ? rise / corner : 1);
    if (crest > hitY) continue;
    hit = surface;
    hitIndex = index;
    hitY = crest;
  }
  if (!hit) return false;
  // A side impact or a window dragged over an airborne flake also stops it,
  // but only a landing from above adds snow to the rim.
  if (previousY <= hitY) settle(hit.drift, hitIndex, radius);
  return true;
}

function raisedDockItems(surfaces: Surface[]) {
  const dock = surfaces.find(({ element }) => element.classList.contains("desktop-dock"));
  if (!dock) return [];
  const items = dock.element.querySelectorAll(".dock-item, .dock-slot:is(:hover, :focus-within) > span");
  return Array.from(items, (item) => item.getBoundingClientRect())
    .filter((rect) => rect.top < dock.rect.top);
}

function drawDrift(ctx: CanvasRenderingContext2D, { element, icon, radius, width, drift }: Surface) {
  if (!drift.some((point) => point.depth > 0)) return;
  const last = drift.length - 1;
  const step = width / last;
  const edge = (i: number) => icon?.offset(i / last) ?? 0;
  const end = edge(last);
  const fill = ctx.createLinearGradient(0, -6, 0, 11 + end);
  fill.addColorStop(0, "#fff");
  fill.addColorStop(0.45, "#f1f9ff");
  fill.addColorStop(0.85, "#b8d9f4");
  fill.addColorStop(1, "#e1f3ff");
  ctx.fillStyle = fill;

  // The straight rim runs from 0 to width. Follow the actual corner arcs
  // so the thin tips don't separate from the border at high pixel densities.
  const angle = Math.PI / 3;
  const reach = radius * Math.sin(angle);
  const drop = radius - radius * Math.cos(angle);
  // Start tangent to the arc so the snow tapers into the rim without a point.
  const controlX = reach - radius * 0.2 * Math.cos(angle);
  const controlY = drop - radius * 0.2 * Math.sin(angle);
  const startY = -drift[0].depth;
  const endY = end - drift[last].depth;
  ctx.beginPath();
  if (startY < 0) {
    ctx.moveTo(-reach, drop);
    ctx.bezierCurveTo(-controlX, controlY, -reach * 0.7, startY, 0, startY);
  } else {
    ctx.moveTo(0, 0);
  }
  for (let i = 0; i < last; i++) {
    const y = edge(i) - drift[i].depth;
    const nextY = edge(i + 1) - drift[i + 1].depth;
    ctx.quadraticCurveTo(i * step, y, (i + 0.5) * step, (y + nextY) / 2);
  }
  ctx.lineTo(width, endY);
  if (endY < end) {
    ctx.bezierCurveTo(width + reach * 0.7, endY, width + controlX, end + controlY, width + reach, end + drop);
    ctx.arc(width, end + radius, radius, angle - Math.PI / 2, -Math.PI / 2, true);
  }

  const clearance = icon || element.classList.contains("mobile-dock") ? 0.6 : 1;
  let previous = end;
  for (let i = last - 1; i >= 0; i--) {
    const { depth, limit, overhang } = drift[i];
    const lip = i === 0 ? 0 : edge(i) + (Math.min(1, depth) + Math.sqrt(depth / limit) * overhang) * clearance;
    const x = i * step;
    const handle = step * (Math.abs(previous - lip) > 3 ? 0.68 : 0.38);
    ctx.bezierCurveTo(x + step - handle, previous, x + handle, lip, x, lip);
    previous = lip;
  }
  if (startY < 0) ctx.arc(0, radius, radius, -Math.PI / 2, -Math.PI / 2 - angle, true);
  ctx.closePath();
  ctx.fill();
}

function drawSurface(
  ctx: CanvasRenderingContext2D,
  dock: CanvasRenderingContext2D | null,
  surface: Surface,
) {
  const { element, icon, rect, radius, left } = surface;
  const { top } = rect;

  // Mask falling flakes and the snow on surfaces farther back.
  ctx.globalCompositeOperation = "destination-out";
  if (icon) {
    const { mask, box } = icon;
    ctx.drawImage(mask, box.left, box.top, box.width, box.height);
  } else {
    ctx.beginPath();
    ctx.roundRect(rect.left, top, rect.width, rect.height, radius);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  if (dock && element.classList.contains("desktop-dock")) {
    // Let the browser composite the actual icons over the snow, including their
    // transparent corners. The canvas follows the dock between animation frames.
    dock.resetTransform();
    dock.clearRect(0, 0, dock.canvas.width, dock.canvas.height);
    const bounds = dock.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    dock.scale(dock.canvas.width / bounds.width, dock.canvas.height / bounds.height);
    dock.translate(left - bounds.left, top - bounds.top);
    drawDrift(dock, surface);
    return;
  }

  ctx.save();
  ctx.translate(left, top);
  drawDrift(ctx, surface);
  ctx.restore();
}

export default function Snowfall({ falling, mic }: { falling: boolean; mic: SnowMicrophone }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { volume: readVolume, stop } = mic;
  const isFalling = useEffectEvent(() => falling);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const desktop = canvas?.parentElement;
    if (!canvas || !ctx || !desktop) return;

    const dock = desktop.querySelector<HTMLCanvasElement>(".dock-snow")?.getContext("2d") ?? null;
    const texture = flakeTexture();
    const drifts = new WeakMap<Element, Drift>();
    let settledLayout: Surface[] | null = null;
    let flakes: Flake[] = [];
    let targetCount = 0;
    const powder: Powder[] = [];
    let gust = 0;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 1000 / 30 - 1) return;
      const dt = Math.min((now - last) / 1000, 0.08);
      last = now;
      const surfaces = readSurfaces(desktop, drifts);
      const volume = readVolume();
      // Quick attack for a puff, slower decay as the wind dies down.
      gust += (volume - gust) * (1 - Math.exp(-dt / (volume > gust ? 0.05 : 0.22)));
      if (gust < 0.001) gust = 0;
      const emitting = isFalling();
      // Refill from above without disturbing flakes that are still in flight.
      while (emitting && flakes.length < targetCount) {
        const flake = createFlake(width, height);
        flake.y = -flake.radius - flake.y;
        flakes.push(flake);
      }
      const active = flakes.length > 0 || gust > 0 || powder.length > 0;
      if (!active && settledLayout && sameLayout(settledLayout, surfaces)) return;
      settledLayout = active ? null : surfaces;
      ctx.clearRect(0, 0, width, height);
      const raised = active ? raisedDockItems(surfaces) : [];
      const wind = 9 + 12 * Math.sin(now * 0.0005);
      if (gust) {
        for (const surface of surfaces) blowOff(surface, gust, dt, powder);
      }
      for (let i = powder.length - 1; i >= 0; i--) {
        const p = powder[i];
        p.life -= dt;
        p.lift *= Math.exp(-dt * 3.5);
        p.x += dt * (wind + 70 + gust * (220 + p.speed * 3));
        p.y += dt * (p.speed - p.lift);
        if (p.life <= 0 || p.x > width + p.radius) {
          powder[i] = powder[powder.length - 1];
          powder.pop();
          continue;
        }
        ctx.globalAlpha = p.opacity * Math.min(1, p.life * 2);
        ctx.drawImage(texture, p.x - p.radius, p.y - p.radius, p.radius * 2, p.radius * 2);
      }
      for (let i = flakes.length - 1; i >= 0; i--) {
        const flake = flakes[i];
        const prevY = flake.y;
        const sway = Math.sin(now * 0.0015 + flake.phase);
        flake.y += dt * (flake.speed * (1 - gust * 0.85) + gust * 55 * sway);
        flake.x += dt * (wind + 18 * sway + gust * (300 + 56 * flake.radius));
        if (flake.x > width) flake.x -= width;
        if (flake.x < 0) flake.x += width;
        // Offscreen flakes are waiting for their turn to enter from the top.
        const pending = !emitting && prevY < -flake.radius;
        if (pending || flake.y > height + flake.radius || land(flake, prevY, surfaces)) {
          if (!emitting || flakes.length > targetCount) {
            flakes[i] = flakes[flakes.length - 1];
            flakes.pop();
            continue;
          }
          // Recycle above the screen. Preserve the interval between arrivals
          // so adding a high window doesn't accelerate the whole snowfall.
          flake.y -= height + 2 * flake.radius;
          flake.x = Math.random() * width;
          continue;
        }
        if (flake.y < -flake.radius) continue;

        const { x, y, radius } = flake;
        // Fade the whole flake near magnified icons instead of slicing it at the icon's bounds.
        let opacity = flake.opacity;
        for (const rect of raised) {
          const gap = Math.max(rect.left - x, x - rect.right, rect.top - y, y - rect.bottom);
          if (gap < radius) opacity *= Math.max(0, gap / radius);
        }
        if (!opacity) continue;
        ctx.globalAlpha = opacity;
        ctx.drawImage(texture, x - radius, y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;
      for (const surface of surfaces) drawSurface(ctx, dock, surface);
    };

    // CSS hides the canvas for reduced motion and while a mobile app fills the screen.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      settledLayout = null;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      powder.length = 0;
      if (!width || !height) {
        stop();
        gust = 0;
        return;
      }
      const scale = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      targetCount = Math.min(600, Math.ceil(width * height / 3600));
      if (!isFalling()) {
        // Resizing while the last flakes settle must not seed a fresh sky.
        flakes = flakes.filter((flake) => flake.x < width && flake.y - flake.radius < height);
        frame = requestAnimationFrame(tick);
        return;
      }
      // Seed only open sky, including after viewport changes.
      const surfaces = readSurfaces(desktop, drifts);
      flakes = Array.from({ length: targetCount }, () => {
        const flake = createFlake(width, height);
        if (sheltered(flake.x, flake.y, surfaces)) flake.y -= height;
        return flake;
      });
      frame = requestAnimationFrame(tick);
    });
    observer.observe(canvas);
    return () => {
      stop();
      observer.disconnect();
      dock?.resetTransform();
      dock?.clearRect(0, 0, dock.canvas.width, dock.canvas.height);
      cancelAnimationFrame(frame);
    };
  }, [readVolume, stop]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="snowfall"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      />
      <SnowMicButton mic={mic} />
    </>
  );
}
