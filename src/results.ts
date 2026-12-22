// Turns the event log into the text a tester copies and sends.
import { finished, found, IDS, State } from './engine';

const clock = (t: number) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const dur = (ms: number) => (ms < 90_000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60_000)}min`);

export function results(s: State, now: number): string {
  const out = [`MAPMAKER RESULTS  tester ${s.tester}  ${s.mode}`, `started ${clock(s.events[0].t)}, copied ${clock(now)}`, ''];
  let lastRead = s.events[0].t;
  for (const e of s.events) {
    const at = clock(e.t);
    if (e.k === 'send') out.push(`${at}  sent to ${e.sight ?? 'open fog'} (${e.aim.x},${e.aim.y})${e.tool ? ` with ${e.tool}` : ''}${e.leave ? ` leaving ${e.leave}` : ''}${e.bends ? `, ${e.bends} bend${e.bends > 1 ? 's' : ''}` : ''}, ${e.long ? 'long' : 'short'} trip, decided in ${dur(e.t - lastRead)}`);
    else if (e.k === 'read') { out.push(`${at}  read: ${e.find ?? 'empty water'}${e.again ? ' again' : ''}, boat had waited ${dur(e.t - e.back)}`); lastRead = e.t; }
    else if (e.k === 'reread') out.push(`${at}  looked back at ${e.id}`);
    else if (e.k === 'open') out.push(`${at}  opened the game`);
    else if (e.k === 'popout') out.push(`${at}  used the small window`);
  }
  const order = s.voyages.map((v) => v.find), camp = order.indexOf('camp'), sea = order.indexOf('sea');
  out.push('', `trips read: ${s.voyages.length}, of them empty: ${order.filter((f) => !f).length}`);
  out.push(`trips into fog with nothing in sight: ${s.events.filter((e) => e.k === 'send' && !e.sight).length}`);
  out.push(`places found: ${found(s).length} of ${IDS.length}`);
  out.push(`marks left: ${s.marks.length}, answers seen: ${s.marks.reduce((n, m) => n + m.seen, 0)}, pencil marks now: ${s.pencil.length}`);
  out.push(`clicks the game had no answer to: ${s.events.filter((e) => e.k === 'nothing').length}`);
  if (Object.keys(s.names).length) out.push(`names given: ${Object.entries(s.names).map(([id, n]) => `${id} = ${n}`).join(', ')}`);
  out.push(`looks at the map: ${s.events.filter((e) => e.k === 'look').length}, days used: ${new Set(s.events.map((e) => clock(e.t).slice(0, 10))).size}`);
  if (sea >= 0) out.push(`trips between the pebbles and the extra pebble: ${sea - camp - 1}`);
  out.push(`reached the end: ${finished(s) ? 'yes' : 'no'}`);
  if (s.trip) out.push(`boat now out, back ${clock(s.trip.end)}`);
  return out.join('\n');
}
