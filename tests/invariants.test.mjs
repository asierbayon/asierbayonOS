import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const compile = (file, globals = {}) => {
  const exports = {};
  const fileName = file.endsWith(".tsx") ? file : `${file}.ts`;
  const source = read(`../app/${fileName}`);
  const { outputText } = ts.transpileModule(source, {
    fileName,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  vm.runInNewContext(outputText, { exports, ...globals });
  return exports;
};

const webpSize = (path) => {
  const bytes = readFileSync(path);
  const kind = bytes.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === "VP8 ") return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  if (kind === "VP8L") {
    const value = bytes.readUInt32LE(21);
    return [(value & 0x3fff) + 1, ((value >> 14) & 0x3fff) + 1];
  }
  return [NaN, NaN];
};

const jpegSize = (path) => {
  const bytes = readFileSync(path);
  let index = 2;
  while (index < bytes.length - 8) {
    if (bytes[index] !== 0xff) {
      index += 1;
      continue;
    }
    const marker = bytes[index + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return [bytes.readUInt16BE(index + 7), bytes.readUInt16BE(index + 5)];
    }
    const length = bytes.readUInt16BE(index + 2);
    index += 2 + length;
  }
  return [NaN, NaN];
};

test("youtube messages are accepted only from the player frame", () => {
  const media = compile("media");
  const frame = {};
  const iframe = { contentWindow: frame };
  assert.equal(
    media.isYouTubePlayerEvent({ origin: "https://www.youtube.com", source: frame }, iframe),
    true,
  );
  assert.equal(
    media.isYouTubePlayerEvent({ origin: "https://evil.test", source: frame }, iframe),
    false,
  );
  assert.equal(
    media.isYouTubePlayerEvent({ origin: "https://www.youtube.com", source: {} }, iframe),
    false,
  );
  assert.equal(media.readPlayerErrorCode({ videoData: { errorCode: "auth" } }), "auth");
  assert.equal(media.readPlayerErrorCode({ videoData: { errorCode: "none" } }), null);
  assert.ok(media.playlist.length > 0);
});

test("greeting folding does not depend on regex lookbehind", () => {
  const source = read("../app/chatgpt-intent.ts");
  assert.equal(source.includes("(?<"), false);
  const intent = compile("chatgpt-intent");
  assert.equal(intent.classifyPrompt("Hiiii!!"), "greeting");
  assert.equal(intent.classifyPrompt("¡Hola!"), "greeting");
});

test("the canned ChatGPT answer can be cut at Momentum", () => {
  const source = read("../app/chatgpt.tsx");
  const answer = /const ANSWER = `([\s\S]*?)`;/.exec(source)?.[1];
  assert.ok(answer?.includes("Momentum"));
});

test("instagram posts, albums, and image files agree", () => {
  const instagram = read("../app/instagram.tsx");
  const photos = read("../app/photos.tsx");
  const posts = [
    ...instagram.matchAll(/\{\s*id: "([^"]+)",\s*width: (\d+),\s*height: (\d+),([\s\S]*?)\n  \},/g),
  ].map((match) => ({
    id: match[1],
    width: Number(match[2]),
    height: Number(match[3]),
    date: /date: "([^"]+)"/.exec(match[4])?.[1] ?? "",
  }));
  assert.ok(posts.length > 0);
  const ids = posts.map((post) => post.id);
  assert.equal(new Set(ids).size, ids.length);

  const months = "January|February|March|April|May|June|July|August|September|October|November|December";
  for (const post of posts) {
    assert.match(post.date, new RegExp(`^(${months}) \\d{1,2}(?:, \\d{4})?$`));
    const full = new URL(`../public/asier/instagram/${post.id}.webp`, import.meta.url);
    const thumb = new URL(`../public/asier/instagram/${post.id}-thumb.webp`, import.meta.url);
    assert.equal(existsSync(full), true, post.id);
    assert.equal(existsSync(thumb), true, post.id);
    const [width, height] = webpSize(full);
    assert.ok(Math.abs(width / height - post.width / post.height) / (width / height) < 0.01, post.id);
  }

  const albumBlock = photos.slice(
    photos.indexOf("const albumPhotoIds"),
    photos.indexOf("const libraryCollections"),
  );
  const albumKeys = new Set([
    "switzerland",
    "glaciers",
    "night",
    "iceland",
    "madeira",
    "library",
    "favorites",
  ]);
  const albumIds = [...albumBlock.matchAll(/"([a-z0-9-]+)"/g)]
    .map((match) => match[1])
    .filter((id) => !albumKeys.has(id));
  assert.ok(albumIds.length > 0);
  for (const id of albumIds) {
    assert.ok(ids.includes(id), id);
  }

  const favorites = /INITIAL_FAVORITE_IDS = \[([^\]]+)\]/.exec(photos)?.[1] ?? "";
  for (const id of favorites.matchAll(/"([^"]+)"/g)) {
    assert.ok(ids.includes(id[1]), id[1]);
  }
});

test("referenced image files exist and hard-coded ratios match", () => {
  const files = readdirSync(new URL("../app", import.meta.url))
    .filter((name) => name.endsWith(".tsx") || name.endsWith(".ts") || name.endsWith(".css"));
  const paths = new Set();
  for (const name of files) {
    const text = read(`../app/${name}`);
    for (const match of text.matchAll(/["'`](\/(?:asier|og\.png|favicon\.svg)[^"'`\s$]*)["'`]/g)) {
      paths.add(match[1]);
    }
  }
  for (const assetPath of paths) {
    assert.equal(existsSync(new URL(`../public${assetPath}`, import.meta.url)), true, assetPath);
  }

  const page = read("../app/page.tsx");
  const ratios = [...page.matchAll(/ratio: (\d+) \/ (\d+)/g)];
  assert.equal(ratios.length, 2);
  const filesByRatio = [
    ["public/asier/iq-bell-curve.jpg", ratios[0]],
    ["public/asier/so-smart-why-not-rich.jpg", ratios[1]],
  ];
  for (const [relative, match] of filesByRatio) {
    const [width, height] = jpegSize(new URL(`../${relative}`, import.meta.url));
    assert.equal(width, Number(match[1]));
    assert.equal(height, Number(match[2]));
  }

  const og = execFileSync("file", ["-b", fileURLToPath(new URL("../public/og.png", import.meta.url))], {
    encoding: "utf8",
  });
  assert.match(og, /1200 x 630/);
});

test("Gear zoom preserves the point under the gesture and keeps the skier in frame", () => {
  const { fullView, faceView, zoomSkier } = compile("gear-zoom");
  const upper = zoomSkier(fullView, 2, 0.4);
  assert.equal(upper.offset, 0.2);
  const pinch = zoomSkier(upper, 4, 0.2, 0.1);
  assert.equal(pinch.offset, 0.275);
  const feet = zoomSkier(pinch, 10, 0, -5);
  assert.equal(feet.zoom, 4);
  assert.equal(feet.offset, -0.375);
  assert.equal(zoomSkier(feet, 4, 0, 5).offset, 0.375);
  assert.equal(zoomSkier(feet, 0.5, -0.4), fullView);
  let stepped = fullView;
  for (let zoom = 1.5; zoom <= 4; zoom += 0.5) stepped = zoomSkier(stepped, zoom);
  assert.equal(faceView.zoom, stepped.zoom);
  assert.ok(Math.abs(faceView.offset - stepped.offset) < 1e-12);
  assert.equal(zoomSkier(faceView, 3.5).zoom, 3.5);
  assert.ok(zoomSkier(faceView, 4, 0, -0.1).offset < faceView.offset);
});

function skierParts(model = "skier") {
  // The first GLB chunk contains the scene graph as JSON.
  const glb = readFileSync(new URL(`../public/asier/gear/${model}.glb`, import.meta.url));
  const { nodes } = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  return new Map(nodes.filter((node) => node.name).map((node) => [node.name, node]));
}

test("Gear validates the skier model before drawing any equipment", async () => {
  const parts = skierParts();
  for (const [, name] of read("../app/gear-viewer.ts").matchAll(/skierPart\("([^"]+)"\)/g)) {
    assert.ok(parts.has(name), `Missing skier model part: ${name}`);
  }

  // Simulate a cached model from before the separate pole grip was added.
  parts.delete("PoleGrip");
  const christmas = skierParts("christmas");
  class GLTFLoader {
    setMeshoptDecoder() { return this; }
    async loadAsync(path) {
      const model = path.endsWith("/christmas.glb") ? christmas : parts;
      return { scene: { getObjectByName: (name) => model.get(name) } };
    }
  }
  const { createGearViewer } = compile("gear-viewer", { require: () => ({ GLTFLoader }) });
  await assert.rejects(createGearViewer({}), /Missing skier model part: PoleGrip/);
});

async function testGearViewer() {
  const three = await import("three");
  const skier = new three.Group();
  const outfit = new three.Group();
  const backpack = new three.Group();
  for (const { name, translation } of skierParts("backpack").values()) {
    const part = new three.Group();
    part.name = name;
    if (translation) part.position.fromArray(translation);
    backpack.add(part);
  }
  for (const name of skierParts().keys()) skier.add(Object.assign(new three.Group(), { name }));
  for (const name of skierParts("christmas").keys()) outfit.add(Object.assign(new three.Group(), { name }));
  class GLTFLoader {
    setMeshoptDecoder() { return this; }
    async loadAsync(path) {
      if (path.endsWith("/backpack.glb")) return { scene: backpack };
      if (path.endsWith("/christmas.glb")) return { scene: outfit };
      return { scene: path.endsWith("/skier.glb") ? skier : new three.Group() };
    }
  }
  let camera;
  const airbag = compile("gear-airbag", { require: () => three });
  const { createGearViewer } = compile("gear-viewer", {
    require: () => ({ ...three, ...airbag, GLTFLoader, WebGLRenderer: class {
      render(scene, view) { camera = view; }
      dispose() {}
    } }),
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  const viewer = await createGearViewer({});
  return { viewer, skier, outfit, backpack, camera: () => camera };
}

test("Gear pulls the handle before inflation and preserves the skier's framing", async () => {
  const { viewer, backpack, camera } = await testGearViewer();
  const handle = backpack.getObjectByName("AirbagHandle");
  const bag = backpack.getObjectByName("AvalancheAirbag");
  const equipment = { backpack: true, jacket: true };
  const view = { zoom: 1.5, offset: 0.1 };
  const trigger = { style: {} };
  const draw = (progress, angle = 0) => viewer.draw(equipment, angle, view, progress, trigger);
  draw(0);
  const rest = handle.position.y;
  const position = camera().position.clone();
  draw(0.1);
  assert.ok(handle.position.y < rest && !bag.visible);
  for (const progress of [0.5, 0.8, 1]) {
    draw(progress);
    assert.ok(bag.visible && !trigger.hidden);
    assert.equal(camera().zoom, view.zoom);
    assert.ok(camera().position.equals(position));
  }
  draw(1, Math.PI);
  assert.ok(trigger.hidden && bag.visible);
  equipment.backpack = false;
  draw(1);
  assert.ok(trigger.hidden && !bag.visible);
  assert.equal(handle.position.y, rest);
  viewer.dispose();
});

test("The inflating airbag stays seated across the rounded top of the backpack", async () => {
  const { Raycaster, Vector3 } = await import("three");
  const { viewer, backpack } = await testGearViewer();
  const bag = backpack.getObjectByName("AvalancheAirbag");
  // Cast up through the pack's centerline, stopping just inside its top panel.
  const ray = new Raycaster(new Vector3(), new Vector3(0, 1, 0), 0, 12);
  for (const progress of [0.5, 0.75, 1]) {
    viewer.draw({ backpack: true, jacket: true }, 0, undefined, progress);
    bag.updateWorldMatrix(true, false);
    for (const x of [-8, 0, 8]) {
      backpack.localToWorld(ray.ray.origin.set(x, 140, -25));
      assert.ok(ray.intersectObject(bag).length, `Gap at x=${x}, progress=${progress}`);
    }
  }
  viewer.dispose();
});

test("Changing skis keeps the same camera framing at the current rotation and zoom", async () => {
  const { viewer, camera } = await testGearViewer();
  const view = { zoom: 2, offset: 0.2 };
  const angle = Math.PI / 3;
  viewer.draw({ skis: true, skiModel: "bent" }, angle, view);
  const position = camera().position.clone();
  for (const skis of [false, true]) {
    viewer.draw({ skis, skiModel: "optic" }, angle, view);
    assert.ok(camera().position.equals(position));
    assert.equal(camera().zoom, view.zoom);
  }
  viewer.dispose();
});

test("Gear independently swaps clothing and hand poses when slots are empty", async () => {
  const { viewer, skier } = await testGearViewer();
  const visible = (name) => skier.getObjectByName(name).visible;
  for (let mask = 0; mask < 32; mask++) {
    const [jacket, pants, boots, skis, poles] = [1, 2, 4, 8, 16].map((bit) => !!(mask & bit));
    viewer.draw({
      jacket, pants, boots, skis, poles, skiModel: "bent",
      headwear: false, headwearModel: "helmet", goggles: false, backpack: false,
    }, 0);
    assert.equal(visible("Oracle"), jacket);
    assert.equal(visible("BareTorso"), !jacket);
    assert.equal(visible("Arch"), pants);
    assert.equal(visible("BoxerBriefs"), !pants);
    assert.equal(visible("Bib"), pants && !jacket);
    assert.equal(visible("Supra"), boots);
    assert.equal(visible("BareFeet"), !boots);
    assert.equal(visible("BareHead"), true);
    const right = ["GripGlove", "RestGlove", "BareArmGrip", "BareArmRest"].filter(visible);
    const left = ["PoleGrip", "PoleRest", "BarePoleGrip", "BarePoleRest"].filter(visible);
    assert.deepEqual(right, [jacket ? (skis ? "GripGlove" : "RestGlove") : (skis ? "BareArmGrip" : "BareArmRest")]);
    assert.deepEqual(left, [`${jacket ? "" : "Bare"}Pole${poles ? "Grip" : "Rest"}`]);
  }
  viewer.dispose();
});

test("Gear mixes Christmas items with the regular equipment in each slot", async () => {
  const { viewer, skier, outfit, backpack } = await testGearViewer();
  const visible = (name) => skier.getObjectByName(name).visible;
  const mixed = {
    jacket: true, pants: true, boots: true, skis: true, skiModel: "bent",
    headwear: true, headwearModel: "helmet", goggles: true, poles: true, backpack: true,
    christmas: { jacket: true, headwear: true, poles: true, boots: true },
  };
  viewer.draw(mixed, 0);
  const festive = (name) => outfit.getObjectByName(name).visible;
  assert.ok(["Hat", "Coat", "CoatGrip", "Poles", "Boots"].every(festive));
  assert.ok(visible("Arch") && visible("Bent") && visible("Goggles") && visible("MaskStrap"));
  assert.ok(!visible("Oracle") && !visible("MOD3") && !visible("Supra") && !festive("Skis"));
  viewer.draw({ ...mixed, skis: false, christmas: { ...mixed.christmas, goggles: true } }, 0);
  assert.ok(festive("CoatRest") && !festive("CoatGrip") && festive("Goggles") && !visible("Goggles"));
  viewer.draw({ ...mixed, christmas: { skis: true, pants: true, backpack: true } }, 0);
  assert.ok(festive("Skis") && festive("Pants") && festive("Pack"));
  assert.ok(!visible("Bent") && !visible("Arch") && !backpack.visible);
  assert.ok(visible("MOD3") && visible("OracleGrip") && !festive("Hat") && !festive("Coat"));
  viewer.dispose();
});

test("Blow snow requests the mic during the tap and releases a late grant after cancellation", async () => {
  const audio = Promise.withResolvers();
  const permission = Promise.withResolvers();
  let requested = false;
  let stopped = false;
  class AudioContext {
    resume() { return audio.promise; }
    close() { audio.resolve(); }
  }
  const hooks = {
    useCallback: (fn) => fn,
    useEffect: () => {},
    useRef: (current) => ({ current }),
    useState: (value) => [value, () => {}],
  };
  const { useSnowMicrophone } = compile("snow-microphone.tsx", {
    require: (id) => id === "react" ? hooks : {},
    AudioContext,
    window: { AudioContext, clearTimeout },
    navigator: { mediaDevices: { getUserMedia() {
      requested = true;
      return permission.promise;
    } } },
  });
  const mic = useSnowMicrophone();
  const starting = mic.toggle();
  assert.equal(requested, true);
  mic.stop();
  permission.resolve({ getTracks: () => [{ stop() { stopped = true; } }] });
  await starting;
  assert.equal(stopped, true);
});

test("snow responds to sustained air turbulence and scales with its volume", () => {
  const { createBlowDetector } = compile("blow-detector");
  const rate = 48000;
  const detect = createBlowDetector(rate, 2048);
  let time = 0;
  const feed = (signal, frames) => {
    let peak = 0;
    for (let i = 0; i < frames; i++) {
      const samples = Float32Array.from({ length: 2048 }, (_, j) => signal(j));
      peak = Math.max(peak, detect(samples, time));
      time += 1 / 30;
    }
    return peak;
  };

  // Repeatable noise with a low-pass component to simulate air at the mic.
  let seed = 42;
  let low = 0;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  const puff = () => (low += 0.02 * (noise() - low));

  assert.equal(feed(() => 0, 10), 0);
  assert.equal(feed((j) => Math.sin(2 * Math.PI * 120 * j / rate), 20), 0);
  assert.equal(feed(noise, 20), 0);
  assert.equal(feed(() => 0, 30), 0);
  assert.equal(feed(() => 3 * puff(), 2), 0);
  assert.equal(feed(() => 0, 5), 0);
  // This quiet puff stays below the former minimum input level.
  const soft = feed(() => 0.08 * puff(), 15);
  assert.ok(soft > 0.15);
  assert.equal(feed(() => 0, 1), 0);
  assert.ok(feed(() => 0.08 * puff(), 2) > 0);
  const medium = feed(() => 0.6 * puff(), 20);
  const strong = feed(() => 3 * puff(), 20);
  assert.ok(soft < medium && medium < strong && strong <= 1);
  assert.equal(feed(() => 0, 1), 0);
});
