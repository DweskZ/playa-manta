import * as THREE from 'three';
import { BOX, rng, type Part } from './palette';

export interface Fx extends Part {
  splash(x: number, z: number): void;
  startParty(): void;
}

const MAX = 640;
const FIREWORK_COLORS = ['#ff4d6d', '#ffd23f', '#4dd8ff', '#8dff6a', '#ff9a3d', '#c77dff', '#ffffff'];

export function createFx(scene: THREE.Scene): Fx {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const mesh = new THREE.InstancedMesh(BOX, mat, MAX);
  mesh.frustumCulled = false;
  const white = new THREE.Color('#ffffff');
  for (let i = 0; i < MAX; i++) mesh.setColorAt(i, white);
  const mArr = mesh.instanceMatrix.array as Float32Array;
  const cArr = mesh.instanceColor!.array as Float32Array;
  mArr.fill(0);
  for (let i = 0; i < MAX; i++) {
    mArr[i * 16] = mArr[i * 16 + 5] = mArr[i * 16 + 10] = 0;
    mArr[i * 16 + 15] = 1;
  }
  scene.add(mesh);

  const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
  const vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
  const life = new Float32Array(MAX), maxLife = new Float32Array(MAX);
  const size = new Float32Array(MAX), grav = new Float32Array(MAX);
  const kind = new Uint8Array(MAX);
  const cr = new Float32Array(MAX), cg = new Float32Array(MAX), cb = new Float32Array(MAX);
  let ptr = 0;
  const rand = rng(1234);
  const col = new THREE.Color();

  function spawn(x: number, y: number, z: number, ax: number, ay: number, az: number, l: number, s: number, g: number, k: number, hex: string): void {
    const i = ptr;
    ptr = (ptr + 1) % MAX;
    px[i] = x; py[i] = y; pz[i] = z;
    vx[i] = ax; vy[i] = ay; vz[i] = az;
    life[i] = maxLife[i] = l;
    size[i] = s; grav[i] = g; kind[i] = k;
    col.set(hex);
    cr[i] = col.r; cg[i] = col.g; cb[i] = col.b;
  }

  function burst(x: number, y: number, z: number, r: number, g: number, b: number): void {
    col.setRGB(r, g, b);
    const hex = '#' + col.getHexString();
    for (let n = 0; n < 40; n++) {
      const u = rand() * 2 - 1;
      const th = rand() * 6.283;
      const rr = Math.sqrt(1 - u * u);
      const sp = 3.5 + rand() * 3.5;
      spawn(x, y, z, rr * Math.cos(th) * sp, u * sp, rr * Math.sin(th) * sp, 1.1 + rand() * 0.7, 0.3, 4, 0, n % 5 === 0 ? '#ffffff' : hex);
    }
  }

  let partyLeft = 0;
  let nextRocket = 0;

  return {
    splash(x, z) {
      for (let n = 0; n < 22; n++) {
        const a = rand() * 6.283;
        const sp = 1 + rand() * 2.2;
        spawn(x, 0.2, z, Math.cos(a) * sp, 3 + rand() * 3, Math.sin(a) * sp, 0.5 + rand() * 0.35, 0.16, 16, 0, n % 3 ? '#bfeeff' : '#ffffff');
      }
    },
    startParty() {
      partyLeft = 14;
      nextRocket = 0;
    },
    update(_t, dt) {
      if (partyLeft > 0) {
        partyLeft -= dt;
        nextRocket -= dt;
        if (nextRocket <= 0 && partyLeft > 1) {
          nextRocket = 0.35 + rand() * 0.45;
          const x = -34 + rand() * 14;
          const z = -16 + rand() * 30;
          const hex = FIREWORK_COLORS[(rand() * FIREWORK_COLORS.length) | 0]!;
          spawn(x, 0.5, z, 0, 15 + rand() * 4, 0, 0.8, 0.2, 6, 1, hex);
        }
      }
      for (let i = 0; i < MAX; i++) {
        const o = i * 16;
        if (life[i]! <= 0) {
          mArr[o] = mArr[o + 5] = mArr[o + 10] = 0;
          continue;
        }
        life[i]! -= dt;
        vy[i]! -= grav[i]! * dt;
        px[i]! += vx[i]! * dt;
        py[i]! += vy[i]! * dt;
        pz[i]! += vz[i]! * dt;
        if (life[i]! <= 0) {
          if (kind[i] === 1) burst(px[i]!, py[i]!, pz[i]!, cr[i]!, cg[i]!, cb[i]!);
          mArr[o] = mArr[o + 5] = mArr[o + 10] = 0;
          continue;
        }
        if (py[i]! < 0.05 && kind[i] === 0 && vy[i]! < 0) {
          life[i] = 0;
          mArr[o] = mArr[o + 5] = mArr[o + 10] = 0;
          continue;
        }
        const f = life[i]! / maxLife[i]!;
        const s = size[i]! * (f > 0.3 ? 1 : 0.55);
        mArr[o] = mArr[o + 5] = mArr[o + 10] = s;
        mArr[o + 12] = px[i]!;
        mArr[o + 13] = py[i]!;
        mArr[o + 14] = pz[i]!;
        const bright = kind[i] === 1 ? 1 : f > 0.5 ? 1 : 0.6;
        cArr[i * 3] = cr[i]! * bright;
        cArr[i * 3 + 1] = cg[i]! * bright;
        cArr[i * 3 + 2] = cb[i]! * bright;
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}
