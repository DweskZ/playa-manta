import * as THREE from 'three';
import type { TunaModel } from '../contracts';
import { GEO, HIT_MAT, MAT } from './shared';

const JUMP_PERIOD = 1.6;
const JUMP_HEIGHT = 2.2;
const JUMP_DURATION = 0.85;

function buildFishMesh(): THREE.Group {
  const fish = new THREE.Group();

  const body = new THREE.Mesh(GEO.tunaBody, MAT.tunaBack);
  body.position.set(0, 0, 0);
  fish.add(body);

  const belly = new THREE.Mesh(GEO.tunaBelly, MAT.tunaBelly);
  belly.position.set(0, -0.2, 0.05);
  fish.add(belly);

  const head = new THREE.Mesh(GEO.tunaHead, MAT.tunaBack);
  head.position.set(0, 0.02, 0.68);
  fish.add(head);

  const tail = new THREE.Mesh(GEO.tunaTail, MAT.tunaFin);
  tail.position.set(0, 0, -0.68);
  fish.add(tail);

  const dorsal = new THREE.Mesh(GEO.tunaDorsal, MAT.tunaFin);
  dorsal.position.set(0, 0.32, -0.05);
  fish.add(dorsal);

  const pecL = new THREE.Mesh(GEO.tunaPectoralL, MAT.tunaFin);
  pecL.position.set(-0.22, -0.08, 0.25);
  pecL.rotation.z = 0.35;
  fish.add(pecL);

  const pecR = new THREE.Mesh(GEO.tunaPectoralR, MAT.tunaFin);
  pecR.position.set(0.22, -0.08, 0.25);
  pecR.rotation.z = -0.35;
  fish.add(pecR);

  const eye = new THREE.Mesh(GEO.eye, MAT.tunaEye);
  eye.position.set(0.14, 0.08, 0.82);
  fish.add(eye);

  // Upright profile for isometric (+x, +y, +z): length along +Y, nose toward +Z when pitched
  fish.rotation.x = -Math.PI / 2;
  return fish;
}

export function createTuna(): TunaModel {
  const root = new THREE.Group();

  const fish = buildFishMesh();
  fish.visible = false;
  root.add(fish);

  const hit = new THREE.Mesh(GEO.hitSphere, HIT_MAT);
  root.add(hit);

  const ripple = new THREE.Mesh(GEO.rippleRing, MAT.ripple);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.05;
  ripple.visible = false;
  root.add(ripple);

  const sparkle = new THREE.Mesh(GEO.sparkle, MAT.sparkle);
  sparkle.visible = false;
  root.add(sparkle);

  let phase = 0;

  function update(_dt: number, t: number): void {
    phase = (t % JUMP_PERIOD) / JUMP_PERIOD;

    const inJump = phase < JUMP_DURATION / JUMP_PERIOD;
    const jumpT = inJump ? phase / (JUMP_DURATION / JUMP_PERIOD) : 1;

    fish.visible = inJump;

    if (inJump) {
      const arc = Math.sin(jumpT * Math.PI);
      const y = arc * JUMP_HEIGHT;
      fish.position.y = y;
      // Nose up first half, nose down second half
      const pitch = jumpT < 0.5
        ? THREE.MathUtils.lerp(0, -0.85, jumpT * 2)
        : THREE.MathUtils.lerp(-0.85, 0.55, (jumpT - 0.5) * 2);
      fish.rotation.y = 0;
      fish.rotation.z = pitch;

      const peak = jumpT > 0.42 && jumpT < 0.58;
      sparkle.visible = peak;
      if (peak) {
        sparkle.position.set(0.2, y + 0.35, 0.25);
        sparkle.rotation.y = t * 6;
        sparkle.rotation.x = t * 4;
        const pulse = 0.85 + 0.15 * Math.sin(t * 20);
        sparkle.scale.setScalar(pulse);
      } else {
        sparkle.visible = false;
      }
    } else {
      fish.position.y = 0;
      fish.rotation.z = 0;
      sparkle.visible = false;
    }

    const rippleWindow = phase < 0.12 || (phase > 0.88 && phase < 1);
    if (rippleWindow) {
      const rt = phase < 0.12 ? phase / 0.12 : (phase - 0.88) / 0.12;
      ripple.visible = true;
      const scale = 0.4 + rt * 2.8;
      ripple.scale.set(scale, scale, scale);
      MAT.ripple.opacity = 0.55 * (1 - rt);
    } else {
      ripple.visible = false;
    }
  }

  function dispose(): void {
    root.removeFromParent();
  }

  return { object: root, update, dispose };
}