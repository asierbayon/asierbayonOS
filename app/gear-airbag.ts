import {
  CapsuleGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
  type OrthographicCamera,
} from "three";

// Bend a capped tube through half a circle around the top of the pack.
// Keep the hemispherical ends pointing down beside the shoulder straps.
function makeEnvelope() {
  const radius = 32;
  const geometry = new CapsuleGeometry(13, Math.PI * radius, 16, 64, 80);
  const vertices = geometry.getAttribute("position");
  const colors = [];
  const point = new Vector3();
  for (let i = 0; i < vertices.count; i++) {
    const { x, y, z } = point.fromBufferAttribute(vertices, i);
    const angle = MathUtils.clamp(y / radius, -Math.PI / 2, Math.PI / 2);
    const arch = Math.cos(angle);
    const cap = Math.abs(y - radius * angle);
    const seam = Math.abs(Math.abs(angle) - Math.PI / 4) < 0.001;
    const fold = Math.sin(y * 1.1 + z * 0.4) * Math.cos(x * 0.6 + y * 0.2);
    const fabric = 1.14 - 0.14 * arch + 0.007 * fold - (seam ? 0.035 : 0);
    const r = radius - 3.5 * (1 - arch) ** 2 + x * fabric;
    // Seat the inner rim inside the pack's rounded top without changing
    // the outer arc or the two end caps.
    const inset = MathUtils.smoothstep(-x, 0, 13);
    vertices.setXYZ(i,
      -r * Math.sin(angle),
      (r - 16 * inset) * arch - cap * 1.14,
      1.12 * z * fabric - (6 - 4 * inset) * arch,
    );
    const shade = seam ? 0.55 : 1 + 0.025 * fold;
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const bag = new Mesh(geometry, new MeshStandardMaterial({
    color: 0xff4812, roughness: 0.64, vertexColors: true,
  }));
  bag.name = "AvalancheAirbag";
  bag.position.set(0, 146, -23);
  return bag;
}

export function createAirbag(backpack: Object3D, handle: Object3D) {
  const rest = handle.position.clone();
  const cord = new Mesh(new CylinderGeometry(0.34, 0.34, 1, 8), new MeshStandardMaterial({ color: 0x222324 }));
  handle.parent!.add(cord);
  const bag = makeEnvelope();
  backpack.add(bag);
  const grip = new Vector3();

  return {
    update(progress: number) {
      // The first part of the motion is the cable travel. The fabric then
      // unfolds upward, spreads sideways and finally fills out in depth.
      const pull = Math.min(1, progress / 0.16);
      handle.position.copy(rest);
      handle.position.y -= 12 * pull;
      handle.rotation.x = -0.24 * pull;
      cord.visible = pull > 0;
      cord.scale.y = 12 * pull;
      cord.position.copy(rest);
      cord.position.y -= cord.scale.y / 2;

      const rise = MathUtils.smootherstep(progress, 0.16, 0.8);
      const spread = MathUtils.smoothstep(progress, 0.22, 0.88);
      const fill = MathUtils.smoothstep(progress, 0.36, 1);
      bag.visible = rise > 0;
      bag.scale.set(0.2 + 0.8 * spread, rise * (1.025 - 0.025 * fill), 0.1 + 0.9 * fill);
      bag.rotation.x = -0.6 * (1 - fill);
    },
    positionTrigger(button: HTMLButtonElement, camera: OrthographicCamera, angle: number) {
      // The handle sits on the skier's left strap. Hide the hit area when
      // that shoulder turns away, or the handle goes outside the viewport.
      handle.localToWorld(grip.set(-0.5, -6, 0)).project(camera);
      button.hidden = Math.cos(angle + 0.55) < 0.45 || Math.abs(grip.x) > 1 || Math.abs(grip.y) > 1;
      button.style.left = `${(1 + grip.x) * 50}%`;
      button.style.top = `${(1 - grip.y) * 50}%`;
    },
  };
}
