import { ballisticState, impactTime, type Phase } from '../sim/ballistic.ts';
import { type DetectionLog, vehiclePosition } from '../sim/engine.ts';
import { type AlertPlan, alertMargin, type InterceptPlan } from '../sim/intercept.ts';
import type { Scenario, Vehicle } from '../sim/model.ts';
import type { Pass } from '../sim/passes.ts';
import { SPACE_ALT_M } from '../sim/radar.ts';
import { clock } from './summary.ts';
import { font, THEME } from './theme.ts';

/** The altitude-over-time panel: one track's whole flight, with when each sensor first saw it. */

export type ProfilePoint = { readonly t: number; readonly altM: number };
export type PhaseBand = { readonly phase: Phase; readonly from: number; readonly to: number };
export type DetectionMark = { readonly t: number; readonly names: readonly string[] };

export type Profile = {
  readonly vehicle: Vehicle;
  readonly start: number;
  readonly end: number;
  readonly points: readonly ProfilePoint[];
  readonly bands: readonly PhaseBand[];
  readonly detections: readonly DetectionMark[];
};

/** Which track to chart: the selected one, else the first ballistic missile. Satellites never. */
export const profileVehicle = (scenario: Scenario, selected: string | null): Vehicle | null => {
  const chosen = scenario.vehicles.find((v) => v.id === selected && v.motion.type !== 'orbit');
  return chosen ?? scenario.vehicles.find((v) => v.motion.type === 'ballistic') ?? null;
};

const span = (v: Vehicle, scenario: Scenario): readonly [number, number] => {
  if (v.motion.type === 'ballistic') return [v.motion.spec.launchT, impactTime(v.motion.spec)];
  if (v.motion.type === 'route') return [v.motion.waypoints[0]?.t ?? 0, v.motion.waypoints.at(-1)?.t ?? 0];
  return [0, scenario.durationS];
};

const bandsOf = (v: Vehicle, points: readonly ProfilePoint[]): readonly PhaseBand[] => {
  if (v.motion.type !== 'ballistic') return [];
  const spec = v.motion.spec;
  const tagged = points.flatMap(({ t }) => {
    const phase = ballisticState(spec, t)?.phase;
    return phase ? [{ t, phase }] : [];
  });
  const starts = tagged.filter((q, i) => q.phase !== tagged[i - 1]?.phase);
  return starts.map((q, i) => ({
    phase: q.phase,
    from: q.t,
    to: starts[i + 1]?.t ?? tagged.at(-1)?.t ?? q.t,
  }));
};

export const profileOf = (scenario: Scenario, v: Vehicle, log: DetectionLog, steps = 240): Profile => {
  const [start, end] = span(v, scenario);
  const epochMs = Date.parse(scenario.epoch);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = start + ((end - start) * i) / steps;
    return { t, altM: vehiclePosition(v, t, epochMs)?.altM ?? 0 };
  });
  const name = (id: string): string => scenario.sensors.find((s) => s.id === id)?.name ?? id;
  const byTime = new Map<number, string[]>();
  for (const [id, t] of log.get(v.id) ?? []) byTime.set(t, [...(byTime.get(t) ?? []), name(id)]);
  const detections = [...byTime].sort(([a], [b]) => a - b).map(([t, names]) => ({ t, names }));
  return { vehicle: v, start, end, points, bands: bandsOf(v, points), detections };
};

const PHASE_TEXT: Readonly<Record<Phase, string>> = {
  boost: 'BOOST',
  midcourse: 'MIDCOURSE · IN SPACE',
  reentry: 'RE-ENTRY',
};

/** Short form of a sensor name for the chart: "RAF Fylingdales" → "FYLINGDALES". */
const shortName = (n: string): string =>
  n
    .replace(/^(RAF|RRH)\s+/, '')
    .replace(/\s*\(.*\)$/, '')
    .toUpperCase();

export const drawProfile = (
  ctx: CanvasRenderingContext2D,
  p: Profile,
  now: number,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): void => {
  const pad = { l: 46, r: 14, t: 26, b: 22 };
  const plot = { x: box.x + pad.l, y: box.y + pad.t, w: box.w - pad.l - pad.r, h: box.h - pad.t - pad.b };
  const maxAlt = Math.max(1000, ...p.points.map((q) => q.altM)) * 1.12;
  const span = Math.max(1, p.end - p.start);
  const xOf = (t: number): number => plot.x + ((t - p.start) / span) * plot.w;
  const yOf = (a: number): number => plot.y + plot.h - (a / maxAlt) * plot.h;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 13, 16, 0.9)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = THEME.coast;
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  ctx.letterSpacing = '1px';
  ctx.font = font(10, 600);
  ctx.fillStyle = THEME.label;
  ctx.fillText(`ALTITUDE · ${p.vehicle.callsign}`, box.x + 10, box.y + 16);

  ctx.font = font(8);
  for (const [i, b] of p.bands.entries()) {
    ctx.fillStyle = i % 2 ? 'rgba(120, 130, 145, 0.05)' : 'rgba(120, 130, 145, 0.1)';
    ctx.fillRect(xOf(b.from), plot.y, xOf(b.to) - xOf(b.from), plot.h);
    ctx.fillStyle = THEME.labelDim;
    const label = PHASE_TEXT[b.phase];
    if (ctx.measureText(label).width < xOf(b.to) - xOf(b.from) - 4)
      ctx.fillText(label, xOf(b.from) + 3, plot.y + 10);
  }

  if (maxAlt > SPACE_ALT_M) {
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = THEME.labelDim;
    ctx.beginPath();
    ctx.moveTo(plot.x, yOf(SPACE_ALT_M));
    ctx.lineTo(plot.x + plot.w, yOf(SPACE_ALT_M));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = THEME.labelDim;
  ctx.textAlign = 'right';
  const top = maxAlt / 1.12;
  ctx.fillText(
    top >= 100_000 ? `${Math.round(top / 1000)} KM` : `${Math.round(top)} M`,
    plot.x - 5,
    yOf(top) + 3,
  );
  ctx.fillText('0', plot.x - 5, plot.y + plot.h + 3);
  ctx.fillText(clock(p.end), plot.x + plot.w, plot.y + plot.h + 14);
  ctx.textAlign = 'left';
  ctx.fillText(clock(p.start), plot.x, plot.y + plot.h + 14);

  const line = (from: number, to: number, dashed: boolean): void => {
    ctx.beginPath();
    for (const q of p.points.filter((q) => q.t >= from && q.t <= to)) ctx.lineTo(xOf(q.t), yOf(q.altM));
    ctx.setLineDash(dashed ? [3, 3] : []);
    ctx.globalAlpha = dashed ? 0.45 : 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  };
  ctx.strokeStyle = THEME.unknown;
  ctx.lineWidth = 1.5;
  line(p.start, Math.min(now, p.end), false);
  line(Math.max(now, p.start), p.end, true);

  for (const [i, d] of p.detections.entries()) {
    const x = xOf(d.t);
    const past = d.t <= now;
    ctx.strokeStyle = past ? THEME.red : 'rgba(224, 82, 76, 0.4)';
    ctx.beginPath();
    ctx.moveTo(x + 0.5, plot.y + 14);
    ctx.lineTo(x + 0.5, plot.y + plot.h);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    const first = shortName(d.names[0] ?? '');
    const text = d.names.length > 1 ? `${first} +${d.names.length - 1}` : first;
    const w = ctx.measureText(text).width;
    const tx = Math.min(x + 3, plot.x + plot.w - w);
    ctx.fillText(text, tx, plot.y + plot.h - 4 - (i % 3) * 11);
  }

  if (now >= p.start && now <= p.end) {
    ctx.strokeStyle = THEME.white;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(xOf(now) + 0.5, plot.y);
    ctx.lineTo(xOf(now) + 0.5, plot.y + plot.h);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
};

/** A timeline of imaging passes over the objective: when the site can be pictured, and the gaps. */
export const drawPasses = (
  ctx: CanvasRenderingContext2D,
  scenario: Scenario,
  passes: readonly Pass[],
  now: number,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): void => {
  const site = scenario.objective?.label.split(' · ')[0] ?? 'OBJECTIVE';
  const plot = { x: box.x + 12, y: box.y + 30, w: box.w - 24, h: box.h - 52 };
  const xOf = (t: number): number => plot.x + (t / Math.max(1, scenario.durationS)) * plot.w;
  const name = (id: string): string =>
    scenario.vehicles.find((v) => v.id === id)?.callsign.toUpperCase() ?? id;
  ctx.save();
  ctx.fillStyle = 'rgba(11, 13, 16, 0.9)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = THEME.coast;
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  ctx.letterSpacing = '1px';
  ctx.font = font(10, 600);
  ctx.fillStyle = THEME.label;
  ctx.fillText(`IMAGING PASSES OVER ${site}`, box.x + 10, box.y + 16);
  ctx.fillStyle = 'rgba(120, 130, 145, 0.1)';
  ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
  ctx.font = font(8);
  for (const [i, p] of passes.entries()) {
    const x = xOf(p.start);
    const w = Math.max(3, xOf(p.end) - x);
    ctx.fillStyle = p.end < now ? 'rgba(127, 180, 220, 0.55)' : THEME.friendly;
    ctx.fillRect(x, plot.y, w, plot.h);
    const text = `${name(p.vehicleId)} ${clock(p.closest)}`;
    const tw = ctx.measureText(text).width;
    ctx.fillText(text, Math.min(x + w + 4, plot.x + plot.w - tw), plot.y + 9 + (i % 2) * 11);
  }
  ctx.fillStyle = THEME.labelDim;
  ctx.fillText(clock(0), plot.x, plot.y + plot.h + 12);
  ctx.textAlign = 'right';
  ctx.fillText(clock(scenario.durationS), plot.x + plot.w, plot.y + plot.h + 12);
  ctx.textAlign = 'left';
  ctx.strokeStyle = THEME.white;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(xOf(now) + 0.5, plot.y - 4);
  ctx.lineTo(xOf(now) + 0.5, plot.y + plot.h + 4);
  ctx.stroke();
  ctx.restore();
};

const STATUS_TEXT = {
  sent: 'SENT',
  'takes-over': 'TAKES OVER',
  'standing-by': 'STANDING BY',
  'out-of-range': 'OUT OF RANGE',
  'no-intercept': 'CANNOT REACH',
  waiting: 'WAITING',
} as const;

/**
 * The alert chain, one row per base: not seen, identify, decide, scramble and flying out, with a
 * line for when the track reaches the objective.
 */
export const drawAlert = (
  ctx: CanvasRenderingContext2D,
  scenario: Scenario,
  alert: AlertPlan,
  now: number,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): void => {
  const target = scenario.vehicles.find((v) => v.id === alert.spec.target)?.callsign ?? '';
  const plot = { x: box.x + 74, y: box.y + 42, w: box.w - 86, h: box.h - 64 };
  const end = scenario.durationS;
  const xOf = (t: number): number => plot.x + (Math.min(end, Math.max(0, t)) / Math.max(1, end)) * plot.w;
  const rowH = plot.h / Math.max(1, alert.options.length);
  const { identifyS, decideS, scrambleS } = alert.spec.chain;
  const margin = alertMargin(alert);
  ctx.save();
  ctx.fillStyle = 'rgba(11, 13, 16, 0.9)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = THEME.coast;
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  ctx.letterSpacing = '1px';
  ctx.font = font(10, 600);
  ctx.fillStyle = THEME.label;
  ctx.fillText(`ALERT CHAIN · ${target}`, box.x + 10, box.y + 16);
  ctx.font = font(9, 600);
  ctx.fillStyle = margin !== null && margin >= 0 ? THEME.friendly : THEME.unknown;
  const verdict =
    margin === null
      ? 'NOT MET'
      : margin >= 0
        ? `MET ${Math.round(margin / 60)} MIN BEFORE THE SITE`
        : `TOO LATE BY ${Math.max(1, Math.round(-margin / 60))} MIN`;
  ctx.fillText(verdict, box.x + 10, box.y + 30);
  ctx.font = font(8);
  for (const [i, o] of alert.options.entries()) {
    const y = plot.y + i * rowH + 3;
    const h = rowH - 9;
    const sent = o.status === 'sent' || o.status === 'takes-over';
    ctx.fillStyle = sent ? THEME.white : THEME.label;
    ctx.fillText(o.base.callsign, box.x + 10, y + 7);
    ctx.fillStyle = sent ? THEME.friendly : THEME.label;
    ctx.fillText(STATUS_TEXT[o.status], box.x + 10, y + h + 3);
    ctx.globalAlpha = sent ? 1 : 0.6;
    const seg = (from: number, to: number, colour: string): void => {
      ctx.fillStyle = colour;
      ctx.fillRect(xOf(from), y, Math.max(1, xOf(to) - xOf(from)), h);
    };
    const d = alert.detectT;
    seg(0, d ?? end, 'rgba(120, 130, 145, 0.18)');
    if (d !== null) {
      seg(d, d + identifyS, 'rgba(240, 136, 62, 0.35)');
      seg(d + identifyS, d + identifyS + decideS, 'rgba(240, 136, 62, 0.55)');
      seg(d + identifyS + decideS, d + identifyS + decideS + scrambleS, 'rgba(240, 136, 62, 0.8)');
    }
    const { launchT, interceptT } = o.plan;
    if (launchT !== null && interceptT !== null) {
      seg(launchT, interceptT, 'rgba(127, 180, 220, 0.6)');
      ctx.fillStyle = THEME.white;
      ctx.fillRect(xOf(interceptT) - 1, y - 2, 2, h + 4);
    }
    ctx.globalAlpha = 1;
  }
  if (alert.crossT !== null) {
    ctx.strokeStyle = THEME.label;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(xOf(alert.crossT) + 0.5, plot.y - 4);
    ctx.lineTo(xOf(alert.crossT) + 0.5, plot.y + plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = THEME.label;
    ctx.textAlign = 'right';
    ctx.fillText('HAND-OVER', xOf(alert.crossT) - 4, plot.y - 1);
    ctx.textAlign = 'left';
  }
  if (alert.objectiveT !== null) {
    ctx.strokeStyle = THEME.unknown;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(xOf(alert.objectiveT) + 0.5, plot.y - 4);
    ctx.lineTo(xOf(alert.objectiveT) + 0.5, plot.y + plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = THEME.unknown;
    ctx.fillText('SITE', xOf(alert.objectiveT) + 4, plot.y - 1);
  }
  const legend = [
    ['NOT SEEN', 'rgba(120, 130, 145, 0.5)'],
    ['IDENTIFY, DECIDE, SCRAMBLE', THEME.unknown],
    ['FLYING OUT', THEME.friendly],
  ] as const;
  legend.reduce((x, [text, colour]) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, box.y + box.h - 13, 6, 6);
    ctx.fillStyle = THEME.labelDim;
    ctx.fillText(text, x + 10, box.y + box.h - 7);
    return x + 22 + ctx.measureText(text).width;
  }, box.x + 10);
  ctx.strokeStyle = THEME.white;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(xOf(now) + 0.5, plot.y - 4);
  ctx.lineTo(xOf(now) + 0.5, plot.y + plot.h);
  ctx.stroke();
  ctx.restore();
};

/**
 * Reaction time, one row per fighter: waiting for the track to be seen, getting going, flying out,
 * and the moment it reaches the track.
 */
export const drawReactions = (
  ctx: CanvasRenderingContext2D,
  scenario: Scenario,
  plans: readonly InterceptPlan[],
  now: number,
  box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
): void => {
  const target = scenario.vehicles.find((v) => v.id === plans[0]?.responder.target)?.callsign ?? '';
  const plot = { x: box.x + 62, y: box.y + 30, w: box.w - 74, h: box.h - 52 };
  const end = scenario.durationS;
  const xOf = (t: number): number => plot.x + (Math.min(end, Math.max(0, t)) / Math.max(1, end)) * plot.w;
  const rowH = plot.h / Math.max(1, plans.length);
  ctx.save();
  ctx.fillStyle = 'rgba(11, 13, 16, 0.9)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = THEME.coast;
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
  ctx.letterSpacing = '1px';
  ctx.font = font(10, 600);
  ctx.fillStyle = THEME.label;
  ctx.fillText(`REACTION TIME · ${target}`, box.x + 10, box.y + 16);
  ctx.font = font(8);
  for (const [i, p] of plans.entries()) {
    const y = plot.y + i * rowH + 4;
    const h = rowH - 10;
    ctx.fillStyle = THEME.label;
    ctx.fillText(p.responder.callsign, box.x + 10, y + h / 2 + 3);
    const seg = (from: number | null, to: number | null, colour: string): void => {
      if (from === null) return;
      const x0 = xOf(from);
      ctx.fillStyle = colour;
      ctx.fillRect(x0, y, Math.max(1, xOf(to ?? end) - x0), h);
    };
    seg(0, p.detectT, 'rgba(120, 130, 145, 0.18)');
    seg(p.detectT, p.launchT, 'rgba(240, 136, 62, 0.55)');
    seg(p.launchT, p.interceptT, 'rgba(127, 180, 220, 0.6)');
    if (p.interceptT !== null) {
      ctx.fillStyle = THEME.white;
      ctx.fillRect(xOf(p.interceptT) - 1, y - 2, 2, h + 4);
      if (p.detectT !== null) {
        const text = `+${Math.round((p.interceptT - p.detectT) / 60)} MIN`;
        const tx = Math.min(xOf(p.interceptT) + 4, plot.x + plot.w - ctx.measureText(text).width);
        ctx.fillText(text, tx, y + h / 2 + 3);
      }
    }
  }
  ctx.fillStyle = THEME.labelDim;
  const legend = [
    ['NOT SEEN', 'rgba(120, 130, 145, 0.5)'],
    ['GETTING GOING', THEME.unknown],
    ['FLYING OUT', THEME.friendly],
  ] as const;
  legend.reduce((x, [text, colour]) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, box.y + box.h - 13, 6, 6);
    ctx.fillStyle = THEME.labelDim;
    ctx.fillText(text, x + 10, box.y + box.h - 7);
    return x + 22 + ctx.measureText(text).width;
  }, plot.x);
  ctx.strokeStyle = THEME.white;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(xOf(now) + 0.5, plot.y - 4);
  ctx.lineTo(xOf(now) + 0.5, plot.y + plot.h);
  ctx.stroke();
  ctx.restore();
};
