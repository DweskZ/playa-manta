import type * as THREE from 'three';

/**
 * World units. Ground is y = 0.
 * Screen: -x is up-left (sea), -z is up-right (hotel), +x+z is towards the viewer.
 * Keep SAND and TUNA_SPAWN in sync with the SQL migrations.
 */
export const SAND = { minX: -12, maxX: 16, minZ: -10, maxZ: 14 } as const;
export const TUNA_SPAWN = { x: -16.5, minZ: -8, maxZ: 12 } as const;
export const WALK_SPEED = 4;
export const CATCH_DISTANCE = 7;
export const CHAT_MAX = 80;
export const NAME_MAX = 16;
export const BOAT_GOAL = 12;

export const SHIRT_COLORS = ['#f4f1de', '#e63946', '#f4a261', '#ffd166', '#2a9d8f', '#3a86ff', '#8338ec', '#ff70a6'];
export const SHORTS_COLORS = ['#1d3557', '#264653', '#6d4c41', '#2b9348', '#9d0208', '#495057'];

export const TOPS = ['plain', 'tee', 'tee_light', 'hoodie'] as const;
export const HATS = ['toquilla', 'cap', 'cap_gold'] as const;
export const HAIRS = ['corto', 'largo', 'monos', 'rizado'] as const;
export type Hair = (typeof HAIRS)[number];
export type Top = (typeof TOPS)[number];
export type Hat = (typeof HATS)[number];
export type ItemId = Exclude<Top, 'plain'> | Exclude<Hat, 'toquilla'>;

/** Supabase merch, paid with caught tunas. Keep prices in sync with public.shop in SQL. */
export const SHOP: { id: ItemId; slot: 'top' | 'hat'; name: string; price: number }[] = [
  { id: 'tee', slot: 'top', name: 'Camiseta Supabase', price: 1 },
  { id: 'cap', slot: 'hat', name: 'Gorra Supabase', price: 2 },
  { id: 'tee_light', slot: 'top', name: 'Camiseta clara', price: 2 },
  { id: 'hoodie', slot: 'top', name: 'Hoodie Supabase', price: 3 },
  { id: 'cap_gold', slot: 'hat', name: 'Gorra dorada', price: 5 },
];

export interface Look {
  /** Plain shirt colour, used when top is 'plain'. */
  shirt: string;
  shorts: string;
  top: Top;
  hat: Hat;
  /** Missing for players who never chose one; the avatar then picks it from the id. */
  hair?: Hair;
}

/** What the player owns. `tunas` is the spendable balance. */
export interface Wardrobe {
  tunas: number;
  owned: ItemId[];
  look: Look;
}

export interface Point {
  x: number;
  z: number;
}

export interface Player extends Look, Point {
  id: string;
  name: string;
}

export interface Tuna extends Point {
  id: string;
  expires_at: string;
  caught_by: string | null;
}

export interface Boat {
  count: number;
  goal: number;
  parties: number;
}

export interface LeaderRow {
  id: string;
  shirt: string;
  shorts: string;
  name: string;
  tunas: number;
}

/** src/world/index.ts must export: createWorld(container: HTMLElement): World */
export interface World {
  scene: THREE.Scene;
  /** Renders one frame. dt in seconds, t = elapsed seconds. */
  render(dt: number, t: number): void;
  /** Smoothly follows a point. null shows the whole beach (projector mode). */
  follow(target: Point | null): void;
  /** Client coordinates to a point on the sand, clamped to SAND. null if the ray misses the ground. */
  pickGround(clientX: number, clientY: number): Point | null;
  /** Raycasts against an object and its descendants. */
  hits(clientX: number, clientY: number, object: THREE.Object3D): boolean;
  /** World position to CSS pixels relative to the container. */
  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
  setBoat(boat: Boat): void;
  /** Dusk plus pixel fireworks for about 8 seconds. */
  party(): void;
  splash(x: number, z: number): void;
}

export type Pose = 'wave' | 'fish' | 'celebrate' | 'dance' | 'kick';
export type Mood = 'happy' | 'love' | 'sad' | 'wow';

/** src/avatar/index.ts must export: createAvatar(look: Look): Avatar and createTuna(): TunaModel */
export interface Avatar {
  /** Origin at the feet. About 2 units tall. */
  object: THREE.Group;
  /** Place immediately without walking. */
  place(p: Point): void;
  /** Walk in a straight line at WALK_SPEED. Resolves true on arrival, false if replaced by another walk. */
  walkTo(p: Point): Promise<boolean>;
  position(): Point;
  setLook(look: Look): void;
  play(pose: Pose): void;
  /** Moves the mouth for a while, when a chat message appears. */
  talk(seconds: number): void;
  /** Holds an expression for a few seconds. */
  feel(mood: Mood): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface TunaModel {
  /** Includes a larger invisible hit area that still raycasts. Jumps out of the water in a loop. */
  object: THREE.Group;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface UIHandlers {
  onChat(text: string): void;
  onWave(): void;
  /** Any change of colours or owned clothes. */
  onLook(look: Look): void;
  onBuy(item: ItemId): void;
}

/** src/ui/index.ts must export: createUI(root: HTMLElement, opts: { tv: boolean; url: string }): UI */
export interface UI {
  /** Entry screen. Resolves when the visitor submits a valid name. */
  askEntry(defaults: { name: string; look: Look }): Promise<{ name: string; look: Look }>;
  /** Disables the entry form while connecting. */
  setEntering(busy: boolean, error?: string): void;
  /** Removes the entry screen and shows the HUD. */
  showGame(handlers: UIHandlers): void;
  setOnline(count: number): void;
  /** Refreshes the balance, owned items and selection in the clothes dialog. */
  setWardrobe(wardrobe: Wardrobe): void;
  setBoat(boat: Boat): void;
  setLeaders(rows: LeaderRow[], selfId: string | null): void;
  setConnection(state: 'ok' | 'connecting' | 'error'): void;
  toast(text: string): void;
  partyBanner(): void;
  /** Invites the player to vote, once per visit. */
  askVote(): void;
  /** Name tag and bubble anchored above a player. Called every frame, must not cause layout thrashing. */
  label(id: string, name: string, pos: { x: number; y: number; visible: boolean }, self: boolean): void;
  bubble(id: string, text: string): void;
  removeLabel(id: string): void;
}

/** Broadcast events on channel "playa". */
export interface Events {
  move: { id: string; x: number; z: number };
  chat: { id: string; text: string };
  ola: { id: string };
  /** The ball flies from one point to another. `id` is missing when it only tells newcomers where it is. */
  kick: { id?: string; from: Point; to: Point };
  look: { id: string } & Look;
  /** Sent by the database when somebody is challenged to rock, paper, scissors. */
  reto: { duel: string; from: string; to: string };
  /** Sent by the database once both hands are in. Hands are null when the challenge was declined. */
  duelo: { from: string; to: string; winner: string | null; a: string | null; b: string | null };
  /** Sent by the Edge Function: the AI guide talks to the whole beach. */
  capi: { text: string; action: 'none' | 'wave' | 'celebrate' | 'ola' };
}
