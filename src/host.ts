import type * as THREE from 'three';
import { createAvatar } from './avatar';
import { type Point, SAND } from './contracts';

export const HOST_ID = 'host';
export const HOST_NAME = 'Capi · guía';
const HOST_TILE: Point = { x: SAND.minX + 9, z: SAND.minZ + 9 };

const TIPS = [
  'Toca un atún cuando salte en la orilla y corre a pescarlo',
  'Con 12 atunes llenamos la lancha y empieza la fiesta',
  'Invita a alguien con el botón QR',
  'Manta es la capital mundial del atún',
];

/** Scripted guide. It runs on every device, so it never counts as a person on the beach. */
export function createHost(scene: THREE.Scene, say: (id: string, text: string) => void) {
  const avatar = createAvatar({ shirt: '#ffd166', shorts: '#1d3557' });
  avatar.place(HOST_TILE);
  avatar.object.rotation.y = Math.PI / 4;
  scene.add(avatar.object);

  const queue: string[] = [];
  let quietUntil = 0;
  let tip = 0;

  return {
    avatar,
    position: HOST_TILE,
    greet(name: string) {
      if (queue.length < 4) queue.push(`¡Hola, ${name}! Te doy la bienvenida a Playa Manta`);
    },
    /** Answers when someone asks for help in the chat. */
    hear(text: string) {
      if (/\b(ayuda|capi|c[oó]mo)\b/i.test(text)) queue.unshift(TIPS[tip++ % TIPS.length]!);
    },
    party() {
      queue.unshift('¡Llenamos la lancha! ¡Que empiece la fiesta!');
      avatar.play('celebrate');
    },
    update(dt: number, t: number) {
      avatar.update(dt, t);
      if (t < quietUntil) return;
      const next = queue.shift();
      if (next) {
        say(HOST_ID, next);
        avatar.play('wave');
        quietUntil = t + 5.5;
        return;
      }
      if (quietUntil > 0 && t > quietUntil + 14) {
        say(HOST_ID, TIPS[tip++ % TIPS.length]!);
        quietUntil = t + 5.5;
      }
      if (quietUntil === 0) quietUntil = t;
    },
  };
}
