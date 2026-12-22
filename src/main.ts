import { finished, isBack, Mode, needsTool, newGame, note, options, read, sawMove, send, State, tripTime } from './engine';
import { draw, drawPebbles, fit } from './draw';
import { MOVED_NOTE, PLACES, PlaceId, Tool, TOOLS } from './story';
import { results } from './results';

const q = new URLSearchParams(location.search);
const mode: Mode = q.get('mode') === 'short' ? 'short' : 'workday';
const dev = q.has('dev');
const KEY = `mapmaker-v1-${mode}`;
const REVEAL_MS = 3600;

const app = document.getElementById('app')!, away = document.getElementById('away')!;
const map = document.getElementById('map') as HTMLCanvasElement;
const body = document.getElementById('body')!, foot = document.getElementById('foot')!;
const win = () => app.ownerDocument.defaultView ?? window;

// ---- saving ----
function load(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s?.v === 1 ? s : null;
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
let selected: PlaceId | null = null, tool: Tool | null = null;
let showing: { i: number; again: boolean } | null = null; // log of visit i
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
    const v = state.visits[showing.i], p = PLACES[v.id];
    const log = el('div', { className: 'log', tabIndex: 0 });
    if (v.id === 'camp') { const c = el('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Pebbles laid out like your chart'); drawPebbles(c, state); log.append(c); }
    log.append(el('p', {}, p.core));
    if (v.tool) log.append(el('p', {}, p[v.tool]));
    if (sawMove(state, showing.i)) log.append(el('p', {}, MOVED_NOTE));
    out.push(log);
    const close = () => { showing = null; revealStart = 0; render(); };
    out.push(el('button', { className: 'go', onclick: close }, showing.again ? 'Back to the chart' : 'Pin it to the chart'));
  } else if (state.trip && wasBack) {
    out.push(el('h1', {}, 'The boat is back.'), el('button', { className: 'go', onclick: openLog }, 'Read the log'));
  } else if (state.trip) {
    const t = state.trip, late = now > t.promised;
    out.push(el('h1', {}, late ? 'The boat is late.' : 'The boat is out.'));
    out.push(el('p', { className: 'soft' }, late ? 'It should have been home by now.' : t.long ? `A longer trip. Expected back around ${time(t.promised)}.` : 'A short trip. Back in a moment.'));
    if (t.tool) out.push(el('p', { className: 'soft' }, `On board: ${TOOLS[t.tool].name.toLowerCase()}.`));
  } else choose(out);
  body.replaceChildren(...out);

  const links: Node[] = [];
  if ('documentPictureInPicture' in window && win() === window) links.push(el('button', { className: 'top', onclick: popOut }, 'Small window on top'));
  links.push(el('button', { onclick: copyResults }, 'Copy results'));
  if (dev) links.push(
    el('button', { onclick: () => { if (state.trip) { set({ ...state, trip: { ...state.trip, promised: Date.now(), end: Date.now() } }); render(); } } }, 'Finish trip'),
    el('button', { onclick: () => { set(fresh()); showing = null; selected = tool = null; render(); } }, 'Start over'));
  foot.replaceChildren(...links);
}

function choose(out: Node[]) {
  const o = options(state);
  if (selected && !o.includes(selected)) selected = null;
  if (o.length === 1) selected = o[0];
  const end = finished(state);
  if (!o.length) { out.push(el('h1', {}, 'The chart ends here, for now.'), el('p', { className: 'soft' }, 'That is everything in this version. Thank you for playing.')); return; }
  out.push(el('h1', {}, end ? 'The story stops here, for now.' : 'Where should the boat go?'));
  out.push(el('div', { className: 'list' }, ...o.map((id, i) =>
    press(el('button', { onclick: () => { selected = id; render(); } }, `${'ABC'[i]}. ${PLACES[id].option}`), selected === id))));
  out.push(el('p', { className: 'soft hint' }, selected ? PLACES[selected].hint : end ? 'A few places are still blank, if you want to see them.' : state.visits.length > 1 ? 'Click a place on the chart to read its log again.' : ''));
  const need = needsTool(state);
  if (need) out.push(el('div', { className: 'row' }, ...(Object.keys(TOOLS) as Tool[]).map((k) =>
    press(el('button', { onclick: () => { tool = k; render(); } }, TOOLS[k].name, el('br'), el('span', { className: 'soft' }, TOOLS[k].what)), tool === k))));
  const ready = !!selected && (!need || !!tool);
  let label = !selected ? 'Choose a place' : need && !tool ? 'Choose one tool' : 'Send the boat';
  if (ready) { const t = tripTime(state, selected!); if (t.long) label += `, about ${Math.round(t.promised / 60_000)} minutes`; }
  out.push(el('button', { className: 'go', disabled: !ready, onclick: () => {
    set(send(state, selected!, tool, Date.now()));
    selected = tool = null;
    render();
  } }, label));
}

function openLog() {
  const next = read(state, Date.now());
  if (next === state) return;
  set(next);
  showing = { i: state.visits.length - 1, again: false };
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
function hit(e: MouseEvent): { pick?: PlaceId; visit?: number } {
  const { k, ox, oy } = fit(map.clientWidth, map.clientHeight);
  const x = (e.offsetX - ox) / k, y = (e.offsetY - oy) / k;
  const near = (id: PlaceId) => Math.hypot(PLACES[id].x - x, PLACES[id].y - y) < Math.max(PLACES[id].r + 10, 24, 18 / k);
  if (!state.trip && !showing) { const pick = options(state).find(near); if (pick) return { pick }; }
  const visit = state.visits.findIndex((v) => near(v.id));
  return visit >= 0 ? { visit } : {};
}
map.addEventListener('click', (e) => {
  if (resultsOpen) return;
  if (revealStart && Date.now() - revealStart < REVEAL_MS) { revealStart = 1; return; }
  const h = hit(e);
  if (h.pick) { selected = h.pick; render(); }
  else if (h.visit !== undefined && !(showing && !showing.again)) {
    showing = { i: h.visit, again: true };
    set(note(state, { k: 'reread', t: Date.now(), id: state.visits[h.visit].id }));
    render();
  }
});
map.addEventListener('mousemove', (e) => { const h = hit(e); map.style.cursor = h.pick || h.visit !== undefined ? 'pointer' : 'default'; });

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
    const current = showing && !showing.again ? state.visits[showing.i].id : null;
    draw(g, cw, ch, dpr, state, {
      now, selected, still, choosing: !state.trip && !showing && !resultsOpen,
      reveal: current ? { id: current, p: still ? 1 : p, moved: sawMove(state, showing!.i) } : null,
    });
  };
  w.requestAnimationFrame(frame);
}
render();
run();
