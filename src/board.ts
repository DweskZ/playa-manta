import * as THREE from 'three';
import { SAND, type Point } from './contracts';

/** The sand is a board of square tiles. Nobody stops on a tile that is already taken. */
export const TILE = 2;
const COLS = Math.round((SAND.maxX - SAND.minX) / TILE);
const ROWS = Math.round((SAND.maxZ - SAND.minZ) / TILE);

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const center = (col: number, row: number): Point => ({
  x: SAND.minX + (col + 0.5) * TILE,
  z: SAND.minZ + (row + 0.5) * TILE,
});

function cell(p: Point) {
  return {
    col: clamp(Math.floor((p.x - SAND.minX) / TILE), 0, COLS - 1),
    row: clamp(Math.floor((p.z - SAND.minZ) / TILE), 0, ROWS - 1),
  };
}

export function tileKey(p: Point): string {
  const { col, row } = cell(p);
  return `${col}:${row}`;
}

/** Center of the free tile closest to the point. Falls back to the touched tile on a full beach. */
export function freeTile(p: Point, taken: Set<string>): Point {
  const touched = cell(p);
  let best = center(touched.col, touched.row);
  let bestDistance = Infinity;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (taken.has(`${col}:${row}`)) continue;
      const c = center(col, row);
      const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
      if (d < bestDistance) {
        best = c;
        bestDistance = d;
      }
    }
  }
  return best;
}

export interface Board {
  /** Marks the tile the local player is walking to. null hides it. */
  mark(p: Point | null): void;
}

export function createBoard(scene: THREE.Scene): Board {
  const tile = new THREE.PlaneGeometry(TILE, TILE).rotateX(-Math.PI / 2);
  const dark = new THREE.InstancedMesh(
    tile,
    new THREE.MeshBasicMaterial({ color: '#a8682f', transparent: true, opacity: 0.13, depthWrite: false }),
    Math.ceil((COLS * ROWS) / 2),
  );
  const matrix = new THREE.Matrix4();
  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if ((row + col) % 2 === 0) continue;
      const c = center(col, row);
      dark.setMatrixAt(i++, matrix.makeTranslation(c.x, 0.03, c.z));
    }
  }
  dark.count = i;

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(TILE * 0.5, TILE * 0.68, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.95, depthWrite: false }),
  );
  marker.visible = false;
  // Raycasts against the sand must ignore the overlay.
  dark.raycast = () => {};
  marker.raycast = () => {};
  scene.add(dark, marker);

  return {
    mark(p) {
      marker.visible = p !== null;
      if (p) marker.position.set(p.x, 0.05, p.z);
    },
  };
}
