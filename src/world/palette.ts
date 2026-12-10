import * as THREE from 'three';

/** Warm, limited palette shared by every world module. */
export const C = {
  sand: '#f6dfa4',
  sandDark: '#e6c47f',
  sandLight: '#fff0c2',
  wet1: '#e0bd7c',
  wet2: '#cfa465',
  wet3: '#b98a50',
  grass: '#4cae4f',
  grassDark: '#2f8a44',
  seaA: '#58dcd0',
  seaB: '#36c0dc',
  seaC: '#27a2dc',
  seaD: '#1c85cf',
  foam: '#ffffff',
  white: '#fbf6e9',
  blue: '#2f7fe0',
  blueDark: '#1b4f9c',
  yellow: '#ffd23f',
  glass: '#7fd3f2',
  wood: '#b9803f',
  woodDark: '#8a5a2b',
  trunk: '#a8703c',
  leaf: '#2fa24a',
  leafLight: '#5cc65b',
  leafDark: '#1f7d3c',
  stone: '#9a948d',
  stoneLight: '#b9b2a8',
  red: '#ff4d4d',
  teal: '#19b5a5',
  pink: '#ff7ab8',
  orange: '#ff9a3d',
  thatch: '#d9a94b',
} as const;

/** Small deterministic PRNG so the scenery is the same on every device. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Part {
  /** Called every frame. party is 0 (day) .. 1 (dusk party). */
  update(t: number, dt: number, party: number): void;
}

/** 3-step gradient map shared by every toon material. */
const gradient = new THREE.DataTexture(
  new Uint8Array([30, 30, 36, 255, 165, 160, 160, 255, 255, 255, 255, 255]),
  3,
  1,
  THREE.RGBAFormat,
);
gradient.minFilter = THREE.NearestFilter;
gradient.magFilter = THREE.NearestFilter;
gradient.generateMipmaps = false;
gradient.needsUpdate = true;

const matCache = new Map<string, THREE.MeshToonMaterial>();

/** Cached toon material (one per colour). */
export function toon(color: string): THREE.MeshToonMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient });
    matCache.set(color, m);
  }
  return m;
}

/** Uncached toon material with extra parameters (textures, vertex colours...). */
export function toonWith(params: THREE.MeshToonMaterialParameters): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ gradientMap: gradient, ...params });
}

/** Small canvas texture with nearest filtering. */
export function pixelTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  repeat = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  draw(g);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/** Clone a geometry, bake a transform and a flat vertex colour into it (for merging). */
export function part(
  geo: THREE.BufferGeometry,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);

/** Shortcut: a unit box placed with a size. */
export function box(color: string, w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return part(BOX, color, x, y, z, 0, 0, 0, w, h, d);
}

/** Horizontal plane (y up) with a given size, positioned at x,y,z. */
export function flatPlane(w: number, d: number, x: number, y: number, z: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

export function shadowed<T extends THREE.Mesh>(m: T, cast = true, receive = true): T {
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
