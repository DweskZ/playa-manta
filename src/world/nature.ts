import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOAT_GOAL, type Boat } from '../contracts';
import { BOX, C, box, part, rng, toon, toonWith, type Part } from './palette';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function palmTrunk(h: number, lean: number): THREE.BufferGeometry {
  const segs: THREE.BufferGeometry[] = [];
  const N = 7;
  const at = (s: number): [number, number] => [lean * s * s, h * s];
  for (let i = 0; i < N; i++) {
    const [x0, y0] = at(i / N);
    const [x1, y1] = at((i + 1) / N);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ang = Math.atan2(x1 - x0, y1 - y0);
    const r0 = 0.3 - i * 0.02;
    segs.push(part(new THREE.CylinderGeometry(r0 - 0.02, r0, len + 0.02, 6), i % 2 ? C.trunk : '#8f5e30', (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, -ang));
  }
  return mergeGeometries(segs)!;
}

function palmFronds(h: number, lean: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const topX = lean;
  const n = 8;
  for (let f = 0; f < n; f++) {
    const yaw = (f / n) * Math.PI * 2 + (f % 2) * 0.2;
    let px = 0;
    let py = 0;
    let a = 0.35 + (f % 2) * 0.2;
    const segGeos: THREE.BufferGeometry[] = [];
    for (let j = 0; j < 4; j++) {
      const len = 0.85;
      const cx = px + (Math.cos(a) * len) / 2;
      const cy = py + (Math.sin(a) * len) / 2;
      const w = 0.62 - j * 0.1;
      segGeos.push(part(BOX, j % 2 ? C.leafLight : C.leaf, cx, cy, 0, 0, 0, a, len, 0.07, w));
      px += Math.cos(a) * len;
      py += Math.sin(a) * len;
      a -= 0.38 + j * 0.12;
    }
    const merged = mergeGeometries(segGeos)!;
    merged.rotateY(yaw);
    merged.translate(topX, h, 0);
    parts.push(merged);
  }
  parts.push(part(new THREE.IcosahedronGeometry(0.2, 0), '#5a3a1c', topX + 0.15, h - 0.2, 0.1));
  parts.push(part(new THREE.IcosahedronGeometry(0.2, 0), '#5a3a1c', topX - 0.12, h - 0.22, -0.12));
  return mergeGeometries(parts)!;
}

function boatOutline(hw: number, stern: number, bow: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-hw * 0.85, stern);
  s.lineTo(hw * 0.85, stern);
  s.lineTo(hw, stern + (bow - stern) * 0.35);
  s.quadraticCurveTo(hw * 0.85, bow - 0.9, 0, bow);
  s.quadraticCurveTo(-hw * 0.85, bow - 0.9, -hw, stern + (bow - stern) * 0.35);
  s.closePath();
  return s;
}

function extrudeDown(shape: THREE.Shape, depth: number, y: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.rotateX(Math.PI / 2); // shape y -> world z, extrusion goes down
  g.translate(0, y, 0);
  return g;
}

export interface Nature extends Part {
  setBoat(boat: Boat): void;
}

export function createNature(scene: THREE.Scene): Nature {
  const r = rng(77);

  // ---------- palms ----------
  const palmSpots: Array<[number, number, number]> = [
    [-12.8, -11.6, 7.2],
    [-10.4, -12.4, 6.2],
    [12.0, -10.9, 5.8],
    [18.6, -11.5, 7.6],
    [21.5, -14.5, 8.4],
    [-14, -18, 7.8],
    [-6, -26, 8.4],
    [6, -27, 7.4],
    [24, -22, 8.6],
    [30, -14, 7.8],
    [-11.5, -23, 7.0],
  ];
  const palmGeoH = 7;
  const trunkGeo = palmTrunk(palmGeoH, 1.4);
  const frondGeo = palmFronds(palmGeoH, 1.4);
  const trunks = new THREE.InstancedMesh(trunkGeo, toonWith({ vertexColors: true }), palmSpots.length);
  const fronds = new THREE.InstancedMesh(frondGeo, toonWith({ vertexColors: true }), palmSpots.length);
  trunks.castShadow = fronds.castShadow = true;
  trunks.receiveShadow = fronds.receiveShadow = true;
  trunks.frustumCulled = fronds.frustumCulled = false;
  const palmYaw = palmSpots.map(() => r() * 6.28);
  const palmPhase = palmSpots.map(() => r() * 6.28);
  scene.add(trunks, fronds);

  // ---------- parasols ----------
  const parasolSpots: Array<[number, number, string]> = [
    [-9.6, -11.3, C.red],
    [-6.3, -11.9, C.yellow],
    [6.6, -11.7, C.teal],
    [9.6, -11.2, C.pink],
  ];
  const canopyA: THREE.BufferGeometry[] = [];
  const canopyB: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const wedge = new THREE.ConeGeometry(1.55, 0.75, 1, 1, true, (k * Math.PI) / 4, Math.PI / 4);
    wedge.translate(0, 2.55, 0);
    (k % 2 ? canopyB : canopyA).push(part(wedge, '#ffffff'));
  }
  const dsided = { side: THREE.DoubleSide, vertexColors: true } as const;
  const canA = new THREE.InstancedMesh(mergeGeometries(canopyA)!, toonWith({ ...dsided }), parasolSpots.length);
  const canB = new THREE.InstancedMesh(mergeGeometries(canopyB)!, toonWith({ ...dsided }), parasolSpots.length);
  const poles = new THREE.InstancedMesh(
    mergeGeometries([part(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 5), '#e8e0d0', 0, 1.4, 0), part(new THREE.SphereGeometry(0.1, 5, 4), C.yellow, 0, 2.95, 0)])!,
    toonWith({ vertexColors: true }),
    parasolSpots.length,
  );
  parasolSpots.forEach((p, i) => {
    dummy.position.set(p[0], 0, p[1]);
    dummy.rotation.set(0.05, i * 1.3, -0.06);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    canA.setMatrixAt(i, dummy.matrix);
    canB.setMatrixAt(i, dummy.matrix);
    poles.setMatrixAt(i, dummy.matrix);
    canA.setColorAt(i, tmpColor.set(p[2]));
    canB.setColorAt(i, tmpColor.set('#ffffff'));
  });
  for (const m of [canA, canB, poles]) {
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---------- stones & tufts ----------
  const stoneSpots: Array<[number, number, number]> = [];
  for (let i = 0; i < 9; i++) stoneSpots.push([-12.8 + r() * 0.9, -9.5 + i * 3.1 + r(), 0.25 + r() * 0.35]);
  for (let i = 0; i < 8; i++) stoneSpots.push([-13.8 - r() * 3, -12 + i * 4.5 + r(), 0.3 + r() * 0.5]);
  for (let i = 0; i < 12; i++) stoneSpots.push([17.2 + r() * 1.2, -9 + i * 2.1 + r(), 0.2 + r() * 0.3]);
  for (let i = 0; i < 8; i++) stoneSpots.push([-10 + i * 3.6 + r(), 15.2 + r() * 1.4, 0.2 + r() * 0.3]);
  for (let i = 0; i < 6; i++) stoneSpots.push([-11 + i * 4.5 + r(), -10.9 - r() * 0.4, 0.2 + r() * 0.25]);
  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), toon('#ffffff'), stoneSpots.length);
  stoneSpots.forEach((s, i) => {
    dummy.position.set(s[0], s[2] * 0.3, s[1]);
    dummy.rotation.set(r() * 3, r() * 3, r() * 3);
    dummy.scale.set(s[2] * 1.3, s[2] * 0.8, s[2]);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    stones.setColorAt(i, tmpColor.set(i % 3 === 0 ? C.stone : i % 3 === 1 ? C.stoneLight : '#7d7770'));
  });
  stones.castShadow = true;
  stones.receiveShadow = true;
  scene.add(stones);

  const tuftN = 70;
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.6, 4), toon('#ffffff'), tuftN);
  for (let i = 0; i < tuftN; i++) {
    const side = i % 3;
    const x = side === 0 ? 17.4 + r() * 4 : side === 1 ? -9 + r() * 28 : 17 + r() * 8;
    const z = side === 0 ? -9 + r() * 24 : side === 1 ? 15.5 + r() * 3 : 15 + r() * 8;
    dummy.position.set(x, 0.28, z);
    dummy.rotation.set(0, r() * 3, 0);
    dummy.scale.set(1, 0.7 + r() * 0.8, 1);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
    tufts.setColorAt(i, tmpColor.set(i % 2 ? C.leaf : C.leafLight));
  }
  tufts.receiveShadow = true;
  scene.add(tufts);

  // ---------- boat ----------
  const boat = new THREE.Group();
  const bow = 2.9;
  const stern = -2.5;
  const hull = mergeGeometries([
    part(extrudeDown(boatOutline(1.05, stern, bow), 0.55, 0.5), C.blue),
    part(extrudeDown(boatOutline(1.2, stern, bow), 0.12, 0.62), C.blueDark),
  ])!;
  const ring = (hw: number, inner: number): THREE.Shape => {
    const s = boatOutline(hw, stern, bow);
    s.holes.push(boatOutline(inner, stern + 0.2, bow - 0.35));
    return s;
  };
  const upper = mergeGeometries([
    part(extrudeDown(ring(1.25, 1.0), 0.4, 1.02), C.yellow),
    part(extrudeDown(ring(1.28, 1.02), 0.1, 1.12), '#ffffff'),
    part(extrudeDown(boatOutline(1.0, stern + 0.2, bow - 0.35), 0.06, 0.58), C.woodDark),
    box(C.wood, 2.1, 0.12, 0.35, 0, 0.95, -1.2),
    box(C.wood, 2.1, 0.12, 0.35, 0, 0.95, 1.5),
    box('#34383d', 0.5, 0.6, 0.5, 0, 0.9, stern - 0.1),
    part(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 5), C.woodDark, 0, 2.3, 2.1),
    box(C.red, 0.5, 0.3, 0.04, 0.28, 3.4, 2.1),
  ])!;
  const hullMesh = new THREE.Mesh(hull, toonWith({ vertexColors: true }));
  const upperMesh = new THREE.Mesh(upper, toonWith({ vertexColors: true }));
  hullMesh.castShadow = upperMesh.castShadow = true;
  hullMesh.receiveShadow = upperMesh.receiveShadow = true;
  boat.add(hullMesh, upperMesh);

  const fishGeo = mergeGeometries([
    part(new THREE.SphereGeometry(0.5, 8, 6), '#3d6a96', 0, 0.02, 0, 0, 0, 0, 1.0, 0.36, 0.36),
    part(new THREE.SphereGeometry(0.5, 8, 4), '#e8f1f5', 0.02, -0.06, 0, 0, 0, 0, 0.9, 0.22, 0.3),
    part(new THREE.ConeGeometry(0.2, 0.34, 4), '#2c4d70', -0.55, 0.02, 0, 0, 0, Math.PI / 2, 1, 1, 0.3),
    box(C.yellow, 0.22, 0.12, 0.04, 0.05, 0.2, 0),
    box(C.yellow, 0.3, 0.03, 0.03, 0.0, 0.0, 0),
  ])!;
  const MAXFISH = 14;
  const fish = new THREE.InstancedMesh(fishGeo, toonWith({ vertexColors: true }), MAXFISH);
  fish.castShadow = true;
  fish.count = 0;
  fish.frustumCulled = false;
  const rf = rng(4);
  for (let i = 0; i < MAXFISH; i++) {
    const row = i >> 1;
    const col = i & 1;
    dummy.position.set(col ? 0.36 : -0.36 + (rf() - 0.5) * 0.15, 0.7 + (row % 2) * 0.12, -1.55 + row * 0.5);
    dummy.rotation.set((rf() - 0.5) * 0.3, (rf() - 0.5) * 0.9, (rf() - 0.5) * 0.4);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fish.setMatrixAt(i, dummy.matrix);
  }
  boat.add(fish);
  boat.position.set(-17, 0, 2);
  boat.rotation.y = 0.12;
  scene.add(boat);

  const nPalm = palmSpots.length;
  return {
    setBoat(b: Boat) {
      const goal = Math.max(1, b.goal || BOAT_GOAL);
      let n = Math.round((Math.max(0, b.count) / goal) * MAXFISH);
      if (b.count > 0 && n === 0) n = 1;
      fish.count = Math.min(MAXFISH, n);
    },
    update(t) {
      for (let i = 0; i < nPalm; i++) {
        const s = palmSpots[i]!;
        const k = s[2] / palmGeoH;
        dummy.position.set(s[0], 0, s[1]);
        dummy.rotation.set(Math.sin(t * 1.1 + palmPhase[i]!) * 0.025, palmYaw[i]!, Math.sin(t * 0.9 + palmPhase[i]! * 1.7) * 0.035);
        dummy.scale.set(k, k, k);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        fronds.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      fronds.instanceMatrix.needsUpdate = true;
      boat.position.y = Math.round(Math.sin(t * 1.3) * 5) * 0.012 - 0.12;
      boat.rotation.z = Math.round(Math.sin(t * 0.9) * 3) * 0.01;
      boat.rotation.x = Math.round(Math.sin(t * 0.7 + 1) * 3) * 0.008;
    },
  };
}
