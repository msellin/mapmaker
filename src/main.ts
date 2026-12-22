import { DOCK, finished, found, isBack, Mode, needsTool, newGame, note, plan, promise, Pt, read, rename, sawMove, send, sights, State, toolsUsed } from './engine';
import { draw, drawPebbles, fit } from './draw';
import { LOG, MOVED_NOTE, PLACES, PlaceId, Tool, TOOLS, WORLD } from './story';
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
    return s?.v === 2 ? s : null;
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
let target: Pt | null = null, tool: Tool | null = null;
// The log on screen: a boat that just came back (i), or a place looked up again (id).
let showing: { i: number } | { id: PlaceId } | null = null;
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
  } else if (showing) {
    const v = 'i' in showing ? state.voyages[showing.i] : null, id = v ? v.find : (showing as { id: PlaceId }).id;
    const log = el('div', { className: 'log', tabIndex: 0 });
    const say = (t: string) => { if (t) log.append(el('p', {}, t)); };
    if (id === 'camp') { const c = el('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Pebbles laid out like your chart'); drawPebbles(c, state); log.append(c); }
    if (v && !id) { say(v.turned ? LOG.turned : LOG.open[state.voyages.length % LOG.open.length]); say(v.clue?.text ?? ''); }
    else if (v?.again) {
      const before = state.voyages.slice(0, state.voyages.indexOf(v)).some((o) => o.find === id && o.tool === v.tool);
      say(LOG.again); say(before || !v.tool ? LOG.same : PLACES[id!][v.tool]);
    } else if (id) {
      if (v?.met) say(LOG.met);
      say(PLACES[id].core);
      for (const k of v ? (v.tool ? [v.tool] : []) : toolsUsed(state, id)) say(PLACES[id][k]);
    }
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
    if (!v && id && PLACES[id].r && !state.trip) out.push(el('div', { className: 'row' }, done, el('button', { onclick: () => { target = { x: PLACES[id].x, y: PLACES[id].y }; close(); } }, 'Sail here again')));
    else out.push(done);
  } else if (state.trip && wasBack) {
    out.push(el('h1', {}, 'The boat is back.'), el('button', { className: 'go', onclick: openLog }, 'Read the log'));
  } else if (state.trip) {
    const t = state.trip, late = now > t.promised;
    out.push(el('h1', {}, late ? 'The boat is late.' : 'The boat is out.'));
    out.push(el('p', { className: 'soft' }, late ? 'It should have been home by now.' : t.long ? `A longer trip. Expected back around ${time(t.promised)}.` : 'A short trip. Back in a moment.'));
    if (t.v.tool) out.push(el('p', { className: 'soft' }, `On board: ${TOOLS[t.v.tool].name.toLowerCase()}.`));
  } else choose(out);
  body.replaceChildren(...out);

  const links: Node[] = [];
  if ('documentPictureInPicture' in window && win() === window) links.push(el('button', { className: 'top', onclick: popOut }, 'Small window on top'));
  links.push(el('button', { onclick: copyResults }, 'Copy results'));
  if (dev) links.push(
    el('button', { onclick: () => { if (state.trip) { set({ ...state, trip: { ...state.trip, promised: Date.now(), end: Date.now() } }); render(); } } }, 'Finish trip'),
    el('button', { onclick: () => { set(fresh()); showing = null; target = tool = null; render(); } }, 'Start over'));
  foot.replaceChildren(...links);
}

const sightAt = (p: Pt) => sights(state).find((id) => Math.hypot(PLACES[id].x - p.x, PLACES[id].y - p.y) < PLACES[id].r + 24);
function choose(out: Node[]) {
  out.push(el('h1', {}, finished(state) ? 'The story stops here, for now. The sea is still yours.' : 'Where should the boat go?'));
  if (!target) {
    out.push(el('p', {}, 'Click anywhere on the map.'));
    if (state.voyages.length) out.push(el('p', { className: 'soft' }, 'Click a place you have found to read its log or give it a name.'));
    return;
  }
  const id = sightAt(target), old = found(state).find((x) => PLACES[x].r && PLACES[x].x === target!.x && PLACES[x].y === target!.y), p = plan(state, target);
  out.push(el('p', {}, id ? PLACES[id].option : old ? `Back to ${state.names[old] ?? PLACES[old].mark}` : 'Into the fog'));
  out.push(el('p', { className: 'soft hint' }, !p.reached
    ? 'Further than the boat can go. It will turn back on the way.'
    : p.currents ? (p.currents === 1 ? 'The warm current will carry the boat past the hot spring.' : 'Both warm currents will carry the boat most of the way.')
    : id ? PLACES[id].hint : old ? 'The other tool may show something new.' : 'Nobody has been there.'));
  const need = needsTool(state);
  if (need) out.push(el('div', { className: 'row' }, ...(Object.keys(TOOLS) as Tool[]).map((k) =>
    press(el('button', { onclick: () => { tool = k; render(); } }, TOOLS[k].name, el('br'), el('span', { className: 'soft' }, TOOLS[k].what)), tool === k))));
  const ready = !need || !!tool, t = promise(state, target);
  const label = !ready ? 'Choose one tool' : t.long ? `Send the boat, about ${Math.round(t.ms / 60_000)} minutes` : 'Send the boat';
  out.push(el('button', { className: 'go', disabled: !ready, onclick: () => {
    set(send(state, target!, tool, Date.now()));
    target = tool = null;
    render();
  } }, label));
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

// ---- clicking the map ----
function hit(e: MouseEvent): { place?: PlaceId; at?: Pt } {
  const { k, ox, oy } = fit(map.clientWidth, map.clientHeight);
  const at = { x: (e.offsetX - ox) / k, y: (e.offsetY - oy) / k };
  const place = found(state).find((id) => Math.hypot(PLACES[id].x - at.x, PLACES[id].y - at.y) < Math.max(PLACES[id].r + 4, 12 / k));
  if (place) return { place };
  const free = !state.trip && !(showing && 'i' in showing) && at.x >= 0 && at.y >= 0 && at.x <= WORLD.w && at.y <= WORLD.h;
  return free ? { at } : {};
}
function aim(at: Pt) {
  const id = sightAt(at);
  target = id ? { x: PLACES[id].x, y: PLACES[id].y } : { x: Math.round(at.x), y: Math.round(at.y) };
  showing = null;
  render();
}
map.addEventListener('click', (e) => {
  if (resultsOpen) return;
  if (revealStart && Date.now() - revealStart < REVEAL_MS) { revealStart = 1; return; }
  const h = hit(e);
  if (h.place && !(showing && 'i' in showing)) {
    showing = { id: h.place };
    set(note(state, { k: 'reread', t: Date.now(), id: h.place }));
    render();
  } else if (h.at) aim(h.at);
});
map.addEventListener('mousemove', (e) => { const h = hit(e); map.style.cursor = h.place ? 'pointer' : h.at ? 'crosshair' : 'default'; });
// The map also works from the keyboard: arrow keys move the mark.
map.addEventListener('keydown', (e) => {
  const step = ({ ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] } as Record<string, number[]>)[e.key];
  if (!step || state.trip || showing || resultsOpen) return;
  e.preventDefault();
  const from = target ?? DOCK;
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
    const busy = p < 1 || (state.trip && !state.trip.long);
    if (ts - last < (busy ? 15 : 80)) return;
    last = ts;
    const ph = `${!!state.trip}${isBack(state, now)}${!!state.trip && now > state.trip.promised}`;
    if (ph !== phase) { phase = ph; if (!showing && !resultsOpen) render(); }
    const dpr = w.devicePixelRatio || 1, cw = map.clientWidth, ch = map.clientHeight;
    if (map.width !== Math.round(cw * dpr) || map.height !== Math.round(ch * dpr)) { map.width = Math.round(cw * dpr); map.height = Math.round(ch * dpr); }
    const i = showing && 'i' in showing ? showing.i : -1;
    draw(g, cw, ch, dpr, state, {
      now, still, target: !state.trip && !showing && !resultsOpen ? target : null,
      reveal: i >= 0 ? { i, p: still ? 1 : p, moved: sawMove(state, i) } : null,
    });
  };
  w.requestAnimationFrame(frame);
}
render();
run();
