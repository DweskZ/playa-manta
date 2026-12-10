import * as THREE from 'three';
import type { Avatar, Look, Point, Pose } from '../contracts';
import { WALK_SPEED } from '../contracts';
import { GEO, MAT, makeToon, lerpYaw } from './shared';

const ARRIVE_EPS = 0.04;
const TURN_SPEED = 10;
const POSE_DUR: Record<Pose, number> = {
  wave: 1.4,
  fish: 0.9,
  celebrate: 2.5,
};

function shadowOn(mesh: THREE.Mesh): void {
  mesh.castShadow = true;
}

function buildRig(shirtMat: THREE.MeshToonMaterial, shortsMat: THREE.MeshToonMaterial) {
  const root = new THREE.Group();

  const figure = new THREE.Group();
  figure.scale.setScalar(1.2);
  root.add(figure);

  const body = new THREE.Group();
  body.position.y = 0;
  figure.add(body);

  const torso = new THREE.Mesh(GEO.torso, shirtMat);
  torso.position.y = 0.89;
  body.add(torso);
  shadowOn(torso);

  const shorts = new THREE.Mesh(GEO.short, shortsMat);
  shorts.position.y = 0.62;
  body.add(shorts);

  const headPivot = new THREE.Group();
  headPivot.position.y = 1.12;
  body.add(headPivot);

  const head = new THREE.Mesh(GEO.head, MAT.skin);
  head.position.y = 0.14;
  headPivot.add(head);
  shadowOn(head);

  const hair = new THREE.Mesh(GEO.hairCap, MAT.hair);
  hair.position.y = 0.34;
  headPivot.add(hair);

  const hatBrim = new THREE.Mesh(GEO.hatBrim, MAT.straw);
  hatBrim.position.y = 0.42;
  headPivot.add(hatBrim);
  shadowOn(hatBrim);

  const hatCrown = new THREE.Mesh(GEO.hatCrown, MAT.straw);
  hatCrown.position.y = 0.42 + 0.011 + 0.13;
  headPivot.add(hatCrown);
  shadowOn(hatCrown);

  const hatBand = new THREE.Mesh(GEO.hatBand, MAT.hatBand);
  hatBand.position.y = 0.42 + 0.011 + 0.02;
  headPivot.add(hatBand);

  const eyeL = new THREE.Mesh(GEO.eye, MAT.eye);
  eyeL.position.set(-0.14, 0.14, 0.27);
  headPivot.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  headPivot.add(eyeR);

  const cheekL = new THREE.Mesh(GEO.cheek, MAT.cheek);
  cheekL.position.set(-0.22, 0.04, 0.24);
  headPivot.add(cheekL);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.22;
  headPivot.add(cheekR);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.26, 1.02, 0);
  const lUpper = new THREE.Mesh(GEO.upperArm, shirtMat);
  lUpper.position.y = -0.14;
  leftArmPivot.add(lUpper);
  const lLowerPivot = new THREE.Group();
  lLowerPivot.position.y = -0.28;
  leftArmPivot.add(lLowerPivot);
  const lLower = new THREE.Mesh(GEO.lowerArm, MAT.skin);
  lLower.position.y = -0.12;
  lLowerPivot.add(lLower);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.26, 1.02, 0);
  const rUpper = new THREE.Mesh(GEO.upperArm, shirtMat);
  rUpper.position.y = -0.14;
  rightArmPivot.add(rUpper);
  const rLowerPivot = new THREE.Group();
  rLowerPivot.position.y = -0.28;
  rightArmPivot.add(rLowerPivot);
  const rLower = new THREE.Mesh(GEO.lowerArm, MAT.skin);
  rLower.position.y = -0.12;
  rLowerPivot.add(rLower);
  body.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.63, 0);
  const llUpper = new THREE.Mesh(GEO.upperLeg, shortsMat);
  llUpper.position.y = -0.16;
  leftLegPivot.add(llUpper);
  const llLowerPivot = new THREE.Group();
  llLowerPivot.position.y = -0.32;
  leftLegPivot.add(llLowerPivot);
  const llLower = new THREE.Mesh(GEO.lowerLeg, MAT.skin);
  llLower.position.y = -0.14;
  llLowerPivot.add(llLower);
  const llSandal = new THREE.Mesh(GEO.sandal, MAT.sandal);
  llSandal.position.set(0, -0.28, 0.04);
  llLowerPivot.add(llSandal);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.63, 0);
  const rlUpper = new THREE.Mesh(GEO.upperLeg, shortsMat);
  rlUpper.position.y = -0.16;
  rightLegPivot.add(rlUpper);
  const rlLowerPivot = new THREE.Group();
  rlLowerPivot.position.y = -0.32;
  rightLegPivot.add(rlLowerPivot);
  const rlLower = new THREE.Mesh(GEO.lowerLeg, MAT.skin);
  rlLower.position.y = -0.14;
  rlLowerPivot.add(rlLower);
  const rlSandal = new THREE.Mesh(GEO.sandal, MAT.sandal);
  rlSandal.position.set(0, -0.28, 0.04);
  rlLowerPivot.add(rlSandal);
  body.add(rightLegPivot);

  const propTuna = new THREE.Group();
  propTuna.visible = false;
  const ptBody = new THREE.Mesh(GEO.handTunaBody, MAT.tunaBack);
  propTuna.add(ptBody);
  const ptBelly = new THREE.Mesh(GEO.handTunaBelly, MAT.tunaBelly);
  ptBelly.position.set(0, -0.06, 0.04);
  propTuna.add(ptBelly);
  const ptTail = new THREE.Mesh(GEO.handTunaTail, MAT.tunaFin);
  ptTail.position.set(0, 0, -0.62);
  propTuna.add(ptTail);
  const ptFin = new THREE.Mesh(GEO.handTunaFin, MAT.tunaFin);
  ptFin.position.set(0, 0.14, 0.1);
  propTuna.add(ptFin);
  propTuna.rotation.x = -0.35;
  propTuna.position.set(0, 1.85, 0.12);
  body.add(propTuna);

  return {
    root,
    body,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    lLowerPivot,
    rLowerPivot,
    leftLegPivot,
    rightLegPivot,
    llLowerPivot,
    rlLowerPivot,
    propTuna,
  };
}

export function createAvatar(look: Look): Avatar {
  const shirtMat = makeToon(look.shirt);
  const shortsMat = makeToon(look.shorts);
  const rig = buildRig(shirtMat, shortsMat);

  let x = 0;
  let z = 0;
  let yaw = 0;
  let targetYaw = 0;

  let walkTarget: Point | null = null;
  let walkResolve: ((ok: boolean) => void) | null = null;

  let activePose: Pose | null = null;
  let poseTime = 0;
  let wasWalking = false;

  function finishWalk(ok: boolean): void {
    if (walkResolve) {
      const resolve = walkResolve;
      walkResolve = null;
      walkTarget = null;
      resolve(ok);
    } else {
      walkTarget = null;
    }
  }

  function cancelPose(): void {
    activePose = null;
    poseTime = 0;
    rig.propTuna.visible = false;
  }

  function resetLimbs(): void {
    rig.leftArmPivot.rotation.x = 0;
    rig.leftArmPivot.rotation.z = 0;
    rig.rightArmPivot.rotation.x = 0;
    rig.rightArmPivot.rotation.z = 0;
    rig.lLowerPivot.rotation.x = 0;
    rig.rLowerPivot.rotation.x = 0;
    rig.leftLegPivot.rotation.x = 0;
    rig.rightLegPivot.rotation.x = 0;
    rig.llLowerPivot.rotation.x = 0;
    rig.rlLowerPivot.rotation.x = 0;
    rig.headPivot.rotation.x = 0;
    rig.headPivot.rotation.z = 0;
    rig.body.position.y = 0;
    rig.body.rotation.x = 0;
    rig.body.rotation.z = 0;
  }

  function place(p: Point): void {
    finishWalk(false);
    cancelPose();
    resetLimbs();
    x = p.x;
    z = p.z;
    rig.root.position.set(x, 0, z);
  }

  function walkTo(p: Point): Promise<boolean> {
    const dx = p.x - x;
    const dz = p.z - z;
    if (Math.hypot(dx, dz) < ARRIVE_EPS) {
      finishWalk(false);
      return Promise.resolve(true);
    }
    finishWalk(false);
    cancelPose();
    walkTarget = { x: p.x, z: p.z };
    return new Promise((resolve) => {
      walkResolve = resolve;
    });
  }

  function position(): Point {
    return { x, z };
  }

  function setLook(next: Look): void {
    shirtMat.color.set(next.shirt);
    shortsMat.color.set(next.shorts);
  }

  function play(pose: Pose): void {
    if (walkTarget) return;
    activePose = pose;
    poseTime = 0;
    rig.propTuna.visible = pose === 'celebrate';
  }

  function applyIdle(t: number): void {
    const breath = Math.sin(t * 2.2) * 0.015;
    rig.body.position.y = breath;
    rig.headPivot.rotation.x = breath * 0.4;
  }

  function applyWalk(t: number, moving: boolean): void {
    if (!moving) return;
    const cycle = t * 8;
    const swing = Math.sin(cycle) * 0.55;
    rig.leftArmPivot.rotation.x = swing;
    rig.rightArmPivot.rotation.x = -swing;
    rig.lLowerPivot.rotation.x = -Math.max(0, swing) * 0.35;
    rig.rLowerPivot.rotation.x = -Math.max(0, -swing) * 0.35;
    rig.leftLegPivot.rotation.x = -swing;
    rig.rightLegPivot.rotation.x = swing;
    rig.llLowerPivot.rotation.x = Math.max(0, swing) * 0.4;
    rig.rlLowerPivot.rotation.x = Math.max(0, -swing) * 0.4;
    rig.body.position.y = Math.abs(Math.sin(cycle)) * 0.04;
  }

  function applyPose(dt: number): boolean {
    if (!activePose) return false;
    poseTime += dt;
    const dur = POSE_DUR[activePose];
    const u = Math.min(1, poseTime / dur);

    if (activePose === 'wave') {
      const hop = Math.sin(u * Math.PI) * 0.12;
      rig.body.position.y = hop;
      const armUp = THREE.MathUtils.smoothstep(u, 0.1, 0.35) * 2.4;
      rig.rightArmPivot.rotation.x = -armUp;
      rig.rightArmPivot.rotation.z = -0.2;
      rig.rLowerPivot.rotation.x = -0.5;
      rig.headPivot.rotation.z = Math.sin(u * Math.PI * 4) * 0.08;
    } else if (activePose === 'fish') {
      rig.body.rotation.x = THREE.MathUtils.lerp(0, 0.35, Math.min(1, u * 2));
      const pull = Math.sin(u * Math.PI * 3) * 0.6;
      rig.rightArmPivot.rotation.x = pull + 0.5;
      rig.leftArmPivot.rotation.x = -pull * 0.3;
      rig.body.position.y = Math.sin(u * Math.PI) * 0.05;
    } else if (activePose === 'celebrate') {
      const jump = Math.sin(u * Math.PI) * 0.35;
      rig.body.position.y = jump;
      rig.leftArmPivot.rotation.x = -2.6;
      rig.rightArmPivot.rotation.x = -2.6;
      rig.lLowerPivot.rotation.x = -0.3;
      rig.rLowerPivot.rotation.x = -0.3;
      rig.propTuna.position.y = 1.85 + jump * 0.5;
      rig.propTuna.rotation.x = -0.35;
      rig.body.rotation.z = Math.sin(u * Math.PI * 2) * 0.06;
    }

    if (poseTime >= dur) {
      cancelPose();
      resetLimbs();
      return false;
    }
    return true;
  }

  function update(dt: number, t: number): void {
    let walking = false;

    if (walkTarget) {
      const dx = walkTarget.x - x;
      const dz = walkTarget.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < ARRIVE_EPS) {
        x = walkTarget.x;
        z = walkTarget.z;
        finishWalk(true);
      } else {
        walking = true;
        const step = WALK_SPEED * dt;
        const move = Math.min(step, dist);
        const nx = dx / dist;
        const nz = dz / dist;
        x += nx * move;
        z += nz * move;
        targetYaw = Math.atan2(dx, dz);
      }
    }

    yaw = lerpYaw(yaw, walking ? targetYaw : yaw, dt, TURN_SPEED);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = yaw;

    if (walking) {
      cancelPose();
      applyWalk(t, true);
    } else if (applyPose(dt)) {
      // pose active
    } else {
      if (wasWalking) resetLimbs();
      applyIdle(t);
    }
    wasWalking = walking;
  }

  function dispose(): void {
    finishWalk(false);
    shirtMat.dispose();
    shortsMat.dispose();
    rig.root.removeFromParent();
  }

  return { object: rig.root, place, walkTo, position, setLook, play, update, dispose };
}