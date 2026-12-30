import {
  type AisUse,
  type CustomScenario,
  type CustomTrack,
  LIMITS,
  pointsAllowed,
  pointsNeeded,
  TRACK_TYPES,
  type TrackType,
  voyageOf,
} from './data/custom.ts';
import type { Affiliation, ShipClass } from './sim/model.ts';
import { clock, SHIP_CLASS_LABELS } from './view/summary.ts';

/**
 * The "Write a scenario" controls. Holds no state of its own: it reads and changes the page's
 * scenario and the track being drawn through the host, and redraws when asked.
 */

export type WriterHost = {
  readonly custom: () => CustomScenario;
  readonly draft: () => CustomTrack | null;
  readonly setCustom: (c: CustomScenario) => void;
  readonly setDraft: (d: CustomTrack | null) => void;
};

const HEIGHTS = [30, 300, 3000, 10_000, 15_000] as const;
const AFFILIATION_LABELS: Readonly<Record<Affiliation, string>> = {
  unknown: 'Unknown (orange)',
  friendly: 'Friendly (blue)',
  civil: 'Civil (white)',
};
const AIS_LABELS: Readonly<Record<AisUse, string>> = {
  on: 'On',
  dark: 'Off at 2nd point',
  off: 'Off',
};

/** A track in words, for the list. */
export const trackText = (t: CustomTrack): string => {
  if (t.type === 'ballistic') return 'launch to target';
  if (t.type !== 'ship') return `${t.altM.toLocaleString('en-GB')} m · ${t.speedKmh} km/h`;
  const { darkT, isCut } = voyageOf(t);
  const cls = SHIP_CLASS_LABELS[t.ship?.shipClass ?? 'cargo'].toLowerCase();
  const ais = darkT !== null ? `off at ${clock(darkT)}` : t.ship?.ais === 'on' ? 'on' : 'off';
  return `${cls} · ${t.speedKmh} km/h · AIS ${ais}${isCut ? ' · too far to finish in 12 hours' : ''}`;
};

/** What to click next. */
export const drawingHint = (d: CustomTrack): string => {
  const n = d.points.length;
  if (d.type === 'ballistic') return n === 0 ? 'Click the launch point.' : 'Click the target.';
  if (d.ship?.ais === 'dark' && n < 3)
    return [
      'Click where the ship sets off.',
      'Click where its AIS goes off.',
      'Click where it goes next, unannounced.',
    ][n] as string;
  return `Click the map to add points (${n} so far), then Finish track. Esc cancels.`;
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const option = (value: string, text: string): HTMLOptionElement => {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = text;
  return o;
};

export const mountWriter = (host: WriterHost): { readonly render: () => void } => {
  const title = $<HTMLInputElement>('w-title');
  const brief = $<HTMLTextAreaElement>('w-brief');
  const type = $<HTMLSelectElement>('w-type');
  const affiliation = $<HTMLSelectElement>('w-aff');
  const height = $<HTMLSelectElement>('w-alt');
  const speed = $<HTMLInputElement>('w-speed');
  const shipClass = $<HTMLSelectElement>('w-class');
  const ais = $<HTMLSelectElement>('w-ais');
  const shipFields = $('w-ship');
  const heightField = $('w-height');
  const add = $<HTMLButtonElement>('w-add');
  const done = $<HTMLButtonElement>('w-done');
  const cancel = $<HTMLButtonElement>('w-cancel');
  const clear = $<HTMLButtonElement>('w-clear');
  const hint = $('w-hint');
  const list = $<HTMLUListElement>('w-tracks');

  title.maxLength = LIMITS.title;
  brief.maxLength = LIMITS.brief;
  speed.min = String(LIMITS.speedKmh[0]);
  speed.max = String(LIMITS.speedKmh[1]);
  type.append(...(Object.keys(TRACK_TYPES) as TrackType[]).map((t) => option(t, TRACK_TYPES[t].label)));
  affiliation.append(
    ...(Object.keys(AFFILIATION_LABELS) as Affiliation[]).map((a) => option(a, AFFILIATION_LABELS[a])),
  );
  height.append(...HEIGHTS.map((h) => option(String(h), `${h.toLocaleString('en-GB')} m`)));

  shipClass.append(
    ...(Object.keys(SHIP_CLASS_LABELS) as ShipClass[]).map((c) => option(c, SHIP_CLASS_LABELS[c])),
  );
  ais.append(...(Object.keys(AIS_LABELS) as AisUse[]).map((a) => option(a, AIS_LABELS[a])));

  /** Choosing a type fills in its usual height and speed, which can then be changed. */
  const applyDefaults = (): void => {
    const spec = TRACK_TYPES[type.value as TrackType];
    height.value = String(HEIGHTS.find((h) => h >= spec.altM) ?? 30);
    speed.value = String(spec.speedKmh);
    shipFields.hidden = type.value !== 'ship';
    heightField.hidden = type.value === 'ship';
  };
  type.addEventListener('change', applyDefaults);
  applyDefaults();

  const settings = (): Omit<CustomTrack, 'points'> => ({
    type: type.value as TrackType,
    affiliation: affiliation.value as Affiliation,
    altM: Number(height.value),
    speedKmh: Math.min(LIMITS.speedKmh[1], Math.max(LIMITS.speedKmh[0], Number(speed.value) || 0)),
    ...(type.value === 'ship'
      ? { ship: { shipClass: shipClass.value as ShipClass, ais: ais.value as AisUse } }
      : {}),
  });

  title.addEventListener('change', () => host.setCustom({ ...host.custom(), title: title.value }));
  brief.addEventListener('change', () => host.setCustom({ ...host.custom(), brief: brief.value }));
  add.addEventListener('click', () => host.setDraft({ ...settings(), points: [] }));
  cancel.addEventListener('click', () => host.setDraft(null));
  done.addEventListener('click', () => {
    const d = host.draft();
    if (!d || d.points.length < pointsNeeded(d)) return;
    host.setDraft(null);
    host.setCustom({ ...host.custom(), tracks: [...host.custom().tracks, d] });
  });
  clear.addEventListener('click', () => {
    host.setDraft(null);
    host.setCustom({ title: '', brief: '', tracks: [] });
  });

  const render = (): void => {
    const c = host.custom();
    const d = host.draft();
    if (document.activeElement !== title) title.value = c.title;
    if (document.activeElement !== brief) brief.value = c.brief;
    const full = c.tracks.length >= LIMITS.tracks;
    add.disabled = d !== null || full;
    done.disabled = !d || d.points.length < pointsNeeded(d);
    cancel.disabled = !d;
    clear.disabled = c.tracks.length === 0 && !c.title && !c.brief;
    hint.textContent = full
      ? `At most ${LIMITS.tracks} tracks. Remove one to add another.`
      : !d
        ? 'Choose a type, then Add track and click the map. Your scenario runs against the built-in radars and any you placed.'
        : drawingHint(d);
    list.replaceChildren(
      ...c.tracks.map((t, i) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = `TRK ${1001 + i} · ${TRACK_TYPES[t.type].label.split(' (')[0]} · ${t.affiliation} · ${trackText(t)}`;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', `Remove TRK ${1001 + i}`);
        remove.addEventListener('click', () =>
          host.setCustom({ ...host.custom(), tracks: host.custom().tracks.filter((_, j) => j !== i) }),
        );
        li.append(name, remove);
        return li;
      }),
    );
  };
  return { render };
};

/** Adds a clicked point to the track being drawn; a ballistic track is finished by its second. */
export const addPoint = (
  d: CustomTrack,
  point: readonly [number, number],
): { readonly draft: CustomTrack; readonly finished: boolean } => {
  const draft = { ...d, points: [...d.points, point].slice(0, pointsAllowed(d.type)) };
  return { draft, finished: d.type === 'ballistic' && draft.points.length >= 2 };
};
