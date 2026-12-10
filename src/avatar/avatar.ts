import { MathUtils } from 'three';
import type { Avatar, Look, Mood, Point, Pose } from '../contracts';
import { WALK_SPEED } from '../contracts';
import { buildBody } from './body';
import { lerpYaw } from './shared';
import type { Face } from './textures';

const ARRIVE_EPS = 0.04;
const TURN_SPEED = 10;
const ARM_REST = 0.16;
const DURATION: Record<Pose, number> = { wave: 1.6, fish: 1.1, celebrate: 2.5, dance: 7, kick: 0.6 };
const POSE_FACE: Record<Pose, Face> = { wave: 'happy', fish: 'focus', celebrate: 'happy', dance: 'happy', kick: 'shout' };

/** `seed` is the player id: it picks skin and hair. */
export function createAvatar(look: Look, seed = 'playa'): Avatar {
  const rig = buildBody(look, seed);
  const phase = (seed.charCodeAt(0) + seed.charCodeAt(seed.length - 1)) % 7;

  let x = 0;
  let z = 0;
  // Standing avatars look at the camera.
  let yaw = Math.PI / 4;
  let targetYaw = yaw;
  let walkTarget: Point | null = null;
  let walkResolve: ((ok: boolean) => void) | null = null;
  let pose: Pose | null = null;
  let poseTime = 0;
  let talking = 0;
  let mood: Mood | null = null;
  let moodTime = 0;
  let face: Face = 'idle';

  function showFace(next: Face): void {
    if (next === face) return;
    face = next;
    rig.setFace(next);
  }

  function finishWalk(ok: boolean): void {
    const resolve = walkResolve;
    walkResolve = null;
    walkTarget = null;
    resolve?.(ok);
  }

  function endPose(): void {
    pose = null;
    poseTime = 0;
    rig.tuna.visible = false;
    rig.rod.visible = false;
  }

  function rest(): void {
    for (const joint of [rig.armL, rig.armR, rig.elbowL, rig.elbowR, rig.legL, rig.legR, rig.kneeL, rig.kneeR, rig.head, rig.body]) {
      joint.rotation.set(0, 0, 0);
    }
    rig.armL.rotation.z = -ARM_REST;
    rig.armR.rotation.z = ARM_REST;
    rig.body.position.y = 0;
  }
  rest();

  function idle(t: number): void {
    const breath = Math.sin(t * 2.2 + phase);
    rig.body.position.y = breath * 0.012;
    rig.armL.rotation.z = -ARM_REST - breath * 0.025;
    rig.armR.rotation.z = ARM_REST + breath * 0.025;
    rig.head.rotation.z = Math.sin(t * 0.9 + phase) * 0.035;
  }

  function walk(t: number): void {
    const cycle = t * 9;
    const swing = Math.sin(cycle) * 0.75;
    rig.legL.rotation.x = -swing;
    rig.legR.rotation.x = swing;
    rig.kneeL.rotation.x = Math.max(0, Math.cos(cycle)) * 0.8;
    rig.kneeR.rotation.x = Math.max(0, -Math.cos(cycle)) * 0.8;
    rig.armL.rotation.x = swing * 0.9;
    rig.armR.rotation.x = -swing * 0.9;
    rig.elbowL.rotation.x = -0.45;
    rig.elbowR.rotation.x = -0.45;
    rig.body.position.y = Math.abs(Math.cos(cycle)) * 0.06;
    rig.body.rotation.x = 0.07;
    rig.head.rotation.z = Math.sin(cycle) * 0.05;
  }

  function act(current: Pose, dt: number): void {
    poseTime += dt;
    const u = Math.min(1, poseTime / DURATION[current]);
    const ease = MathUtils.smoothstep(u, 0, 0.18) * (1 - MathUtils.smoothstep(u, 0.85, 1));
    if (current === 'wave') {
      rig.armR.rotation.z = ARM_REST + ease * 2.55;
      rig.elbowR.rotation.z = ease * Math.sin(poseTime * 14) * 0.55;
      rig.body.position.y = Math.abs(Math.sin(u * Math.PI * 2)) * 0.14;
      rig.head.rotation.z = ease * -0.14;
    } else if (current === 'fish') {
      rig.body.rotation.x = -0.28 * ease;
      rig.armR.rotation.x = -1.15 * ease + Math.sin(poseTime * 16) * 0.12;
      rig.armL.rotation.x = -1.0 * ease;
      rig.kneeL.rotation.x = 0.3 * ease;
      rig.kneeR.rotation.x = 0.3 * ease;
    } else if (current === 'kick') {
      const swing = Math.sin(Math.min(1, u * 1.15) * Math.PI * 2);
      rig.legR.rotation.x = swing * 1.15;
      rig.kneeR.rotation.x = Math.max(0, swing) * 0.9;
      rig.armL.rotation.x = swing * 0.8;
      rig.armR.rotation.x = -swing * 0.8;
      rig.body.rotation.x = -0.12;
    } else if (current === 'dance') {
      const beat = poseTime * 7.5;
      const sway = Math.sin(beat / 2);
      rig.body.rotation.z = sway * 0.16 * ease;
      rig.body.position.y = Math.abs(Math.sin(beat / 2)) * 0.12;
      rig.head.rotation.z = -sway * 0.2 * ease;
      rig.armL.rotation.z = -ARM_REST - (1.3 + sway) * ease;
      rig.armR.rotation.z = ARM_REST + (1.3 - sway) * ease;
      rig.elbowL.rotation.x = -0.9 * ease;
      rig.elbowR.rotation.x = -0.9 * ease;
      rig.legL.rotation.x = -Math.max(0, sway) * 0.7 * ease;
      rig.kneeL.rotation.x = Math.max(0, sway) * 1.0 * ease;
      rig.legR.rotation.x = -Math.max(0, -sway) * 0.7 * ease;
      rig.kneeR.rotation.x = Math.max(0, -sway) * 1.0 * ease;
      // A full turn halfway through, then back to face the camera.
      if (u > 0.45 && u < 0.62) yaw += dt * 11;
    } else {
      const hop = Math.abs(Math.sin(u * Math.PI * 4));
      rig.body.position.y = hop * 0.32;
      rig.armL.rotation.z = -ARM_REST - ease * 2.55;
      rig.armR.rotation.z = ARM_REST + ease * 2.55;
      rig.kneeL.rotation.x = hop * 0.7;
      rig.kneeR.rotation.x = hop * 0.7;
      rig.tuna.rotation.z = Math.sin(poseTime * 12) * 0.16;
    }
    if (u >= 1) {
      endPose();
      rest();
    }
  }

  return {
    object: rig.root,
    place(p) {
      finishWalk(false);
      endPose();
      rest();
      x = p.x;
      z = p.z;
      rig.root.position.set(x, 0, z);
    },
    walkTo(p) {
      finishWalk(false);
      if (Math.hypot(p.x - x, p.z - z) < ARRIVE_EPS) return Promise.resolve(true);
      endPose();
      rest();
      walkTarget = { x: p.x, z: p.z };
      return new Promise((resolve) => {
        walkResolve = resolve;
      });
    },
    position: () => ({ x, z }),
    setLook: (next) => rig.dress(next),
    play(next) {
      if (walkTarget || (pose === 'dance' && next === 'dance')) return;
      endPose();
      rest();
      pose = next;
      rig.tuna.visible = next === 'celebrate';
      rig.rod.visible = next === 'fish';
      // Turn around so the face and the fish are visible; fishing looks at the sea.
      if (next !== 'kick') targetYaw = next === 'fish' ? -Math.PI / 2 : Math.PI / 4;
    },
    talk(seconds) {
      talking = seconds;
      if (!walkTarget) targetYaw = Math.PI / 4;
    },
    feel(next) {
      mood = next;
      moodTime = 4.5;
    },
    update(dt, t) {
      if (walkTarget) {
        const dx = walkTarget.x - x;
        const dz = walkTarget.z - z;
        const distance = Math.hypot(dx, dz);
        if (distance < ARRIVE_EPS) {
          x = walkTarget.x;
          z = walkTarget.z;
          rest();
          targetYaw = Math.PI / 4;
          finishWalk(true);
        } else {
          const step = Math.min(WALK_SPEED * dt, distance);
          x += (dx / distance) * step;
          z += (dz / distance) * step;
          targetYaw = Math.atan2(dx, dz);
          walk(t);
        }
      } else if (pose) act(pose, dt);
      else idle(t);

      const spinning = pose === 'dance' && poseTime > 3.1 && poseTime < 4.4;
      if (!spinning) yaw = lerpYaw(yaw, targetYaw, dt, TURN_SPEED);
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = yaw;

      talking = Math.max(0, talking - dt);
      moodTime = Math.max(0, moodTime - dt);
      const blinking = (t + phase * 0.6) % 3.4 < 0.13;
      if (talking > 0) {
        const beat = Math.floor(t * 9) % 4;
        showFace(beat === 0 ? 'shout' : beat === 2 ? 'idle' : 'talk');
      } else if (mood && moodTime > 0) showFace(mood);
      else if (pose) showFace(POSE_FACE[pose]);
      else showFace(blinking ? 'blink' : 'idle');
    },
    dispose() {
      finishWalk(false);
      rig.root.removeFromParent();
    },
  };
}
