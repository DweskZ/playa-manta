import * as THREE from 'three';

/** Three soft light steps: shaded areas keep their colour instead of going muddy. */
const steps = new THREE.DataTexture(new Uint8Array([128, 205, 255]), 3, 1, THREE.RedFormat);
steps.minFilter = THREE.NearestFilter;
steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;

export function makeToon(
  color: THREE.ColorRepresentation,
  map: THREE.Texture | null = null,
  side: THREE.Side = THREE.FrontSide,
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, map, side, gradientMap: steps });
}

/** Turns towards an angle through the shortest way. */
export function lerpYaw(current: number, target: number, dt: number, speed: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const step = speed * dt;
  if (Math.abs(diff) <= step) return target;
  return current + Math.sign(diff) * step;
}
