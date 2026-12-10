import * as THREE from 'three';
import type { TunaModel } from '../contracts';
import { GEO, HIT_MAT, MAT } from './shared';

const JUMP_PERIOD = 1.75;
const JUMP_HEIGHT = 2.25;
const JUMP_DURATION = 1.45;
const BEACON_BASE_Y = 4;

function buildFishMesh(): THREE.Group {
  const fish = new THREE.Group();
  fish.scale.setScalar(1.8);

  const body = new THREE.Mesh(GEO.tunaBody, MAT.tunaBack);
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

  const eyeWhite = new THREE.Mesh(GEO.tunaEyeWhite, MAT.tunaEyeWhite);
  eyeWhite.position.set(0.14, 0.08, 0.82);
  fish.add(eyeWhite);

  const pupil = new THREE.Mesh(GEO.tunaPupil, MAT.tunaPupil);
  pupil.position.set(0.14, 0.06, 0.86);
  fish.add(pupil);

  fish.rotation.x = -Math.PI / 2;
  return fish;
}

function buildBeacon(): THREE.Group {
  const g = new THREE.Group();
  const outline = new THREE.Mesh(GEO.beaconConeOutline, MAT.beaconOutline);
  outline.rotation.x = Math.PI;
  g.add(outline);
  const core = new THREE.Mesh(GEO.beaconCone, MAT.beacon);
  core.rotation.x = Math.PI;
  core.position.y = 0.03;
  g.add(core);
  return g;
}

export function createTuna(): TunaModel {
  const root = new THREE.Group();

  const fish = buildFishMesh();
  fish.visible = false;
  root.add(fish);

  const hit = new THREE.Mesh(GEO.hitSphere, HIT_MAT);
  hit.position.y = 1.2;
  root.add(hit);

  const beacon = buildBeacon();
  root.add(beacon);

  const ripple = new THREE.Mesh(GEO.rippleRing, MAT.ripple);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.05;
  ripple.visible = false;
  root.add(ripple);

  const sparkle = new THREE.Mesh(GEO.sparkle, MAT.sparkle);
  sparkle.visible = false;
  root.add(sparkle);

  const jumpFrac = JUMP_DURATION / JUMP_PERIOD;

  function update(_dt: number, t: number): void {
    const phase = (t % JUMP_PERIOD) / JUMP_PERIOD;
    const inJump = phase < jumpFrac;
    const jumpT = inJump ? phase / jumpFrac : 1;

    fish.visible = inJump;

    const beaconBob = Math.sin(t * 3.2) * 0.18;
    beacon.position.y = BEACON_BASE_Y + beaconBob;

    if (inJump) {
      const arc = Math.sin(jumpT * Math.PI);
      const y = arc * JUMP_HEIGHT;
      fish.position.y = y;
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

    const rippleWindow = phase < 0.08 || (phase > 0.92 && phase < 1);
    if (rippleWindow) {
      const rt = phase < 0.08 ? phase / 0.08 : (phase - 0.92) / 0.08;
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