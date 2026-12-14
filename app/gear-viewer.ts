import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  type Object3D,
  OrthographicCamera,
  Scene,
  Texture,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createAirbag } from "./gear-airbag";

type Slots = {
  skis: boolean;
  poles: boolean;
  backpack: boolean;
  jacket: boolean;
  headwear: boolean;
  goggles: boolean;
  boots: boolean;
  pants: boolean;
};

export type Equipment = Slots & {
  skiModel: "bent" | "optic" | "magnum";
  headwearModel: "helmet" | "beanie";
  christmas: Partial<Slots>;
};

export async function createGearViewer(canvas: HTMLCanvasElement) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (name: string) => (await loader.loadAsync(`/asier/gear/${name}.glb`)).scene;
  const [skier, poles, backpack, optic, magnum, beanie, outfit] = await Promise.all([
    load("skier"),
    load("poles"),
    load("backpack"),
    load("optic"),
    load("magnum"),
    load("beanie"),
    load("christmas"),
  ]);
  // Reject incompatible models during setup so Gear can keep its static preview.
  function skierPart(name: string) {
    const part = skier.getObjectByName(name);
    if (!part) throw new Error(`Missing skier model part: ${name}`);
    return part;
  }

  function christmasPart(name: string) {
    const part = outfit.getObjectByName(name);
    if (!part) throw new Error(`Missing Christmas model part: ${name}`);
    return part;
  }

  // Each slot can change independently while sharing the skier's poses.
  function variants(regular: Object3D, festive: Object3D) {
    return (enabled: boolean, christmas = false) => {
      regular.visible = enabled && !christmas;
      festive.visible = enabled && christmas;
      return christmas ? festive : regular;
    };
  }

  const showJacket = variants(skierPart("Oracle"), christmasPart("Coat"));
  const torso = skierPart("BareTorso");
  const showPants = variants(skierPart("Arch"), christmasPart("Pants"));
  const bib = skierPart("Bib");
  const briefs = skierPart("BoxerBriefs");
  const bent = skierPart("Bent");
  const northStar = christmasPart("Skis");
  const poleGrip = skierPart("PoleGrip");
  const poleRest = skierPart("PoleRest");
  const barePoleGrip = skierPart("BarePoleGrip");
  const barePoleRest = skierPart("BarePoleRest");
  const skiGrip = skierPart("GripGlove");
  const skiRest = skierPart("RestGlove");
  const showJacketGrip = variants(skierPart("OracleGrip"), christmasPart("CoatGrip"));
  const showJacketRest = variants(skierPart("OracleRest"), christmasPart("CoatRest"));
  const bareArmGrip = skierPart("BareArmGrip");
  const bareArmRest = skierPart("BareArmRest");
  const showBoots = variants(skierPart("Supra"), christmasPart("Boots"));
  const bootCuffs = skierPart("SupraCuffs");
  const feet = skierPart("BareFeet");
  const helmet = skierPart("MOD3");
  const bareHead = skierPart("BareHead");
  const showGoggles = variants(skierPart("Goggles"), christmasPart("Goggles"));
  const helmetStrap = skierPart("HelmetStrap");
  const maskStrap = skierPart("MaskStrap");

  const hat = christmasPart("Hat");
  const showPoles = variants(poles, christmasPart("Poles"));
  const showPack = variants(backpack, christmasPart("Pack"));
  const handle = backpack.getObjectByName("AirbagHandle");
  const airbag = handle && createAirbag(backpack, handle);
  skier.add(poles, backpack, optic, magnum, beanie, outfit);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  scene.add(skier, new HemisphereLight(0xe3efff, 0xd6dcef, 1.65));
  const light = (color: number, intensity: number, x: number, y: number, z: number) => {
    const lamp = new DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  };
  light(0xfff1dd, 2.35, 5, 7, 4);
  light(0xc8e3ff, 3.4, -4, 3, -4);
  light(0xdfeaff, 0.55, -5, 1, 2);

  // The model is 188 cm tall. Keep the same framing as the static previews.
  const camera = new OrthographicCamera(-76, 76, 100, -100, 1, 1000);
  camera.position.set(-7, 110, 500);
  camera.lookAt(-7, 94, 0);

  // The skier only moves on input. An idle or minimized app needs no render loop.
  const resize = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.render(scene, camera);
  });
  resize.observe(canvas);

  return {
    draw(
      equipment: Equipment,
      angle: number,
      { zoom, offset } = { zoom: 1, offset: 0 },
      progress = 0,
      trigger: HTMLButtonElement | null = null,
    ) {
      const { christmas = {}, jacket, pants, skis, boots, headwear } = equipment;
      showJacket(jacket, christmas.jacket);
      torso.visible = !jacket;
      showPants(pants, christmas.pants);
      bib.visible = pants && !christmas.pants && !jacket;
      briefs.visible = !pants;
      const skiModel = christmas.skis ? "star" : equipment.skiModel;
      bent.visible = skis && skiModel === "bent";
      optic.visible = skis && skiModel === "optic";
      magnum.visible = skis && skiModel === "magnum";
      northStar.visible = skis && skiModel === "star";
      showPoles(equipment.poles, christmas.poles);
      const pack = showPack(equipment.backpack, christmas.backpack);
      // Fit the shoulder straps and waist belt to the outermost layer.
      pack.position.y = jacket ? 0 : -1.06;
      if (jacket) pack.scale.setScalar(1);
      else if (bib.visible) pack.scale.set(0.961, 1, 0.972);
      else pack.scale.set(0.842, 1, 0.83);
      // Gloves come with the jacket. Each bare arm includes its own hand pose.
      poleGrip.visible = jacket && equipment.poles;
      poleRest.visible = jacket && !equipment.poles;
      barePoleGrip.visible = !jacket && equipment.poles;
      barePoleRest.visible = !jacket && !equipment.poles;
      skiGrip.visible = jacket && skis;
      skiRest.visible = jacket && !skis;
      showJacketGrip(skiGrip.visible, christmas.jacket);
      showJacketRest(skiRest.visible, christmas.jacket);
      bareArmGrip.visible = !jacket && skis;
      bareArmRest.visible = !jacket && !skis;
      showBoots(boots, christmas.boots);
      bootCuffs.visible = boots && !christmas.boots && !pants;
      feet.visible = !boots;
      helmet.visible = headwear && !christmas.headwear && equipment.headwearModel === "helmet";
      beanie.visible = headwear && !christmas.headwear && equipment.headwearModel === "beanie";
      hat.visible = headwear && !!christmas.headwear;
      bareHead.visible = !helmet.visible;
      const goggles = showGoggles(equipment.goggles, christmas.goggles);
      goggles.scale.x = helmet.visible ? helmet.scale.x : 1;
      helmetStrap.visible = equipment.goggles && helmet.visible;
      maskStrap.visible = equipment.goggles && bareHead.visible;
      skier.rotation.y = 0.24 + angle;
      airbag?.update(backpack.visible ? progress : 0);
      camera.zoom = zoom;
      camera.position.y = 110 + offset * (camera.top - camera.bottom);
      // Keep the same framing when skis are removed or swapped.
      camera.position.x = (-7 * Math.cos(angle) + 12 * Math.sin(angle)) / zoom;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (trigger) {
        if (airbag && backpack.visible) airbag.positionTrigger(trigger, camera, skier.rotation.y);
        else trigger.hidden = true;
      }
    },
    dispose() {
      resize.disconnect();
      skier.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        part.geometry.dispose();
        for (const value of Object.values(part.material)) {
          if (value instanceof Texture) value.dispose();
        }
        part.material.dispose();
      });
      renderer.dispose();
    },
  };
}
