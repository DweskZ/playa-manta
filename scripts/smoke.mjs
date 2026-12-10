// End-to-end check against the hosted project with two anonymous players.
// Run: node --env-file=.env.local scripts/smoke.mjs
import { createClient } from '@supabase/supabase-js';

const make = () =>
  createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) process.exitCode = 1;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const players = await Promise.all(
  ['Prueba A', 'Prueba B'].map(async (name) => {
    const db = make();
    const { data, error } = await db.auth.signInAnonymously();
    if (error) throw error;
    const { error: e } = await db.from('profiles').insert({ id: data.user.id, name, shirt: '#e63946', shorts: '#1d3557' });
    if (e) throw e;
    return { db, id: data.user.id };
  }),
);
const [a, b] = players;
check('two anonymous players with a profile', true);

const cheat = await a.db.from('profiles').update({ tunas: 999 }).eq('id', a.id);
check('cannot fake tunas', Boolean(cheat.error));
const boatCheat = await a.db.from('boat').update({ count: 11 }).eq('id', true);
check('cannot fake the boat', Boolean(boatCheat.error));
const spawnCheat = await a.db.rpc('spawn_tuna');
check('cannot spawn tunas', Boolean(spawnCheat.error));

const seen = { move: false, tuna: false, boat: false, online: 0 };
const room = (p) => p.db.channel('playa', { config: { broadcast: { self: false }, presence: { key: p.id } } });
const ra = room(a);
const rb = room(b)
  .on('broadcast', { event: 'move' }, () => (seen.move = true))
  .on('presence', { event: 'sync' }, () => (seen.online = Object.keys(rb.presenceState()).length));
const join = (ch) => new Promise((ok) => ch.subscribe((s) => s === 'SUBSCRIBED' && ok()));
const sea = b.db
  .channel('mar')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'tunas' }, () => (seen.tuna = true))
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'boat' }, () => (seen.boat = true));
await Promise.all([join(ra), join(rb), join(sea)]);
await Promise.all([ra.track({ id: a.id }), rb.track({ id: b.id })]);
await wait(1500);
await ra.send({ type: 'broadcast', event: 'move', payload: { id: a.id, x: 0, z: 0 } });

let tuna = null;
for (let i = 0; i < 25 && !tuna; i++) {
  const { data } = await a.db.from('tunas').select('*').is('caught_by', null).gt('expires_at', new Date().toISOString()).limit(1);
  tuna = data?.[0] ?? null;
  if (!tuna) await wait(1000);
}
check('cron spawns a tuna', Boolean(tuna));
if (tuna) {
  await a.db.rpc('move', { x: 16, z: 14 });
  const far = await a.db.rpc('catch_tuna', { tuna_id: tuna.id });
  check('cannot catch from far away', far.data?.reason === 'far', JSON.stringify(far.data ?? far.error));
  await Promise.all(players.map((p) => p.db.rpc('move', { x: -11, z: tuna.z })));
  const results = await Promise.all(players.map((p) => p.db.rpc('catch_tuna', { tuna_id: tuna.id })));
  check('exactly one of two players wins', results.filter((r) => r.data?.ok).length === 1, JSON.stringify(results.map((r) => r.data ?? r.error)));

  const winner = players[results.findIndex((r) => r.data?.ok)];
  if (winner) {
    const free = await winner.db.from('profiles').update({ top: 'hoodie' }).eq('id', winner.id);
    check('cannot take clothes without paying', Boolean(free.error));
    const pricey = await winner.db.rpc('buy_item', { item: 'hoodie' });
    check('cannot buy what it cannot afford', pricey.data?.ok === false);
    const unowned = await winner.db.rpc('wear', { new_top: 'plain', new_hat: 'cap' });
    check('cannot wear what it does not own', unowned.data === false);
    // Two purchases at the same time with one tuna: only one can go through.
    const twice = await Promise.all([1, 2].map(() => winner.db.rpc('buy_item', { item: 'tee' })));
    check('one tuna buys exactly one tee', twice.filter((r) => r.data?.ok).length === 1);
    const { data: me } = await winner.db.from('profiles').select('tunas, owned, top').eq('id', winner.id).single();
    check('the tee is owned and worn', me.tunas === 0 && me.top === 'tee' && me.owned.length === 1, JSON.stringify(me));
  }
}
await wait(2500);
check('broadcast arrives', seen.move);
check('presence sees both', seen.online >= 2, String(seen.online));
check('tuna changes arrive', seen.tuna);
check('boat changes arrive', seen.boat);
process.exit();
