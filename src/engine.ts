// Game rules. Pure: the caller passes in the time, nothing here reads a clock or draws.
import { EMPTY, HOME, PLACES, PlaceId, Tool, WORLD } from './story';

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
}
export interface Trip { v: Voyage; start: number; promised: number; end: number; long: boolean }
export type Ev =
  | { k: 'start' | 'open' | 'look' | 'popout'; t: number }
  | { k: 'send'; t: number; aim: Pt; sight: PlaceId | null; tool: Tool | null; long: boolean }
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
  return { v: 2, tester, mode, voyages: [], trip: null, smoke: 0, names: {}, events: [{ k: 'start', t: now }] };
}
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
    if (id === 'sea' || PLACES[id].drift) return false;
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

export interface Plan { path: Pt[]; reached: boolean; currents: 0 | 1 | 2 }
/** The route to a point: rowed if possible, otherwise by known currents, otherwise as near as we can get. */
export function plan(s: State, to: Pt): Plan {
  const routes: { from: Pt; via: Pt[]; range: number; currents: 0 | 1 | 2 }[] = [{ from: HOME, via: [DOCK], range: ROW, currents: 0 }];
  if (has(s, 'kettle')) routes.push({ from: PLACES.kettle, via: [DOCK, PLACES.kettle], range: CURRENT_1, currents: 1 });
  if (has(s, 'ring')) routes.push({ from: PLACES.ring, via: [DOCK, PLACES.kettle, PLACES.ring], range: CURRENT_2, currents: 2 });
  const ok = routes.find((r) => dist(r.from, to) <= r.range);
  const pts = (r: (typeof routes)[number], end: Pt) => [...r.via, end].map(({ x, y }) => ({ x, y }));
  if (ok) return { path: pts(ok, to), reached: true, currents: ok.currents };
  const r = routes.reduce((a, b) => (dist(b.from, to) - b.range < dist(a.from, to) - a.range ? b : a));
  return { path: pts(r, lerp(r.from, to, r.range / dist(r.from, to))), reached: false, currents: r.currents };
}

const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
function clue(s: State, at: Pt, tool: Tool | null): Clue {
  const rest = hidden(s).filter((x) => !PLACES[x].drift).sort((a, b) => dist(PLACES[a], at) - dist(PLACES[b], at));
  // Once the pebbles are found, the smoke at sea is what matters most.
  const id = rest.includes('sea') && dist(PLACES.sea, at) < 340 ? 'sea' : rest[0];
  const d = id ? dist(PLACES[id], at) : Infinity;
  if (tool === 'bell') {
    if (id === 'sea' && d < 170) return { ...EMPTY.cold, dir: null };
    return { ...(d < 140 ? EMPTY.shallow : d < 240 ? EMPTY.sand : EMPTY.deep), dir: null };
  }
  if (!id || d > 340) return { ...(tool ? EMPTY.nothing : EMPTY.plain), dir: null };
  const angle = Math.atan2(PLACES[id].y - at.y, PLACES[id].x - at.x);
  const word = DIRS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  const e = PLACES[id].r === 0 || id === 'kettle' || id === 'ring' || id === 'camp' ? EMPTY.smoke : EMPTY.birds;
  return { text: (tool ? 'Through the glass: ' : 'We saw ') + e.text.replace('{dir}', word), mark: e.mark, dir: angle };
}

function voyage(s: State, aim: Pt, tool: Tool | null): { v: Voyage; planned: number } {
  const p = plan(s, aim), end = p.path[p.path.length - 1];
  const base = { aim, tool, clue: null, again: false, met: false, turned: !p.reached };
  const planned = length(p.path);
  const near = (id: PlaceId) => dist(PLACES[id], end) < (PLACES[id].drift ? 55 : PLACES[id].r + 38);
  const stop = (id: PlaceId, path: Pt[]) => [...path.slice(0, -1), { x: PLACES[id].x, y: PLACES[id].y }];
  const target = hidden(s).filter(near).sort((a, b) => dist(PLACES[a], end) - dist(PLACES[b], end))[0];
  if (target) return { v: { ...base, turned: false, path: stop(target, p.path), find: target }, planned };
  const met = hidden(s).filter((id) => !PLACES[id].drift).map((id) => ({ id, ...alongPath(p.path, PLACES[id]) }))
    .filter((m) => m.d < PLACES[m.id].r + 20).sort((a, b) => a.at - b.at)[0];
  if (met) return { v: { ...base, turned: false, met: true, path: stop(met.id, cut(p.path, met.at)), find: met.id }, planned };
  const old = found(s).filter((id) => PLACES[id].r > 0).find((id) => dist(PLACES[id], end) < PLACES[id].r + 12);
  if (old) return { v: { ...base, turned: false, path: stop(old, p.path), find: old, again: true }, planned };
  return { v: { ...base, path: p.path, find: null, clue: clue(s, end, tool) }, planned };
}

/** What we tell the player before leaving. Depends only on the route, so it gives nothing away. */
export function promise(s: State, aim: Pt): { ms: number; long: boolean } {
  const far = Math.min(1, length(plan(s, aim).path) / 700);
  const long = s.mode === 'workday' && (has(s, 'ring') || s.voyages.length >= SHORT_TRIPS);
  return { ms: long ? (10 + 20 * far) * 60_000 : (8 + 26 * far) * 1000, long };
}

export function send(s: State, to: Pt, tool: Tool | null, now: number): State {
  if (s.trip || (needsTool(s) && !tool)) return s;
  const aim = { x: Math.round(Math.max(0, Math.min(WORLD.w, to.x))), y: Math.round(Math.max(0, Math.min(WORLD.h, to.y))) };
  const { v, planned } = voyage(s, aim, needsTool(s) ? tool : null);
  const { ms, long } = promise(s, aim);
  const pace = v.find && !v.again ? PLACES[v.find].pace ?? 1 : 1;
  const real = ms * pace * Math.max(0.4, Math.min(1, length(v.path) / planned));
  const sight = sights(s).find((id) => dist(PLACES[id], aim) < PLACES[id].r + 24) ?? null;
  return { ...s, trip: { v, start: now, promised: now + ms, end: now + real, long }, events: [...s.events, { k: 'send', t: now, aim, sight, tool: v.tool, long }] };
}

/** Read the log of a boat that is back. This is the moment the map changes. */
export function read(s: State, now: number): State {
  if (!s.trip || !isBack(s, now)) return s;
  const { v, end } = s.trip;
  let smoke = s.smoke;
  if (v.find === 'moved') smoke = 2;
  else if (has(s, 'sea') && smoke === 0) smoke = 1;
  return { ...s, trip: null, smoke, voyages: [...s.voyages, v], events: [...s.events, { k: 'read', t: now, find: v.find, again: v.again, back: end }] };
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

export function note(s: State, e: Ev): State {
  return { ...s, events: [...s.events, e] };
}
