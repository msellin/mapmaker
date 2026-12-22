// The paper map. Everything is drawn in world units (800 x 600) and scaled to fit.
import { DOCK, found, has, isLand, LANDS, length, Mark, onWater, pebbles, plan, Plan, Pt, reach, sights, State } from './engine';
import { HOME, LAST_SMOKE, PLACES, PlaceId, WORLD } from './story';

export const INK = '#3a3226', SOFT = '#8b7f69', WARM = '#a8431a', PAPER = '#f3ead3', LAND = '#eadbb4', FOG = '#d3c8ae';
const SERIF = '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif';
export interface View {
  now: number;               // ms, wall clock
  target: Pt | null;         // where the player is about to send the boat
  bends: Pt[];               // corners the player put in the course
  range: boolean;            // show how far the boat can get
  stroke: Pt[] | null;       // pencil line being drawn right now
  reveal: { i: number; p: number; moved: boolean } | null; // voyage being drawn in
  still: boolean;            // reduced motion
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** World-to-canvas transform, shared with click handling. */
export function fit(w: number, h: number) {
  const k = Math.min(w / WORLD.w, h / WORLD.h);
  return { k, ox: (w - WORLD.w * k) / 2, oy: (h - WORLD.h * k) / 2 };
}

// ---- coastlines ----
const coasts = new Map<string, Pt[]>();
function coast(key: string, r: number): Pt[] {
  let c = coasts.get(key);
  if (c) return c;
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const phase = [1, 2, 3, 4].map((i) => ((h >>> (i * 5)) & 31) / 5);
  c = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const f = 1 + 0.16 * Math.sin(2 * a + phase[0]) + 0.1 * Math.sin(3 * a + phase[1]) + 0.07 * Math.sin(7 * a + phase[2]) + 0.04 * Math.sin(12 * a + phase[3]);
    c.push({ x: Math.cos(a) * r * f * 1.12, y: Math.sin(a) * r * f * 0.86 });
  }
  coasts.set(key, c);
  return c;
}
function trace(g: CanvasRenderingContext2D, c: Pt[], x: number, y: number, s = 1) {
  g.beginPath();
  c.forEach((p, i) => (i ? g.lineTo(x + p.x * s, y + p.y * s) : g.moveTo(x + p.x * s, y + p.y * s)));
  g.closePath();
}
function island(g: CanvasRenderingContext2D, key: string, x: number, y: number, r: number, p: number) {
  const c = coast(key, r);
  const len = r * 9;
  g.lineJoin = 'round';
  if (p > 0.5) {
    g.globalAlpha = ease((p - 0.5) * 2);
    g.strokeStyle = SOFT; g.lineWidth = 0.8;
    trace(g, c, x, y, 1.16); g.stroke();
    g.globalAlpha *= 0.5;
    trace(g, c, x, y, 1.34); g.stroke();
  }
  g.globalAlpha = ease(p * 1.6);
  trace(g, c, x, y); g.fillStyle = LAND; g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = INK; g.lineWidth = 2.2;
  if (p < 1) g.setLineDash([len * ease(p), len]);
  g.stroke(); g.setLineDash([]);
}

// ---- small marks ----
function smoke(g: CanvasRenderingContext2D, x: number, y: number, t: number, alpha: number, color = SOFT) {
  if (alpha <= 0) return;
  g.strokeStyle = color; g.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    for (let i = 0; i <= 14; i++) {
      const up = i * 4.4, sway = Math.sin(i * 0.55 - t * 0.9 + k * 1.7) * (1.5 + i * 0.45);
      const px = x + (k ? 5 : -2) + sway + i * 0.5, py = y - up;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.globalAlpha = alpha * (k ? 0.5 : 0.95); g.lineWidth = k ? 2.4 : 3.6; g.stroke();
  }
  g.globalAlpha = 1;
}
function boat(g: CanvasRenderingContext2D, x: number, y: number, left: boolean) {
  g.save(); g.translate(x, y); if (left) g.scale(-1, 1);
  g.strokeStyle = INK; g.fillStyle = PAPER; g.lineWidth = 2; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-13, 0); g.lineTo(13, 0); g.lineTo(8, 8); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -20); g.lineTo(12, -4); g.lineTo(0, -4); g.fill(); g.stroke();
  g.restore();
}
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, k: number, color = INK, px = 12) {
  const size = Math.max(17, px / k); // never smaller than about 12 px on screen
  g.font = `italic ${size}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const half = g.measureText(s).width / 2;
  const cx = Math.max(half + 6, Math.min(WORLD.w - half - 6, x));
  g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = PAPER; g.strokeText(s, cx, y);
  g.fillStyle = color; g.fillText(s, cx, y);
}
function cross(g: CanvasRenderingContext2D, x: number, y: number, p: number) {
  g.strokeStyle = WARM; g.lineWidth = 3; g.lineCap = 'round';
  const a = clamp(p * 2), b = clamp(p * 2 - 1), r = 13;
  if (a > 0) { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x - r + 2 * r * a, y - r + 2 * r * a); g.stroke(); }
  if (b > 0) { g.beginPath(); g.moveTo(x + r, y - r); g.lineTo(x + r - 2 * r * b, y - r + 2 * r * b); g.stroke(); }
}
function current(g: CanvasRenderingContext2D, a: Pt, b: Pt, from: number, to: number, t: number, alpha: number) {
  if (alpha <= 0) return;
  const at = (f: number) => {
    const bow = Math.sin(f * Math.PI) * -22;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f + bow };
  };
  g.globalAlpha = alpha; g.strokeStyle = WARM; g.lineWidth = 2.4; g.lineCap = 'round';
  g.setLineDash([10, 9]); g.lineDashOffset = -t * 9;
  g.beginPath();
  for (let i = 0; i <= 20; i++) { const p = at(from + ((to - from) * i) / 20); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }
  g.stroke(); g.setLineDash([]);
  const e = at(to), q = at(to - 0.04), an = Math.atan2(e.y - q.y, e.x - q.x);
  g.beginPath();
  g.moveTo(e.x - 12 * Math.cos(an - 0.5), e.y - 12 * Math.sin(an - 0.5)); g.lineTo(e.x, e.y);
  g.lineTo(e.x - 12 * Math.cos(an + 0.5), e.y - 12 * Math.sin(an + 0.5)); g.stroke();
  g.globalAlpha = 1;
}

function along(path: Pt[], f: number): Pt {
  let left = length(path) * f;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q.x - p.x, q.y - p.y);
    if (left <= l || i === path.length - 1) { const u = l ? clamp(left / l) : 0; return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }; }
    left -= l;
  }
  return path[0];
}
function boatAt(s: State, now: number) {
  if (!s.trip) return { ...DOCK, left: false };
  const f = clamp((now - s.trip.start) / (s.trip.end - s.trip.start));
  if (f >= 1) return { ...DOCK, left: true };
  const out = f < 0.5, u = out ? f * 2 : 2 - f * 2, path = onWater(s.trip.v.path, LANDS);
  const p = along(path, u), q = along(path, clamp(u + 0.01)), east = q.x >= p.x;
  return { x: p.x, y: p.y, left: out ? !east : east };
}

const M = 400, FW = (WORLD.w + 2 * M) / 2, FH = (WORLD.h + 2 * M) / 2;
const layer = () => { const c = document.createElement('canvas'); c.width = FW; c.height = FH; return c; };
let fogLayer: HTMLCanvasElement | null = null, clear: HTMLCanvasElement | null = null, clearKey = '';

/** Everything seen so far. Redrawn only when something new is seen, so an idle map stays cheap. */
function seen(s: State, v: View): HTMLCanvasElement {
  const p = v.reveal ? v.reveal.p : 1;
  const key = `${s.tester}${s.voyages.length}|${p.toFixed(3)}|${s.smoke}`;
  if (clear && key === clearKey) return clear;
  clear ??= layer(); clearKey = key;
  const f = clear.getContext('2d')!;
  f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, FW, FH); f.setTransform(0.5, 0, 0, 0.5, M / 2, M / 2);
  const hole = (x: number, y: number, r: number) => {
    if (r < 2) return;
    const b = f.createRadialGradient(x, y, r * 0.45, x, y, r);
    b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = b; f.fillRect(x - r, y - r, r * 2, r * 2);
  };
  hole(HOME.x, HOME.y, 165);
  s.voyages.forEach((o, i) => {
    const q = v.reveal?.i === i ? p : 1, sail = ease(q * 2), path = onWater(o.path, LANDS), n = Math.ceil(length(path) / 34);
    for (let j = 1; j <= n; j++) if (j / n <= sail) { const c = along(path, j / n); hole(c.x, c.y, 58); }
    const e = o.path[o.path.length - 1];
    hole(e.x, e.y, (o.find && PLACES[o.find].r ? 125 : 95) * ease((q - 0.35) * 2));
  });
  if (s.smoke > 0) hole(PLACES.moved.x, PLACES.moved.y, 90);
  if (s.smoke > 1) hole(LAST_SMOKE.x, LAST_SMOKE.y, 90);
  return clear;
}
function drawFog(g: CanvasRenderingContext2D, s: State, v: View, t: number) {
  fogLayer ??= layer();
  const f = fogLayer.getContext('2d')!;
  f.setTransform(1, 0, 0, 1, 0, 0);
  f.globalCompositeOperation = 'source-over';
  f.fillStyle = FOG; f.fillRect(0, 0, FW, FH);
  f.setTransform(0.5, 0, 0, 0.5, M / 2, M / 2);
  for (let i = 0; i < 16; i++) {
    const x = ((i * 271 + t * (3 + (i % 4))) % (WORLD.w + 500)) - 250, y = ((i * 167) % (WORLD.h + 200)) - 100 + Math.sin(t * 0.1 + i) * 14, r = 100 + (i % 5) * 26;
    const b = f.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, i % 2 ? 'rgba(236,228,208,.55)' : 'rgba(186,174,146,.4)'); b.addColorStop(1, 'rgba(211,200,174,0)');
    f.fillStyle = b; f.fillRect(x - r, y - r, r * 2, r * 2);
  }
  f.setTransform(1, 0, 0, 1, 0, 0);
  f.globalCompositeOperation = 'destination-out';
  f.drawImage(seen(s, v), 0, 0);
  g.globalAlpha = 0.92;
  g.drawImage(fogLayer, -M, -M, WORLD.w + 2 * M, WORLD.h + 2 * M);
  g.globalAlpha = 1;
}
/** How far the boat can get: the outline of all the circles together. */
function rangeLine(g: CanvasRenderingContext2D, s: State, k: number) {
  const all = reach(s);
  g.fillStyle = INK; g.globalAlpha = 0.4;
  for (const c of all) for (let i = 0, n = Math.round(c.r / 2.2); i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = c.x + Math.cos(a) * c.r, y = c.y + Math.sin(a) * c.r;
    if (all.some((o) => o !== c && Math.hypot(o.x - x, o.y - y) < o.r)) continue;
    g.beginPath(); g.arc(x, y, Math.max(1.5, 0.9 / k), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
/** Something the player left behind, and what has become of it. */
function mark(g: CanvasRenderingContext2D, m: Mark, t: number) {
  g.lineWidth = 1.8; g.strokeStyle = INK; g.lineCap = 'round';
  const dot = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (m.kind === 'lamp') for (const x of m.seen > 2 ? [m.x - 7, m.x + 7] : [m.x]) {
    if (m.seen !== 1) { g.globalAlpha = 0.22 + 0.06 * Math.sin(t * 2 + x); dot(x, m.y, 14, WARM); g.globalAlpha = 1; }
    g.fillStyle = m.seen === 1 ? PAPER : '#e2a04a';
    g.beginPath(); g.rect(x - 4, m.y - 5, 8, 10); g.fill(); g.stroke();
    g.beginPath(); g.arc(x, m.y - 5, 4, Math.PI, 0); g.stroke();
  }
  if (m.kind === 'stones') {
    dot(m.x - 6, m.y + 3, 4.2, INK); dot(m.x + 5, m.y + 3, 3.6, INK); dot(m.x, m.y - 4, m.seen > 1 ? 5 : 3.2, INK);
    if (m.seen > 2) dot(m.x + 19, m.y - 1, 3.4, WARM);
  }
  if (m.kind === 'note') for (const d of m.seen > 2 ? [5, 0] : [0]) {
    g.fillStyle = '#fbf5e4'; g.beginPath(); g.rect(m.x - 7 + d, m.y - 5 - d, 14, 10); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(m.x - 4 + d, m.y - 1 - d); g.lineTo(m.x + 4 + d, m.y - 1 - d); g.stroke();
  }
}
const PENCIL = '#56616e';
function pencilLine(g: CanvasRenderingContext2D, pts: Pt[]) {
  g.strokeStyle = PENCIL; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
}
/** Land the player knows about. The planned course may only avoid this, or it would give islands away. */
const charted = (s: State) => [HOME, ...found(s).filter(isLand).map((id) => PLACES[id])];
/** Small circles on the course that can be dragged: corners already there, and places for a new one. */
export function handles(s: State, p: Plan, bends: Pt[]): { at: Pt; from: Pt; i: number; isNew: boolean }[] {
  if (!p.reached) return [];
  const leg = p.path.slice(p.leg), out = bends.map((at, i) => ({ at, from: at, i, isNew: false }));
  if (bends.length < 2) for (let i = 1; i < leg.length; i++) {
    const a = leg[i - 1], b = leg[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 50) out.push({ at: along(onWater([a, b], charted(s)), 0.5), from: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, i: i - 1, isNew: true });
  }
  return out;
}

/** Something solid in the fog, not yet visited. */
function shape(g: CanvasRenderingContext2D, id: PlaceId, t: number) {
  const p = PLACES[id], c = coast(id, p.r);
  g.fillStyle = '#6d6250';
  for (const [k, a] of [[1.5, 0.1], [1.15, 0.13], [0.8, 0.16]]) { g.globalAlpha = a + 0.02 * Math.sin(t * 0.5 + p.x); trace(g, c, p.x, p.y, k); g.fill(); }
  g.globalAlpha = 1;
}

export function draw(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, s: State, v: View) {
  const { k, ox, oy } = fit(w, h);
  const t = v.still ? 0 : (v.now % 36_000_000) / 1000;
  const known = found(s);
  const fresh = v.reveal && !s.voyages[v.reveal.i].again ? s.voyages[v.reveal.i].find : null;
  const at = (id: PlaceId) => (fresh === id ? clamp((v.reveal!.p - 0.3) / 0.7) : has(s, id) ? 1 : 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);

  // water: short strokes that breathe
  g.strokeStyle = '#a9b3a6'; g.lineWidth = 1.4; g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = (i * 197) % WORLD.w, y = (i * 113 + (i % 7) * 31) % WORLD.h, l = 7 + (i % 4) * 3;
    g.globalAlpha = 0.35 + 0.3 * Math.sin(t * 0.7 + i * 1.3);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 4, x + l, y); g.stroke();
  }
  g.globalAlpha = 1;

  // home
  island(g, 'home', HOME.x, HOME.y, HOME.r, 1);
  g.strokeStyle = INK; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(HOME.x + 46, HOME.y + 2); g.lineTo(HOME.x + 74, HOME.y + 2);
  for (const d of [54, 64, 73]) { g.moveTo(HOME.x + d, HOME.y + 2); g.lineTo(HOME.x + d, HOME.y + 11); }
  g.stroke();

  for (const id of known) if (PLACES[id].r) island(g, id, PLACES[id].x, PLACES[id].y, PLACES[id].r, at(id));
  drawFog(g, s, v, t);
  for (const id of sights(s)) if (PLACES[id].r && !['kettle', 'ring', 'camp'].includes(id)) shape(g, id, t);

  const late = (id: PlaceId) => ease((at(id) - 0.6) / 0.4);
  if (has(s, 'kettle')) current(g, PLACES.kettle, PLACES.ring, 0.25, 0.72, t, late('kettle'));
  if (has(s, 'ring')) current(g, PLACES.ring, PLACES.camp, 0.24, 0.5, t, late('ring'));
  for (const id of ['kettle', 'ring'] as PlaceId[]) if (has(s, id)) {
    const p = PLACES[id];
    g.globalAlpha = late(id); g.strokeStyle = WARM; g.lineWidth = 2.4;
    g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.stroke();
    if (id === 'ring') { g.fillStyle = INK; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.beginPath(); g.arc(p.x + Math.cos(a) * 17, p.y + Math.sin(a) * 14, 2.8, 0, 7); g.fill(); } }
    g.globalAlpha = 1;
  }
  if (has(s, 'camp')) {
    const { x, y } = PLACES.camp;
    g.globalAlpha = late('camp'); g.strokeStyle = WARM; g.lineWidth = 2.6; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - 9, y + 9); g.lineTo(x + 9, y + 3); g.moveTo(x - 9, y + 3); g.lineTo(x + 9, y + 9);
    g.moveTo(x - 6, y); g.quadraticCurveTo(x - 7, y - 9, x, y - 15); g.quadraticCurveTo(x + 8, y - 7, x + 5, y); g.stroke();
    g.globalAlpha = 1;
  }

  // smoke: always the next unexplained thing you can see from home
  const near = (id: PlaceId) => PLACES[id].y - PLACES[id].r * 0.3;
  smoke(g, PLACES.kettle.x, near('kettle'), t, has(s, 'kettle') ? 0.55 : 1);
  if (has(s, 'kettle')) smoke(g, PLACES.ring.x, near('ring'), t + 3, has(s, 'ring') ? 0.55 : late('kettle'));
  if (has(s, 'ring')) smoke(g, PLACES.camp.x, near('camp'), t + 5, has(s, 'camp') ? 0.55 : late('ring'));
  const go = v.reveal?.moved || fresh === 'moved' ? ease((v.reveal!.p - 0.5) * 2) : 1;
  if (has(s, 'sea')) {
    const p = PLACES.sea;
    if (s.smoke === 0) smoke(g, p.x, p.y, t, late('sea'), WARM);
    else { const c = s.smoke === 1 ? go : 1; smoke(g, p.x, p.y, t, 1 - c, WARM); cross(g, p.x, p.y, c); }
  }
  if (s.smoke > 0) {
    const p = PLACES.moved, c = s.smoke === 1 ? 0 : go;
    smoke(g, p.x, p.y, t, s.smoke === 1 ? go : 1 - c, WARM); cross(g, p.x, p.y, c);
  }
  if (s.smoke === 2) smoke(g, LAST_SMOKE.x, LAST_SMOKE.y, t, go, WARM);

  // what empty water told us
  s.voyages.forEach((o, i) => {
    const e = o.path[o.path.length - 1];
    if (!o.clue || s.marks.some((m) => Math.hypot(m.x - e.x, m.y - e.y) < 30)) return;
    g.globalAlpha = 0.8 * (v.reveal?.i === i ? ease((v.reveal.p - 0.7) / 0.3) : 1);
    g.strokeStyle = SOFT; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath(); g.arc(e.x, e.y, 4, 0, 7); g.stroke();
    if (o.clue.dir !== null) {
      const c = Math.cos(o.clue.dir), n = Math.sin(o.clue.dir), x = e.x + c * 38, y = e.y + n * 38;
      g.beginPath(); g.moveTo(e.x + c * 10, e.y + n * 10); g.lineTo(x, y);
      for (const k of [-0.5, 0.5]) { g.moveTo(x, y); g.lineTo(x - 9 * Math.cos(o.clue.dir + k), y - 9 * Math.sin(o.clue.dir + k)); }
      g.stroke();
    }
    text(g, o.clue.mark, e.x, e.y + (o.clue.dir !== null && Math.sin(o.clue.dir) > 0.3 ? -17 : 19), k, SOFT, 11);
    g.globalAlpha = 1;
  });
  for (const id of known) {
    const p = PLACES[id];
    g.globalAlpha = late(id);
    if (p.drift) { g.fillStyle = INK; g.beginPath(); g.arc(p.x, p.y, 4, 0, 7); g.fill(); }
    text(g, s.names[id] ?? p.mark, p.x, p.y + p.r * 0.95 + (p.r ? 24 : 20), k);
    g.globalAlpha = 1;
  }
  text(g, 'home', HOME.x, HOME.y + 62, k);

  // passed on the way, never seen properly
  for (const id of sights(s)) if (PLACES[id].drift) text(g, '?', PLACES[id].x, PLACES[id].y + 6, k, INK, 20);
  for (const m of s.marks) mark(g, m, t);
  for (const l of s.pencil) if (l.text) text(g, l.text, l.pts[0].x, l.pts[0].y + 5, k, PENCIL, 13); else pencilLine(g, l.pts);
  if (v.stroke) pencilLine(g, v.stroke);
  if (v.range) rangeLine(g, s, k);

  if (v.target) {
    const r = plan(s, v.target, v.bends), e = r.path[r.path.length - 1];
    g.strokeStyle = INK; g.lineWidth = 2.4; g.lineCap = 'round'; g.setLineDash([3, 8]);
    g.beginPath(); onWater(r.path, charted(s)).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
    if (!r.reached) { g.globalAlpha = 0.35; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(v.target.x, v.target.y); g.stroke(); g.globalAlpha = 1; }
    g.setLineDash([]);
    g.beginPath(); g.arc(v.target.x, v.target.y, Math.max(11, 7 / k), 0, 7); g.stroke();
    if (r.reached) { g.fillStyle = INK; g.beginPath(); g.arc(v.target.x, v.target.y, Math.max(4, 3 / k), 0, 7); g.fill(); }
    else { g.beginPath(); g.moveTo(e.x - 7, e.y - 7); g.lineTo(e.x + 7, e.y + 7); g.moveTo(e.x + 7, e.y - 7); g.lineTo(e.x - 7, e.y + 7); g.stroke(); }
  }

  if (v.target) for (const h of handles(s, plan(s, v.target, v.bends), v.bends)) {
    g.fillStyle = h.isNew ? PAPER : INK; g.strokeStyle = INK; g.lineWidth = 1.8;
    g.beginPath(); g.arc(h.at.x, h.at.y, Math.max(6, 4 / k), 0, 7); g.fill(); g.stroke();
  }

  const b = boatAt(s, v.now);
  boat(g, b.x, b.y + (v.still ? 0 : Math.sin(t * 1.6) * 1.6), b.left);
}

/** The pebbles on the sand, drawn without labels. Finding the extra one is up to the player. */
export function drawPebbles(c: HTMLCanvasElement, s: State) {
  const w = 148, h = 111, g = c.getContext('2d')!;
  c.width = w * 2; c.height = h * 2; c.style.width = `${w}px`; c.style.height = `${h}px`;
  g.scale(2, 2);
  g.fillStyle = LAND; g.fillRect(0, 0, w, h);
  pebbles(s).forEach((p, i) => {
    g.beginPath(); g.ellipse((p.x / WORLD.w) * w, (p.y / WORLD.h) * h, 4.8, 3.7, i * 0.9, 0, 7);
    g.fillStyle = '#8f8676'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
  });
}
