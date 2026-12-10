import * as THREE from 'three';
import type { TunaModel } from '../contracts';
import { makeToon } from './shared';

/** Seconds per leap, and the part of it spent in the air. */
const CYCLE = 1.9;
const AIR = 1.5;
const REACH = 1.7;
const HEIGHT = 3.1;

/** Body sections from tail (0) to head: half length, height and thickness. */
const SECTIONS = [
  { h: 0.16, w: 0.1 },
  { h: 0.28, w: 0.18 },
  { h: 0.46, w: 0.3 },
  { h: 0.62, w: 0.4 },
  { h: 0.7, w: 0.46 },
  { h: 0.68, w: 0.46 },
  { h: 0.56, w: 0.4 },
  { h: 0.36, w: 0.28 },
];
const STEP = 0.31;
const MIDDLE = (SECTIONS.length - 1) / 2;

const back = makeToon('#1f5fc4');
const flank = makeToon('#58a6f0');
const belly = makeToon('#fbfdff');
const fin = makeToon('#ffd21f');
const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const dark = new THREE.MeshBasicMaterial({ color: '#0d1b2a' });
const outline = new THREE.MeshBasicMaterial({ color: '#0d1b2a', side: THREE.BackSide });
const mouth = new THREE.MeshBasicMaterial({ color: '#b23a48' });
const water = new THREE.MeshBasicMaterial({ color: '#d9fbff' });
const ring = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

const unit = new THREE.BoxGeometry(1, 1, 1);
const drop = new THREE.OctahedronGeometry(0.15);
const hitGeometry = new THREE.SphereGeometry(2.5, 8, 6);
const ringGeometry = new THREE.RingGeometry(0.72, 0.92, 16).rotateX(-Math.PI / 2);
const arrowGeometry = new THREE.ConeGeometry(0.42, 0.7, 4).rotateX(Math.PI);

/** A flat fin from a triangle in the swimming plane, with a little thickness. */
function finGeometry(points: [number, number][]): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04);
}
const tailGeometry = finGeometry([[0.08, 0], [-0.62, 0.66], [-0.36, 0], [-0.62, -0.66]]);
const dorsalGeometry = finGeometry([[0.24, 0], [-0.46, 0.52], [-0.22, 0]]);
const ventralGeometry = finGeometry([[0.2, 0], [-0.44, -0.46], [-0.18, 0]]);

/** Fixed spray: direction, speed and lift per drop, shared by every splash. */
const DROPS = Array.from({ length: 13 }, (_, i) => {
  const a = (i / 13) * Math.PI * 2;
  return { x: Math.cos(a) * (0.9 + (i % 3) * 0.45), z: Math.sin(a) * (0.6 + (i % 2) * 0.5), y: 3.4 + ((i * 5) % 7) * 0.42 };
});

function box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(unit, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  return mesh;
}

function buildSection(i: number): THREE.Group {
  const { h, w } = SECTIONS[i]!;
  const g = new THREE.Group();
  const length = STEP * 1.35;
  g.add(
    box(back, length, h * 0.4, w * 0.8, 0, h * 0.3),
    box(flank, length, h * 0.28, w, 0, 0),
    box(belly, length, h * 0.42, w * 0.82, 0, -h * 0.29),
  );
  if (i === 0) g.add(new THREE.Mesh(tailGeometry, fin));
  if (i === 4) {
    const dorsal = new THREE.Mesh(dorsalGeometry, fin);
    dorsal.position.y = h * 0.46;
    const ventral = new THREE.Mesh(ventralGeometry, fin);
    ventral.position.y = -h * 0.46;
    g.add(dorsal, ventral);
  }
  if (i === 2) g.add(box(fin, 0.14, 0.16, 0.1, 0, h * 0.58), box(fin, 0.14, 0.16, 0.1, 0, -h * 0.58));
  if (i === 5) {
    for (const side of [-1, 1]) {
      const pectoral = box(fin, 0.42, 0.14, 0.06, -0.14, -0.08, side * (w / 2 + 0.03));
      pectoral.rotation.z = 0.5;
      g.add(pectoral);
    }
  }
  if (i === 6) {
    for (const side of [-1, 1]) {
      g.add(box(white, 0.2, 0.2, 0.06, 0.06, 0.1, side * (w / 2 + 0.01)));
      g.add(box(dark, 0.11, 0.13, 0.06, 0.09, 0.1, side * (w / 2 + 0.04)));
    }
  }
  if (i === 7) g.add(box(mouth, 0.16, 0.1, w * 0.9, 0.16, -0.06));
  return g;
}

export function createTuna(): TunaModel {
  const object = new THREE.Group();

  // Local +x runs left to right on the isometric screen, so the leap is always seen from the side.
  const stage = new THREE.Group();
  stage.rotation.y = Math.PI / 4;
  object.add(stage);

  const fish = new THREE.Group();
  const sections = SECTIONS.map((_, i) => buildSection(i));
  fish.add(...sections);
  stage.add(fish);

  const drops = DROPS.map(() => {
    const mesh = new THREE.Mesh(drop, water);
    mesh.visible = false;
    stage.add(mesh);
    return mesh;
  });
  const rings = [0, 1].map(() => {
    const mesh = new THREE.Mesh(ringGeometry, ring);
    mesh.position.y = 0.06;
    mesh.visible = false;
    stage.add(mesh);
    return mesh;
  });

  const arrow = new THREE.Group();
  const arrowEdge = new THREE.Mesh(arrowGeometry, outline);
  arrowEdge.scale.setScalar(1.35);
  arrow.add(arrowEdge, new THREE.Mesh(arrowGeometry, fin));
  arrow.position.y = 4.7;
  object.add(arrow);

  const hit = new THREE.Mesh(hitGeometry, hitMaterial);
  hit.position.y = 1.3;
  object.add(hit);

  let clock = 0;
  let leap = 0;

  /** Crown of water at one end of the leap. `age` in seconds since the surface broke. */
  function splash(age: number, x: number): void {
    for (let i = 0; i < drops.length; i++) {
      const d = DROPS[i]!;
      const mesh = drops[i]!;
      const y = d.y * age - 5.6 * age * age;
      mesh.visible = y > -0.05;
      mesh.position.set(x + d.x * age, y, d.z * age);
      mesh.scale.setScalar(1.25 - age * 0.7);
    }
  }

  function bend(air: number, t: number): void {
    const x = -REACH + 2 * REACH * air;
    const y = HEIGHT * 4 * air * (1 - air) - 0.55;
    // Follow the parabola, softened so the fish never looks like a rocket.
    const heading = Math.atan2(HEIGHT * 4 * (1 - 2 * air), 2 * REACH) * 0.8;
    // Arched like a bow: strongest when leaving the water, with the tail whipping behind.
    const arch = 0.3 - 0.1 * air;
    const whip = Math.sin(t * 15) * 0.13;

    const angleAt = (i: number) => heading - (i - MIDDLE) * arch + (i < 3 ? (3 - i) * whip : 0);
    let px = 0;
    let py = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < sections.length; i++) {
      const a = angleAt(i);
      if (i > 0) {
        const mid = (a + angleAt(i - 1)) / 2;
        px += Math.cos(mid) * STEP;
        py += Math.sin(mid) * STEP;
      }
      const s = sections[i]!;
      s.position.set(px, py, 0);
      s.rotation.z = a;
      cx += px;
      cy += py;
    }
    fish.position.set(x - cx / sections.length, y - cy / sections.length, 0);
  }

  return {
    object,
    update(dt, t) {
      clock += dt;
      if (clock >= CYCLE) {
        clock -= CYCLE;
        leap++;
        // Leap back the other way next time.
        stage.rotation.y = Math.PI / 4 + (leap % 2) * Math.PI;
      }
      const air = clock / AIR;
      fish.visible = air < 1;
      if (fish.visible) bend(air, t);

      const leaving = clock < 0.95;
      const age = leaving ? clock : clock - AIR + 0.12;
      const x = leaving ? -REACH : REACH;
      if (age >= 0) splash(age, x);
      else for (const d of drops) d.visible = false;

      for (let i = 0; i < rings.length; i++) {
        const r = rings[i]!;
        const ringAge = age - i * 0.22;
        r.visible = ringAge > 0 && ringAge < 0.9;
        r.position.x = x;
        r.scale.setScalar(0.5 + Math.max(ringAge, 0) * 1.9);
      }
      arrow.position.y = 4.7 + Math.sin(t * 5) * 0.22;
      arrow.rotation.y = t * 2;
    },
    dispose() {
      object.removeFromParent();
    },
  };
}
