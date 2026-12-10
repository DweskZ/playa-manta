import * as THREE from 'three';
import { makeToon } from './avatar/shared';
import { type Point, SAND } from './contracts';

const RADIUS = 0.55;
const SPEED = 9;
export const BALL_HOME: Point = { x: 4, z: 1 };

function stripes(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 48;
  const g = canvas.getContext('2d')!;
  ['#3ecf8e', '#ffffff', '#ffd21f', '#ffffff', '#e5304f', '#ffffff'].forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(i * 16, 0, 16, 48);
  });
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 96, 4);
  g.fillRect(0, 44, 96, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Folds a coordinate back inside the beach, like a bounce on an invisible wall. */
function bounce(n: number, min: number, max: number): number {
  const folded = n < min ? 2 * min - n : n > max ? 2 * max - n : n;
  return Math.min(Math.max(folded, min), max);
}

/** Where a kick sends the ball. Only this result travels; each screen animates it. */
export function kickTarget(ball: Point, from: Point): Point {
  let dx = ball.x - from.x;
  let dz = ball.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.3) {
    const a = Math.random() * Math.PI * 2;
    dx = Math.cos(a);
    dz = Math.sin(a);
  } else {
    dx /= length;
    dz /= length;
  }
  const power = 7 + Math.random() * 4;
  return {
    x: bounce(ball.x + dx * power, SAND.minX + 1, SAND.maxX - 1),
    z: bounce(ball.z + dz * power, SAND.minZ + 1, SAND.maxZ - 1),
  };
}

export function createBall(scene: THREE.Scene) {
  const object = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 24, 18), makeToon('#ffffff', stripes()));
  ball.castShadow = true;
  object.add(ball);
  scene.add(object);

  let from = BALL_HOME;
  let to = BALL_HOME;
  let travelled = 1;
  let duration = 1;
  const axis = new THREE.Vector3(1, 0, 0);
  const here: Point = { ...BALL_HOME };

  return {
    object,
    position: here,
    get target(): Point {
      return to;
    },
    kick(start: Point, end: Point) {
      from = { ...start };
      to = { ...end };
      const distance = Math.hypot(to.x - from.x, to.z - from.z);
      duration = Math.max(0.4, distance / SPEED);
      travelled = 0;
      // Rolls around the axis at right angles to the direction of travel.
      axis.set(to.z - from.z, 0, from.x - to.x).normalize();
      if (axis.lengthSq() === 0) axis.set(1, 0, 0);
    },
    update(dt: number) {
      let height = 0;
      if (travelled < 1) {
        travelled = Math.min(1, travelled + dt / duration);
        const eased = 1 - (1 - travelled) ** 1.6;
        here.x = from.x + (to.x - from.x) * eased;
        here.z = from.z + (to.z - from.z) * eased;
        // Three hops, each lower than the one before.
        height = Math.abs(Math.sin(travelled * Math.PI * 3)) * 2.2 * (1 - travelled);
        ball.rotateOnWorldAxis(axis, dt * 9 * (1 - travelled * 0.7));
      }
      object.position.set(here.x, RADIUS + height, here.z);
    },
  };
}
