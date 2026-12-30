import type { GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import landTopo from 'world-atlas/land-50m.json';
import {
  buildScenario,
  CUSTOM_ID,
  type CustomScenario,
  type CustomTrack,
  decodeCustom,
  encodeCustom,
} from './data/custom.ts';
import { decodeLayers, hiddenIds, LAYERS, type Layer } from './data/europe.ts';
import {
  decodePlaced,
  encodePlaced,
  MAX_PLACED,
  PLACED_TYPES,
  type PlacedSensor,
  type PlacedType,
  placedSensors,
  scenarioWith,
} from './data/placed.ts';
import { SCENARIOS } from './data/scenarios.ts';
import {
  type DetectionLog,
  detectionLog,
  type FirstDetection,
  firstFromLog,
  firstHeard,
  frameAt,
  headingAt,
  phaseAt,
  vehiclePosition,
} from './sim/engine.ts';
import { type AlertPlan, type InterceptPlan, withDelay, withResponses } from './sim/intercept.ts';
import type { Scenario } from './sim/model.ts';
import { allPassesOver, type Pass } from './sim/passes.ts';
import { type CoveredTarget, parseSample, type TrafficSample, targetsAt, withCover } from './sim/traffic.ts';
import { buildLinks } from './view/build-info.ts';
import { drawScene, type Trail } from './view/draw.ts';
import { togglePlay } from './view/playback.ts';
import { clock, seenText, trackRows, utc } from './view/summary.ts';
import { coverText, type Mark, markNear, marksOnScreen, markText } from './view/traffic.ts';
import { projectionFor, resetView, type Viewport, zoomAt } from './view/viewport.ts';
import { addPoint, mountWriter } from './writer.ts';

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
const SPEEDS = [1, 10, 30, 60, 300] as const;

/** How much longer the fighters take to get airborne, for the what-if switches. */
const DELAYS = [
  { label: 'As written', value: 0 },
  { label: '+10 min', value: 600 },
  { label: '+30 min', value: 1800 },
] as const;

type State = {
  readonly scenarioIndex: number;
  readonly t: number;
  readonly playing: boolean;
  readonly speed: number;
  readonly coverageAltM: number;
  readonly disabled: ReadonlySet<string>;
  /** Layers switched off: radar, ADS-B receivers, AIS stations. Kept across scenarios. */
  readonly hidden: ReadonlySet<Layer>;
  /** Sensors you have placed, and the type you are about to place (null when not placing). */
  readonly placed: readonly PlacedSensor[];
  readonly placing: PlacedType | null;
  readonly delayS: number;
  /** The scenario you are writing, and the track being drawn on the map (null when not drawing). */
  readonly custom: CustomScenario;
  readonly draft: CustomTrack | null;
  readonly view: Viewport;
  readonly selected: string | null;
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('map');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

/**
 * ?scenario=02&t=600&alt=30&add=h:1.50,60.30 opens a scenario, paused at a moment, at a coverage
 * height, with your own sensors placed, for sharing a view.
 */
const params = new URLSearchParams(window.location.search);
/** Your scenario sits after the built-in ones. */
const CUSTOM_INDEX = SCENARIOS.length;
const linkedCustom = decodeCustom(params.get('s'));
const linked =
  params.get('scenario') === CUSTOM_ID || (linkedCustom && !params.has('scenario'))
    ? CUSTOM_INDEX
    : SCENARIOS.findIndex((x) => x.id === params.get('scenario'));
const linkedT = Number(params.get('t') ?? 0);
const linkedAlt = ALTITUDES.find((a) => String(a.altM) === params.get('alt'))?.altM;

let state: State = {
  scenarioIndex: Math.max(0, linked),
  t: Number.isFinite(linkedT) ? Math.max(0, linkedT) : 0,
  // A shared moment opens paused on that moment.
  playing: !params.has('t'),
  speed: 30,
  coverageAltM: linkedAlt ?? SCENARIOS[linked]?.coverageAltM ?? 10000,
  disabled: new Set(),
  hidden: decodeLayers(params.get('hide')),
  placed: decodePlaced(params.get('add')),
  delayS: DELAYS.find((d) => String(d.value / 60) === params.get('delay'))?.value ?? 0,
  placing: null,
  custom: linkedCustom ?? { title: '', brief: '', tracks: [] },
  draft: null,
  view: { width: 800, height: 600, zoom: 1, panX: 0, panY: 0 },
  selected: null,
};

const base = (): Scenario =>
  state.scenarioIndex === CUSTOM_INDEX
    ? buildScenario(state.custom)
    : (SCENARIOS[state.scenarioIndex] as Scenario);

/** The scenario with switched-off sensors removed; recomputed only when the choice changes. */
let active: {
  readonly key: string;
  readonly scenario: Scenario;
  readonly log: DetectionLog;
  readonly passes: readonly Pass[];
  readonly plans: readonly InterceptPlan[];
  readonly alerts: readonly AlertPlan[];
  readonly first: ReadonlyMap<string, FirstDetection | null>;
  readonly heard: ReadonlyMap<string, number>;
} | null = null;
const activeScenario = () => {
  const key = `${state.delayS}|${state.scenarioIndex}|${[...state.disabled].sort().join(',')}|${[...state.hidden].sort().join(',')}|${encodePlaced(state.placed)}|${state.scenarioIndex === CUSTOM_INDEX ? encodeCustom(state.custom) : ''}`;
  if (active?.key !== key) {
    const s = base();
    const off = new Set([...state.disabled, ...hiddenIds(s.sensors, state.hidden)]);
    const { scenario, plans, alerts } = withResponses(
      withDelay(scenarioWith(s, state.placed, off), state.delayS),
    );
    const log = detectionLog(scenario);
    const o = scenario.objective;
    const passes = o ? allPassesOver(scenario, [o.lon, o.lat]) : [];
    active = {
      key,
      scenario,
      log,
      passes,
      plans,
      alerts,
      first: firstFromLog(log),
      heard: firstHeard(scenario, log),
    };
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
  (altM) => {
    set({ coverageAltM: altM });
    syncAddress();
  },
);
const refreshSpeeds = segmented(
  $('speeds'),
  SPEEDS.map((s) => ({ label: `${s}×`, value: s })),
  () => state.speed,
  (speed) => set({ speed }),
);

const refreshDelays = segmented(
  $('delays'),
  DELAYS,
  () => state.delayS,
  (delayS) => {
    set({ delayS });
    syncAddress();
  },
);

/** The what-if switches, for scenarios with an alert chain. Sensor ones share the list's switches. */
const renderWhatIf = (): void => {
  const s = base();
  $('whatif').hidden = !s.alert;
  const airborne = s.sensors.filter((x) => x.mount.type === 'vehicle').map((x) => x.id);
  const key = s.sensors.find((x) => x.id === s.keyRadar);
  const choices = [
    ...(airborne.length > 0 ? [{ label: 'No airborne radar', ids: airborne }] : []),
    ...(key ? [{ label: `Lose ${key.name}`, ids: [key.id] }] : []),
  ];
  $('losses').replaceChildren(
    ...choices.map(({ label, ids }) => {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = ids.every((id) => state.disabled.has(id));
      box.addEventListener('change', () => {
        const next = new Set(state.disabled);
        for (const id of ids) {
          if (box.checked) next.add(id);
          else next.delete(id);
        }
        set({ disabled: next });
        loadScenario();
      });
      row.append(box, ` ${label}`);
      return row;
    }),
  );
};

const scenarioSelect = $<HTMLSelectElement>('scenario');
SCENARIOS.forEach((s, i) => {
  const o = document.createElement('option');
  o.value = String(i);
  o.textContent = `${s.id} · ${s.title}`;
  scenarioSelect.append(o);
});
const customOption = document.createElement('option');
customOption.value = String(CUSTOM_INDEX);
scenarioSelect.append(customOption);
const refreshCustomOption = (): void => {
  customOption.textContent = `Yours · ${state.custom.title.trim() || 'Your scenario'}`;
};
refreshCustomOption();
/** Takes up what a scenario opens with, and puts back what the one before had changed. */
const applyOpening = (before: Scenario, next: Scenario): void => {
  const altM = next.coverageAltM ?? (before.coverageAltM === undefined ? undefined : 10_000);
  if (altM !== undefined) set({ coverageAltM: altM });
  if (next.traffic) void setTraffic(true);
  else if (before.traffic) void setTraffic(false);
};

scenarioSelect.addEventListener('change', () => {
  const before = base();
  set({
    scenarioIndex: Number(scenarioSelect.value),
    t: 0,
    disabled: new Set(),
    delayS: 0,
    selected: null,
    playing: true,
    view: resetView(state.view),
  });
  applyOpening(before, base());
  syncAddress();
  loadScenario();
});

/** Your sensors: the type buttons, the hint and the list, with a remove button each. */
const placeTypes = $<HTMLDivElement>('place-types');
const placedList = $<HTMLUListElement>('placed');
const renderPlacing = (): void => {
  placeTypes.replaceChildren(
    ...(Object.keys(PLACED_TYPES) as PlacedType[]).map((type) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = PLACED_TYPES[type].label;
      b.setAttribute('aria-pressed', String(state.placing === type));
      b.disabled = state.placed.length >= MAX_PLACED;
      b.addEventListener('click', () => {
        set({ placing: state.placing === type ? null : type });
        renderPlacing();
      });
      return b;
    }),
  );
  $('place-hint').textContent =
    state.placed.length >= MAX_PLACED
      ? `At most ${MAX_PLACED}. Remove one to place another.`
      : state.placing
        ? 'Click the map to place it. Esc to stop.'
        : 'Pick a type, then click the map to place it.';
  canvas.classList.toggle('placing', state.placing !== null || state.draft !== null);
  const sensors = placedSensors(state.placed);
  placedList.replaceChildren(
    ...state.placed.map((p, i) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `${sensors[i]?.name ?? ''} · ${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${sensors[i]?.name ?? 'sensor'}`);
      remove.addEventListener('click', () => setPlaced(state.placed.filter((_, j) => j !== i)));
      li.append(name, remove);
      return li;
    }),
  );
};

/** Changes your sensors, and keeps the address in step so the view can be shared. */
const setPlaced = (placed: readonly PlacedSensor[]): void => {
  // Placed sensors are numbered by position, so forget which of them were switched off.
  const disabled = new Set([...state.disabled].filter((id) => !id.startsWith('yours-')));
  set({ placed, placing: placed.length >= MAX_PLACED ? null : state.placing, disabled });
  syncAddress();
  renderPlacing();
  loadScenario();
};

/** Keeps the address in step with the scenario and your changes to it, so the view can be shared as it is. */
const syncAddress = (): void => {
  const url = new URL(window.location.href);
  const keep = (key: string, value: string | null): void => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  };
  keep('add', state.placed.length > 0 ? encodePlaced(state.placed) : null);
  keep('delay', state.delayS > 0 ? String(state.delayS / 60) : null);
  keep('hide', state.hidden.size > 0 ? [...state.hidden].join(',') : null);
  const c = state.custom;
  const written = c.tracks.length > 0 || c.title !== '' || c.brief !== '';
  keep('s', written ? encodeCustom(c) : null);
  const opening = base();
  keep('traffic', trafficOn === Boolean(opening.traffic) ? null : trafficOn ? 'on' : 'off');
  keep('alt', state.coverageAltM === (opening.coverageAltM ?? 10_000) ? null : String(state.coverageAltM));
  const id = state.scenarioIndex === CUSTOM_INDEX ? CUSTOM_ID : opening.id;
  // A linked moment belongs to the scenario it was linked with.
  if (url.searchParams.has('scenario') && url.searchParams.get('scenario') !== id) keep('t', null);
  keep('scenario', id);
  window.history.replaceState(null, '', url);
};

/** Changes your scenario and switches to it, from the start. */
const setCustom = (custom: CustomScenario): void => {
  const switching = state.scenarioIndex !== CUSTOM_INDEX;
  const before = base();
  set({
    custom,
    scenarioIndex: CUSTOM_INDEX,
    t: 0,
    playing: true,
    selected: null,
    ...(switching ? { disabled: new Set<string>(), view: resetView(state.view) } : {}),
  });
  scenarioSelect.value = String(CUSTOM_INDEX);
  if (switching) applyOpening(before, base());
  refreshCustomOption();
  syncAddress();
  loadScenario();
  writer.render();
};

/** Starts, extends or stops the track being drawn. Drawing pauses time so the map holds still. */
const setDraft = (draft: CustomTrack | null): void => {
  set(draft ? { draft, placing: null, playing: false } : { draft: null });
  canvas.classList.toggle('placing', draft !== null || state.placing !== null);
  renderPlacing();
  writer.render();
};

const writer = mountWriter({
  custom: () => state.custom,
  draft: () => state.draft,
  setCustom,
  setDraft,
});

/** The layer switches, each with its colour on the map. */
const LAYER_COLOURS: Readonly<Record<Layer, string>> = {
  radar: '#e0524c',
  'ads-b': '#8bc77a',
  ais: '#6fc7c0',
};
$('layers').replaceChildren(
  ...LAYERS.map((layer) => {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !state.hidden.has(layer.id);
    box.addEventListener('change', () => {
      const next = new Set(state.hidden);
      if (box.checked) next.delete(layer.id);
      else next.add(layer.id);
      set({ hidden: next });
      syncAddress();
    });
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.color = LAYER_COLOURS[layer.id];
    label.append(box, swatch, layer.label);
    return label;
  }),
);

const SENSOR_KIND_LABELS: Readonly<Record<string, string>> = {
  'early-warning': 'early warning',
  'air-surveillance': 'air surveillance',
  'ads-b': 'ADS-B receiver',
  ais: 'AIS station',
};

const sensorList = $<HTMLUListElement>('sensors');
const loadScenario = (): void => {
  const s = base();
  $('step').textContent = s.id;
  $('title').textContent = s.title.toUpperCase();
  $('brief').textContent = s.brief;
  const scrub = $<HTMLInputElement>('scrub');
  scrub.max = String(s.durationS);
  renderWhatIf();
  sensorList.replaceChildren(
    ...[...s.sensors, ...placedSensors(state.placed)].map((sensor) => {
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
        renderWhatIf();
      });
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = ` ${SENSOR_KIND_LABELS[sensor.kind] ?? sensor.kind}`;
      label.append(box, ` ${sensor.name}`, kind);
      li.append(label);
      return li;
    }),
  );
};

$('play').addEventListener('click', () => set(togglePlay(state, activeScenario().scenario.durationS)));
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
// A click that does not move places a sensor, when one is chosen; a drag still pans.
canvas.addEventListener('pointerup', (e) => {
  const moved = drag ? Math.hypot(e.clientX - drag.x, e.clientY - drag.y) : Infinity;
  if (moved > 4) return;
  const r = canvas.getBoundingClientRect();
  const at = projectionFor(state.view, base().bounds).invert?.([e.clientX - r.left, e.clientY - r.top]);
  if (!at) return;
  // Drawing a track takes the click first; otherwise it places a sensor, if one is chosen.
  if (state.draft) {
    const { draft, finished } = addPoint(state.draft, [at[0], at[1]]);
    if (finished) {
      set({ draft: null });
      setCustom({ ...state.custom, tracks: [...state.custom.tracks, draft] });
    } else setDraft(draft);
    return;
  }
  if (state.placing === null || state.placed.length >= MAX_PLACED) return;
  setPlaced([...state.placed, { type: state.placing, lon: at[0], lat: at[1] }]);
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (state.draft) setDraft(null);
  else if (state.placing !== null) {
    set({ placing: null });
    renderPlacing();
  }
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

// Background traffic: off until asked for, then loaded once.

const SAMPLES = ['samples/ais.json', 'samples/adsb.json'];
let traffic: readonly TrafficSample[] = [];
let trafficOn = false;
let trafficMarks: readonly Mark[] = [];
/** Cover is worked out again only when the moment, height or sensors change. */
let covered: { readonly key: string; readonly targets: readonly CoveredTarget[] } | null = null;

const trafficBox = $<HTMLInputElement>('traffic');
const trafficNote = $('traffic-note');
const trafficCredit = $('traffic-credit');
const trafficTip = $('traffic-tip');

const setTraffic = async (on: boolean): Promise<void> => {
  trafficOn = on;
  trafficBox.checked = on;
  trafficNote.hidden = !on;
  trafficCredit.hidden = !on;
  trafficTip.hidden = true;
  syncAddress();
  if (!on || traffic.length > 0) return;
  trafficNote.textContent = 'Loading traffic...';
  try {
    const loaded = await Promise.all(
      SAMPLES.map(async (path) => {
        const reply = await fetch(path);
        return reply.ok ? parseSample(await reply.json()) : null;
      }),
    );
    traffic = loaded.filter((x) => x !== null);
  } catch {
    traffic = [];
  }
  if (traffic.length < SAMPLES.length) trafficNote.textContent = 'Could not load all the traffic samples.';
};
trafficBox.addEventListener('change', () => void setTraffic(trafficBox.checked));

const trafficFor = (
  frame: ReturnType<typeof frameAt>,
  sensorsKey: string,
  projection: ReturnType<typeof projectionFor>,
): readonly Mark[] => {
  if (!trafficOn || traffic.length === 0) return [];
  const moment = Math.floor(state.t / 5) * 5;
  const key = `${sensorsKey}|${moment}|${state.coverageAltM}`;
  if (covered?.key !== key) {
    covered = {
      key,
      targets: withCover(
        traffic.flatMap((sample) => targetsAt(sample, moment)),
        frame.sensors,
        state.coverageAltM,
      ),
    };
    const altitude = ALTITUDES.find((a) => a.altM === state.coverageAltM)?.label ?? '';
    trafficNote.textContent = coverText(covered.targets, altitude);
    trafficCredit.textContent = `Recorded: ${traffic.map((x) => `${x.title}. ${x.attribution}`).join(' ')}`;
  }
  return marksOnScreen(covered.targets, projection, state.view.width, state.view.height);
};

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  const mark = drag ? null : markNear(trafficMarks, x, y);
  trafficTip.hidden = !mark;
  if (!mark) return;
  trafficTip.textContent = markText(mark);
  trafficTip.style.left = `${x + 12}px`;
  trafficTip.style.top = `${y + 12}px`;
});
canvas.addEventListener('pointerleave', () => {
  trafficTip.hidden = true;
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
  heard: ReadonlyMap<string, number>,
  passes: readonly Pass[],
  plans: readonly InterceptPlan[],
  alerts: readonly AlertPlan[],
): void => {
  const rows = trackRows(scenario, frame, first, heard, passes, plans, alerts);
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
        r.seenBy.length > 0 ? line('seen', seenText(r.seenBy)) : line('unseen', 'Not seen by any sensor now'),
        line('first', r.firstSeen),
      );
      if (r.identity) button.append(line('identity', r.identity));
      if (r.warning) button.append(line('warning', r.warning));
      button.addEventListener('click', () => set({ selected: state.selected === r.id ? null : r.id }));
      li.append(button);
      return li;
    }),
  );
};

/** Draws the current state. Called every frame, and straight after a resize. */
const draw = (now: number): void => {
  const { key, scenario, first, heard, log, passes, plans, alerts } = activeScenario();
  try {
    const epochMs = Date.parse(scenario.epoch);
    const frame = frameAt(scenario, state.t);
    const projection = projectionFor(state.view, scenario.bounds);
    trafficMarks = trafficFor(frame, key, projection);
    drawScene(ctx, {
      width: state.view.width,
      height: state.view.height,
      projection,
      traffic: trafficMarks,
      land,
      scenario,
      frame,
      trails: trailsFor(scenario, state.t),
      swaths: swathsFor(scenario, state.t),
      passes,
      plans,
      alerts,
      draft: state.draft?.points ?? [],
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
    renderPanel(scenario, frame, first, heard, passes, plans, alerts);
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
  refreshDelays();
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

$('build').replaceChildren(
  ...buildLinks(__VERSION__, __BUILD_COMMIT__, __BUILD_DATE__).map(({ text, href, title }) => {
    const a = document.createElement('a');
    a.textContent = text;
    a.href = href;
    a.title = title;
    return a;
  }),
);
scenarioSelect.value = String(state.scenarioIndex);
loadScenario();
renderPlacing();
writer.render();
resize();
if (params.get('traffic') === 'on' || (base().traffic && params.get('traffic') !== 'off'))
  void setTraffic(true);
requestAnimationFrame(tick);
