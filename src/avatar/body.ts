import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAIRS, type Hair, type Look } from '../contracts';
import { makeToon } from './shared';
import { BLACK_CLOTH, capTexture, clothColor, type Face, faceTexture, shirtTexture, strawTexture } from './textures';

type V3 = [number, number, number];

const SKINS = [
  { skin: '#f3bd8f', blush: '#f09a86' },
  { skin: '#dd9a62', blush: '#e07a5f' },
  { skin: '#b87443', blush: '#c25b46' },
  { skin: '#84502f', blush: '#a1483a' },
];
const HAIR_COLORS = ['#3a2218', '#17131a', '#7a4423', '#b5742f'];

// --- Geometry, shared by every avatar -----------------------------------------
const ball = (r: number, scale: V3 = [1, 1, 1], at: V3 = [0, 0, 0]): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, 18, 14).scale(...scale).translate(...at);
const limb = (r: number, length: number, y: number): THREE.BufferGeometry =>
  new THREE.CapsuleGeometry(r, length, 6, 14).translate(0, y, 0);
const lathe = (points: [number, number][], segments = 32, start = 0): THREE.BufferGeometry =>
  new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, start);
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts)!;

const torso = lathe(
  [[0.25, 0], [0.285, 0.05], [0.28, 0.16], [0.275, 0.28], [0.288, 0.38], [0.295, 0.46], [0.26, 0.54], [0.17, 0.6], [0.1, 0.62]],
  32,
  Math.PI,
).scale(1.06, 1, 0.76);
const hood = merge([ball(0.2, [1.35, 0.62, 0.85], [0, 1.28, -0.15]), ball(0.13, [1, 0.9, 0.8], [0, 1.2, -0.25])]);
const hips = ball(0.3, [1, 0.5, 0.76], [0, 0.72, 0]);

const headBall = new THREE.SphereGeometry(0.4, 40, 30).scale(1, 0.96, 0.95);
const skinHead = merge([
  ball(0.075, [0.6, 1, 0.8], [-0.415, 0.33, 0.07]),
  ball(0.075, [0.6, 1, 0.8], [0.415, 0.33, 0.07]),
  ball(0.035, [1, 0.8, 1], [0, 0.33, 0.385]),
  new THREE.CylinderGeometry(0.1, 0.12, 0.16, 14).translate(0, -0.02, 0),
]);

/** Loose locks around the hairline, so the hair sticks out under any hat. */
function locks(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = THREE.MathUtils.degToRad(62 + i * 23.6);
    const lock = new THREE.SphereGeometry(0.1, 10, 8)
      .scale(0.75, 1.5, 0.75)
      .rotateZ(i % 2 ? 0.25 : -0.2)
      .translate(Math.sin(a) * 0.385, 0.3 - (i % 3) * 0.05, Math.cos(a) * 0.385 - 0.04);
    out.push(lock);
  }
  for (const [x, y, z] of [[-0.2, 0.58, 0.28], [0, 0.6, 0.33], [0.18, 0.58, 0.29]] as V3[]) {
    out.push(new THREE.SphereGeometry(0.09, 10, 8).scale(1.3, 0.75, 0.7).rotateZ(x * 1.4).translate(x, y, z));
  }
  return out;
}
const hairCap = () => ball(0.425, [1, 0.98, 1], [0, 0.39, -0.07]);
/** Long strands that fall in front of the shoulders, visible under any hat. */
const strands = () =>
  [-1, 1].flatMap((side) => [
    ball(0.115, [0.85, 2.3, 0.9], [side * 0.37, 0.12, 0.1]),
    ball(0.1, [0.8, 1.9, 0.8], [side * 0.36, -0.1, 0.17]),
  ]);
const curls = () => {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const a = THREE.MathUtils.degToRad(50 + (i % 11) * 26);
    out.push(ball(0.135, [1, 1, 1], [Math.sin(a) * 0.45, i < 11 ? 0.36 : 0.16, Math.cos(a) * 0.43 - 0.05]));
  }
  return out;
};
const HAIR: Record<Hair, THREE.BufferGeometry> = {
  corto: merge([hairCap(), ...locks()]),
  largo: merge([hairCap(), ...locks(), ...strands(), ball(0.34, [1.15, 1.6, 0.6], [0, 0.04, -0.24])]),
  monos: merge([hairCap(), ...locks(), ball(0.18, [1, 1, 1], [-0.5, 0.2, -0.08]), ball(0.18, [1, 1, 1], [0.5, 0.2, -0.08])]),
  rizado: merge([hairCap(), ...curls()]),
};

const brim = lathe([[0.69, 0.075], [0.6, 0.015], [0.5, -0.01], [0.43, 0], [0.42, 0.1], [0.4, 0.2], [0.34, 0.29], [0.22, 0.32], [0.1, 0.27], [0, 0.25]], 40);
const ribbon = new THREE.CylinderGeometry(0.425, 0.442, 0.1, 40, 1, true).translate(0, 0.06, 0);
const dome = new THREE.SphereGeometry(0.45, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.84, 1);
const visor = merge([
  new THREE.SphereGeometry(0.3, 24, 12).scale(1.08, 0.1, 0.85).translate(0, 0.02, 0.4),
  ball(0.045, [1, 0.6, 1], [0, 0.385, 0]),
]);
const visorEdge = new THREE.TorusGeometry(0.3, 0.022, 8, 28, Math.PI).rotateX(Math.PI / 2).scale(1.08, 1, 0.85).translate(0, 0.02, 0.4);

const sleeve = limb(0.118, 0.12, -0.07);
const longSleeve = limb(0.105, 0.17, -0.1);
const upperArm = limb(0.078, 0.2, -0.15);
const hand = ball(0.088, [0.9, 1.1, 0.95], [0, -0.28, 0.01]);
const foreArm = merge([limb(0.07, 0.16, -0.11), hand]);

const shortLeg = new THREE.CylinderGeometry(0.15, 0.172, 0.32, 18).translate(0, -0.11, 0);
const thigh = limb(0.09, 0.26, -0.2);
const shin = merge([limb(0.08, 0.2, -0.14), ball(0.1, [0.85, 0.55, 1.45], [0, -0.31, 0.06])]);
const sandal = merge([
  ball(0.12, [0.95, 0.32, 1.6], [0, -0.355, 0.055]),
  new THREE.TorusGeometry(0.088, 0.024, 8, 16).scale(1, 0.75, 1).translate(0, -0.3, 0.11),
  new THREE.TorusGeometry(0.088, 0.02, 8, 16).rotateX(Math.PI / 2).translate(0, -0.25, 0),
]);

const rod = new THREE.CylinderGeometry(0.018, 0.03, 1.7, 8).translate(0, 0.75, 0).rotateX(0.9).translate(0, -0.28, 0);
const tunaBody = ball(0.2, [2.3, 0.95, 0.75]);
const tunaBelly = ball(0.19, [2.1, 0.75, 0.74], [0, -0.05, 0]);
const tunaFins = merge([
  new THREE.ConeGeometry(0.2, 0.3, 4).rotateZ(-Math.PI / 2).scale(1, 1.4, 0.3).translate(-0.52, 0, 0),
  new THREE.ConeGeometry(0.1, 0.2, 4).scale(1, 1, 0.3).translate(0.02, 0.24, 0),
]);

// --- Materials -------------------------------------------------------------------
const cached = new Map<string, THREE.MeshToonMaterial>();
function material(key: string, make: () => THREE.MeshToonMaterial): THREE.MeshToonMaterial {
  let m = cached.get(key);
  if (!m) cached.set(key, (m = make()));
  return m;
}
const solid = (color: string) => material(color, () => makeToon(color));

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface Body {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  tuna: THREE.Group;
  rod: THREE.Mesh;
  setFace(face: Face): void;
  dress(look: Look): void;
}

/** Skin and hair come from the player id, so everyone sees the same person. */
export function buildBody(look: Look, seed: string): Body {
  const h = hash(seed);
  const { skin, blush } = SKINS[h % SKINS.length]!;
  const skinMaterial = solid(skin);
  const hairMaterial = solid(HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length]!);
  const faces = (face: Face) => material(`face:${skin}:${face}`, () => makeToon('#ffffff', faceTexture(skin, blush, face)));

  const group = (parent: THREE.Object3D, at: V3 = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.position.set(...at);
    parent.add(g);
    return g;
  };
  const mesh = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, m: THREE.Material, shadow = false) => {
    const part = new THREE.Mesh(geometry, m);
    part.castShadow = shadow;
    parent.add(part);
    return part;
  };

  const root = new THREE.Group();
  const figure = group(root);
  figure.scale.setScalar(1.2);
  const body = group(figure);

  const torsoMesh = mesh(body, torso, skinMaterial, true);
  torsoMesh.position.y = 0.69;
  const hoodMesh = mesh(body, hood, solid(BLACK_CLOTH));
  const hipsMesh = mesh(body, hips, skinMaterial, true);

  const head = group(body, [0, 1.3, 0]);
  const faceMesh = mesh(head, headBall, faces('idle'), true);
  faceMesh.position.y = 0.36;
  mesh(head, skinHead, skinMaterial);
  const hairMesh = mesh(head, HAIR.corto, hairMaterial);

  const straw = group(head, [0, 0.57, -0.03]);
  straw.rotation.x = -0.17;
  mesh(straw, brim, material('straw', () => makeToon('#ffffff', strawTexture(), THREE.DoubleSide)), true);
  mesh(straw, ribbon, solid('#1c2440'));

  const cap = group(head, [0, 0.5, -0.045]);
  cap.rotation.x = -0.16;
  const domeMesh = mesh(cap, dome, skinMaterial, true);
  mesh(cap, visor, solid('#1f1f25'), true);
  const edgeMesh = mesh(cap, visorEdge, solid('#2aa870'));

  const arm = (side: number) => {
    const shoulder = group(body, [side * 0.31, 1.18, 0]);
    const upper = mesh(shoulder, upperArm, skinMaterial);
    const cloth = mesh(shoulder, sleeve, skinMaterial, true);
    const elbow = group(shoulder, [0, -0.29, 0]);
    mesh(elbow, foreArm, skinMaterial);
    const cuff = mesh(elbow, longSleeve, solid(BLACK_CLOTH));
    return { shoulder, upper, cloth, elbow, cuff };
  };
  const left = arm(-1);
  const right = arm(1);
  const rodMesh = mesh(right.elbow, rod, solid('#8a5a2b'));
  rodMesh.visible = false;

  const leg = (side: number) => {
    const hip = group(body, [side * 0.145, 0.72, 0]);
    const cloth = mesh(hip, shortLeg, skinMaterial);
    mesh(hip, thigh, skinMaterial);
    const knee = group(hip, [0, -0.33, 0]);
    mesh(knee, shin, skinMaterial);
    mesh(knee, sandal, solid('#6b4022'));
    return { hip, knee, cloth };
  };
  const legLeft = leg(-1);
  const legRight = leg(1);

  const tuna = group(body, [0, 2.42, 0.05]);
  mesh(tuna, tunaBody, solid('#2f6fd0'));
  mesh(tuna, tunaBelly, solid('#f4f9ff'));
  mesh(tuna, tunaFins, solid('#ffd21f'));
  tuna.visible = false;

  const result: Body = {
    root,
    body,
    head,
    armL: left.shoulder,
    armR: right.shoulder,
    elbowL: left.elbow,
    elbowR: right.elbow,
    legL: legLeft.hip,
    legR: legRight.hip,
    kneeL: legLeft.knee,
    kneeR: legRight.knee,
    tuna,
    rod: rodMesh,
    setFace(face) {
      faceMesh.material = faces(face);
    },
    dress(next) {
      const cloth = solid(clothColor(next));
      const map = shirtTexture(next);
      torsoMesh.material = material(`torso:${map.uuid}`, () => makeToon('#ffffff', map));
      hairMesh.geometry = HAIR[next.hair ?? HAIRS[(h >>> 8) % HAIRS.length]!];
      const hoodie = next.top === 'hoodie';
      hoodMesh.visible = hoodie;
      for (const side of [left, right]) {
        side.cloth.material = cloth;
        side.cuff.visible = hoodie;
      }
      const shorts = solid(next.shorts);
      hipsMesh.material = shorts;
      legLeft.cloth.material = shorts;
      legRight.cloth.material = shorts;

      const gold = next.hat === 'cap_gold';
      straw.visible = next.hat === 'toquilla';
      cap.visible = !straw.visible;
      domeMesh.material = material(`cap:${gold}`, () => makeToon('#ffffff', capTexture(gold)));
      edgeMesh.material = solid(gold ? '#ffcf33' : '#2aa870');
    },
  };
  result.dress(look);
  return result;
}
