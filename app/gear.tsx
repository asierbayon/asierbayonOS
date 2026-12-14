"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import type { createGearViewer, Equipment } from "./gear-viewer";
import { faceView, fullView, maxZoom, zoomSkier } from "./gear-zoom";
import "./gear.css";

const skiModels = {
  bent: {
    name: "Atomic Bent 100",
    shortName: "Bent 100",
    image: "/asier/gear/skis.webp",
    preview: "-skis",
  },
  optic: {
    name: "LINE Optic 88",
    shortName: "Optic 88",
    image: "/asier/gear/optic.webp",
    preview: "-optic",
  },
  magnum: {
    name: "HEAD Supershape e-Magnum",
    shortName: "Magnum",
    image: "/asier/gear/magnum.webp",
    preview: "-magnum",
  },
};
const skiModelIds = Object.keys(skiModels) as Equipment["skiModel"][];

const headwearModels = {
  helmet: {
    name: "Oakley MOD3 MIPS",
    shortName: "MOD3",
    image: "/asier/gear/helmet.webp",
  },
  beanie: {
    name: "Arc’teryx Beanie",
    shortName: "Beanie",
    image: "/asier/gear/beanie.webp",
  },
};
const headwearModelIds = Object.keys(headwearModels) as Equipment["headwearModel"][];

const items = [
  {
    id: "headwear",
    slot: "Headwear",
    models: headwearModels,
    modelKey: "headwearModel",
  },
  {
    id: "goggles",
    slot: "Goggles",
    name: "Oakley Line Miner Pro L",
    shortName: "Line Miner",
    image: "/asier/gear/goggles.webp",
  },
  {
    id: "skis",
    slot: "Skis",
    models: skiModels,
    modelKey: "skiModel",
  },
  {
    id: "jacket",
    slot: "Jacket",
    name: "Montec Oracle",
    shortName: "Oracle",
    image: "/asier/gear/jacket.webp",
  },
  {
    id: "backpack",
    slot: "Backpack",
    name: "Ortovox Avabag LiTRIC Tour 28S",
    shortName: "Avabag",
    image: "/asier/gear/backpack.webp",
  },
  {
    id: "pants",
    slot: "Pants",
    name: "Montec Arch",
    shortName: "Arch",
    image: "/asier/gear/pants.webp",
  },
  {
    id: "boots",
    slot: "Boots",
    name: "Salomon S/Pro Supra S BOA 120",
    shortName: "Supra",
    image: "/asier/gear/boots.webp",
  },
  {
    id: "poles",
    slot: "Poles",
    name: "Atomic BCT Freeride SQS",
    shortName: "BCT",
    image: "/asier/gear/poles.webp",
  },
] as const;

const christmasItems = {
  headwear: { name: "Santa Hat", image: "/asier/gear/christmas/hat.webp" },
  goggles: { name: "Golden Hour", shortName: "Golden", image: "/asier/gear/christmas/goggles.webp" },
  skis: { name: "North Star", image: "/asier/gear/christmas/skis.webp" },
  jacket: { name: "Santa Coat", shortName: "Coat", image: "/asier/gear/christmas/jacket.webp" },
  backpack: { name: "Gift Pack", image: "/asier/gear/christmas/backpack.webp" },
  pants: { name: "Santa Pants", shortName: "Pants", image: "/asier/gear/christmas/pants.webp" },
  boots: { name: "Santa Boots", shortName: "Boots", image: "/asier/gear/christmas/boots.webp" },
  poles: { name: "Candy Canes", shortName: "Canes", image: "/asier/gear/christmas/poles.webp" },
};

const storageKey = "asier.gear.v1";

function readLoadout(): Equipment {
  let saved: (Partial<Equipment> & { helmet?: boolean }) | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    // Use the default loadout when storage is unavailable or invalid.
  }
  return {
    christmas: Object.fromEntries(items.map(({ id }) => [id, saved?.christmas?.[id] === true])),
    skis: saved?.skis !== false,
    skiModel: skiModelIds.find((model) => model === saved?.skiModel) ?? "bent",
    poles: saved?.poles !== false,
    jacket: saved?.jacket !== false,
    backpack: saved?.backpack !== false,
    headwear: (saved?.headwear ?? saved?.helmet) !== false,
    headwearModel: headwearModelIds.find((model) => model === saved?.headwearModel) ?? "helmet",
    goggles: saved?.goggles !== false,
    boots: saved?.boots !== false,
    pants: saved?.pants !== false,
  };
}

function RotateIcon({ right = false }: { right?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ transform: right ? "scaleX(-1)" : undefined }}>
      <path className="gear-wide" d="m15 6-6 6 6 6" />
      <path className="gear-compact" d="M14 17c5-.5 8-2 8-5 0-3-4-5-10-5S2 9 2 12c0 2 2 3.5 5 4.2M18 13l-4 4 4 3" />
    </svg>
  );
}

function Skier({ equipment, volume }: { equipment: Equipment; volume: number }) {
  const { christmas } = equipment;
  const hasAirbag = equipment.backpack && !christmas.backpack;
  const canvas = useRef<HTMLCanvasElement>(null);
  const turntable = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const trigger = useRef<HTMLButtonElement>(null);
  const airbagSound = useRef<HTMLAudioElement>(null);
  const pull = useRef<{ id: number; x: number; y: number } | null>(null);
  const deployment = useMotionValue(0);
  const reducedMotion = useReducedMotion();
  const [inflated, setInflated] = useState(false);
  if (inflated && !hasAirbag) setInflated(false);
  const [angle, setAngle] = useState(0);
  const [view, setView] = useState(fullView);
  const { zoom, offset } = view;
  const closeUp = zoom === faceView.zoom && Math.abs(offset - faceView.offset) < 1e-6;
  const [viewer, setViewer] = useState<Awaited<ReturnType<typeof createGearViewer>>>();
  const layer = equipment.jacket ? (christmas.jacket ? "coat" : "shell") : "base";
  const helmet = equipment.headwear && !christmas.headwear && equipment.headwearModel === "helmet" ? "-helmet" : "";
  const skis = equipment.skis ? (christmas.skis ? "-star" : skiModels[equipment.skiModel].preview) : "";
  const hand = equipment.jacket
    ? (equipment.poles ? "poles" : "left-glove")
    : (equipment.poles ? "bare-poles" : "bare-hand");
  const bib = equipment.pants && !christmas.pants && !equipment.jacket;
  const packFit = equipment.jacket ? "shell" : bib ? "base" : "briefs";
  const asset = (name: string, seasonal = false) =>
    `url("/asier/gear/${seasonal ? "christmas/" : ""}${name}.webp")`;
  const preview = [
    asset(`${hand}-overlay`, equipment.poles && christmas.poles),
    equipment.backpack && asset(`backpack-${packFit}-overlay`, christmas.backpack),
    equipment.goggles && asset(`goggles${helmet}-overlay`, christmas.goggles),
    equipment.headwear && !helmet && (christmas.headwear ? asset("hat-overlay", true) : asset("beanie-overlay")),
    bib && asset("bib-overlay"),
    asset(`${layer}${helmet}${skis}`, layer === "coat" || skis === "-star"),
    equipment.pants && asset("pants-overlay", christmas.pants),
    equipment.boots && asset("boots-overlay", christmas.boots),
    !equipment.pants && asset("briefs-overlay"),
    !equipment.boots && asset("feet-overlay"),
  ].filter(Boolean).join(", ");

  useEffect(() => {
    const target = canvas.current!;
    const context = target.getContext("webgl2", { alpha: true, antialias: true });
    if (!context) return;
    let cancelled = false;
    let active: typeof viewer;
    function showPreview(event: Event) {
      event.preventDefault();
      setViewer(undefined);
    }
    function showViewer() {
      setViewer(active);
    }
    target.addEventListener("webglcontextlost", showPreview);
    // Keep Three.js and the model out of the desktop's startup path.
    void import("./gear-viewer")
      .then(async ({ createGearViewer }) => {
        if (cancelled) return;
        const result = await createGearViewer(target);
        if (cancelled) result.dispose();
        else {
          active = result;
          // Run after Three restores its resources. Reattaching the viewer
          // redraws the latest loadout even if the user hasn't moved the model.
          target.addEventListener("webglcontextrestored", showViewer);
          if (!context.isContextLost()) showViewer();
        }
      })
      .catch(() => {
        // The matching static render remains usable if the model can't load.
      });
    return () => {
      cancelled = true;
      target.removeEventListener("webglcontextlost", showPreview);
      target.removeEventListener("webglcontextrestored", showViewer);
      active?.dispose();
    };
  }, []);

  useEffect(() => {
    const target = turntable.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const { top, height } = canvas.current!.getBoundingClientRect();
      if (!height) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      const factor = Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002));
      const anchor = 0.5 - (event.clientY - top) / height;
      setView((current) => zoomSkier(current, current.zoom * factor, anchor));
    }
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  }, []);

  useLayoutEffect(() => {
    if (!hasAirbag) deployment.jump(0);
    const draw = () => viewer?.draw(equipment, angle, view, deployment.get(), trigger.current);
    draw();
    return deployment.on("change", draw);
  }, [viewer, equipment, angle, view, deployment, hasAirbag]);

  useEffect(() => {
    if (airbagSound.current) airbagSound.current.volume = volume / 100;
  }, [volume, viewer, hasAirbag]);

  function deploy(open: boolean) {
    setInflated(open);
    if (reducedMotion) deployment.jump(open ? 1 : 0);
    else animate(deployment, open ? 1 : 0, { duration: open ? 1.15 : 0.55, ease: "linear" });

    const sound = airbagSound.current;
    if (!sound) return;
    if (open && volume > 0) {
      sound.currentTime = 0;
      void sound.play().catch(() => {
        // Playback may be blocked or interrupted by a quick reset.
      });
    } else {
      sound.pause();
    }
  }

  function cancelPull() {
    pull.current = null;
    if (!inflated && !deployment.isAnimating()) deployment.jump(0);
  }

  function movePointer(event: React.PointerEvent<HTMLDivElement>) {
    const active = pointers.current;
    const last = active.get(event.pointerId);
    if (!last) return;
    const { clientX: x, clientY: y } = event;
    active.set(event.pointerId, { x, y });
    const { top, height } = canvas.current!.getBoundingClientRect();
    if (!height) return;
    if (pull.current?.id === event.pointerId) {
      const dx = x - pull.current.x;
      const dy = y - pull.current.y;
      if (Math.abs(dx) <= Math.max(6, dy)) {
        if (!inflated && !deployment.isAnimating()) {
          deployment.set(0.16 * Math.max(0, Math.min(1, dy / (height * zoom * 0.06))));
        }
        return;
      }
      cancelPull();
    }
    const other = [...active.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const distance = Math.hypot(last.x - other.x, last.y - other.y);
      const scale = Math.hypot(x - other.x, y - other.y) / Math.max(1, distance);
      const anchor = 0.5 - ((last.y + other.y) / 2 - top) / height;
      const pan = (y - last.y) / (2 * height);
      setView((current) => zoomSkier(current, current.zoom * scale, anchor, pan));
    } else {
      const turn = (x - last.x) / event.currentTarget.clientWidth * Math.PI * 2;
      if (viewer && turn) setAngle((current) => current + turn);
      if (zoom > 1) {
        setView((current) => zoomSkier(current, current.zoom, 0, (y - last.y) / height));
      }
    }
  }

  function stepZoom(step: number) {
    setView(zoomSkier(view, zoom + step));
  }

  return (
    <div className="gear-stage">
      <div
        className="gear-turntable"
        ref={turntable}
        data-interactive={!!viewer || zoom > 1}
        onPointerDown={(event) => {
          if (event.button !== 0 || pointers.current.size >= 2) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          if (pointers.current.size && pull.current) cancelPull();
          if (!pointers.current.size && event.target === trigger.current) {
            pull.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={movePointer}
        onPointerUp={(event) => {
          if (pull.current?.id !== event.pointerId) return;
          const dy = event.clientY - pull.current.y;
          if (dy >= 12 || Math.hypot(event.clientX - pull.current.x, dy) < 6) {
            pull.current = null;
            deploy(!inflated);
          }
        }}
        onLostPointerCapture={(event) => {
          pointers.current.delete(event.pointerId);
          if (pull.current?.id === event.pointerId) cancelPull();
        }}
      >
        <div className="gear-model" data-zoomed={zoom > 1}>
          {!viewer && <div className="gear-preview" style={{
            backgroundImage: preview,
            transform: `scale(${zoom}) translateY(${offset * 100}%)`,
          }} />}
          <canvas ref={canvas} aria-label="Asier in the selected ski gear" />
          {viewer && hasAirbag && (
            <audio ref={airbagSound} src="/asier/gear/airbag.wav" preload="auto" muted={volume === 0} />
          )}
          {viewer && hasAirbag && (
            <button
              ref={trigger}
              className="gear-airbag"
              aria-label={inflated ? "Repack avalanche airbag" : "Pull avalanche airbag handle"}
              title={inflated ? "Repack airbag" : "Pull to inflate"}
              onClick={(event) => { if (event.detail === 0) deploy(!inflated); }}
            />
          )}
        </div>
      </div>
      <div className="gear-rotation" role="group" aria-label="Skier view">
        <button disabled={!viewer} aria-label="Rotate left" onClick={() => setAngle(angle - Math.PI / 4)}>
          <RotateIcon />
        </button>
        <button className="gear-reset" onClick={() => { setAngle(0); setView(fullView); deploy(false); }} aria-label="Reset view" title="Reset view">
          <svg className="gear-wide" viewBox="0 0 24 24">
            <path d="M9 16c-4-.5-7-2-7-4.5C2 9 6 7 12 7s10 2 10 4.5c0 2-2 3.5-5.5 4.2M6 12.5 9.5 16 6 19" />
          </svg>
          <span className="gear-wide">{viewer && angle === 0 && zoom === 1 && !inflated ? "Drag to rotate" : "Reset view"}</span>
          <span className="gear-compact">Reset</span>
        </button>
        <button disabled={!viewer} aria-label="Rotate right" onClick={() => setAngle(angle + Math.PI / 4)}>
          <RotateIcon right />
        </button>
        <button className="gear-minus" aria-label="Zoom out" title="Zoom out" disabled={zoom === 1} onClick={() => stepZoom(-0.5)}>
          <svg viewBox="0 0 24 24"><path d="M5 12h14" /></svg>
        </button>
        <button aria-label="Zoom in" title="Zoom in" disabled={zoom >= maxZoom} onClick={() => stepZoom(0.5)}>
          <svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14" /></svg>
        </button>
        <button
          aria-label="Face close-up"
          aria-pressed={closeUp}
          title={closeUp ? "Show full skier" : "Zoom in on face"}
          onClick={() => {
            if (!closeUp) setAngle(0);
            setView(closeUp ? fullView : faceView);
          }}
        >
          <svg className="gear-wide" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6M7 10h6" />
            {!closeUp && <path d="M10 7v6" />}
          </svg>
          <svg className="gear-compact" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3M8 21H5q-2 0-2-2v-3" />
            <circle cx="12" cy="10" r="3" />
            <path d="M7 18a5 5 0 0 1 10 0" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function GearFrame({ image, equipped }: {
  image: string;
  equipped: boolean;
}) {
  return (
    <span className="gear-frame" aria-hidden="true">
      <span className="gear-thumbnail" style={{ backgroundImage: `url("${image}")` }} />
      <svg viewBox="0 0 24 24">
        <path d={equipped ? "m4 12 5 5L20 6" : "M4 12h16M12 4v16"} />
      </svg>
    </span>
  );
}

// A mouse wheel has no horizontal axis. Keep native trackpad and Shift scrolling.
function scrollInventory(event: React.WheelEvent<HTMLDivElement>) {
  if (event.deltaX || event.shiftKey || event.ctrlKey || event.metaKey) return;
  const row = event.currentTarget;
  if (row.scrollWidth <= row.clientWidth) return;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? row.clientWidth : 1;
  row.scrollLeft += event.deltaY * unit;
}

export default function GearApp({ volume }: { volume: number }) {
  const [equipment, setEquipment] = useState(readLoadout);
  const [filter, setFilter] = useState<(typeof items)[number]["id"] | "all">("all");
  const strip = useRef<HTMLDivElement>(null);
  const allScroll = useRef(0);
  const count = items.filter(({ id }) => equipment[id]).length;

  // Start each category at its first item and resume browsing All where we left off.
  function chooseFilter(next: typeof filter) {
    if (filter === "all") allScroll.current = strip.current!.scrollLeft;
    setFilter(next);
  }

  useLayoutEffect(() => {
    strip.current!.scrollLeft = filter === "all" ? allScroll.current : 0;
  }, [filter]);

  function save(next: Equipment) {
    setEquipment(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the session interactive when storage is disabled.
    }
  }

  return (
    <div className="gear-app">
      <header className="gear-header">
        <div className="gear-player">
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <path fill="currentColor" d="M24 1 45 12v22L24 47 3 34V12z" />
            <path fill="#0b1c2c" d="M7 31 20 11l6 9 4-6 12 17h-7l-5-8-5 8-5-9-6 9z" />
          </svg>
          <h2>Gear up</h2>
        </div>
        <div className="gear-meter">
          <p aria-live="polite"><strong>{count} / {items.length}</strong> equipped</p>
          <div aria-hidden="true">
            {items.map(({ id }, index) => <i key={id} data-filled={index < count} />)}
          </div>
        </div>
      </header>
      <Skier equipment={equipment} volume={volume} />
      <section className="gear-inventory" aria-label="Equipment">
        <div className="gear-compact gear-filters" role="group" aria-label="Filter by category">
          <button aria-pressed={filter === "all"} onClick={() => chooseFilter("all")}>All</button>
          <div className="gear-categories" onWheel={scrollInventory}>
            {items.map(({ id, slot }) => (
              <button key={id} aria-pressed={filter === id} onClick={() => chooseFilter(id)}>
                {slot}
              </button>
            ))}
          </div>
        </div>
        <div ref={strip} className="gear-slots" data-filtered={filter !== "all"} onWheel={scrollInventory}>
          {items.map((slot) => {
            const festive = !!equipment.christmas[slot.id];
            const regular = "models" in slot
              ? Object.entries(slot.models).map(([model, item]) => ({
                  item,
                  selected: !festive && equipment[slot.modelKey] === model,
                  changes: { [slot.modelKey]: model },
                }))
              : [{ item: slot, selected: !festive, changes: {} }];
            const holiday = christmasItems[slot.id];
            const options = [...regular, { item: holiday, selected: festive, changes: {} }];
            const { item } = options.find((option) => option.selected)!;
            return (
              <article className="gear-slot" data-slot={slot.id} data-match={filter === slot.id} key={slot.id}>
                <div className="gear-options">
                  {options.map(({ item, selected, changes }) => {
                    const equipped = equipment[slot.id] && selected;
                    return (
                      <button
                        key={item.name}
                        aria-label={`Equip ${item.name}`}
                        aria-pressed={equipped}
                        title={`${equipped ? "Unequip" : "Equip"} ${item.name}`}
                        onClick={() => {
                          save({
                            ...equipment,
                            ...changes,
                            [slot.id]: !equipped,
                            christmas: { ...equipment.christmas, [slot.id]: item === holiday },
                          });
                        }}
                      >
                        <GearFrame image={item.image} equipped={equipped} />
                        <span className="gear-compact">
                          {"shortName" in item ? item.shortName : item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="gear-label">{slot.slot}</span>
                <span className="gear-name">{item.name}</span>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
