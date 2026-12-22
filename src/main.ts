import { aName, bendTo, DOCK, finished, found, isBack, Mode, needsTool, newGame, note, pencilAt, plan, promise, Pt, read, rename, rub, sawMove, scribble, send, sights, State, toolsUsed, upgrade } from './engine';
import { draw, drawPebbles, fit, handles } from './draw';
import { LOG, MarkKind, MARKS, MOVED_NOTE, HOME, PLACES, PlaceId, Tool, TOOLS, UNDER_DRAWING, WORLD } from './story';
import { results } from './results';

const q = new URLSearchParams(location.search);
const mode: Mode = q.get('mode') === 'short' ? 'short' : 'workday';
const dev = q.has('dev');
const KEY = `mapmaker-v2-${mode}`;
const REVEAL_MS = 3600;

const app = document.getElementById('app')!, away = document.getElementById('away')!;
const map = document.getElementById('map') as HTMLCanvasElement;
const body = document.getElementById('body')!, foot = document.getElementById('foot')!;
const win = () => app.ownerDocument.defaultView ?? window;

// ---- saving ----
function load(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s?.v === 2 ? upgrade(s) : null;
  } catch { return null; }
}
function set(next: State) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: the game still runs */ }
}
const fresh = () => newGame(mode, Math.random().toString(36).slice(2, 7), Date.now());
let state = load() ?? fresh();
set(note(state, { k: 'open', t: Date.now() }));
// A second tab open on the same game follows the first instead of overwriting it.
window.addEventListener('storage', (e) => { if (e.key === KEY) { state = load() ?? fresh(); showing = null; render(); } });

// ---- what the panel shows ----
let target: Pt | null = null, bends: Pt[] = [], tool: Tool | null = null;
// Something to leave behind instead of a tool.
let leaving = false, kind: MarkKind | null = null, words = '';
// The pencil: where words are being written, and the line being drawn.
let pencilOn = false, writing: Pt | null = null, stroke: Pt[] | null = null;
function clearCourse() { target = tool = kind = null; bends = []; leaving = false; words = ''; }
// The log on screen: a boat that just came back (i), or a place (id) or something left behind (mark) looked up again.
let showing: { i: number } | { id: PlaceId } | { mark: number } | null = null;
let revealStart = 0, resultsOpen = false, wasBack = false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const press = (b: HTMLButtonElement, on: boolean) => { b.setAttribute('aria-pressed', String(on)); return b; };

function render() {
  const now = Date.now();
  const out: Node[] = [];
  wasBack = isBack(state, now);
  if (resultsOpen) {
    const t = el('textarea', { id: 'out', readOnly: true, value: results(state, now) });
    t.setAttribute('aria-label', 'Results');
    out.push(el('p', { className: 'soft' }, 'Copy this text and send it.'), t, el('button', { onclick: () => { resultsOpen = false; render(); } }, 'Close'));
  } else if (pencilOn) pencilPanel(out);
  else if (showing && 'mark' in showing) markPanel(out, showing.mark);
  else if (showing) {
    const v = 'i' in showing ? state.voyages[showing.i] : null, id = v ? v.find : (showing as { id: PlaceId }).id;
    const log = el('div', { className: 'log', tabIndex: 0 });
    const say = (t: string) => { if (t) log.append(el('p', {}, t)); };
    if (id === 'camp') { const c = el('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Pebbles laid out like your chart'); drawPebbles(c, state); log.append(c); }
    if (v && !id) { say(v.turned ? LOG.turned : LOG.open[state.voyages.length % LOG.open.length]); say(v.clue?.text ?? ''); }
    else if (v?.again) {
      const before = state.voyages.slice(0, state.voyages.indexOf(v)).some((o) => o.find === id && o.tool === v.tool);
      const p = PLACES[id!], gone = !!p.later;
      say(gone ? LOG.gone : LOG.again);
      if (v.tool) say(before ? LOG.same : gone ? p.later![v.tool] : p[v.tool]);
    } else if (id) {
      if (v?.met) say(LOG.met);
      say(PLACES[id].core);
      for (const k of v ? (v.tool ? [v.tool] : []) : toolsUsed(state, id)) say(PLACES[id][k]);
    }
    if (id === 'moved' && !v?.again && aName(state)) say(UNDER_DRAWING.replace('{name}', aName(state)!));
    if (v?.leave) say((id && PLACES[id].r ? LOG.leftLand : LOG.leftSea).replace('{it}', MARKS[v.leave.kind].it));
    for (const g of v?.glimpsed ?? []) say(`${LOG.passed}${PLACES[g].option}.`);
    if (v?.reply) say(v.reply.text);
    if ('i' in showing && sawMove(state, showing.i)) say(MOVED_NOTE);
    out.push(log);
    const close = () => { showing = null; revealStart = 0; render(); };
    if (id) {
      const name = el('input', { type: 'text', maxLength: 28, value: state.names[id] ?? '', placeholder: 'Give it your own name' });
      name.setAttribute('aria-label', 'Your name for this place');
      name.oninput = () => set(rename(state, id, name.value));
      name.onkeydown = (e) => { if (e.key === 'Enter') close(); };
      out.push(name);
    }
    const done = el('button', { className: 'go', onclick: close }, v ? 'Pin it to the chart' : 'Back to the chart');
    if (!v && id && !state.trip) out.push(el('div', { className: 'row' }, done, el('button', { onclick: () => { clearCourse(); target = { x: PLACES[id].x, y: PLACES[id].y }; close(); } }, 'Sail here again')));
    else out.push(done);
  } else if (state.trip && wasBack) {
    out.push(el('h1', {}, 'The boat is back.'), el('button', { className: 'go', onclick: openLog }, 'Read the log'));
  } else if (state.trip) {
    const t = state.trip, late = now > t.promised;
    out.push(el('h1', {}, late ? 'The boat is late.' : 'The boat is out.'));
    out.push(el('p', { className: 'soft' }, late ? 'It should have been home by now.' : t.long ? `A longer trip. Expected back around ${time(t.promised)}.` : 'A short trip. Back in a moment.'));
    const cargo = t.v.tool ? TOOLS[t.v.tool].name : t.v.leave ? MARKS[t.v.leave.kind].name : '';
    if (cargo) out.push(el('p', { className: 'soft' }, `On board: ${cargo.toLowerCase()}.`));
  } else choose(out);
  body.replaceChildren(...out);

  const links: Node[] = [];
  if ('documentPictureInPicture' in window && win() === window) links.push(el('button', { className: 'top', onclick: popOut }, 'Small window on top'));
  if (!resultsOpen) links.push(press(el('button', { onclick: () => { pencilOn = !pencilOn; writing = stroke = null; if (pencilOn && !(showing && 'i' in showing)) showing = null; render(); } }, pencilOn ? 'Put the pencil down' : 'Pencil'), pencilOn));
  links.push(el('button', { onclick: copyResults }, 'Copy results'));
  if (dev) links.push(
    el('button', { onclick: () => { if (state.trip) { set({ ...state, trip: { ...state.trip, promised: Date.now(), end: Date.now() } }); render(); } } }, 'Finish trip'),
    el('button', { onclick: () => { set(fresh()); showing = null; pencilOn = false; clearCourse(); render(); } }, 'Start over'));
  foot.replaceChildren(...links);
}

const sightAt = (p: Pt) => sights(state).find((id) => Math.hypot(PLACES[id].x - p.x, PLACES[id].y - p.y) < PLACES[id].r + 24);
function pencilPanel(out: Node[]) {
  out.push(el('h1', {}, 'Pencil'));
  if (!writing) { out.push(el('p', {}, 'Click the map to write. Drag to draw a line.'), el('p', { className: 'soft' }, 'Click something you wrote or drew to rub it out.')); return; }
  const at = writing, box = el('input', { type: 'text', maxLength: 28, placeholder: 'What do you think is here?' });
  box.setAttribute('aria-label', 'Words to write on the map');
  const done = () => { if (box.value.trim()) set(scribble(state, { pts: [at], text: box.value.trim() })); writing = null; render(); };
  box.onkeydown = (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { writing = null; render(); } };
  out.push(box, el('button', { className: 'go', onclick: done }, 'Write it'));
  setTimeout(() => box.focus());
}
function markPanel(out: Node[], i: number) {
  const m = state.marks[i], last = [...state.voyages].reverse().find((v) => v.reply?.i === i && v.reply.text !== LOG.markSame), ago = state.voyages.length - m.since;
  const close = () => { showing = null; render(); };
  out.push(el('h1', {}, MARKS[m.kind].yours));
  if (m.text) out.push(el('p', {}, `\u201c${m.text}\u201d`));
  if (last) out.push(el('p', {}, last.reply!.text));
  out.push(el('p', { className: 'soft' }, ago ? `That was ${ago} ${ago === 1 ? 'trip' : 'trips'} ago.` : 'That was on the last trip.'));
  const back = el('button', { className: 'go', onclick: close }, 'Back to the chart');
  out.push(state.trip ? back : el('div', { className: 'row' }, back, el('button', { onclick: () => { clearCourse(); target = { x: m.x, y: m.y }; close(); } }, 'Sail here again')));
}
function choose(out: Node[]) {
  if (!target) {
    out.push(el('h1', {}, finished(state) ? 'The story stops here, for now. The sea is still yours.' : 'Where should the boat go?'));
    out.push(el('p', {}, 'Click anywhere on the map. The dotted line is as far as the boat can get.'));
    if (state.voyages.length) out.push(el('p', { className: 'soft' }, 'Click a place you have found to read its log or give it a name.'));
    return;
  }
  const id = sightAt(target), old = found(state).find((x) => PLACES[x].x === target!.x && PLACES[x].y === target!.y), p = plan(state, target, bends);
  const mark = state.marks.find((m) => m.x === target!.x && m.y === target!.y);
  const name = id ? (PLACES[id].drift ? `Back to ${PLACES[id].option}` : PLACES[id].option) : old ? `Back to ${state.names[old] ?? PLACES[old].mark}` : mark ? `Back to ${MARKS[mark.kind].yours.toLowerCase()}` : 'Into the fog';
  out.push(el('h1', {}, name));
  out.push(el('p', { className: 'soft hint' }, !p.reached
    ? 'Further than the boat can go. It will turn back on the way.'
    : p.currents ? (p.currents === 1 ? 'The warm current helps. ' : 'Both warm currents help. ') + 'Drag a small circle to bend the course.'
    : 'Drag the small circle to bend the course.'));
  const need = needsTool(state), t = promise(state, target, bends);
  if (need && !leaving) {
    out.push(el('p', {}, 'What should the crew do there? Choose one.'));
    const pick = (act: string, what: string, on: boolean, go: () => void) => press(el('button', { onclick: () => { go(); render(); } }, act, el('br'), el('span', { className: 'soft' }, what)), on);
    out.push(el('div', { className: 'list' },
      ...(Object.keys(TOOLS) as Tool[]).map((k) => pick(TOOLS[k].act, TOOLS[k].what, tool === k, () => { tool = k; })),
      pick('Leave something behind', 'A lamp, stones or a note. Come back later and check on it.', false, () => { leaving = true; tool = null; })));
  } else if (need) {
    out.push(el('p', {}, 'What should the crew leave there?'));
    out.push(el('div', { className: 'row' }, ...(Object.keys(MARKS) as MarkKind[]).map((k) => press(el('button', { onclick: () => { kind = k; render(); } }, MARKS[k].name), kind === k))));
  }
  const ready = () => !need || !!tool || (leaving && !!kind && (kind !== 'note' || !!words.trim()));
  const label = () => !ready() ? (leaving ? (kind === 'note' ? 'Write the note first' : 'Choose what to leave') : 'Choose what to do first') : t.long ? `Send the boat, about ${Math.max(1, Math.round(t.ms / 60_000))} minutes` : 'Send the boat';
  const go = el('button', { className: 'go', disabled: !ready(), onclick: () => {
    set(send(state, target!, tool, Date.now(), bends, leaving && kind ? { kind, text: kind === 'note' ? words.trim() : '' } : null));
    clearCourse();
    render();
  } }, label());
  if (leaving && kind === 'note') {
    const box = el('input', { type: 'text', maxLength: 60, value: words, placeholder: 'What does the note say?' });
    box.setAttribute('aria-label', 'What the note says');
    box.oninput = () => { words = box.value; go.disabled = !ready(); go.textContent = label(); };
    out.push(box);
  }
  out.push(leaving ? el('div', { className: 'row' }, el('button', { onclick: () => { leaving = false; kind = null; render(); } }, 'Do something else'), go) : go);
}

function openLog() {
  const next = read(state, Date.now());
  if (next === state) return;
  set(next);
  showing = { i: state.voyages.length - 1 };
  revealStart = Date.now();
  render();
}

async function copyResults() {
  try { await win().navigator.clipboard.writeText(results(state, Date.now())); flash('Copied'); }
  catch { resultsOpen = true; render(); }
}
function flash(msg: string) {
  const b = [...foot.querySelectorAll('button')].find((x) => x.textContent === 'Copy results');
  if (b) { b.textContent = msg; setTimeout(() => { b.textContent = 'Copy results'; }, 1500); }
}

// ---- small always-on-top window (Chrome and Edge) ----
async function popOut() {
  const pip: Window = await (window as any).documentPictureInPicture.requestWindow({ width: 420, height: 660 });
  for (const s of document.querySelectorAll('style')) pip.document.head.append(s.cloneNode(true));
  pip.document.title = 'Mapmaker';
  pip.document.body.append(app);
  away.style.display = 'block';
  set(note(state, { k: 'popout', t: Date.now() }));
  watch(pip);
  render(); run();
  pip.addEventListener('pagehide', () => { document.body.prepend(app); away.style.display = 'none'; render(); run(); });
}

// ---- looks: how often someone comes back to the map, at most once a minute ----
let lastLook = 0;
function look() {
  const now = Date.now();
  if (now - lastLook > 60_000) set(note(state, { k: 'look', t: now }));
  lastLook = now;
}
function watch(w: Window) {
  w.document.addEventListener('pointerenter', look, true);
  w.document.addEventListener('pointerdown', look, true);
  w.document.addEventListener('keydown', look, true);
}
watch(window);

// ---- clicking and dragging on the map ----
// Measured from where the map is on screen now. offsetX can lag behind after the window changes size.
const onMap = (e: MouseEvent) => { const r = map.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const point = (e: MouseEvent) => {
  const { k, ox, oy } = fit(map.clientWidth, map.clientHeight);
  const p = onMap(e);
  return { at: { x: (p.x - ox) / k, y: (p.y - oy) / k }, k };
};
const inWorld = (p: Pt) => p.x >= 0 && p.y >= 0 && p.x <= WORLD.w && p.y <= WORLD.h;
const reading = () => !!showing && 'i' in showing;
const choosing = () => !state.trip && !showing && !resultsOpen && !pencilOn;
function hit(e: MouseEvent): { place?: PlaceId; mark?: number; at?: Pt } {
  const { at, k } = point(e), near = (p: Pt, r: number) => Math.hypot(p.x - at.x, p.y - at.y) < Math.max(r, 12 / k);
  if (reading()) return {};
  const mark = state.marks.findIndex((m) => near(m, 14));
  if (mark >= 0) return { mark };
  const place = found(state).find((id) => near(PLACES[id], PLACES[id].r + 4));
  if (place) return { place };
  if (Math.hypot(HOME.x - at.x, HOME.y - at.y) < HOME.r) return {}; // home is land, not somewhere to sail
  return !state.trip && inWorld(at) ? { at } : {};
}
function handleAt(e: MouseEvent) {
  if (!target || !choosing()) return undefined;
  const { at, k } = point(e);
  return handles(state, plan(state, target, bends), bends).find((h) => Math.hypot(h.at.x - at.x, h.at.y - at.y) < Math.max(14, 13 / k));
}
function aim(at: Pt) {
  const id = sightAt(at);
  target = id ? { x: PLACES[id].x, y: PLACES[id].y } : { x: Math.round(at.x), y: Math.round(at.y) };
  bends = [];
  showing = null;
  render();
}
function click(e: PointerEvent) {
  if (resultsOpen) return;
  if (revealStart && Date.now() - revealStart < REVEAL_MS) { revealStart = 1; return; }
  if (pencilOn) {
    const { at, k } = point(e), i = pencilAt(state, at, Math.max(10, 10 / k));
    if (i >= 0) set(rub(state, i)); else if (inWorld(at)) writing = at;
    render();
    return;
  }
  const h = hit(e);
  if (h.mark !== undefined) { showing = { mark: h.mark }; render(); }
  else if (h.place) {
    showing = { id: h.place };
    set(note(state, { k: 'reread', t: Date.now(), id: h.place }));
    render();
  } else if (h.at) aim(h.at);
  else set(note(state, { k: 'nothing', t: Date.now() }));
}
let down: { x: number; y: number; moved: boolean; handle?: { i: number; isNew: boolean; from: Pt } } | null = null;
map.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  down = { ...onMap(e), moved: false, handle: handleAt(e) };
  try { map.setPointerCapture(e.pointerId); } catch { /* no such pointer: dragging still works inside the map */ }
});
map.addEventListener('pointermove', (e) => {
  if (!down) {
    const h = pencilOn ? { at: true } : hit(e);
    map.style.cursor = handleAt(e) ? 'grab' : 'place' in h || 'mark' in h ? 'pointer' : 'at' in h ? 'crosshair' : 'default';
    return;
  }
  const start = !down.moved;
  const here = onMap(e);
  if (start && Math.hypot(here.x - down.x, here.y - down.y) < 6) return;
  down.moved = true;
  const { at } = point(e), p = { x: Math.max(0, Math.min(WORLD.w, at.x)), y: Math.max(0, Math.min(WORLD.h, at.y)) };
  if (down.handle && target) {
    if (start && down.handle.isNew) bends = [...bends.slice(0, down.handle.i), down.handle.from, ...bends.slice(down.handle.i)];
    bends = bendTo(state, target, bends, down.handle.i, p);
    map.style.cursor = 'grabbing';
  } else if (pencilOn) {
    if (!stroke) { const { k, ox, oy } = fit(map.clientWidth, map.clientHeight); stroke = [{ x: (down.x - ox) / k, y: (down.y - oy) / k }]; writing = null; }
    const last = stroke[stroke.length - 1];
    if (stroke.length < 150 && Math.hypot(p.x - last.x, p.y - last.y) > 6) stroke.push({ x: Math.round(p.x), y: Math.round(p.y) });
  }
});
map.addEventListener('pointerup', (e) => {
  const d = down; down = null;
  if (!d) return;
  if (stroke) { if (stroke.length > 1) set(scribble(state, { pts: stroke, text: '' })); stroke = null; render(); }
  else if (d.handle && !d.moved && !d.handle.isNew) { bends = bends.filter((_, i) => i !== d.handle!.i); render(); }
  else if (d.handle && d.moved) render();
  else if (!d.moved) click(e);
});
map.addEventListener('pointercancel', () => { down = stroke = null; });
// The map also works from the keyboard: arrow keys move the mark.
map.addEventListener('keydown', (e) => {
  const step = ({ ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] } as Record<string, number[]>)[e.key];
  if (!step || !choosing()) return;
  e.preventDefault();
  const from = target ?? DOCK;
  bends = [];
  target = { x: Math.max(0, Math.min(WORLD.w, from.x + step[0])), y: Math.max(0, Math.min(WORLD.h, from.y + step[1])) };
  render();
});

// ---- drawing loop: gentle when nothing happens, and stopped by the browser when hidden ----
let loop = 0, phase = '';
function run() {
  const me = ++loop, w = win(), g = map.getContext('2d')!;
  let last = 0;
  const still = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = (ts: number) => {
    if (me !== loop) return;
    w.requestAnimationFrame(frame);
    const now = Date.now();
    const p = revealStart ? Math.min(1, (now - revealStart) / REVEAL_MS) : 1;
    const busy = p < 1 || !!down || (state.trip && !state.trip.long);
    if (ts - last < (busy ? 15 : 80)) return;
    last = ts;
    const ph = `${!!state.trip}${isBack(state, now)}${!!state.trip && now > state.trip.promised}`;
    if (ph !== phase) { phase = ph; if (!showing && !resultsOpen && !pencilOn) render(); }
    const dpr = w.devicePixelRatio || 1, cw = map.clientWidth, ch = map.clientHeight;
    if (map.width !== Math.round(cw * dpr) || map.height !== Math.round(ch * dpr)) { map.width = Math.round(cw * dpr); map.height = Math.round(ch * dpr); }
    const i = showing && 'i' in showing ? showing.i : -1;
    draw(g, cw, ch, dpr, state, {
      now, still, target: choosing() ? target : null, bends, range: choosing(), stroke,
      reveal: i >= 0 ? { i, p: still ? 1 : p, moved: sawMove(state, i) } : null,
    });
  };
  w.requestAnimationFrame(frame);
}
render();
run();
