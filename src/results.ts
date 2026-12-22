// Turns the event log into the text a tester copies and sends.
import { State } from './engine';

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
    if (e.k === 'send') {
      out.push(`${clock(e.t)}  sent to ${e.id}${e.tool ? ` with ${e.tool}` : ''} (${e.long ? 'long' : 'short'} trip), decided in ${dur(e.t - lastRead)}, offered ${e.offered.join('/')}`);
    } else if (e.k === 'read') {
      out.push(`${clock(e.t)}  read ${e.id}, boat had waited ${dur(e.t - e.back)}`);
      lastRead = e.t;
    } else if (e.k === 'reread') out.push(`${clock(e.t)}  looked back at ${e.id}`);
    else if (e.k === 'open') out.push(`${clock(e.t)}  opened the game`);
    else if (e.k === 'popout') out.push(`${clock(e.t)}  used the small window`);
  }
  const days = new Set(s.events.map((e) => clock(e.t).slice(0, 10)));
  const looks = s.events.filter((e) => e.k === 'look').length;
  const seaTries = s.visits.filter((v) => v.id === 'waterN' || v.id === 'waterS').length;
  const foundSea = s.visits.some((v) => v.id === 'sea');
  out.push('', `trips read: ${s.visits.length}`, `looks at the map: ${looks}`, `days used: ${days.size}`);
  if (foundSea) out.push(`wrong guesses before the extra pebble: ${seaTries}`);
  out.push(`reached the end: ${s.visits.some((v) => v.id === 'moved') ? 'yes' : 'no'}`);
  if (s.trip) out.push(`boat now out to ${s.trip.id}, back ${clock(s.trip.end)}`);
  return out.join('\n');
}
