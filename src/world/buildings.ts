import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOX, C, box, part, pixelTexture, toon, toonWith, type Part } from './palette';

const dummy = new THREE.Object3D();
const warm = new THREE.Color('#ffc94d');

function glassTexture(): THREE.CanvasTexture {
  return pixelTexture(16, 16, (g) => {
    g.fillStyle = C.glass;
    g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#b4ecfb';
    g.fillRect(1, 1, 6, 6);
    g.fillRect(9, 9, 6, 6);
    g.fillStyle = '#e9fbff';
    g.fillRect(7, 0, 2, 16);
    g.fillRect(0, 7, 16, 2);
  });
}

function signTexture(): THREE.CanvasTexture {
  return pixelTexture(960, 128, (g) => {
    g.fillStyle = C.blueDark;
    g.fillRect(0, 0, 960, 128);
    g.strokeStyle = C.yellow;
    g.lineWidth = 8;
    g.strokeRect(8, 8, 944, 112);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = 'PLAYA MURCIÉLAGO';
    g.font = '900 84px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
    const w = g.measureText(text).width;
    const k = Math.min(1, 840 / w);
    g.save();
    g.translate(480, 68);
    g.scale(k, 1);
    g.fillStyle = '#0e2d63';
    g.fillText(text, 4, 5);
    g.fillStyle = '#ffffff';
    g.fillText(text, 0, 0);
    g.restore();
    // little suns on both ends
    g.fillStyle = C.yellow;
    for (const x of [58, 902]) {
      g.fillRect(x - 14, 50, 28, 28);
      g.fillRect(x - 4, 38, 8, 6);
      g.fillRect(x - 4, 84, 8, 6);
      g.fillRect(x - 26, 60, 6, 8);
      g.fillRect(x + 20, 60, 6, 8);
    }
  });
}

function woodTexture(): THREE.CanvasTexture {
  return pixelTexture(
    16,
    16,
    (g) => {
      g.fillStyle = '#c98f50';
      g.fillRect(0, 0, 16, 16);
      for (let x = 0; x < 16; x += 4) {
        g.fillStyle = '#9d6a36';
        g.fillRect(x, 0, 1, 16);
        g.fillStyle = '#dca566';
        g.fillRect(x + 2, 3, 1, 5);
      }
    },
    true,
  );
}

function thatchTexture(): THREE.CanvasTexture {
  return pixelTexture(
    16,
    16,
    (g) => {
      g.fillStyle = C.thatch;
      g.fillRect(0, 0, 16, 16);
      for (let x = 0; x < 16; x += 2) {
        g.fillStyle = x % 4 ? '#b98a35' : '#ecc668';
        g.fillRect(x, 0, 1, 16);
        g.fillStyle = '#8f6a28';
        g.fillRect(x, (x * 5) % 16, 1, 3);
      }
    },
    true,
  );
}

function stripeTexture(a: string, b: string): THREE.CanvasTexture {
  return pixelTexture(
    16,
    16,
    (g) => {
      g.fillStyle = a;
      g.fillRect(0, 0, 16, 16);
      g.fillStyle = b;
      for (let x = 0; x < 16; x += 4) g.fillRect(x, 0, 2, 16);
    },
    true,
  );
}

export function createBuildings(scene: THREE.Scene): Part {
  const FRONT = -14;
  const BACK = -21;
  const HW = 11;
  const H = 12;
  const whiteMat = toon(C.white);

  // ---------- hotel body ----------
  const body = new THREE.Mesh(new THREE.BoxGeometry(HW * 2, H, FRONT - BACK), whiteMat);
  body.position.set(0, H / 2, (FRONT + BACK) / 2);
  body.castShadow = true;
  body.receiveShadow = true;
  scene.add(body);

  // cornice, roof props, corner pillars (merged, vertex coloured)
  const trim = mergeGeometries([
    box(C.white, HW * 2 + 0.6, 0.8, FRONT - BACK + 0.6, 0, H + 0.2, (FRONT + BACK) / 2),
    box(C.blue, HW * 2 + 0.7, 0.3, FRONT - BACK + 0.7, 0, H - 0.3, (FRONT + BACK) / 2),
    box(C.blue, 0.7, H, 0.7, -HW, H / 2, FRONT),
    box(C.blue, 0.7, H, 0.7, HW, H / 2, FRONT),
    box(C.blueDark, HW * 2 + 0.2, 0.28, 0.3, 0, 5.35, FRONT + 0.05),
    box(C.blueDark, HW * 2 + 0.2, 0.28, 0.3, 0, 3.15, FRONT + 0.05),
    // rooftop: tank, AC units, flag pole
    part(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 8), '#cfd8dc', -6, H + 1.35, -18),
    part(new THREE.ConeGeometry(1.0, 0.6, 8), C.blueDark, -6, H + 2.4, -18),
    box('#dfe6e9', 1.8, 0.9, 1.2, 4, H + 1.0, -19),
    box('#dfe6e9', 1.8, 0.9, 1.2, 7, H + 1.0, -17),
    part(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 5), '#ffffff', 9.5, H + 2.8, -16),
    box(C.yellow, 1.5, 0.3, 0.05, 10.3, H + 4.4, -16),
    box('#2f5fd0', 1.5, 0.15, 0.05, 10.3, H + 4.18, -16),
    box(C.red, 1.5, 0.15, 0.05, 10.3, H + 4.03, -16),
  ])!;
  const trimMesh = new THREE.Mesh(trim, toonWith({ vertexColors: true }));
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  scene.add(trimMesh);

  // ---------- sign ----------
  const signTex = signTexture();
  const signMats = [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? toonWith({ color: '#ffffff', map: signTex }) : toon(C.blueDark)));
  const sign = new THREE.Mesh(new THREE.BoxGeometry(15, 2, 0.3), signMats);
  sign.position.set(0, 4.25, FRONT + 0.1);
  sign.castShadow = true;
  scene.add(sign);

  // ---------- windows ----------
  const glassMat = toonWith({ color: '#ffffff', map: glassTexture(), emissive: '#000000' });
  const frameMat = toon(C.blueDark);
  const win: Array<{ x: number; y: number; z: number; side: boolean }> = [];
  for (const x of [-7.2, -3.6, 3.6, 7.2]) win.push({ x, y: 1.6, z: FRONT, side: false });
  for (const y of [7.0, 10.2]) for (const x of [-9, -5.4, -1.8, 1.8, 5.4, 9]) win.push({ x, y, z: FRONT, side: false });
  for (const y of [1.6, 7.0, 10.2]) for (const z of [-19.2, -15.8]) win.push({ x: HW, y, z, side: true });
  const frames = new THREE.InstancedMesh(BOX, frameMat, win.length);
  const glass = new THREE.InstancedMesh(BOX, glassMat, win.length);
  win.forEach((w, i) => {
    dummy.rotation.set(0, w.side ? Math.PI / 2 : 0, 0);
    const nx = w.side ? 1 : 0;
    const nz = w.side ? 0 : 1;
    dummy.position.set(w.x + nx * 0.04, w.y, w.z + nz * 0.04);
    dummy.scale.set(1.9, 2.1, 0.12);
    dummy.updateMatrix();
    frames.setMatrixAt(i, dummy.matrix);
    dummy.position.set(w.x + nx * 0.1, w.y, w.z + nz * 0.1);
    dummy.scale.set(1.5, 1.7, 0.12);
    dummy.updateMatrix();
    glass.setMatrixAt(i, dummy.matrix);
  });
  scene.add(frames, glass);

  // entrance door + striped awning
  const door = new THREE.Mesh(BOX, glassMat);
  door.scale.set(2.8, 2.5, 0.14);
  door.position.set(0, 1.3, FRONT + 0.08);
  scene.add(door);
  const doorFrame = new THREE.Mesh(BOX, frameMat);
  doorFrame.scale.set(3.2, 2.8, 0.1);
  doorFrame.position.set(0, 1.4, FRONT + 0.03);
  scene.add(doorFrame);
  const awning = new THREE.Mesh(BOX, toonWith({ color: '#ffffff', map: stripeTexture(C.blue, '#ffffff') }));
  awning.scale.set(5, 0.15, 1.7);
  awning.position.set(0, 3.0, FRONT + 0.85);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  scene.add(awning);

  // ---------- balconies (one merged geometry, instanced) ----------
  const balconyGeo = mergeGeometries([
    box(C.blue, 3.1, 0.22, 1.3, 0, 0, 0.65),
    box(C.white, 3.1, 0.12, 0.08, 0, 0.9, 1.26),
    box(C.white, 0.08, 0.12, 1.3, -1.5, 0.9, 0.65),
    box(C.white, 0.08, 0.12, 1.3, 1.5, 0.9, 0.65),
    ...[-1.4, -0.7, 0, 0.7, 1.4].map((x) => box(C.white, 0.06, 0.8, 0.06, x, 0.5, 1.26)),
    box(C.white, 0.06, 0.8, 0.06, -1.5, 0.5, 0.3),
    box(C.white, 0.06, 0.8, 0.06, -1.5, 0.5, 0.95),
    box(C.white, 0.06, 0.8, 0.06, 1.5, 0.5, 0.3),
    box(C.white, 0.06, 0.8, 0.06, 1.5, 0.5, 0.95),
  ])!;
  const balconies: Array<{ x: number; y: number; z: number; ry: number }> = [];
  for (const y of [5.55, 8.75]) for (const x of [-9, -5.4, -1.8, 1.8, 5.4, 9]) balconies.push({ x, y, z: FRONT, ry: 0 });
  for (const y of [5.55, 8.75]) for (const z of [-19.2, -15.8]) balconies.push({ x: HW, y, z, ry: Math.PI / 2 });
  const balc = new THREE.InstancedMesh(balconyGeo, toonWith({ vertexColors: true }), balconies.length);
  balc.castShadow = true;
  balc.receiveShadow = true;
  balconies.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balc.setMatrixAt(i, dummy.matrix);
  });
  scene.add(balc);

  // ---------- kiosk (palm thatch) ----------
  const kx = 14.8;
  const kz = -12.05;
  const kiosk = new THREE.Group();
  kiosk.position.set(kx, 0, kz);
  const wood = toonWith({ color: '#ffffff', map: woodTexture() });
  const kBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.3), wood);
  kBody.position.y = 1.2;
  kiosk.add(kBody);
  const hatchGeo = mergeGeometries([
    box('#3a2a1e', 2.2, 1.0, 0.12, 0, 1.5, 1.15),
    box(C.yellow, 2.7, 0.14, 0.6, 0, 0.95, 1.4),
    box(C.blue, 0.2, 2.4, 0.2, -1.55, 1.2, 1.1),
    box(C.blue, 0.2, 2.4, 0.2, 1.55, 1.2, 1.1),
    part(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 8), '#6d4c41', -2.2, 0.4, 0.9),
    part(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8), C.red, 0.9, 0.25, 2.1),
    part(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8), C.teal, -0.3, 0.25, 2.2),
  ])!;
  kiosk.add(new THREE.Mesh(hatchGeo, toonWith({ vertexColors: true })));
  const roofTex = thatchTexture();
  roofTex.repeat.set(4, 1);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.7, 4, 1), toonWith({ color: '#ffffff', map: roofTex }));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.02, 1, 0.78);
  roof.position.y = 2.4 + 0.85;
  kiosk.add(roof);
  const kSignTex = pixelTexture(256, 64, (g) => {
    g.fillStyle = C.red;
    g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 248, 56);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 38px "Arial Black", Impact, Arial, sans-serif';
    g.fillText('CEVICHES', 128, 34);
  });
  const kSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), toonWith({ color: '#ffffff', map: kSignTex }));
  kSign.position.set(0, 2.1, 1.18);
  kiosk.add(kSign);
  kiosk.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(kiosk);

  // ---------- fence ----------
  const fz = -10.4;
  const fx = 16.6;
  const posts: Array<[number, number]> = [];
  const rails: Array<{ x: number; z: number; len: number; ry: number }> = [];
  const addRun = (x0: number, z0: number, x1: number, z1: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) posts.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
    rails.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, len, ry: Math.atan2(-(z1 - z0), x1 - x0) });
  };
  addRun(-12.4, fz, -3, fz);
  addRun(3, fz, fx, fz);
  addRun(fx, fz, fx, 14.4);
  const postMesh = new THREE.InstancedMesh(BOX, toon('#e9c486'), posts.length);
  posts.forEach((p, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(p[0], 0.45, p[1]);
    dummy.scale.set(0.16, 0.9, 0.16);
    dummy.updateMatrix();
    postMesh.setMatrixAt(i, dummy.matrix);
  });
  const railMesh = new THREE.InstancedMesh(BOX, toon('#d9a35c'), rails.length * 2);
  rails.forEach((r, i) => {
    [0.38, 0.72].forEach((y, j) => {
      dummy.position.set(r.x, y, r.z);
      dummy.rotation.set(0, r.ry, 0);
      dummy.scale.set(r.len, 0.08, 0.06);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i * 2 + j, dummy.matrix);
    });
  });
  postMesh.castShadow = railMesh.castShadow = true;
  postMesh.receiveShadow = railMesh.receiveShadow = true;
  scene.add(postMesh, railMesh);

  return {
    update(_t, _dt, party) {
      glassMat.emissive.setRGB(0, 0, 0).lerp(warm, party);
      glassMat.emissiveIntensity = 0.95;
    },
  };
}
