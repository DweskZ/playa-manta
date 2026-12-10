import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPixelatedPass } from 'three/addons/postprocessing/RenderPixelatedPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SAND, type Boat, type Point, type World } from '../contracts';
import type { Part } from './palette';
import { createTerrain } from './terrain';
import { createBuildings } from './buildings';
import { createNature } from './nature';
import { createFx } from './fx';

const SUN_DIR = new THREE.Vector3(-10, 12, 5).normalize();
const DAY = {
  sun: new THREE.Color('#ffe0a6'),
  sky: new THREE.Color('#cfeaff'),
  ground: new THREE.Color('#f2c98a'),
  bg: new THREE.Color('#8fd3f4'),
};
const DUSK = {
  sun: new THREE.Color('#ff9a62'),
  sky: new THREE.Color('#a68ae6'),
  ground: new THREE.Color('#e8949a'),
  bg: new THREE.Color('#3a2a6e'),
};

export function createWorld(container: HTMLElement): World {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch {
    throw new Error('Tu dispositivo o navegador no admite WebGL, así que no podemos mostrar la playa. Prueba con otro navegador.');
  }
  if (!renderer.getContext()) {
    throw new Error('Tu dispositivo o navegador no admite WebGL, así que no podemos mostrar la playa. Prueba con otro navegador.');
  }
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none';
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = DAY.bg.clone();

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(DAY.sky.clone(), DAY.ground.clone(), 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(DAY.sun.clone(), 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  scene.add(sun, sun.target);

  // ---------- camera ----------
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, -100, 300);
  const OFFSET = new THREE.Vector3(40, 34, 40);
  camera.position.copy(OFFSET);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  const lightRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
  const lightUp = new THREE.Vector3().crossVectors(SUN_DIR, lightRight).normalize();

  // Whole-beach framing: bounding box of the interesting area, in camera space.
  const fit = { cx: -3, cy: 6, cz: -3, w: 1, h: 1 };
  {
    const corners = new THREE.Vector3();
    let minR = Infinity, maxR = -Infinity, minU = Infinity, maxU = -Infinity;
    for (const x of [-22, 19]) for (const y of [0, 14]) for (const z of [-22, 16]) {
      corners.set(x, y, z);
      const r = corners.dot(camRight), u = corners.dot(camUp);
      minR = Math.min(minR, r); maxR = Math.max(maxR, r);
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    }
    fit.w = (maxR - minR) * 1.04;
    fit.h = (maxU - minU) * 1.04;
    fit.cx = -1.5; fit.cy = 7; fit.cz = -3;
  }

  // ---------- post processing ----------
  const composer = new EffectComposer(renderer);
  const pixelPass = new RenderPixelatedPass(3, scene, camera, { normalEdgeStrength: 0.25, depthEdgeStrength: 0.35 });
  composer.addPass(pixelPass);
  composer.addPass(new OutputPass());

  // ---------- scene parts ----------
  const parts: Part[] = [createTerrain(scene), createBuildings(scene)];
  const nature = createNature(scene);
  parts.push(nature);
  const fx = createFx(scene);
  parts.push(fx);

  // ---------- sizing ----------
  let W = 1, H = 1, pixel = 3, renderW = 1, renderH = 1;
  let shadowsOn = true;
  let pixelBoost = 0;

  const pickPixel = (w: number, h: number): number => {
    const short = Math.min(w, h);
    let p = 3;
    if (h >= 1000 || w >= 1800) p = 4;
    else if (short <= 360) p = 2;
    return Math.min(6, p + pixelBoost);
  };

  function resize(): void {
    const r = container.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    pixel = pickPixel(W, H);
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    pixelPass.setPixelSize(pixel);
    renderW = Math.max(1, (W / pixel) | 0);
    renderH = Math.max(1, (H / pixel) | 0);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  // ---------- follow ----------
  const target = new THREE.Vector3(fit.cx, fit.cy, fit.cz);
  const goal = new THREE.Vector3().copy(target);
  let viewH = 40;
  let goalViewH = 40;
  let following = false;
  let firstFrame = true;
  const snapped = new THREE.Vector3();

  function frameGoal(): void {
    const aspect = W / H;
    if (following) {
      goalViewH = aspect < 0.78 ? 17 : 22;
    } else {
      goalViewH = Math.max(fit.h, fit.w / aspect);
      goal.set(fit.cx, fit.cy, fit.cz);
    }
  }

  function snapTo(v: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, texel: number): void {
    const r = v.dot(right);
    const u = v.dot(up);
    const dr = Math.round(r / texel) * texel - r;
    const du = Math.round(u / texel) * texel - u;
    v.x += right.x * dr + up.x * du;
    v.y += right.y * dr + up.y * du;
    v.z += right.z * dr + up.z * du;
  }

  let partyTime = 0;
  let partyK = 0;
  const tmpCol = new THREE.Color();
  let shadowHalf = 0;

  // frame-rate guard
  let fpsAcc = 0;
  let fpsN = 0;
  let fpsWarm = 0;

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const proj = new THREE.Vector3();

  function setNdc(cx: number, cy: number): void {
    const r = container.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  function applyShadowToggle(on: boolean): void {
    shadowsOn = on;
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
      else if (m) m.needsUpdate = true;
    });
  }

  const world: World = {
    scene,
    render(dt, t) {
      dt = Math.min(dt, 0.1);
      // party lighting envelope
      if (partyTime > 0) partyTime = Math.max(0, partyTime - dt);
      const goalK = partyTime > 0 ? 1 : 0;
      partyK += (goalK - partyK) * (1 - Math.exp(-dt * 2.5));
      if (Math.abs(partyK - goalK) < 0.002) partyK = goalK;
      sun.color.copy(DAY.sun).lerp(DUSK.sun, partyK);
      sun.intensity = 2.6 - 0.7 * partyK;
      hemi.color.copy(DAY.sky).lerp(DUSK.sky, partyK);
      hemi.groundColor.copy(DAY.ground).lerp(DUSK.ground, partyK);
      hemi.intensity = 1.5 - 0.3 * partyK;
      (scene.background as THREE.Color).copy(DAY.bg).lerp(DUSK.bg, partyK);

      for (const p of parts) p.update(t, dt, partyK);

      // camera
      frameGoal();
      const k = 1 - Math.exp(-dt * 6);
      if (firstFrame) {
        firstFrame = false;
        target.copy(goal);
        viewH = goalViewH;
      }
      target.lerp(goal, k);
      viewH += (goalViewH - viewH) * k;
      const texel = viewH / renderH;
      const aspect = renderW / renderH;
      camera.top = viewH / 2;
      camera.bottom = -viewH / 2;
      camera.right = (viewH / 2) * aspect;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      snapped.copy(target);
      snapTo(snapped, camRight, camUp, texel);
      camera.position.copy(snapped).add(OFFSET);
      camera.updateMatrixWorld(true);

      // light follows the camera target, snapped to the shadow texel grid
      const half = Math.min(34, Math.max(15, viewH * 0.85));
      if (Math.abs(half - shadowHalf) > 0.25) {
        shadowHalf = half;
        const sc = sun.shadow.camera;
        sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
        sc.updateProjectionMatrix();
      }
      snapped.copy(target);
      snapped.y = 0;
      snapTo(snapped, lightRight, lightUp, (shadowHalf * 2) / 1024);
      sun.target.position.copy(snapped);
      sun.position.copy(snapped).addScaledVector(SUN_DIR, 50);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();

      if (shadowsOn) renderer.shadowMap.needsUpdate = true;
      composer.render(dt);

      // performance guard: shadows first, then bigger pixels
      if (dt > 0 && dt < 0.25) {
        if (fpsWarm < 90) fpsWarm++;
        else {
          fpsAcc += dt;
          fpsN++;
          if (fpsN >= 120) {
            const fps = fpsN / fpsAcc;
            fpsAcc = 0;
            fpsN = 0;
            if (fps < 30) {
              if (shadowsOn) applyShadowToggle(false);
              else if (pixelBoost < 2) {
                pixelBoost++;
                resize();
              }
              fpsWarm = 60;
            }
          }
        }
      }
    },
    follow(p: Point | null) {
      if (p) {
        following = true;
        goal.set(p.x, 0, p.z);
      } else {
        following = false;
      }
    },
    pickGround(cx, cy) {
      setNdc(cx, cy);
      if (!ray.ray.intersectPlane(groundPlane, hit)) return null;
      return {
        x: Math.min(SAND.maxX, Math.max(SAND.minX, hit.x)),
        z: Math.min(SAND.maxZ, Math.max(SAND.minZ, hit.z)),
      };
    },
    hits(cx, cy, object) {
      setNdc(cx, cy);
      return ray.intersectObject(object, true).length > 0;
    },
    project(x, y, z) {
      proj.set(x, y, z).project(camera);
      return {
        x: (proj.x * 0.5 + 0.5) * W,
        y: (-proj.y * 0.5 + 0.5) * H,
        visible: Math.abs(proj.x) <= 1.1 && Math.abs(proj.y) <= 1.1 && proj.z >= -1 && proj.z <= 1,
      };
    },
    setBoat(boat: Boat) {
      nature.setBoat(boat);
    },
    party() {
      partyTime = 8;
      fx.startParty();
    },
    splash(x, z) {
      fx.splash(x, z);
    },
  };
  void tmpCol;
  return world;
}
