import type { GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import landTopo from 'world-atlas/land-50m.json';
import { SCENARIOS } from './data/scenarios.ts';
import {
  type DetectionLog,
  detectionLog,
  type FirstDetection,
  firstFromLog,
  frameAt,
  headingAt,
  phaseAt,
  vehiclePosition,
} from './sim/engine.ts';
import { type InterceptPlan, withResponses } from './sim/intercept.ts';
import type { Scenario } from './sim/model.ts';
import { allPassesOver, type Pass } from './sim/passes.ts';
import { drawScene, type Trail } from './view/draw.ts';
import { clock, trackRows, utc } from './view/summary.ts';
import { projectionFor, type Viewport, zoomAt } from './view/viewport.ts';

/**
 * The page shell: holds the one piece of changing state (time, choices, view) and redraws from it.
 * Everything it draws is worked out fresh from that state by the pure modules.
 */

const topo = landTopo as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topo, topo.objects.land) as GeoPermissibleObjects;

const ALTITUDES = [
  { label: '30 m', altM: 30 },
  { label: '300 m', altM: 300 },
  { label: '3 km', altM: 3000 },
  { label: '10 km', altM: 10000 },
] as const;
const SPEEDS = [1, 10, 30, 60] as const;

type State = {
  readonly scenarioIndex: number;
  readonly t: number;
  readonly playing: boolean;
  readonly speed: number;
  readonly coverageAltM: number;
  readonly disabled: ReadonlySet<string>;
  readonly view: Viewport;
  readonly selected: string | null;
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('map');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

/** ?scenario=02&t=600&alt=30 opens a scenario, paused at a moment, at a coverage height, for sharing a view. */
const params = new URLSearchParams(window.location.search);
const linked = SCENARIOS.findIndex((x) => x.id === params.get('scenario'));
const linkedT = Number(params.get('t') ?? 0);
const linkedAlt = ALTITUDES.find((a) => String(a.altM) === params.get('alt'))?.altM;

let state: State = {
  scenarioIndex: Math.max(0, linked),
  t: Number.isFinite(linkedT) ? Math.max(0, linkedT) : 0,
  // A shared moment opens paused on that moment.
  playing: !params.has('t'),
  speed: 30,
  coverageAltM: linkedAlt ?? 10000,
  disabled: new Set(),
  view: { width: 800, height: 600, zoom: 1, panX: 0, panY: 0 },
  selected: null,
};

const base = (): Scenario => SCENARIOS[state.scenarioIndex] as Scenario;

/** The scenario with switched-off sensors removed; recomputed only when the choice changes. */
let active: {
  readonly key: string;
  readonly scenario: Scenario;
  readonly log: DetectionLog;
  readonly passes: readonly Pass[];
  readonly plans: readonly InterceptPlan[];
  readonly first: ReadonlyMap<string, FirstDetection | null>;
} | null = null;
const activeScenario = () => {
  const key = `${state.scenarioIndex}|${[...state.disabled].sort().join(',')}`;
  if (active?.key !== key) {
    const s = base();
    const { scenario, plans } = withResponses({
      ...s,
      sensors: s.sensors.filter((x) => !state.disabled.has(x.id)),
    });
    const log = detectionLog(scenario);
    const o = scenario.objective;
    const passes = o ? allPassesOver(scenario, [o.lon, o.lat]) : [];
    active = { key, scenario, log, passes, plans, first: firstFromLog(log) };
  }
  return active;
};

const set = (patch: Partial<State>): void => {
  state = { ...state, ...patch };
};

// Controls

const segmented = <T>(
  host: HTMLElement,
  items: readonly { readonly label: string; readonly value: T }[],
  current: () => T,
  pick: (v: T) => void,
): (() => void) => {
  const buttons = items.map((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.label;
    b.addEventListener('click', () => pick(item.value));
    host.append(b);
    return { b, value: item.value };
  });
  return () => {
    for (const { b, value } of buttons) b.setAttribute('aria-pressed', String(value === current()));
  };
};

const refreshAltitudes = segmented(
  $('altitudes'),
  ALTITUDES.map((a) => ({ label: a.label, value: a.altM })),
  () => state.coverageAltM,
  (altM) => set({ coverageAltM: altM }),
);
const refreshSpeeds = segmented(
  $('speeds'),
  SPEEDS.map((s) => ({ label: `${s}×`, value: s })),
  () => state.speed,
  (speed) => set({ speed }),
);

const scenarioSelect = $<HTMLSelectElement>('scenario');
SCENARIOS.forEach((s, i) => {
  const o = document.createElement('option');
  o.value = String(i);
  o.textContent = `${s.id} · ${s.title}`;
  scenarioSelect.append(o);
});
scenarioSelect.addEventListener('change', () => {
  set({
    scenarioIndex: Number(scenarioSelect.value),
    t: 0,
    disabled: new Set(),
    selected: null,
    playing: true,
  });
  loadScenario();
});

const sensorList = $<HTMLUListElement>('sensors');
const loadScenario = (): void => {
  const s = base();
  $('step').textContent = s.id;
  $('title').textContent = s.title.toUpperCase();
  $('brief').textContent = s.brief;
  const scrub = $<HTMLInputElement>('scrub');
  scrub.max = String(s.durationS);
  sensorList.replaceChildren(
    ...s.sensors.map((sensor) => {
      const li = document.createElement('li');
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !state.disabled.has(sensor.id);
      box.addEventListener('change', () => {
        const next = new Set(state.disabled);
        if (box.checked) next.delete(sensor.id);
        else next.add(sensor.id);
        set({ disabled: next });
      });
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = ` ${sensor.kind.replace('-', ' ')}`;
      label.append(box, ` ${sensor.name}`, kind);
      li.append(label);
      return li;
    }),
  );
};

$('play').addEventListener('click', () => set({ playing: !state.playing }));
$<HTMLInputElement>('scrub').addEventListener('input', (e) => {
  set({ t: Number((e.target as HTMLInputElement).value), playing: false });
});

// Map interaction: wheel to zoom, drag to pan.

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    set({ view: zoomAt(state.view, e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top) });
  },
  { passive: false },
);
let drag: { readonly x: number; readonly y: number; readonly panX: number; readonly panY: number } | null =
  null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, panX: state.view.panX, panY: state.view.panY };
});
canvas.addEventListener('pointermove', (e) => {
  if (drag)
    set({
      view: { ...state.view, panX: drag.panX + e.clientX - drag.x, panY: drag.panY + e.clientY - drag.y },
    });
});
canvas.addEventListener('pointerup', () => {
  drag = null;
});

// Drawing

/** Matches the canvas's pixels to its size on screen. Only when it changed: resizing wipes the canvas. */
const resize = (): void => {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(r.width * dpr);
  const h = Math.round(r.height * dpr);
  if (canvas.width === w && canvas.height === h && state.view.width === r.width) return;
  canvas.width = w;
  canvas.height = h;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  set({ view: { ...state.view, width: r.width, height: r.height } });
  draw(performance.now());
};
new ResizeObserver(resize).observe(canvas);

const TRAIL_STEPS = 24;

const trailsFor = (scenario: Scenario, t: number): ReadonlyMap<string, Trail> => {
  const epochMs = Date.parse(scenario.epoch);
  return new Map(
    scenario.vehicles.map((v) => {
      // Satellites move 7 km a second, so their trail is a slice of ground track; others, five minutes.
      const span = v.kind === 'satellite' ? 600 : 300;
      const trail = Array.from({ length: TRAIL_STEPS + 1 }, (_, i) =>
        vehiclePosition(v, t - span + (span * i) / TRAIL_STEPS, epochMs),
      ).filter((p) => p !== null);
      return [v.id, trail];
    }),
  );
};

/** Imaging satellites' ground tracks, ten minutes either side of now, for drawing their swaths. */
const swathsFor = (scenario: Scenario, t: number): ReadonlyMap<string, Trail> => {
  const epochMs = Date.parse(scenario.epoch);
  return new Map(
    scenario.vehicles
      .filter((v) => v.swathKm !== undefined)
      .map((v) => [
        v.id,
        Array.from({ length: 61 }, (_, i) => vehiclePosition(v, t - 600 + i * 20, epochMs)).filter(
          (p) => p !== null,
        ),
      ]),
  );
};

const trackList = $<HTMLUListElement>('tracks');
let lastPanel = '';
const renderPanel = (
  scenario: Scenario,
  frame: ReturnType<typeof frameAt>,
  first: ReadonlyMap<string, FirstDetection | null>,
  passes: readonly Pass[],
  plans: readonly InterceptPlan[],
): void => {
  const rows = trackRows(scenario, frame, first, passes, plans);
  const key = JSON.stringify([rows, state.selected]);
  if (key === lastPanel) return;
  lastPanel = key;
  trackList.replaceChildren(
    ...rows.map((r) => {
      const li = document.createElement('li');
      li.className = r.affiliation;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'track';
      button.setAttribute('aria-pressed', String(state.selected === r.id));
      const line = (cls: string, text: string): HTMLElement => {
        const d = document.createElement('span');
        d.className = cls;
        d.textContent = text;
        return d;
      };
      const head = document.createElement('span');
      head.className = 'head';
      head.append(line('callsign', r.callsign), line('meta', `${r.kind} · ${r.altitude}`));
      button.append(
        head,
        r.seenBy.length > 0
          ? line('seen', `Seen by ${r.seenBy.join(', ')}`)
          : line('unseen', 'Not seen by any sensor now'),
        line('first', r.firstSeen),
      );
      if (r.warning) button.append(line('warning', r.warning));
      button.addEventListener('click', () => set({ selected: state.selected === r.id ? null : r.id }));
      li.append(button);
      return li;
    }),
  );
};

/** Draws the current state. Called every frame, and straight after a resize. */
const draw = (now: number): void => {
  const { scenario, first, log, passes, plans } = activeScenario();
  try {
    const epochMs = Date.parse(scenario.epoch);
    const frame = frameAt(scenario, state.t);
    drawScene(ctx, {
      width: state.view.width,
      height: state.view.height,
      projection: projectionFor(state.view, scenario.bounds),
      land,
      scenario,
      frame,
      trails: trailsFor(scenario, state.t),
      swaths: swathsFor(scenario, state.t),
      passes,
      plans,
      headings: new Map(scenario.vehicles.map((v) => [v.id, headingAt(v, state.t, epochMs)])),
      firstSeen: first,
      detections: log,
      phases: new Map(
        scenario.vehicles.flatMap((v) => {
          const ph = phaseAt(v, state.t);
          return ph ? [[v.id, ph] as const] : [];
        }),
      ),
      coverageAltM: state.coverageAltM,
      sweep: (now / 20) % 360,
      selected: state.selected,
    });
    renderPanel(scenario, frame, first, passes, plans);
    $('error').hidden = true;
  } catch (err) {
    // Show the failure rather than a silently empty map.
    $('error').hidden = false;
    $('error').textContent = `Drawing failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  $<HTMLInputElement>('scrub').value = String(Math.round(state.t));
  $('clock').textContent = `${clock(state.t)} · ${utc(scenario.epoch, state.t)}`;
  $('play').textContent = state.playing ? 'Pause' : 'Play';
  refreshAltitudes();
  refreshSpeeds();
};

let last = performance.now();
const tick = (now: number): void => {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  const { scenario } = activeScenario();
  if (state.playing) {
    const t = state.t + dt * state.speed;
    set(t >= scenario.durationS ? { t: scenario.durationS, playing: false } : { t });
  }
  draw(now);
  requestAnimationFrame(tick);
};

scenarioSelect.value = String(state.scenarioIndex);
loadScenario();
resize();
requestAnimationFrame(tick);
