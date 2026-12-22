// Game rules. Pure: the caller passes in the time, nothing here reads a clock or draws.
import { EMPTY, HOME, LOG, MarkKind, MARKS, PLACES, PlaceId, THEIR_CHART, THEIR_CHART_PLAIN, Tool, WORLD } from './story';

export type Mode = 'workday' | 'short';
export type Pt = { x: number; y: number };
/** What an empty stretch of water told us: a direction, or how near something is. */
export interface Clue { text: string; mark: string; dir: number | null }
export interface Voyage {
  path: Pt[];               // where the boat really went; the last point is where it turned
  aim: Pt;                  // where the player clicked
  find: PlaceId | null;
  again: boolean;           // the place was already on the chart
  met: boolean;             // ran into it on the way to somewhere else
  turned: boolean;          // could not get as far as asked
  tool: Tool | null;
  clue: Clue | null;        // only for empty water
  leave?: Leave | null;     // carried in place of a tool
  glimpsed?: PlaceId[];     // surprises passed on the way
  reply?: { i: number; n: number; text: string } | null; // what we saw at mark number i
}
export interface Leave { kind: MarkKind; text: string }
/** Something the player left. `seen` = answers seen so far, `since` = trips read when it last changed. */
export interface Mark extends Leave, Pt { seen: number; since: number }
export interface Scribble { pts: Pt[]; text: string }
export interface Trip { v: Voyage; start: number; promised: number; end: number; long: boolean }
export type Ev =
  | { k: 'start' | 'open' | 'look' | 'popout'; t: number }
  | { k: 'send'; t: number; aim: Pt; sight: PlaceId | null; tool: Tool | null; long: boolean; leave?: MarkKind; bends?: number }
  | { k: 'nothing'; t: number } // a click the game had no answer to
  | { k: 'read'; t: number; find: PlaceId | null; again: boolean; back: number }
  | { k: 'reread'; t: number; id: PlaceId };

export interface State {
  v: 2;
  tester: string;
  mode: Mode;
  voyages: Voyage[];
  trip: Trip | null;
  /** 0 = not seen moving, 1 = moved once, 2 = moved again after the cork. */
  smoke: 0 | 1 | 2;
  /** What the player calls the places they found. */
  names: Partial<Record<PlaceId, string>>;
  marks: Mark[];
  pencil: Scribble[];
  events: Ev[];
}

export const IDS = Object.keys(PLACES) as PlaceId[];
export const DOCK: Pt = { x: HOME.x + 66, y: HOME.y + 6 };
const SHORT_TRIPS = 7;
// How far the boat gets: rowing from home, then carried on by each known current.
const ROW = 320, CURRENT_1 = 240, CURRENT_2 = 420;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Pt, b: Pt, f: number): Pt => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
export const length = (path: Pt[]) => path.slice(1).reduce((n, p, i) => n + dist(path[i], p), 0);

export function newGame(mode: Mode, tester: string, now: number): State {
  return { v: 2, tester, mode, voyages: [], trip: null, smoke: 0, names: {}, marks: [], pencil: [], events: [{ k: 'start', t: now }] };
}
/** Games saved before marks and the pencil existed. */
export const upgrade = (s: State): State => ({ ...s, marks: s.marks ?? [], pencil: s.pencil ?? [], names: s.names ?? {} });
export const has = (s: State, id: PlaceId) => s.voyages.some((v) => v.find === id);
export const found = (s: State): PlaceId[] => IDS.filter((id) => has(s, id));
export const isBack = (s: State, now: number) => !!s.trip && now >= s.trip.end;
export const finished = (s: State) => has(s, 'moved');
/** The first trip has no tool choice, so there is one less thing to understand. */
export const needsTool = (s: State) => s.voyages.length > 0;

/** The sea smoke is not there until the pebbles are found, even if a boat passed before. */
const exists = (s: State, id: PlaceId) => (id === 'sea' ? has(s, 'camp') : id === 'moved' ? s.smoke === 1 : true);
const hidden = (s: State) => IDS.filter((id) => exists(s, id) && !has(s, id));

/** Undiscovered things the player can already see from the map: smoke, and shapes near past routes. */
export function sights(s: State): PlaceId[] {
  return hidden(s).filter((id) => {
    if (id === 'kettle' || id === 'skerry' || id === 'reef' || id === 'moved') return true;
    if (id === 'ring') return has(s, 'kettle');
    if (id === 'camp') return has(s, 'ring');
    if (id === 'sea') return false;
    if (PLACES[id].drift) return s.voyages.some((v) => v.glimpsed?.includes(id));
    return s.voyages.some((v) => alongPath(v.path, PLACES[id]).d < 105 + PLACES[id].r);
  });
}

function alongPath(path: Pt[], p: Pt): { d: number; at: number } {
  let best = { d: dist(path[0], p), at: 0 }, gone = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = dist(a, b) || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l)));
    const d = dist(lerp(a, b, f), p);
    if (d < best.d) best = { d, at: gone + l * f };
    gone += l;
  }
  return best;
}
function cut(path: Pt[], at: number): Pt[] {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const l = dist(path[i - 1], path[i]);
    if (at <= l) { out.push(lerp(path[i - 1], path[i], l ? at / l : 0)); return out; }
    out.push(path[i]); at -= l;
  }
  return out;
}

/** `leg` is where in the path the free part starts: bends go after it. */
export interface Land extends Pt { r: number }
export const isLand = (id: PlaceId) => PLACES[id].r > 0;
export const LANDS: Land[] = [HOME, ...IDS.filter(isLand).map((id) => PLACES[id])];
/** How close to the middle of an island a boat may come. */
export const shore = (c: Land) => c.r * 1.12 + 14;
/**
 * The same route kept on the water: around islands on the shorter side, and stopping at the shore
 * when it ends on one. The rules use the straight route; this is what the boat is seen to do.
 */
export function onWater(path: Pt[], lands: Land[]): Pt[] {
  let pts = path;
  for (const c of lands) {
    const R = shore(c), inside = (p: Pt) => dist(p, c) < R - 0.01;
    const end = pts[pts.length - 1], d = dist(end, c);
    // Beside the shore: stay on the side that was asked for. In the middle: land where we arrive.
    if (d < R && d > c.r * 0.5) pts = [...pts.slice(0, -1), lerp(c, end, R / d)];
    const out: Pt[] = [pts[0]];
    let entry: Pt | null = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = dist(a, b);
      if (!l) continue;
      const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, m = (c.x - a.x) * ux + (c.y - a.y) * uy;
      const h2 = R * R - (dist(a, c) ** 2 - m * m), h = h2 > 0 ? Math.sqrt(h2) : 0;
      const at = (n: number) => ({ x: a.x + ux * n, y: a.y + uy * n });
      if (!entry && h && m - h >= 0 && m - h < l && m + h > 0) { entry = at(m - h); out.push(entry); }
      if (entry && h && m + h <= l + 0.01 && !(inside(b))) {
        const exit = at(m + h), a0 = angleTo(c, entry);
        let turn = angleTo(c, exit) - a0;
        if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
        const n = Math.ceil(Math.abs(turn) / 0.25);
        for (let j = 1; j <= n; j++) out.push({ x: c.x + Math.cos(a0 + (turn * j) / n) * R, y: c.y + Math.sin(a0 + (turn * j) / n) * R });
        entry = null;
      }
      if (!entry && !inside(b)) out.push(b);
    }
    pts = out;
  }
  return pts.map(({ x, y }) => ({ x, y }));
}

export interface Plan { path: Pt[]; leg: number; reached: boolean; currents: 0 | 1 | 2 }
const routes = (s: State) => {
  const out: { from: Pt; via: Pt[]; range: number; currents: 0 | 1 | 2 }[] = [{ from: HOME, via: [DOCK], range: ROW, currents: 0 }];
  if (has(s, 'kettle')) out.push({ from: PLACES.kettle, via: [DOCK, PLACES.kettle], range: CURRENT_1, currents: 1 });
  if (has(s, 'ring')) out.push({ from: PLACES.ring, via: [DOCK, PLACES.kettle, PLACES.ring], range: CURRENT_2, currents: 2 });
  return out;
};
/** Everywhere the boat can get to, as circles. */
export const reach = (s: State) => routes(s).map(({ from, range }) => ({ x: from.x, y: from.y, r: range }));

/** The route to a point: rowed if possible, otherwise by known currents, otherwise as near as we can get. */
export function plan(s: State, to: Pt, bends: Pt[] = []): Plan {
  const all = routes(s), leg = (r: (typeof all)[number]) => [r.from, ...bends, to];
  const clean = (pts: Pt[]) => pts.map(({ x, y }) => ({ x, y }));
  const ok = all.find((r) => length(leg(r)) <= r.range);
  if (ok) return { path: clean([...ok.via, ...bends, to]), leg: ok.via.length - 1, reached: true, currents: ok.currents };
  const r = all.reduce((a, b) => (length(leg(b)) - b.range < length(leg(a)) - a.range ? b : a));
  return { path: clean([...r.via, ...cut(leg(r), r.range).slice(1)]), leg: r.via.length - 1, reached: false, currents: r.currents };
}
/** Where a bend may go: at the pointer, or as far towards it as the range allows. */
export function bendTo(s: State, to: Pt, bends: Pt[], i: number, at: Pt): Pt[] {
  const base = plan(s, to).currents, put = (p: Pt) => bends.map((b, j) => (j === i ? { x: Math.round(p.x), y: Math.round(p.y) } : b));
  const fits = (p: Pt) => { const q = plan(s, to, put(p)); return q.reached && q.currents === base; };
  if (fits(at)) return put(at);
  let lo = 0, hi = 1;
  for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (fits(lerp(bends[i], at, m))) lo = m; else hi = m; }
  return lo ? put(lerp(bends[i], at, lo)) : bends;
}

const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const angleTo = (a: Pt, b: Pt) => Math.atan2(b.y - a.y, b.x - a.x);
const dirWord = (angle: number) => DIRS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
/** The undiscovered place that matters most from here. Once the pebbles are found, that is the smoke at sea. */
function nearest(s: State, at: Pt): PlaceId | undefined {
  const rest = hidden(s).filter((x) => !PLACES[x].drift).sort((a, b) => dist(PLACES[a], at) - dist(PLACES[b], at));
  return rest.includes('sea') && dist(PLACES.sea, at) < 340 ? 'sea' : rest[0];
}
function clue(s: State, at: Pt, tool: Tool | null): Clue {
  const id = nearest(s, at);
  const d = id ? dist(PLACES[id], at) : Infinity;
  if (tool === 'bell') {
    if (id === 'sea' && d < 170) return { ...EMPTY.cold, dir: null };
    return { ...(d < 140 ? EMPTY.shallow : d < 240 ? EMPTY.sand : EMPTY.deep), dir: null };
  }
  if (!id || d > 340) return { ...(tool ? EMPTY.nothing : EMPTY.plain), dir: null };
  const angle = angleTo(at, PLACES[id]), word = dirWord(angle);
  const e = PLACES[id].r === 0 || id === 'kettle' || id === 'ring' || id === 'camp' ? EMPTY.smoke : EMPTY.birds;
  return { text: (tool ? 'Through the glass: ' : 'We saw ') + e.text.replace('{dir}', word), mark: e.mark, dir: angle };
}

/** What the other mapmaker did to something we left. Waits for two more logs each time. */
function answer(s: State, path: Pt[]): Voyage['reply'] {
  const end = path[path.length - 1];
  const near = s.marks.map((m, i) => ({ m, i, d: dist(m, end) })).filter(({ m }) => alongPath(path, m).d < 70).sort((a, b) => a.d - b.d);
  const hit = near.find(({ m }) => m.seen < 3 && s.voyages.length - m.since >= 2);
  if (!hit) return near[0] && near[0].d < 25 ? { i: near[0].i, n: near[0].m.seen, text: LOG.markSame } : null;
  const { m, i } = hit, to = nearest(s, m);
  let text = MARKS[m.kind].replies[m.seen].replace('{dir}', dirWord(angleTo(m, to ? PLACES[to] : HOME)));
  if (m.kind === 'note' && m.seen === 2) { const name = aName(s); text += ' ' + (name ? THEIR_CHART.replace('{name}', name) : THEIR_CHART_PLAIN); }
  return { i, n: m.seen + 1, text };
}
/** A name the player gave, for the other chart to use. */
export const aName = (s: State): string | undefined => found(s).map((id) => s.names[id]).find(Boolean);

function voyage(s: State, aim: Pt, tool: Tool | null, bends: Pt[], leave: Leave | null): { v: Voyage; planned: number } {
  const out = sail(s, aim, tool, bends), { v } = out;
  const glimpsed = hidden(s).filter((id) => PLACES[id].drift && id !== v.find && !sights(s).includes(id) && alongPath(v.path, PLACES[id]).d < 75);
  return { ...out, v: { ...v, leave, glimpsed, reply: answer(s, v.path) } };
}
function sail(s: State, aim: Pt, tool: Tool | null, bends: Pt[]): { v: Voyage; planned: number } {
  const p = plan(s, aim, bends), end = p.path[p.path.length - 1];
  const base = { aim, tool, clue: null, again: false, met: false, turned: !p.reached };
  const planned = length(p.path);
  const near = (id: PlaceId) => dist(PLACES[id], end) < (PLACES[id].drift ? 55 : PLACES[id].r + 38);
  const stop = (id: PlaceId, path: Pt[]) => [...path.slice(0, -1), { x: PLACES[id].x, y: PLACES[id].y }];
  const target = hidden(s).filter(near).sort((a, b) => dist(PLACES[a], end) - dist(PLACES[b], end))[0];
  if (target) return { v: { ...base, turned: false, path: stop(target, p.path), find: target }, planned };
  const met = hidden(s).filter((id) => !PLACES[id].drift).map((id) => ({ id, ...alongPath(p.path, PLACES[id]) }))
    .filter((m) => m.d < PLACES[m.id].r + 20).sort((a, b) => a.at - b.at)[0];
  if (met) return { v: { ...base, turned: false, met: true, path: stop(met.id, cut(p.path, met.at)), find: met.id }, planned };
  const old = found(s).filter((id) => dist(PLACES[id], end) < Math.max(PLACES[id].r + 12, 30)).sort((a, b) => dist(PLACES[a], end) - dist(PLACES[b], end))[0];
  if (old) return { v: { ...base, turned: false, path: stop(old, p.path), find: old, again: true }, planned };
  return { v: { ...base, path: p.path, find: null, clue: clue(s, end, tool) }, planned };
}

/** Longer trips start gently: a few minutes, then under ten, then up to half an hour. */
const LONG: [number, number][] = [[2, 2], [5, 5], [10, 20]];
/** What we tell the player before leaving. Depends only on the route, so it gives nothing away. */
export function promise(s: State, aim: Pt, bends: Pt[] = []): { ms: number; long: boolean } {
  const far = Math.min(1, length(plan(s, aim, bends).path) / 700);
  const long = s.mode === 'workday' && (has(s, 'ring') || s.voyages.length >= SHORT_TRIPS);
  if (!long) return { ms: (8 + 26 * far) * 1000, long };
  const [base, extra] = LONG[Math.min(2, s.events.filter((e) => e.k === 'send' && e.long).length)];
  return { ms: (base + extra * far) * 60_000, long };
}

export function send(s: State, to: Pt, tool: Tool | null, now: number, bends: Pt[] = [], leave: Leave | null = null): State {
  if (s.trip || (needsTool(s) && !tool === !leave)) return s; // one thing on board: a tool or something to leave
  const inside = (p: Pt) => ({ x: Math.round(Math.max(0, Math.min(WORLD.w, p.x))), y: Math.round(Math.max(0, Math.min(WORLD.h, p.y))) });
  const aim = inside(to), via = bends.slice(0, 2).map(inside), first = !needsTool(s);
  const { v, planned } = voyage(s, aim, first ? null : tool, via, first ? null : leave);
  const { ms, long } = promise(s, aim, via);
  const pace = v.find && !v.again ? PLACES[v.find].pace ?? 1 : 1;
  const real = ms * pace * Math.max(0.4, Math.min(1, length(v.path) / planned));
  const sight = sights(s).find((id) => dist(PLACES[id], aim) < PLACES[id].r + 24) ?? null;
  const e: Ev = { k: 'send', t: now, aim, sight, tool: v.tool, long, ...(v.leave ? { leave: v.leave.kind } : {}), ...(via.length ? { bends: via.length } : {}) };
  return { ...s, trip: { v, start: now, promised: now + ms, end: now + real, long }, events: [...s.events, e] };
}

/** A mark goes where the boat turned: on the upper shore of an island (its name is below), beside any older mark. */
function spot(s: State, v: Voyage): Pt {
  const end = v.path[v.path.length - 1], off = v.find ? PLACES[v.find].r + 18 : 0;
  const crowd = s.marks.filter((m) => dist(m, end) < off + 20).length;
  const a = -Math.PI / 4 - crowd * 0.8, d = crowd ? Math.max(off, 22) : off;
  return { x: Math.round(end.x + Math.cos(a) * d), y: Math.round(end.y + Math.sin(a) * d) };
}

/** Read the log of a boat that is back. This is the moment the map changes. */
export function read(s: State, now: number): State {
  if (!s.trip || !isBack(s, now)) return s;
  const { v, end } = s.trip;
  let smoke = s.smoke;
  if (v.find === 'moved') smoke = 2;
  else if (has(s, 'sea') && smoke === 0) smoke = 1;
  const count = s.voyages.length + 1;
  const marks = s.marks.map((m, i) => (v.reply?.i === i && v.reply.n > m.seen ? { ...m, seen: v.reply.n, since: count } : m));
  if (v.leave) marks.push({ ...v.leave, ...spot(s, v), seen: 0, since: count });
  return { ...s, trip: null, smoke, marks, voyages: [...s.voyages, v], events: [...s.events, { k: 'read', t: now, find: v.find, again: v.again, back: end }] };
}

/** Did voyage number i also show that the smoke had moved? */
export function sawMove(s: State, i: number): boolean {
  const sea = s.voyages.findIndex((v) => v.find === 'sea');
  return sea >= 0 && i === sea + 1;
}
export const toolsUsed = (s: State, id: PlaceId): Tool[] =>
  [...new Set(s.voyages.filter((v) => v.find === id && v.tool).map((v) => v.tool!))];

/** The pebbles: every island charted when the camp was found, plus the one too many. */
export function pebbles(s: State): Pt[] {
  const upTo = s.voyages.findIndex((v) => v.find === 'camp');
  if (upTo < 0) return [];
  const ids = new Set(s.voyages.slice(0, upTo + 1).map((v) => v.find).filter((id): id is PlaceId => !!id));
  return [HOME, ...[...ids].map((id) => PLACES[id]), PLACES.sea].map(({ x, y }) => ({ x, y }));
}

export function rename(s: State, id: PlaceId, name: string): State {
  const names = { ...s.names };
  if (name.trim()) names[id] = name.trim().slice(0, 28); else delete names[id];
  return { ...s, names };
}

export const scribble = (s: State, line: Scribble): State => ({ ...s, pencil: [...s.pencil.slice(-199), line] });
export const rub = (s: State, i: number): State => ({ ...s, pencil: s.pencil.filter((_, j) => j !== i) });
/** The pencil line under a point, if any. */
export function pencilAt(s: State, p: Pt, within: number): number {
  for (let i = s.pencil.length - 1; i >= 0; i--) {
    const { pts, text } = s.pencil[i];
    if (text ? Math.abs(p.y - pts[0].y) < within && Math.abs(p.x - pts[0].x) < within + text.length * 3 : alongPath(pts, p).d < within) return i;
  }
  return -1;
}

export function note(s: State, e: Ev): State {
  return { ...s, events: [...s.events, e] };
}
