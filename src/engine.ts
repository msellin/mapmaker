// Game rules. Pure: the caller passes in the time, nothing here reads a clock or draws.
import { HOME, PLACES, PlaceId, Tool } from './story';

export type Mode = 'workday' | 'short';
export interface Visit { id: PlaceId; tool: Tool | null }
export interface Trip { id: PlaceId; tool: Tool | null; start: number; promised: number; end: number; long: boolean }
export type Ev =
  | { k: 'start' | 'open' | 'look' | 'popout'; t: number }
  | { k: 'send'; t: number; id: PlaceId; tool: Tool | null; long: boolean; offered: PlaceId[] }
  | { k: 'read'; t: number; id: PlaceId; back: number }
  | { k: 'reread'; t: number; id: PlaceId };

export interface State {
  v: 1;
  tester: string;
  mode: Mode;
  visits: Visit[];
  trip: Trip | null;
  /** 0 = not seen moving, 1 = moved once, 2 = moved again after the cork. */
  smoke: 0 | 1 | 2;
  events: Ev[];
}

const SHORT_TRIPS = 5;
const SIDE: { id: PlaceId; after: PlaceId }[] = [
  { id: 'skerry', after: 'kettle' },
  { id: 'reef', after: 'kettle' },
  { id: 'sandbar', after: 'ring' },
  { id: 'high', after: 'ring' },
  { id: 'atoll', after: 'sea' },
];

export function newGame(mode: Mode, tester: string, now: number): State {
  return { v: 1, tester, mode, visits: [], trip: null, smoke: 0, events: [{ k: 'start', t: now }] };
}

export const has = (s: State, id: PlaceId) => s.visits.some((v) => v.id === id);
export const isBack = (s: State, now: number) => !!s.trip && now >= s.trip.end;
export const finished = (s: State) => has(s, 'moved');

/** Up to three places to send the boat, story first. */
export function options(s: State): PlaceId[] {
  if (!has(s, 'kettle')) return ['kettle'];
  const out: PlaceId[] = [];
  if (!has(s, 'ring')) out.push('ring');
  else if (!has(s, 'camp')) out.push('camp');
  else if (!has(s, 'sea')) out.push(...(['waterN', 'waterS', 'sea'] as PlaceId[]).filter((id) => !has(s, id)));
  else if (s.smoke === 1) out.push('moved');
  for (const { id, after } of SIDE) if (has(s, after) && !has(s, id)) out.push(id);
  return out.slice(0, 3);
}

/** The first trip has no tool choice, so there is one less thing to understand. */
export const needsTool = (s: State) => s.visits.length > 0;

export function tripTime(s: State, id: PlaceId): { promised: number; real: number; long: boolean } {
  const p = PLACES[id];
  const far = Math.min(1, Math.hypot(p.x - HOME.x, p.y - HOME.y) / 620);
  const long = s.mode === 'workday' && (has(s, 'ring') || s.visits.length >= SHORT_TRIPS);
  const promised = long ? (20 + 10 * far) * 60_000 : (12 + 24 * far) * 1000;
  return { promised, real: promised * (p.pace ?? 1), long };
}

export function send(s: State, id: PlaceId, tool: Tool | null, now: number): State {
  const offered = options(s);
  if (s.trip || !offered.includes(id) || (needsTool(s) && !tool)) return s;
  const t = tripTime(s, id);
  const trip: Trip = { id, tool: needsTool(s) ? tool : null, start: now, promised: now + t.promised, end: now + t.real, long: t.long };
  return { ...s, trip, events: [...s.events, { k: 'send', t: now, id, tool: trip.tool, long: t.long, offered }] };
}

/** Read the log of a boat that is back. This is the moment the map changes. */
export function read(s: State, now: number): State {
  if (!s.trip || !isBack(s, now)) return s;
  const { id, tool, end } = s.trip;
  let smoke = s.smoke;
  if (id === 'moved') smoke = 2;
  else if (has(s, 'sea') && smoke === 0) smoke = 1;
  return { ...s, trip: null, smoke, visits: [...s.visits, { id, tool }], events: [...s.events, { k: 'read', t: now, id, back: end }] };
}

/** Did reading visit number i also show that the smoke had moved? */
export function sawMove(s: State, i: number): boolean {
  const sea = s.visits.findIndex((v) => v.id === 'sea');
  return sea >= 0 && i === sea + 1;
}

/** The pebbles: every island charted when the camp was found, plus the one too many. */
export function pebbles(s: State): { x: number; y: number }[] {
  const upTo = s.visits.findIndex((v) => v.id === 'camp');
  if (upTo < 0) return [];
  const islands = s.visits.slice(0, upTo + 1).map((v) => PLACES[v.id]).filter((p) => p.r > 0);
  return [HOME, ...islands, PLACES.sea].map(({ x, y }) => ({ x, y }));
}

export function note(s: State, e: Ev): State {
  return { ...s, events: [...s.events, e] };
}
