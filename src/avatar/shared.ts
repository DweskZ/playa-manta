import * as THREE from 'three';

const gradientCanvas = document.createElement('canvas');
gradientCanvas.width = 3;
gradientCanvas.height = 1;
const gctx = gradientCanvas.getContext('2d')!;
gctx.fillStyle = '#3a3a3a';
gctx.fillRect(0, 0, 1, 1);
gctx.fillStyle = '#9a9a9a';
gctx.fillRect(1, 0, 1, 1);
gctx.fillStyle = '#f0f0f0';
gctx.fillRect(2, 0, 1, 1);

export const gradientMap = new THREE.CanvasTexture(gradientCanvas);
gradientMap.minFilter = THREE.NearestFilter;
gradientMap.magFilter = THREE.NearestFilter;
gradientMap.needsUpdate = true;

export function makeToon(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap });
}

export const MAT = {
  skin: makeToon('#e8a574'),
  hair: makeToon('#2c1810'),
  straw: makeToon('#f7e3a1'),
  hatBand: makeToon('#1a1a1a'),
  eye: makeToon('#1a1a1a'),
  cheek: makeToon('#e89090'),
  sandal: makeToon('#8b6914'),
  tunaBack: makeToon('#2f7de1'),
  tunaBelly: makeToon('#e8eef5'),
  tunaFin: makeToon('#ffd400'),
  tunaEyeWhite: makeToon('#ffffff'),
  tunaPupil: makeToon('#111111'),
  ripple: makeToon('#88cce8'),
  sparkle: makeToon('#ffffaa'),
  beacon: makeToon('#ffd400'),
  beaconOutline: makeToon('#1a1a1a'),
};

export const GEO = {
  torso: new THREE.BoxGeometry(0.5, 0.42, 0.36),
  head: new THREE.BoxGeometry(0.56, 0.5, 0.5),
  hairCap: new THREE.BoxGeometry(0.54, 0.12, 0.48),
  hatCrown: new THREE.CylinderGeometry(0.22, 0.24, 0.26, 10),
  hatBrim: new THREE.CylinderGeometry(0.42, 0.42, 0.022, 11),
  hatBand: new THREE.CylinderGeometry(0.252, 0.252, 0.038, 10),
  cheek: new THREE.BoxGeometry(0.1, 0.08, 0.04),
  eye: new THREE.BoxGeometry(0.09, 0.14, 0.05),
  upperArm: new THREE.CylinderGeometry(0.08, 0.09, 0.28, 6),
  lowerArm: new THREE.CylinderGeometry(0.07, 0.08, 0.24, 6),
  upperLeg: new THREE.CylinderGeometry(0.117, 0.13, 0.32, 6),
  lowerLeg: new THREE.CylinderGeometry(0.104, 0.117, 0.28, 6),
  short: new THREE.BoxGeometry(0.52, 0.16, 0.39),
  sandal: new THREE.BoxGeometry(0.2, 0.07, 0.3),
  handTunaBody: new THREE.BoxGeometry(0.38, 0.18, 1.0),
  handTunaBelly: new THREE.BoxGeometry(0.34, 0.1, 0.82),
  handTunaTail: new THREE.BoxGeometry(0.12, 0.2, 0.28),
  handTunaFin: new THREE.BoxGeometry(0.1, 0.22, 0.05),
  tunaBody: new THREE.BoxGeometry(0.36, 0.42, 1.1),
  tunaBelly: new THREE.BoxGeometry(0.34, 0.12, 0.9),
  tunaHead: new THREE.BoxGeometry(0.32, 0.34, 0.38),
  tunaTail: new THREE.BoxGeometry(0.1, 0.32, 0.35),
  tunaDorsal: new THREE.BoxGeometry(0.06, 0.28, 0.2),
  tunaPectoralL: new THREE.BoxGeometry(0.22, 0.06, 0.12),
  tunaPectoralR: new THREE.BoxGeometry(0.22, 0.06, 0.12),
  tunaEyeWhite: new THREE.BoxGeometry(0.14, 0.14, 0.06),
  tunaPupil: new THREE.BoxGeometry(0.07, 0.08, 0.04),
  hitSphere: new THREE.SphereGeometry(2.4, 10, 8),
  rippleRing: new THREE.RingGeometry(0.15, 0.55, 12),
  sparkle: new THREE.BoxGeometry(0.12, 0.12, 0.12),
  beaconCone: new THREE.ConeGeometry(0.22, 0.42, 8),
  beaconConeOutline: new THREE.ConeGeometry(0.28, 0.48, 8),
};

export const HIT_MAT = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});

MAT.ripple.transparent = true;
MAT.ripple.opacity = 0.65;
MAT.ripple.depthWrite = false;

MAT.sparkle.transparent = true;
MAT.sparkle.depthWrite = false;

/** Shortest-angle yaw lerp; writes into `out`. */
export function lerpYaw(current: number, target: number, dt: number, speed: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const step = speed * dt;
  if (Math.abs(diff) <= step) return target;
  return current + Math.sign(diff) * step;
}