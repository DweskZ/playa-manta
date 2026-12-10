import { HAIRS, HATS, SAND, SHIRT_COLORS, SHOP, SHORTS_COLORS, TOPS } from './contracts';
import type { Avatar, Boat, ItemId, Look, Player, Point, Tuna, TunaModel, Wardrobe } from './contracts';
import { createAvatar, createTuna } from './avatar';
import { createBall, kickTarget } from './ball';
import { createBoard, freeTile, tileKey } from './board';
import { createDuelPanel, HANDS, type Hand, isHand, randomHand } from './duel';
import { createHost, HOST_ID, HOST_NAME } from './host';
import { createUI } from './ui';
import { createParty } from './party';
import { createWorld } from './world';
import * as net from './net';
import * as sound from './sound';
import { shouldResume, watchForUpdates } from './update';

const CHAT_INTERVAL = 1000;
const tv = new URLSearchParams(location.search).has('tv');
const worldEl = document.querySelector<HTMLElement>('#world')!;
const ui = createUI(document.querySelector<HTMLElement>('#ui')!, { tv, url: location.origin });
const world = createWorld(worldEl);

const board = createBoard(world.scene);
const ball = createBall(world.scene);
const party = createParty(world.scene);
// Whoever stops walking during the party joins the dance.
setInterval(() => {
  if (!party.active) return;
  for (const a of actors.values()) a.avatar.play('dance');
  host.avatar.play('dance');
}, 900);
const host = createHost(world.scene, ui.bubble, (p) => freeTile(p, new Set([...actors.values()].map((a) => tileKey(a.goal)))));

/** `goal` is the tile the player occupies or is walking to. */
type Actor = { name: string; look: Look; avatar: Avatar; goal: Point };
const actors = new Map<string, Actor>();
let self: Player | null = null;
let room: net.Room | null = null;
let boat: Boat | null = null;

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const onSand = (p: Point): Point => ({ x: clamp(p.x, SAND.minX, SAND.maxX), z: clamp(p.z, SAND.minZ, SAND.maxZ) });

/** Tiles in use by everyone except the given player. */
function takenTiles(exceptId: string): Set<string> {
  const taken = new Set([tileKey(host.goal)]);
  for (const [id, a] of actors) if (id !== exceptId) taken.add(tileKey(a.goal));
  return taken;
}
const spawnPoint = (): Point => ({ x: -6 + Math.random() * 10, z: -2 + Math.random() * 9 });
const isPoint = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.z);

function addActor(id: string, name: string, look: Look, at: Point): Actor {
  const avatar = createAvatar(look, id);
  avatar.place(at);
  world.scene.add(avatar.object);
  const actor: Actor = { name, look, avatar, goal: at };
  actors.set(id, actor);
  return actor;
}

function removeActor(id: string) {
  actors.get(id)?.avatar.dispose();
  actors.delete(id);
  ui.removeLabel(id);
}

// --- Tuna -------------------------------------------------------------------
let tuna: { data: Tuna; model: TunaModel; until: number } | null = null;
let catching = false;

// The sea is often off screen on phones, so a button at the edge points at the tuna.
const pointer = document.createElement('button');
pointer.className = 'pm-pointer';
pointer.type = 'button';
pointer.hidden = true;
pointer.innerHTML = '<span class="pm-pointer__arrow" aria-hidden="true"></span><span>¡Atún!</span>';
pointer.addEventListener('click', () => tuna && void goFish(tuna.data));
document.querySelector('#ui')!.append(pointer);

function updatePointer(me: Point | null) {
  if (!tuna || !me) {
    pointer.hidden = true;
    return;
  }
  const { innerWidth: w, innerHeight: h } = window;
  const at = world.project(tuna.data.x, 1, tuna.data.z);
  const seen = at.x > 30 && at.x < w - 30 && at.y > 130 && at.y < h - 130;
  pointer.hidden = seen || catching;
  if (pointer.hidden) return;
  let x = clamp(at.x, 62, w - 62);
  const y = clamp(at.y, 190, h - 222);
  // Step aside from the player's own name and bubble, which sit near the centre.
  if (Math.abs(x - w / 2) < 130 && Math.abs(y - h / 2) < 260) x = clamp(w / 2 + (x < w / 2 ? -150 : 150), 62, w - 62);
  pointer.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
  pointer.style.setProperty('--angle', `${Math.atan2(at.y - y, at.x - x)}rad`);
}

function clearTuna() {
  tuna?.model.dispose();
  tuna = null;
}

function showTuna(data: Tuna) {
  if (data.caught_by) {
    if (tuna?.data.id === data.id) {
      world.splash(data.x, data.z);
      clearTuna();
    }
    const winner = actors.get(data.caught_by);
    winner?.avatar.play('celebrate');
    if (winner && data.caught_by !== self?.id) ui.toast(`${winner.name} pescó un atún`);
    scheduleLeaders();
    return;
  }
  if (tuna?.data.id === data.id) return;
  // Device clocks drift, so the lifetime is measured locally and the server has the last word.
  const left = clamp(Date.parse(data.expires_at) - Date.now(), 4000, 14000);
  clearTuna();
  const model = createTuna();
  model.object.position.set(data.x, 0, data.z);
  world.scene.add(model.object);
  world.splash(data.x, data.z);
  tuna = { data, model, until: performance.now() + left };
  sound.play('tuna');
}

async function goFish(target: Tuna) {
  if (!self || catching) return;
  const me = actors.get(self.id);
  if (!me) return;
  const arrived = await walkSelf(onSand(target));
  if (!arrived) return;
  catching = true;
  try {
    me.avatar.play('fish');
    // The server checks the saved position, so it must land before the catch.
    await net.savePosition(me.avatar.position());
    const result = await net.catchTuna(target.id);
    if (result.ok) {
      sound.play('catch');
      window.setTimeout(ui.askVote, 6000);
      ui.toast('¡Pescaste un atún! Cámbialo por ropa en la tienda');
      void refreshWardrobe();
    }
    else if (result.reason === 'gone') ui.toast('Se te escapó. ¡Ya viene otro!');
    else if (result.reason === 'far') ui.toast('Acércate más a la orilla');
    else ui.toast('El mar está agitado, inténtalo otra vez');
  } finally {
    catching = false;
  }
}

// --- Movement ---------------------------------------------------------------
let lastMove = 0;
let online = 1;
/** Every step reaches everyone, so traffic grows with the square of the crowd. */
const moveInterval = () => clamp(online * online * 12, 700, 4000);
let moveTimer = 0;

function announceMove(p: Point) {
  clearTimeout(moveTimer);
  const wait = moveInterval() - (performance.now() - lastMove);
  const fire = () => {
    lastMove = performance.now();
    if (self) room?.send('move', { id: self.id, x: p.x, z: p.z });
    void net.savePosition(p);
  };
  if (wait <= 0) fire();
  else moveTimer = window.setTimeout(fire, wait);
}

function walkSelf(p: Point): Promise<boolean> {
  const me = self && actors.get(self.id);
  if (!me) return Promise.resolve(false);
  const goal = freeTile(p, takenTiles(self!.id));
  me.goal = goal;
  board.mark(goal);
  announceMove(goal);
  return me.avatar.walkTo(goal).then((arrived) => {
    if (arrived) board.mark(null);
    return arrived;
  });
}

/**
 * Two people can pick the same tile before hearing about each other.
 * The lower id keeps it and the other steps aside; checking on a timer also heals missed messages.
 */
function resolveTile() {
  const me = self && actors.get(self.id);
  if (!self || !me || catching) return;
  const mine = tileKey(me.goal);
  for (const [id, a] of actors) {
    if (id < self.id && tileKey(a.goal) === mine) {
      void walkSelf(me.goal);
      return;
    }
  }
}
setInterval(resolveTile, 900);

worldEl.addEventListener('click', (e) => {
  if (!self) return;
  sound.unlock();
  if (tuna && world.hits(e.clientX, e.clientY, tuna.model.object)) {
    void goFish(tuna.data);
    return;
  }
  if (world.hits(e.clientX, e.clientY, ball.object)) {
    void kickBall();
    return;
  }
  if (world.hits(e.clientX, e.clientY, host.avatar.object)) {
    void challenge(HOST_ID, 'Capi');
    return;
  }
  for (const [id, a] of actors) {
    if (id === self.id || !world.hits(e.clientX, e.clientY, a.avatar.object)) continue;
    void challenge(id, a.name);
    return;
  }
  const p = world.pickGround(e.clientX, e.clientY);
  if (p) void walkSelf(onSand(p));
});

// --- Ball -----------------------------------------------------------------------
let lastKick = 0;
/** True when this player made the last kick, so they tell newcomers where the ball is. */
let keepsBall = false;

async function kickBall() {
  const me = self && actors.get(self.id);
  if (!self || !me) return;
  const start = { ...me.avatar.position() };
  const aim = { ...ball.target };
  if (Math.hypot(aim.x - start.x, aim.z - start.z) > 2.2 && !(await walkSelf(aim))) return;
  const now = performance.now();
  const at = me.avatar.position();
  // Somebody else may have kicked it away in the meantime.
  if (!self || now - lastKick < Math.max(900, moveInterval()) || Math.hypot(ball.position.x - at.x, ball.position.z - at.z) > 3.2) return;
  lastKick = now;
  const from = { ...ball.position };
  const kick = { id: self.id, from, to: kickTarget(from, start) };
  room?.send('kick', kick);
  keepsBall = true;
  showKick(kick);
}

function showKick(e: { id?: string; from: Point; to: Point }) {
  ball.kick(e.from, e.to);
  if (!e.id) return;
  actors.get(e.id)?.avatar.play('kick');
  sound.play('kick');
}

// --- Rock, paper, scissors ------------------------------------------------------
const duelPanel = createDuelPanel(document.querySelector<HTMLElement>('#ui')!);
let duelTimer = 0;

async function challenge(id: string, name: string) {
  if (!self) return;
  if (id === HOST_ID) host.hold(12);
  const hand = await duelPanel.ask(`Reta a ${name}`, 12);
  if (!hand || !self) return;
  if (id === HOST_ID) {
    const other = randomHand();
    showDuel(self.id, HOST_ID, hand, other, hand === other ? null : HANDS[hand].beats === other ? self.id : HOST_ID);
    return;
  }
  const sent = await net.startDuel(id, hand);
  if (!sent) {
    ui.toast(`${name} no puede jugar ahora. Inténtalo en unos segundos`);
    return;
  }
  ui.toast(`Retaste a ${name}. Esperando su jugada…`);
  clearTimeout(duelTimer);
  duelTimer = window.setTimeout(() => ui.toast(`${name} no respondió a tiempo`), 19000);
}

function showDuel(from: string, to: string, a: Hand, b: Hand, winner: string | null) {
  const body = (id: string) => (id === HOST_ID ? host.avatar : actors.get(id)?.avatar);
  const name = (id: string) => (id === HOST_ID ? 'Capi' : (actors.get(id)?.name ?? 'Alguien'));
  ui.bubble(from, HANDS[a].icon);
  ui.bubble(to, HANDS[b].icon);
  host.hold(from === HOST_ID || to === HOST_ID ? 9 : 0);
  window.setTimeout(() => {
    if (!winner) {
      body(from)?.feel('wow');
      body(to)?.feel('wow');
      ui.toast(`${name(from)} y ${name(to)} empataron con ${HANDS[a].name.toLowerCase()}`);
      return;
    }
    const loser = winner === from ? to : from;
    const [best, worst] = winner === from ? [a, b] : [b, a];
    body(winner)?.play('dance');
    body(loser)?.feel('sad');
    if (winner === self?.id) {
      sound.play('buy');
      window.setTimeout(ui.askVote, 6000);
    }
    ui.toast(`¡${name(winner)} le ganó a ${name(loser)}! ${HANDS[best].name} vence a ${HANDS[worst].name.toLowerCase()}`);
  }, 900);
}

// --- Boat and leaderboard -----------------------------------------------------
function applyBoat(next: Boat) {
  const filled = boat !== null && next.parties > boat.parties;
  boat = next;
  world.setBoat(next);
  ui.setBoat(next);
  if (filled) celebrate();
}

function celebrate() {
  party.start();
  world.party();
  sound.play('party');
  ui.partyBanner();
  host.party();
  if (self) window.setTimeout(ui.askVote, 15000);
  for (const a of actors.values()) a.avatar.play('dance');
}

let leadersTimer = 0;
function scheduleLeaders() {
  clearTimeout(leadersTimer);
  leadersTimer = window.setTimeout(refreshLeaders, 400 + Math.random() * 600);
}
async function refreshLeaders() {
  ui.setLeaders(await net.loadLeaders(), self?.id ?? null);
}

// --- Room ---------------------------------------------------------------------
async function syncPresence(players: Map<string, { id: string; name: string } & Look>) {
  online = Math.max(1, players.size);
  ui.setOnline(players.size);
  for (const id of [...actors.keys()]) if (id !== self?.id && !players.has(id)) removeActor(id);

  const missing = [...players.keys()].filter((id) => id !== self?.id && !actors.has(id));
  for (const [id, p] of players) {
    const known = actors.get(id);
    if (!known || id === self?.id) continue;
    known.name = p.name;
    setLook(known, p);
  }
  if (missing.length === 0) return;
  if (keepsBall) room?.send('kick', { from: ball.target, to: ball.target });
  const saved = await net.loadPositions(missing);
  for (const id of missing) {
    const p = players.get(id)!;
    if (actors.has(id)) continue;
    addActor(id, p.name, validLook(p) ?? savedLook(), saved.get(id) ?? spawnPoint());
  }
}

/** Looks arrive from other browsers, so anything outside the catalog is dropped. */
function validLook(l: Look): Look | null {
  const known =
    SHIRT_COLORS.includes(l.shirt) && SHORTS_COLORS.includes(l.shorts) && TOPS.includes(l.top) && HATS.includes(l.hat);
  if (!known) return null;
  const look = net.lookOf(l);
  if (look.hair && !HAIRS.includes(look.hair)) delete look.hair;
  return look;
}

let wardrobe: Wardrobe | null = null;
async function refreshWardrobe() {
  if (!self) return;
  const fresh = await net.loadWardrobe(self.id);
  // Colours picked a moment ago may still be on their way to the database.
  if (fresh) wardrobe = { ...fresh, look: { ...fresh.look, shirt: self.shirt, shorts: self.shorts, ...(self.hair ? { hair: self.hair } : {}) } };
  if (wardrobe) ui.setWardrobe(wardrobe);
}

function setLook(actor: Actor, look: Look) {
  const next = validLook(look);
  if (!next || (Object.keys(next) as (keyof Look)[]).every((k) => next[k] === actor.look[k])) return;
  actor.look = next;
  actor.avatar.setLook(actor.look);
}

function connect(me: Player | null) {
  ui.setConnection('connecting');
  room = net.joinRoom(me, {
    onMove: (e) => {
      const actor = actors.get(e.id);
      if (!actor || e.id === self?.id || !isPoint(e)) return;
      actor.goal = onSand(e);
      void actor.avatar.walkTo(actor.goal);
    },
    onChat: (e) => {
      if (!actors.has(e.id) || typeof e.text !== 'string') return;
      say(e.id, e.text.slice(0, 80));
    },
    onWave: (e) => {
      const actor = actors.get(e.id);
      if (actor) bigWave(actor.avatar.position(), actor.name);
    },
    onCapi: (e) => {
      if (typeof e.text !== 'string') return;
      capiHeard = true;
      const words = e.text.slice(0, 160);
      host.speak(words);
      const at = world.project(host.position.x, 2.95, host.position.z);
      if (at.x < 100 || at.x > innerWidth - 100 || at.y < (innerWidth < 600 ? 270 : 150) || at.y > innerHeight - 110) ui.toast(`Capi: ${words}`);
      if (e.action === 'ola') bigWave(host.position, 'Capi');
      else if (e.action === 'wave' || e.action === 'celebrate') host.avatar.play(e.action);
    },
    onKick: (e) => {
      if (!e.from || !e.to || !isPoint(e.from) || !isPoint(e.to)) return;
      keepsBall = false;
      showKick({ id: e.id, from: onSand(e.from), to: onSand(e.to) });
    },
    onChallenge: (e) => {
      const rival = actors.get(e.from);
      if (!self || e.to !== self.id || !rival || typeof e.duel !== 'string') return;
      sound.play('tuna');
      void duelPanel.ask(`¡${rival.name} te reta!`, 14).then((hand) => net.answerDuel(e.duel, hand ?? 'no'));
    },
    onDuel: (e) => {
      if (e.from === self?.id) clearTimeout(duelTimer);
      if (isHand(e.a) && isHand(e.b)) showDuel(e.from, e.to, e.a, e.b, e.winner);
      else if (e.from === self?.id) ui.toast(`${actors.get(e.to)?.name ?? 'Esa persona'} prefiere jugar más tarde`);
    },
    onLook: (e) => {
      const actor = actors.get(e.id);
      if (actor) setLook(actor, e);
    },
    onPresence: (players) => void syncPresence(players),
    onTuna: showTuna,
    onBoat: applyBoat,
    onStatus: (state) => {
      ui.setConnection(state);
      if (state === 'ok') void loadSharedState();
    },
  });
}

async function loadSharedState() {
  const [savedBoat, savedTuna] = await Promise.all([net.loadBoat(), net.loadTuna(), refreshLeaders()]);
  if (savedBoat) applyBoat(savedBoat);
  if (savedTuna && Date.parse(savedTuna.expires_at) > Date.now()) showTuna(savedTuna);
}

function say(id: string, text: string) {
  sound.play('chat');
  ui.bubble(id, text);
  actors.get(id)?.avatar.talk(Math.min(0.8 + text.length * 0.05, 4));
  const avatar = actors.get(id)?.avatar;
  if (!avatar) return;
  // Characters react to what people write, so no extra message is needed.
  if (/\b(hola|chao|adi[oó]s)/i.test(text)) avatar.play('wave');
  else if (/💃|🕺|\b(baila|bailo|bailemos|fiesta)/i.test(text)) avatar.play('dance');
  if (/(ja){2,}|(je){2,}|\blol\b|😂|🤣|😀|😄/i.test(text)) avatar.feel('happy');
  else if (/❤|😍|🥰|te (amo|quiero)|me encanta|hermos|lind/i.test(text)) avatar.feel('love');
  else if (/😢|😭|:\(|triste|perd[ií]|se fue/i.test(text)) avatar.feel('sad');
  else if (/😮|😱|wow|guau|incre[ií]ble|qu[eé] bac[aá]n/i.test(text)) avatar.feel('wow');
}

/** A stadium wave: arms go up one after another, spreading from whoever started it. */
let waveUntil = 0;
function bigWave(from: Point, name: string) {
  const now = performance.now();
  if (now < waveUntil) return;
  waveUntil = now + 3500;
  sound.play('wave');
  ui.toast(`¡${name} empezó una ola!`);
  for (const avatar of [...actors.values()].map((a) => a.avatar).concat(host.avatar)) {
    const p = avatar.position();
    window.setTimeout(() => avatar.play('wave'), Math.hypot(p.x - from.x, p.z - from.z) * 90);
  }
  for (let i = 0; i < 9; i++) {
    window.setTimeout(() => world.splash(-14.5, SAND.minZ + i * 3), i * 170);
  }
}

let capiHeard = false;
async function askCapi(body: Parameters<typeof net.askCapi>[0], fallback: () => void) {
  capiHeard = false;
  let ok = await net.askCapi(body);
  if (!ok && !capiHeard && body.kind === 'chat') {
    // Two questions in a row hit the per-person limit, so the second one waits its turn.
    await new Promise((resolve) => setTimeout(resolve, 4000));
    ok = await net.askCapi(body);
  }
  if (!ok && !capiHeard) fallback();
}

let lastChat = 0;
const handlers = {
  onChat(text: string) {
    const clean = text.trim().slice(0, 80);
    if (!self || !clean || performance.now() - lastChat < Math.max(CHAT_INTERVAL, moveInterval())) return;
    lastChat = performance.now();
    room?.send('chat', { id: self.id, text: clean });
    say(self.id, clean);
    const me = actors.get(self.id)!.avatar.position();
    const near = Math.hypot(me.x - host.position.x, me.z - host.position.z) < 4.5;
    // Reactions are not questions, so they never reach the AI.
    if (!/\p{L}/u.test(clean)) return;
    if (!near && !/\b(capi|ayuda)\b/i.test(clean)) return;
    host.think();
    void askCapi({ kind: 'chat', message: clean }, host.tip);
  },
  onWave() {
    const me = self && actors.get(self.id);
    if (!self || !me || performance.now() < waveUntil) return;
    room?.send('ola', { id: self.id });
    bigWave(me.avatar.position(), self.name);
  },
  async onBuy(item: ItemId) {
    const entry = SHOP.find((i) => i.id === item);
    if (!self || !entry) return;
    const ok = await net.buyItem(item);
    await refreshWardrobe();
    if (!ok) {
      ui.toast('Te faltan atunes para esa prenda');
      return;
    }
    const look = net.lookOf(self);
    handlers.onLook(entry.slot === 'top' ? { ...look, top: item as Look['top'] } : { ...look, hat: item as Look['hat'] });
    actors.get(self.id)?.avatar.play('celebrate');
    sound.play('buy');
    ui.toast(`¡Estrenas ${entry.name}!`);
  },
  onLook(look: Look) {
    const me = self && actors.get(self.id);
    if (!self || !me) return;
    const changedClothes = look.top !== self.top || look.hat !== self.hat;
    showLook(look);
    if (changedClothes) void net.wear(look).then((ok) => ok || ui.toast('No pudimos guardar tu ropa'));
    clearTimeout(lookTimer);
    // Presence allows 5 calls per client every 30 s, so only the final choice is stored.
    const { id, name } = self;
    lookTimer = window.setTimeout(() => {
      room?.updatePresence({ id, name, ...look });
      void net.saveLook(id, look).catch(() => ui.toast('No pudimos guardar tu ropa'));
    }, 7000);
  },
};
let lookTimer = 0;

/** Applies a look here and tells the beach. */
function showLook(look: Look) {
  const me = self && actors.get(self.id);
  if (!self || !me) return;
  Object.assign(self, net.lookOf(look));
  setLook(me, look);
  if (wardrobe) {
    wardrobe = { ...wardrobe, look: net.lookOf(look) };
    ui.setWardrobe(wardrobe);
  }
  localStorage.setItem('playa:look', JSON.stringify(net.lookOf(look)));
  room?.send('look', { id: self.id, ...net.lookOf(look) });
}

// --- Frame loop -----------------------------------------------------------------
let previous = performance.now();
function frame(now: number) {
  const dt = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  const t = now / 1000;
  for (const a of actors.values()) a.avatar.update(dt, t);
  host.update(dt, t);
  ball.update(dt);
  party.update(dt, self ? (actors.get(self.id)?.avatar.position() ?? null) : null);
  if (tuna) {
    tuna.model.update(dt, t);
    if (now > tuna.until) clearTuna();
  }
  const me = self && actors.get(self.id);
  const at = me ? me.avatar.position() : null;
  if (at) {
    // Near the shore the camera leans towards the tuna so both fit on screen.
    const lean = tuna && Math.hypot(tuna.data.x - at.x, tuna.data.z - at.z) < 9 ? 0.45 : 0;
    world.follow(tuna ? { x: at.x + (tuna.data.x - at.x) * lean, z: at.z + (tuna.data.z - at.z) * lean } : at);
  }
  world.render(dt, t);
  for (const [id, a] of actors) {
    const p = a.avatar.position();
    ui.label(id, a.name, world.project(p.x, 2.95, p.z), id === self?.id);
  }
  updatePointer(at);
  ui.label(HOST_ID, HOST_NAME, world.project(host.position.x, 2.95, host.position.z), false);
  requestAnimationFrame(frame);
}
world.follow(null);
requestAnimationFrame(frame);

// --- Start ------------------------------------------------------------------------
function savedLook(): Look {
  try {
    const look = JSON.parse(localStorage.getItem('playa:look') ?? '') as Look;
    const known = validLook({ ...look, top: look.top ?? 'plain', hat: look.hat ?? 'toquilla' });
    if (known) return { hair: HAIRS[0], ...known };
  } catch {
    // First visit.
  }
  return { shirt: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)]!, shorts: SHORTS_COLORS[0]!, top: 'plain', hat: 'toquilla', hair: HAIRS[Math.floor(Math.random() * HAIRS.length)]! };
}

async function start() {
  if (tv) {
    ui.showGame(handlers);
    connect(null);
    return;
  }
  let resume = shouldResume();
  let defaults = { name: localStorage.getItem('playa:name') ?? '', look: savedLook() };
  for (;;) {
    const entry = resume && defaults.name ? defaults : await ui.askEntry(defaults);
    resume = false;
    sound.unlock();
    defaults = entry;
    ui.setEntering(true);
    try {
      const id = await net.signIn();
      await net.saveProfile(id, entry.name, entry.look);
      // Owned clothes live in the database, not in this browser.
      wardrobe = await net.loadWardrobe(id);
      if (wardrobe) entry.look = { ...entry.look, top: wardrobe.look.top, hat: wardrobe.look.hat };
      const at = freeTile((await net.loadPositions([id])).get(id) ?? spawnPoint(), takenTiles(id));
      self = { id, name: entry.name, ...entry.look, ...at };
      localStorage.setItem('playa:name', entry.name);
      localStorage.setItem('playa:look', JSON.stringify(entry.look));
      addActor(id, entry.name, entry.look, at);
      await net.savePosition(at);
      ui.showGame(handlers);
      if (wardrobe) ui.setWardrobe(wardrobe);
      connect(self);
      window.setTimeout(() => void askCapi({ kind: 'arrival' }, () => host.greet(entry.name)), 1500);
      return;
    } catch (error) {
      console.warn('Entry failed', error);
      ui.setEntering(false, 'No pudimos conectar con la playa. Inténtalo otra vez.');
    }
  }
}
// On the projector, F rehearses the party on that screen only.
if (tv) window.addEventListener('keydown', (e) => e.key.toLowerCase() === 'f' && !party.active && celebrate());
if (import.meta.env.DEV) Object.assign(window, { celebrate });
watchForUpdates(document.querySelector<HTMLElement>('#ui')!, tv);
void start();
