import assert from 'node:assert/strict';
import { DOCK, LANDS, onWater, shore, bendTo, finished, found, Leave, length, pencilAt, reach, rub, scribble, upgrade, has, IDS, isBack, newGame, pebbles, plan, promise, Pt, read, rename, sawMove, send, sights, State, toolsUsed } from '../src/engine';
import { results } from '../src/results';
import { HOME, PLACES, PlaceId, Tool, WORLD } from '../src/story';

type Bot = (s: State, rnd: () => number) => { to: Pt; tool: Tool | null; bends?: Pt[]; leave?: Leave };
const needs = (s: State) => s.voyages.length > 0;
function rng(seed: number) { return () => ((seed = (seed * 48271) % 2147483647) / 2147483647); }
function play(mode: 'workday' | 'short', bot: Bot, max: number, seed = 7) {
  const rnd = rng(seed);
  let now = 1_800_000_000_000, s = newGame(mode, 'bot', now), sea = 0;
  while (!finished(s) && s.voyages.length < max) {
    const { to, tool, bends, leave } = bot(s, rnd), before = s;
    s = send(s, to, needs(s) ? tool : null, now, bends, leave);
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
const spot = (r: () => number) => ({ x: r() * WORLD.w, y: r() * WORLD.h });
// Clicks, bends and leaves things without any sense.
const random: Bot = (s, r) => {
  const leave: Leave | undefined = r() < 0.3 ? { kind: (['lamp', 'stones', 'note'] as const)[Math.floor(r() * 3)], text: 'hi' } : undefined;
  const to = s.marks.length && r() < 0.3 ? s.marks[Math.floor(r() * s.marks.length)] : spot(r);
  return { to, tool: leave ? null : tool(r), leave, bends: r() < 0.4 ? [spot(r), spot(r)].slice(Math.floor(r() * 2)) : [] };
};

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

// Everything found can be visited again, with either tool.
for (const id of IDS) {
  const v = { path: [HOME, HOME], aim: HOME, find: id, again: false, met: false, turned: false, tool: null, clue: null };
  const all: State = { ...n, smoke: 2, voyages: IDS.map((f) => ({ ...v, find: f })) };
  const back = go(all, PLACES[id], 'bell').voyages.at(-1)!;
  assert(back.again && back.find === id, `${id} can be visited again`);
}

// A surprise passed on the way is glimpsed, then found by going to it.
const by = go(go(n, { x: 60, y: 560 }, null), { x: 200, y: 100 }, 'bell');
assert(by.voyages.at(-1)!.glimpsed!.includes('whale') && !has(by, 'whale') && sights(by).includes('whale'));
assert(has(go(by, PLACES.whale, 'bell'), 'whale'));

// The boat never crosses land, wherever it is sent, and ends beside the place that was asked for.
const r9 = rng(9);
for (let k = 0; k < 3000; k++) {
  const raw = [DOCK, ...(k % 2 ? [PLACES.kettle] : []), ...(k % 3 ? [] : [spot(r9)]), spot(r9)], wet = onWater(raw, LANDS), end = raw.at(-1)!;
  for (let i = 1; i < wet.length; i++) for (let f = 0; f <= 1; f += 0.1) {
    const p = { x: wet[i - 1].x + (wet[i].x - wet[i - 1].x) * f, y: wet[i - 1].y + (wet[i].y - wet[i - 1].y) * f };
    for (const c of LANDS) assert(Math.hypot(p.x - c.x, p.y - c.y) > c.r * 1.12, `over land in case ${k}`);
  }
  if (!LANDS.some((c) => Math.hypot(end.x - c.x, end.y - c.y) < shore(c))) assert.deepEqual(wet.at(-1), { x: end.x, y: end.y });
}

// Bends stay within range, and are kept on the way.
const far = { x: 330, y: 500 }, mid = { x: 220, y: 470 };
const bent = bendTo(n, far, [mid], 0, { x: 330, y: 20 });
assert(plan(n, far, bent).reached && length([HOME, ...bent, far]) <= reach(n)[0].r);
assert.deepEqual(send(n, far, null, 0, bent).trip!.v.path[1], bent[0]);

// Marks: one thing on board, answered three times, two logs apart, and only when someone looks.
const lamp: Leave = { kind: 'note', text: 'Hello' }, P = { x: 200, y: 540 }, Q = { x: 60, y: 320 };
let m = go(n, Q, null);
assert.equal(send(m, P, 'bell', 0, [], lamp), m);
m = rename(read(send(m, P, null, 0, [], lamp), 1e9), 'kettle', 'Mum\'s Rock');
assert.equal(m.marks.length, 1);
m = go(m, m.marks[0], 'bell'); assert.equal(m.marks[0].seen, 0); assert(m.voyages.at(-1)!.reply);
m = go(go(m, PLACES.kettle, 'bell'), Q, 'bell');
for (let k = 1; k <= 3; k++) {
  m = go(m, m.marks[0], 'bell'); assert.equal(m.marks[0].seen, k);
  if (k === 3) assert(m.voyages.at(-1)!.reply!.text.includes('Mum\'s Rock'));
  m = go(go(m, Q, 'bell'), Q, 'bell');
}
m = go(m, m.marks[0], 'bell'); assert.equal(m.marks[0].seen, 3);

// Pencil
const pen = scribble(scribble(n, { pts: [{ x: 10, y: 10 }, { x: 90, y: 10 }], text: '' }), { pts: [{ x: 300, y: 300 }], text: 'here?' });
assert.equal(pencilAt(pen, { x: 50, y: 14 }, 10), 0); assert.equal(pencilAt(pen, { x: 305, y: 300 }, 10), 1); assert.equal(pencilAt(pen, { x: 500, y: 500 }, 10), -1);
assert.equal(rub(pen, 0).pencil[0].text, 'here?');
const { marks: _m, pencil: _p, ...oldSave } = n;
assert.deepEqual(upgrade(oldSave as State).marks, []);

// Waits grow step by step.
const waits: number[] = [];
let w = go(go(newGame('workday', 'x', 0), PLACES.kettle, null), PLACES.ring, 'bell');
for (let k = 0; k < 4; k++) { waits.push(Math.round(promise(w, PLACES.camp).ms / 60_000)); w = read(send(w, { x: 60, y: 560 }, 'bell', 0), 1e9); }
assert.deepEqual(waits, [4, 10, 29, 29]);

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
