import type * as THREE from 'three';
import { createAvatar } from './avatar';
import { freeTile } from './board';
import { type Point, SAND } from './contracts';

export const HOST_ID = 'host';
export const HOST_NAME = 'Capi · guía IA';
/** A stroll around the middle of the beach. */
const ROUTE: Point[] = [
  { x: SAND.minX + 9, z: SAND.minZ + 9 },
  { x: SAND.minX + 5, z: SAND.minZ + 13 },
  { x: SAND.minX + 9, z: SAND.minZ + 17 },
  { x: SAND.minX + 14, z: SAND.minZ + 15 },
  { x: SAND.minX + 13, z: SAND.minZ + 9 },
];
const STOP_MS = 14000;
/** The stop depends only on the clock, so every screen agrees without sending a message. */
const currentStop = () => Math.floor(Date.now() / STOP_MS) % ROUTE.length;

const TIPS = [
  'Toca un atún cuando salte en la orilla y corre a pescarlo',
  'Con 12 atunes llenamos la lancha y empieza la fiesta',
  'Invita a alguien con el botón QR',
  'Con tus atunes puedes comprar ropa de Supabase en la tienda',
  'Escribe «baila» en el chat y tu personaje bailará',
  'Toca a alguien y rétalo a piedra, papel o tijera. A mí también',
  'Hay una pelota en la arena: tócala y patéala',
  'Manta es la capital mundial del atún',
];

/**
 * Capi's body runs on every device, so it never counts as a person on the beach.
 * Its voice comes from the AI Edge Function; the scripted lines cover silences and outages.
 */
export function createHost(
  scene: THREE.Scene,
  bubble: (id: string, text: string) => void,
  freeSpot: (p: Point) => Point,
) {
  const avatar = createAvatar({ shirt: '#ffd166', shorts: '#1d3557', top: 'hoodie', hat: 'cap' }, 'capi');
  let stop = currentStop();
  let goal = freeTile(ROUTE[stop]!, new Set());
  avatar.place(goal);
  avatar.object.rotation.y = Math.PI / 4;
  scene.add(avatar.object);

  const say = (id: string, text: string) => {
    bubble(id, text);
    avatar.talk(Math.min(0.8 + text.length * 0.05, 5));
  };

  const queue: string[] = [];
  let quietUntil = 0;
  let tip = 0;
  let busyUntil = 0;

  return {
    avatar,
    get position(): Point {
      return avatar.position();
    },
    /** The tile Capi stands on or walks to. */
    get goal(): Point {
      return goal;
    },
    greet(name: string) {
      if (queue.length < 4) queue.push(`¡Hola, ${name}! Te doy la bienvenida a Playa Manta`);
    },
    /** Stays in place for a moment, for example during a game. */
    hold(seconds: number) {
      busyUntil = performance.now() / 1000 + seconds;
    },
    /** Shown while the AI writes its answer. */
    think() {
      bubble(HOST_ID, '…');
      quietUntil = performance.now() / 1000 + 12;
    },
    /** Something the AI said, shown right away. */
    speak(text: string) {
      queue.length = 0;
      say(HOST_ID, text);
      quietUntil = performance.now() / 1000 + 6;
    },
    /** Scripted answer for when the AI is not available. */
    tip() {
      queue.unshift(TIPS[tip++ % TIPS.length]!);
      quietUntil = 1;
    },
    party() {
      queue.unshift('¡Llenamos la lancha! ¡Que empiece la fiesta!');
      avatar.play('dance');
      busyUntil = performance.now() / 1000 + 14;
    },
    update(dt: number, t: number) {
      avatar.update(dt, t);
      // Capi stands still while talking, dancing or thinking, then catches up.
      const due = currentStop();
      if (due !== stop && t >= quietUntil && t >= busyUntil) {
        stop = due;
        goal = freeSpot(ROUTE[stop]!);
        void avatar.walkTo(goal);
      }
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
