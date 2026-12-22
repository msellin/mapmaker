import assert from 'node:assert/strict';
import { finished, found, has, IDS, isBack, newGame, pebbles, plan, promise, Pt, read, rename, sawMove, send, sights, State, toolsUsed } from '../src/engine';
import { results } from '../src/results';
import { HOME, PLACES, PlaceId, Tool, WORLD } from '../src/story';

type Bot = (s: State, rnd: () => number) => { to: Pt; tool: Tool };
function rng(seed: number) { return () => ((seed = (seed * 48271) % 2147483647) / 2147483647); }
function play(mode: 'workday' | 'short', bot: Bot, max: number, seed = 7) {
  const rnd = rng(seed);
  let now = 1_800_000_000_000, s = newGame(mode, 'bot', now), sea = 0;
  while (!finished(s) && s.voyages.length < max) {
    const { to, tool } = bot(s, rnd), before = s;
    s = send(s, to, tool, now);
    assert(s.trip, 'every click on the map can be sailed to');
    assert(s.trip.end > now && Number.isFinite(s.trip.end));
    assert.equal(read(s, now), s, 'an early read does nothing');
    assert.equal(send(s, to, tool, now), s, 'only one boat');
    const v = s.trip.v;
    assert(v.find || v.clue, 'an empty trip still says something');
    for (const p of v.path) assert(p.x > -1 && p.x < WORLD.w + 1 && p.y > -1 && p.y < WORLD.h + 1);
    if (s.trip.long) sea += s.trip.end - now;
    now = s.trip.end + 5 * 3600_000; // the boat waits as long as you like
    assert(isBack(s, now));
    s = read(s, now);
    if (before.smoke === 0 && s.smoke === 1) assert(sawMove(s, s.voyages.length - 1));
  }
  return { s, hours: sea / 3600_000, now };
}
const tool = (r: () => number): Tool => (r() < 0.5 ? 'spyglass' : 'bell');
const STORY: PlaceId[] = ['kettle', 'ring', 'camp', 'moved'];

// Follows the smoke and solves the pebbles at once.
const direct: Bot = (s, r) => {
  const id = STORY.find((x) => sights(s).includes(x));
  return { to: id ? PLACES[id] : has(s, 'camp') && !has(s, 'sea') ? PLACES.sea : { x: 60, y: 560 }, tool: tool(r) };
};
// Goes to anything in sight, else follows the last clue, else clicks at random. Ignores the pebbles.
const curious: Bot = (s, r) => {
  const see = sights(s);
  if (see.length) return { to: PLACES[see[Math.floor(r() * see.length)]], tool: tool(r) };
  const last = s.voyages[s.voyages.length - 1];
  if (last?.clue && last.clue.dir !== null) {
    const e = last.path[last.path.length - 1], step = 90 + r() * 60;
    return { to: { x: e.x + Math.cos(last.clue.dir) * step, y: e.y + Math.sin(last.clue.dir) * step }, tool: 'spyglass' };
  }
  return { to: { x: r() * WORLD.w, y: r() * WORLD.h }, tool: 'spyglass' };
};
const random: Bot = (_s, r) => ({ to: { x: r() * WORLD.w, y: r() * WORLD.h }, tool: tool(r) });

const d = play('workday', direct, 20);
assert(finished(d.s)); assert.equal(d.s.voyages.length, 6);
const trips: number[] = [], hours: number[] = [];
for (let i = 1; i <= 400; i++) { const g = play('workday', curious, 60, i * 97); assert(finished(g.s), `curious bot ${i} stuck`); trips.push(g.s.voyages.length); hours.push(g.hours); }
let ended = 0;
for (let i = 1; i <= 400; i++) if (finished(play('short', random, 60, i * 89).s)) ended++;

// Range: the second smoke needs the first current, the third needs the second.
const n = newGame('short', 'x', 0);
assert.deepEqual(sights(n).sort(), ['kettle', 'reef', 'skerry']);
assert(!plan(n, PLACES.ring).reached && !plan(n, PLACES.camp).reached);
const go = (s: State, to: Pt, t: Tool | null) => read(send(s, to, t, 0), 1e9);
let s = go(n, PLACES.kettle, null);
assert(plan(s, PLACES.ring).reached && !plan(s, PLACES.camp).reached);
assert.equal(send(s, PLACES.ring, null, 0), s, 'a tool is needed after the first trip');
s = go(s, PLACES.ring, 'bell');
for (const id of IDS) assert(plan(s, PLACES[id]).reached, id);

// The sea is empty where the smoke will be, until the pebbles are found.
assert.equal(go(s, PLACES.sea, 'bell').voyages.at(-1)!.find, null);
const late = send(s, PLACES.camp, 'bell', 0).trip!;
assert(late.end > late.promised, 'the cold trip is late');
s = go(s, PLACES.camp, 'bell');
assert.equal(pebbles(s).length, 5);
assert.deepEqual(pebbles(s).at(-1), { x: PLACES.sea.x, y: PLACES.sea.y });
assert.equal(go(s, { x: 540, y: 455 }, 'bell').voyages.at(-1)!.find, 'sea', 'a close guess is good enough');

// Surprises are found by going there, and never block the way to somewhere else.
assert.equal(go(n, { x: PLACES.whale.x + 20, y: PLACES.whale.y }, null).voyages[0].find, 'whale');
assert.equal(rename(n, 'kettle', '  Mum\'s Rock  ').names.kettle, "Mum's Rock");

// Going back with the other tool adds the other half.
s = go(s, PLACES.camp, 'spyglass');
assert(s.voyages.at(-1)!.again); assert.deepEqual(toolsUsed(s, 'camp').sort(), ['bell', 'spyglass']);
assert.equal(pebbles(s).length, 5);

// The promised time must not reveal that something is hidden there.
assert.equal(promise(n, { x: 300, y: 500 }).ms, promise({ ...n, smoke: 1 }, { x: 300, y: 500 }).ms);
assert(Math.hypot(PLACES.moved.x - HOME.x, PLACES.moved.y - HOME.y) < Math.hypot(PLACES.sea.x - HOME.x, PLACES.sea.y - HOME.y));
assert(results(d.s, d.now).includes('reached the end: yes'));

const q = (a: number[], f: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * f)];
console.log(`engine ok. direct: 6 trips, ${d.hours.toFixed(1)} h at sea | curious without solving the pebbles: median ${q(trips, 0.5)} trips (90% within ${q(trips, 0.9)}), ${q(hours, 0.5).toFixed(1)} h (90% within ${q(hours, 0.9).toFixed(1)} h) | random clicks: ${Math.round(ended / 4)}% finish in 60 trips, found ${found(play('short', random, 15).s).length} places in 15`);
