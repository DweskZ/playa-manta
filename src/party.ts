import * as THREE from 'three';
import { type Point, SAND } from './contracts';

/** How long the port party lasts, in seconds. */
export const PARTY_SECONDS = 14;
/** Two beats per second, slow enough to be comfortable to look at. */
const BEAT = 0.5;
const TILE = 2;
const COLS = (SAND.maxX - SAND.minX) / TILE;
const ROWS = (SAND.maxZ - SAND.minZ) / TILE;
const COLORS = ['#ff3d8b', '#3ecf8e', '#ffd21f', '#3a86ff', '#a44bff', '#ff8a1f'].map((c) => new THREE.Color(c));
const CONFETTI = 220;
const SPREAD = 13;

/** Dance floor, mirror ball and confetti. Everything stays hidden until the boat fills up. */
export function createParty(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const floor = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(TILE * 0.94, TILE * 0.94).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    COLS * ROWS,
  );
  floor.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < COLS * ROWS; i++) {
    dummy.position.set(SAND.minX + ((i % COLS) + 0.5) * TILE, 0.035, SAND.minZ + (Math.floor(i / COLS) + 0.5) * TILE);
    dummy.updateMatrix();
    floor.setMatrixAt(i, dummy.matrix);
    floor.setColorAt(i, COLORS[0]!);
  }
  group.add(floor);

  const mirror = new THREE.Group();
  mirror.add(
    new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.5, 3),
      new THREE.MeshStandardMaterial({ color: '#dfe8ff', emissive: '#5b6bd6', emissiveIntensity: 0.6, roughness: 0.25, flatShading: true }),
    ),
    new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 14, 6).translate(0, 8, 0), new THREE.MeshBasicMaterial({ color: '#1c2440' })),
  );
  group.add(mirror);

  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.26, 0.18),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    CONFETTI,
  );
  confetti.frustumCulled = false;
  const pieces = Array.from({ length: CONFETTI }, (_, i) => {
    confetti.setColorAt(i, COLORS[i % COLORS.length]!);
    return { x: Math.random(), z: Math.random(), y: Math.random() * 12, speed: 2 + Math.random() * 2, spin: Math.random() * 6 };
  });
  group.add(confetti);

  const color = new THREE.Color();
  let elapsed = PARTY_SECONDS;

  return {
    get active(): boolean {
      return elapsed < PARTY_SECONDS;
    },
    start() {
      elapsed = 0;
      group.visible = true;
    },
    /** `around` is what the camera looks at, so phones see the confetti too. */
    update(dt: number, around: Point | null) {
      if (elapsed >= PARTY_SECONDS) return;
      elapsed += dt;
      if (elapsed >= PARTY_SECONDS) {
        group.visible = false;
        return;
      }
      const fade = Math.min(1, elapsed / 0.8, (PARTY_SECONDS - elapsed) / 1.2);
      const beat = Math.floor(elapsed / BEAT);
      const pulse = 1 - (elapsed % BEAT) / BEAT;
      const center = around ?? { x: 2, z: 2 };

      floor.material.opacity = fade * 0.82;
      for (let i = 0; i < COLS * ROWS; i++) {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        // Every eight beats the floor changes pattern: rings, stripes, checks.
        const ring = Math.floor(Math.hypot(col - COLS / 2, row - ROWS / 2));
        const step = [ring - beat, col + row + beat, (col % 2) * 2 + (row % 2) * 3 + beat][Math.floor(beat / 8) % 3]!;
        const index = ((step % COLORS.length) + COLORS.length) % COLORS.length;
        const lit = (col * 7 + row * 13 + beat * 5) % 4 === 0 ? 1 : 0.62;
        floor.setColorAt(i, color.copy(COLORS[index]!).multiplyScalar(lit + pulse * 0.2));
      }
      floor.instanceColor!.needsUpdate = true;

      const drop = 1 - (1 - Math.min(1, elapsed / 1.2)) ** 3;
      mirror.position.set(center.x - 3.4, 16 - drop * 10.4, center.z - 3.4);
      mirror.rotation.y = elapsed * 1.6;

      pieces.forEach((p, i) => {
        p.y -= p.speed * dt;
        if (p.y < 0) p.y += 12;
        dummy.position.set(
          center.x + (p.x - 0.5) * SPREAD * 2 + Math.sin(elapsed * 2 + p.spin) * 0.4,
          p.y,
          center.z + (p.z - 0.5) * SPREAD * 2,
        );
        dummy.rotation.set(elapsed * 4 + p.spin, elapsed * 3 + p.spin, p.spin);
        dummy.scale.setScalar(fade);
        dummy.updateMatrix();
        confetti.setMatrixAt(i, dummy.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
    },
  };
}
