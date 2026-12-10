import * as THREE from 'three';
import { SAND } from '../contracts';
import { BOX, C, flatPlane, pixelTexture, rng, toon, toonWith, type Part } from './palette';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function sandTexture(base: string, dark: string, light: string, seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  return pixelTexture(
    64,
    64,
    (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 64, 64);
      // dithered speckles, 2x2 clusters and single pixels
      for (let i = 0; i < 150; i++) {
        g.fillStyle = r() < 0.6 ? dark : light;
        const s = r() < 0.3 ? 2 : 1;
        g.fillRect((r() * 64) | 0, (r() * 64) | 0, s, s);
      }
      // faint checker dither bands
      g.fillStyle = dark;
      for (let y = 0; y < 64; y += 2) for (let x = (y / 2) % 2 ? 1 : 0; x < 64; x += 8) g.fillRect(x, y, 1, 1);
    },
    true,
  );
}

function seaTexture(): THREE.CanvasTexture {
  const r = rng(7);
  return pixelTexture(
    64,
    64,
    (g) => {
      g.fillStyle = '#d3eaf0';
      g.fillRect(0, 0, 64, 64);
      // crest lines run along z (screen up-right): broken dashes on rows of constant x
      for (let row = 0; row < 4; row++) {
        const u = row * 16 + 4 + ((r() * 6) | 0);
        let v = (r() * 10) | 0;
        while (v < 64) {
          const len = 6 + ((r() * 10) | 0);
          g.fillStyle = '#ffffff';
          g.fillRect(u, v, 2, len);
          g.fillStyle = '#b3d3e2';
          g.fillRect(u + 2, v + 1, 1, Math.max(1, len - 2));
          v += len + 5 + ((r() * 9) | 0);
        }
      }
    },
    true,
  );
}

function scaleUV(geo: THREE.PlaneGeometry, w: number, d: number, tile: number): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (d / tile));
}

export function createTerrain(scene: THREE.Scene): Part {
  // ---------- land ----------
  const sandTex = sandTexture(C.sand, C.sandDark, C.sandLight, 3);
  const sandMat = toonWith({ color: '#ffffff', map: sandTex });
  const sandW = 120;
  const sandD = 220;
  const sandGeo = flatPlane(sandW, sandD, -13.5 + sandW / 2, 0, -110 + sandD / 2);
  scaleUV(sandGeo, sandW, sandD, 8);
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.receiveShadow = true;
  scene.add(sand);

  // grass behind the hotel and further right
  const grassTex = sandTexture(C.grass, C.grassDark, '#6cc863', 11);
  const grassGeo = flatPlane(150, 100, -9 + 75, 0.01, -14 - 50);
  scaleUV(grassGeo, 150, 100, 8);
  const grass = new THREE.Mesh(grassGeo, toonWith({ color: '#ffffff', map: grassTex }));
  grass.receiveShadow = true;
  scene.add(grass);

  // hotel patio (flat pavers)
  const patioTex = pixelTexture(
    32,
    32,
    (g) => {
      g.fillStyle = '#e9dcc0';
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = '#cdbd9c';
      g.fillRect(0, 0, 32, 1);
      g.fillRect(0, 16, 32, 1);
      g.fillRect(0, 0, 1, 32);
      g.fillRect(16, 0, 1, 32);
    },
    true,
  );
  const patioGeo = flatPlane(24, 3.6, 0, 0.02, -14 + 1.8 - 0.1);
  scaleUV(patioGeo, 24, 3.6, 3);
  const patio = new THREE.Mesh(patioGeo, toonWith({ color: '#ffffff', map: patioTex }));
  patio.receiveShadow = true;
  scene.add(patio);

  // ---------- sea ----------
  const seaTex = seaTexture();
  const bands: Array<[number, number, string, string]> = [
    [-13.6, -19, C.seaA, '#c6706e'],
    [-19, -27, C.seaB, '#8a5cb0'],
    [-27, -46, C.seaC, '#5a4aa8'],
    [-46, -170, C.seaD, '#40358f'],
  ];
  const seaMats: Array<{ mat: THREE.MeshToonMaterial; base: THREE.Color; dusk: THREE.Color }> = [];
  for (const [x0, x1, col, dusk] of bands) {
    const w = x0 - x1;
    const geo = flatPlane(w, 300, (x0 + x1) / 2, -0.12, 0);
    scaleUV(geo, w, 300, 8);
    const mat = toonWith({ color: col, map: seaTex });
    seaMats.push({ mat, base: new THREE.Color(col), dusk: new THREE.Color(dusk) });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---------- wet sand strip (stepped) ----------
  const WET_CELLS = 64;
  const wetLayers = [
    { col: C.wet3, edge: -12.2, y: 0.008 },
    { col: C.wet2, edge: -11.3, y: 0.014 },
    { col: C.wet1, edge: -10.5, y: 0.02 },
  ];
  const wetMeshes: THREE.InstancedMesh[] = [];
  const wetJitter: number[] = [];
  const rj = rng(21);
  for (let i = 0; i < WET_CELLS; i++) wetJitter.push(Math.round((rj() - 0.5) * 6) * 0.15);
  for (const L of wetLayers) {
    const im = new THREE.InstancedMesh(BOX, toon(L.col), WET_CELLS);
    im.receiveShadow = true;
    im.frustumCulled = false;
    scene.add(im);
    wetMeshes.push(im);
  }
  let lastTide = 99;
  const cellD = 1.5;
  const wetZ0 = -47;
  function writeWet(tide: number): void {
    wetLayers.forEach((L, li) => {
      const im = wetMeshes[li]!;
      for (let i = 0; i < WET_CELLS; i++) {
        const edge = L.edge + wetJitter[(i + li * 7) % WET_CELLS]! + tide * 0.3;
        dummy.position.set((edge - 13.5) / 2, L.y, wetZ0 + i * cellD);
        dummy.scale.set(edge + 13.5, 0.012, cellD + 0.02);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- foam ----------
  const foamMat = new THREE.MeshBasicMaterial({ color: C.foam });
  const ROWS = 3;
  const PER = 62;
  const foamRows = new THREE.InstancedMesh(BOX, foamMat, ROWS * PER);
  foamRows.frustumCulled = false;
  scene.add(foamRows);
  const rim = new THREE.InstancedMesh(BOX, foamMat, PER);
  rim.frustumCulled = false;
  scene.add(rim);
  const fz: number[] = [];
  const fj: number[] = [];
  const fl: number[] = [];
  const rf = rng(5);
  for (let i = 0; i < PER; i++) {
    fz.push(-46 + i * 1.5 + rf() * 0.3);
    fj.push(rf());
    fl.push(0.9 + rf() * 0.9);
  }

  // ---------- sparkles ----------
  const SP = 44;
  const sparkles = new THREE.InstancedMesh(BOX, new THREE.MeshBasicMaterial({ color: '#ffffff' }), SP);
  sparkles.frustumCulled = false;
  scene.add(sparkles);
  const spPhase: number[] = [];
  const spPeriod: number[] = [];
  const rs = rng(9);
  for (let i = 0; i < SP; i++) {
    spPhase.push(rs() * 10);
    spPeriod.push(1.3 + rs() * 1.4);
  }
  const hash = (a: number, b: number): number => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // ---------- flat decoration (inside the walkable sand) ----------
  const rd = rng(33);
  const inSand = (): { x: number; z: number } => ({
    x: SAND.minX + 1.5 + rd() * (SAND.maxX - SAND.minX - 3),
    z: SAND.minZ + 1 + rd() * (SAND.maxZ - SAND.minZ - 2),
  });
  const placeMany = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    n: number,
    fn: (i: number, d: THREE.Object3D) => void,
    colors?: string[],
  ): void => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.receiveShadow = true;
    for (let i = 0; i < n; i++) {
      fn(i, dummy);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      if (colors) im.setColorAt(i, tmpColor.set(colors[i % colors.length]!));
    }
    scene.add(im);
  };
  const resetDummy = (): void => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
  };
  // shells
  placeMany(
    BOX,
    toon('#ffffff'),
    22,
    (i, d) => {
      const p = inSand();
      resetDummy();
      d.position.set(p.x, 0.04, p.z);
      d.rotation.y = rd() * 6.28;
      d.scale.set(0.2, 0.07, 0.15);
    },
    ['#ffd3e0', '#ffffff', '#ffb38a', '#fff0c2'],
  );
  // pebbles
  placeMany(
    BOX,
    toon('#ffffff'),
    26,
    (i, d) => {
      const p = inSand();
      resetDummy();
      d.position.set(p.x, 0.04, p.z);
      d.rotation.y = rd() * 6.28;
      const s = 0.12 + rd() * 0.16;
      d.scale.set(s, 0.08, s * 0.8);
    },
    ['#9a948d', '#b9b2a8', '#7d7770'],
  );
  // footprints
  const printCount = 4 * 12;
  const trails = [
    { x: -9, z: -6, a: 0.7 },
    { x: -6, z: 8, a: -0.5 },
    { x: 4, z: 12, a: 2.2 },
    { x: 12, z: -2, a: 3.6 },
  ];
  placeMany(
    BOX,
    toon('#d3ac6a'),
    printCount,
    (i, d) => {
      const tr = trails[(i / 12) | 0]!;
      const k = i % 12;
      const side = k % 2 ? 1 : -1;
      const fx = Math.cos(tr.a);
      const fzv = Math.sin(tr.a);
      resetDummy();
      d.position.set(tr.x + fx * k * 0.75 - fzv * side * 0.18, 0.03, tr.z + fzv * k * 0.75 + fx * side * 0.18);
      d.rotation.y = -tr.a;
      d.scale.set(0.38, 0.03, 0.2);
    },
  );
  // towels
  const towelTex = pixelTexture(16, 16, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#c9c9c9';
    for (let x = 2; x < 16; x += 4) g.fillRect(x, 0, 2, 16);
  });
  const towelMat = toonWith({ color: '#ffffff', map: towelTex });
  const towelPos = [
    [-6, 2],
    [6, -4],
    [9, 8],
    [-3, -8],
    [12, 11],
  ];
  placeMany(
    BOX,
    towelMat,
    towelPos.length,
    (i, d) => {
      resetDummy();
      d.position.set(towelPos[i]![0]!, 0.035, towelPos[i]![1]!);
      d.rotation.y = rd() * 3;
      d.scale.set(0.9, 0.05, 1.8);
    },
    [C.red, C.yellow, C.teal, C.pink, C.blue],
  );

  // ---------- update ----------
  const SQ = 8;
  return {
    update(t, _dt, party) {
      // stepped sea scroll toward the shore
      seaTex.offset.x = -Math.floor(t * 3) / 64;
      seaTex.offset.y = Math.floor(t * 1.2) / 64;
      for (const s of seaMats) s.mat.color.copy(s.base).lerp(s.dusk, party * 0.55);

      const tide = Math.round(Math.sin(t * 0.3) * 2);
      if (tide !== lastTide) {
        lastTide = tide;
        writeWet(tide);
      }

      for (let r = 0; r < ROWS; r++) {
        for (let i = 0; i < PER; i++) {
          const p = (t * 0.12 + r / ROWS + fj[i]! * 0.25) % 1;
          const e = 1 - (1 - p) * (1 - p);
          const x = Math.round((-13.7 - 9 * (1 - e)) * SQ) / SQ;
          const fade = p < 0.12 ? p / 0.12 : p > 0.8 ? (1 - p) / 0.2 : 1;
          const f = Math.ceil(fade * 4) / 4;
          dummy.position.set(x, 0.03, fz[i]!);
          dummy.scale.set(0.35 + 0.1 * r, 0.04, fl[i]! * f);
          dummy.updateMatrix();
          foamRows.setMatrixAt(r * PER + i, dummy.matrix);
        }
      }
      foamRows.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < PER; i++) {
        const w = Math.round(Math.sin(t * 0.8 + i * 0.7) * 2) * 0.14;
        dummy.position.set(-13.35 + w + wetJitter[i]! * 0.3, 0.035, fz[i]!);
        dummy.scale.set(0.42, 0.04, 1.65);
        dummy.updateMatrix();
        rim.setMatrixAt(i, dummy.matrix);
      }
      rim.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < SP; i++) {
        const c = (t + spPhase[i]!) / spPeriod[i]!;
        const ci = Math.floor(c);
        const f = c - ci;
        const on = f < 0.45 ? Math.ceil(Math.sin((f / 0.45) * Math.PI) * 3) / 3 : 0;
        dummy.position.set(-16 - hash(i, ci) * 34, -0.05, -34 + hash(ci, i + 3) * 70);
        const s = 0.28 * on;
        dummy.scale.set(s * 1.6, 0.03, s * 0.6);
        dummy.updateMatrix();
        sparkles.setMatrixAt(i, dummy.matrix);
      }
      sparkles.instanceMatrix.needsUpdate = true;
    },
  };
}
