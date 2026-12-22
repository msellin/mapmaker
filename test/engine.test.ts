import assert from 'node:assert/strict';
import { finished, has, isBack, newGame, options, pebbles, read, sawMove, send, State, tripTime } from '../src/engine';
import { results } from '../src/results';
import { PLACES, PlaceId, Tool } from '../src/story';

type Pick = (o: PlaceId[], s: State) => PlaceId;
function play(mode: 'workday' | 'short', pick: Pick, rnd = () => 0.3) {
  let now = 1_800_000_000_000;
  let s = newGame(mode, 'bot', now);
  let long = 0, longMs = 0, shortMs = 0, movedSeenAt = -1;
  while (options(s).length) {
    const before = options(s);
    assert(before.length <= 3 && new Set(before).size === before.length);
    const id = pick(before, s);
    const tool: Tool = rnd() < 0.5 ? 'spyglass' : 'bell';
    s = send(s, id, tool, now);
    assert(s.trip, `could not send to ${id}`);
    assert.equal(read(s, now), s, 'an early read must do nothing');
    assert.equal(send(s, id, tool, now), s, 'only one boat');
    if (!finished(s)) { if (s.trip!.long) { long++; longMs += s.trip!.end - now; } else shortMs += s.trip!.end - now; }
    now = s.trip!.end + 5 * 3600_000; // the boat waits as long as you like
    assert(isBack(s, now));
    const smoke = s.smoke;
    s = read(s, now);
    if (smoke === 0 && s.smoke === 1) { movedSeenAt = s.visits.length - 1; assert(sawMove(s, movedSeenAt)); }
    assert(s.visits.length < 20);
  }
  return { s, long, longMs, shortMs, now };
}

const story: Pick = (o) => o.find((id) => ['kettle', 'ring', 'camp', 'sea', 'moved'].includes(id)) ?? o[0];
const wrong: Pick = (o) => o.find((id) => id.startsWith('water')) ?? story(o, null as never);
const last: Pick = (o) => o[o.length - 1];

// Direct route, unlucky route, side places first, and 500 random players all reach the end.
for (const mode of ['workday', 'short'] as const) for (const pick of [story, wrong, last]) {
  const g = play(mode, pick);
  assert(finished(g.s));
  assert.equal(g.s.visits.length, Object.keys(PLACES).length - (has(g.s, 'waterN') ? 0 : 1) - (has(g.s, 'waterS') ? 0 : 1));
}
let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
for (let i = 0; i < 500; i++) assert(finished(play('workday', (o) => o[Math.floor(rnd() * o.length)], rnd).s));

// The workday fits in a workday, and the opening is short.
const d = play('workday', story), u = play('workday', wrong);
assert(d.long >= 3 && u.long <= 7, `long trips ${d.long}-${u.long}`);
assert(u.longMs < 4 * 3600_000 && d.shortMs < 120_000);

// The rule breaks: the cold trip is late, the one before it early.
const s = play('workday', story).s;
assert(tripTime(s, 'camp').real > tripTime(s, 'camp').promised);
assert(tripTime(s, 'ring').real < tripTime(s, 'ring').promised);

// Pebbles: home + what was charted by then + exactly one too many.
const p = pebbles(s);
assert.equal(p.length, 1 + 3 + 1);
assert.deepEqual(p[p.length - 1], { x: PLACES.sea.x, y: PLACES.sea.y });

// Bad input is ignored.
const n = newGame('short', 'x', 0);
assert.equal(send(n, 'camp', 'bell', 0), n);
const k = read(send(n, 'kettle', null, 0), 1e9);
assert.equal(send(k, 'ring', null, 1e9), k, 'a tool is needed after the first trip');

const text = results(d.s, d.now);
assert(text.includes('reached the end: yes') && text.includes('wrong guesses before the extra pebble: 0'));
console.log(`engine ok: ${d.long}-${u.long} long trips, ${(d.longMs / 3600_000).toFixed(1)}-${(u.longMs / 3600_000).toFixed(1)} h at sea, opening ${Math.round(d.shortMs / 1000)} s of sailing`);
