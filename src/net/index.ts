import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { Boat, Events, ItemId, LeaderRow, Look, Player, Point, Tuna, Wardrobe } from '../contracts';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key);
const db = createClient(url ?? 'http://localhost', key ?? 'missing', {
  realtime: { params: { eventsPerSecond: 10 } },
});

export type CatchResult = { ok: boolean; reason?: string; party?: boolean };
type Present = { id: string; name: string } & Look;

export const lookOf = (l: Look): Look => ({ shirt: l.shirt, shorts: l.shorts, top: l.top, hat: l.hat, ...(l.hair ? { hair: l.hair } : {}) });

export interface Handlers {
  onMove(e: Events['move']): void;
  onChat(e: Events['chat']): void;
  onWave(e: Events['ola']): void;
  onLook(e: Events['look']): void;
  onCapi(e: Events['capi']): void;
  onKick(e: Events['kick']): void;
  onChallenge(e: Events['reto']): void;
  onDuel(e: Events['duelo']): void;
  onPresence(players: Map<string, Present>): void;
  onTuna(tuna: Tuna): void;
  onBoat(boat: Boat): void;
  onStatus(state: 'ok' | 'connecting' | 'error'): void;
}

/** Reuses the stored session so a reload never creates a second anonymous user. */
export async function signIn(): Promise<string> {
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.user.id;
  const res = await db.auth.signInAnonymously();
  if (res.error || !res.data.user) throw res.error ?? new Error('No session');
  return res.data.user.id;
}

/** Column grants forbid writing `id` on update, so this is update-then-insert instead of upsert. */
export async function saveProfile(id: string, name: string, look: Look): Promise<void> {
  const fields = { name, shirt: look.shirt, shorts: look.shorts };
  const updated = await db.from('profiles').update(fields).eq('id', id).select('id');
  if (updated.error) throw updated.error;
  if (updated.data.length > 0) return;
  const inserted = await db.from('profiles').insert({ id, ...fields });
  if (inserted.error) throw inserted.error;
}

export async function saveLook(id: string, look: Look): Promise<void> {
  const { error } = await db.from('profiles').update({ shirt: look.shirt, shorts: look.shorts }).eq('id', id);
  if (error) throw error;
}

export async function loadWardrobe(id: string): Promise<Wardrobe | null> {
  const { data } = await db.from('profiles').select('shirt, shorts, top, hat, tunas, owned').eq('id', id).maybeSingle();
  if (!data) return null;
  const { tunas, owned, ...look } = data;
  return { tunas, owned: owned as ItemId[], look: look as Look };
}

export async function buyItem(item: ItemId): Promise<boolean> {
  const { data, error } = await db.rpc('buy_item', { item });
  return !error && Boolean((data as { ok: boolean } | null)?.ok);
}

/** The database only accepts clothes the player owns. */
export async function wear(look: Look): Promise<boolean> {
  const { data, error } = await db.rpc('wear', { new_top: look.top, new_hat: look.hat });
  return !error && data === true;
}

export async function loadPositions(ids: string[]): Promise<Map<string, Point>> {
  if (ids.length === 0) return new Map();
  const { data } = await db.from('positions').select('user_id, x, z').in('user_id', ids);
  return new Map((data ?? []).map((r) => [r.user_id as string, { x: r.x as number, z: r.z as number }]));
}

export async function savePosition(p: Point): Promise<boolean> {
  const { error } = await db.rpc('move', { x: p.x, z: p.z });
  return !error;
}

export async function loadBoat(): Promise<Boat | null> {
  const { data } = await db.from('boat').select('count, goal, parties').maybeSingle();
  return data;
}

export async function loadTuna(): Promise<Tuna | null> {
  const { data } = await db
    .from('tunas')
    .select('id, x, z, expires_at, caught_by')
    .is('caught_by', null)
    .order('spawned_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export async function loadLeaders(): Promise<LeaderRow[]> {
  const { data } = await db.rpc('leaderboard');
  return (data as LeaderRow[] | null) ?? [];
}

export async function catchTuna(id: string): Promise<CatchResult> {
  const { data, error } = await db.rpc('catch_tuna', { tuna_id: id });
  return error ? { ok: false, reason: 'error' } : (data as CatchResult);
}

export async function startDuel(opponent: string, hand: string): Promise<boolean> {
  const { data, error } = await db.rpc('duel_start', { p_opponent: opponent, p_choice: hand });
  return !error && data === true;
}

/** `no` declines the challenge. */
export async function answerDuel(duel: string, hand: string): Promise<boolean> {
  const { data, error } = await db.rpc('duel_answer', { p_duel: duel, p_choice: hand });
  return !error && data === true;
}

/** Asks the AI guide. The answer arrives to everyone through Broadcast. */
export async function askCapi(body: { kind: 'arrival' } | { kind: 'chat'; message: string }): Promise<boolean> {
  const { error } = await db.functions.invoke('capi', { body });
  return !error;
}

export interface Room {
  send<K extends keyof Events>(event: K, payload: Events[K]): void;
  updatePresence(me: Present): void;
}

/** Joins the beach. Pass null for spectators (projector mode): they never show up in presence. */
export function joinRoom(me: Player | null, on: Handlers): Room {
  let present: Present | null = me && { id: me.id, name: me.name, ...lookOf(me) };
  let joined = false;

  const channel: RealtimeChannel = db.channel('playa', {
    config: { broadcast: { self: false }, ...(me ? { presence: { key: me.id } } : {}) },
  });

  channel
    .on('broadcast', { event: 'move' }, ({ payload }) => on.onMove(payload as Events['move']))
    .on('broadcast', { event: 'chat' }, ({ payload }) => on.onChat(payload as Events['chat']))
    .on('broadcast', { event: 'ola' }, ({ payload }) => on.onWave(payload as Events['ola']))
    .on('broadcast', { event: 'look' }, ({ payload }) => on.onLook(payload as Events['look']))
    .on('broadcast', { event: 'capi' }, ({ payload }) => on.onCapi(payload as Events['capi']))
    .on('broadcast', { event: 'kick' }, ({ payload }) => on.onKick(payload as Events['kick']))
    .on('broadcast', { event: 'reto' }, ({ payload }) => on.onChallenge(payload as Events['reto']))
    .on('broadcast', { event: 'duelo' }, ({ payload }) => on.onDuel(payload as Events['duelo']))
    .on('presence', { event: 'sync' }, () => {
      const players = new Map<string, Present>();
      for (const [id, metas] of Object.entries(channel.presenceState<Present>())) {
        const last = metas[metas.length - 1];
        if (last) players.set(id, { id, name: last.name, ...lookOf(last) });
      }
      on.onPresence(players);
    })
    .subscribe((status) => {
      joined = status === 'SUBSCRIBED';
      on.onStatus(joined ? 'ok' : 'error');
      if (joined && present) void channel.track(present);
    });

  db.channel('mar')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tunas' }, (c) => {
      if (c.eventType !== 'DELETE') on.onTuna(c.new as Tuna);
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'boat' }, (c) => on.onBoat(c.new as Boat))
    .subscribe();

  return {
    send(event, payload) {
      if (joined) void channel.send({ type: 'broadcast', event, payload });
    },
    updatePresence(next) {
      present = next;
      if (joined) void channel.track(next);
    },
  };
}
