import { type GeoPermissibleObjects, type GeoProjection, geoCircle, geoPath } from 'd3-geo';
import { impactTime, type Phase } from '../sim/ballistic.ts';
import type { DetectionLog, FirstDetection, Frame } from '../sim/engine.ts';
import { bearingDeg, destination, kmToArcDeg, type LonLat, type Position } from '../sim/geo.ts';
import type { AlertPlan, InterceptPlan } from '../sim/intercept.ts';
import type { Affiliation, Scenario, Sensor, Vehicle } from '../sim/model.ts';
import { covers, type Pass } from '../sim/passes.ts';
import { detectionRangeKm, SHIP_MAST_M } from '../sim/radar.ts';
import { type Label, placeLabels as place } from './labels.ts';
import {
  drawAlert,
  drawPasses,
  drawProfile,
  drawRaids,
  drawReactions,
  profileOf,
  profileVehicle,
} from './profile.ts';
import { clock } from './summary.ts';
import { font, THEME } from './theme.ts';
import { drawTraffic, type Mark } from './traffic.ts';

/** Draws one frame of the map. Takes everything it needs and keeps nothing between calls. */

export type Trail = readonly Position[];

export type Scene = {
  readonly width: number;
  readonly height: number;
  readonly projection: GeoProjection;
  readonly land: GeoPermissibleObjects;
  readonly scenario: Scenario;
  readonly frame: Frame;
  readonly trails: ReadonlyMap<string, Trail>;
  readonly headings: ReadonlyMap<string, number | null>;
  readonly firstSeen: ReadonlyMap<string, FirstDetection | null>;
  readonly detections: DetectionLog;
  /** Coverage rings are drawn against a target flying at this height. */
  readonly coverageAltM: number;
  /** Radar sweep angle in degrees; purely decoration. */
  readonly sweep: number;
  readonly selected: string | null;
  /** Flight phase of each ballistic missile in flight. */
  readonly phases: ReadonlyMap<string, Phase>;
  /** Ground track of each imaging satellite, ten minutes either side of now (now in the middle). */
  readonly swaths: ReadonlyMap<string, Trail>;
  /** Imaging passes over the objective. */
  readonly passes: readonly Pass[];
  /** Fighters sent to tracks: when they set off and where they meet them. */
  readonly plans: readonly InterceptPlan[];
  readonly alerts: readonly AlertPlan[];
  /** Points of a track being drawn in the scenario writer. */
  readonly draft: readonly LonLat[];
  /** Recorded background traffic on screen; empty when the layer is off. */
  readonly traffic: readonly Mark[];
};

const PHASE_TAG: Readonly<Record<Phase, string>> = {
  boost: 'BOOST',
  midcourse: 'MIDCOURSE',
  reentry: 'RE-ENTRY',
};

type Ctx = CanvasRenderingContext2D;

const colourOf = (a: Affiliation): string =>
  a === 'unknown' ? THEME.unknown : a === 'friendly' ? THEME.friendly : THEME.civil;

const text = (ctx: Ctx, s: string, x: number, y: number, colour: string, px = 11, spacing = 2): void => {
  ctx.font = font(px);
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
};

const grid = (ctx: Ctx, w: number, h: number): void => {
  ctx.strokeStyle = THEME.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0.5; x < w; x += 64) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0.5; y < h; y += 64) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
};

const SEA_LABELS: readonly (readonly [string, number, number])[] = [
  ['NORTH SEA', 2.5, 55.6],
  ['NORWEGIAN SEA', 2, 63.5],
  ['ATLANTIC OCEAN', -14, 53],
  ['IRISH SEA', -5.3, 53.9],
  ['ENGLISH CHANNEL', -2.8, 50.1],
  ['BAY OF BISCAY', -6, 46.2],
  ['UNITED KINGDOM', -2.6, 52.6],
  ['IRELAND', -8.6, 52.9],
  ['FRANCE', 1.5, 47.6],
  ['NORWAY', 8.2, 61.2],
  ['BARENTS SEA', 40, 71.5],
  ['BALTIC SEA', 19, 57.5],
  ['MEDITERRANEAN SEA', 17, 35],
  ['BLACK SEA', 34, 43.3],
  ['ADRIATIC SEA', 15.2, 43],
  ['AEGEAN SEA', 25, 38.8],
  ['WHITE SEA', 38.5, 66],
  ['CASPIAN SEA', 50.5, 42.5],
  ['SPAIN', -3.7, 39.6],
  ['ITALY', 12.6, 43.6],
  ['GERMANY', 10, 51.2],
  ['POLAND', 19.4, 52],
  ['SWEDEN', 15.5, 63],
  ['FINLAND', 27, 63.5],
  ['UKRAINE', 31.5, 49.2],
  ['BELARUS', 28, 53.4],
  ['RUSSIA', 45, 57.5],
  ['TURKEY', 34, 39],
];

const placeLabels = (ctx: Ctx, p: GeoProjection): void => {
  ctx.textAlign = 'center';
  SEA_LABELS.forEach(([name, lon, lat]) => {
    const xy = p([lon, lat]);
    if (xy) text(ctx, name, xy[0], xy[1], THEME.labelDim, 11, 3);
  });
  ctx.textAlign = 'left';
};

/** Circles are rebuilt only when a sensor moves or its range changes: Europe has hundreds. */
const circles = new Map<string, ReturnType<ReturnType<typeof geoCircle>>>();
const circleOf = (lon: number, lat: number, km: number) => {
  const key = `${lon.toFixed(3)},${lat.toFixed(3)},${km.toFixed(1)}`;
  const hit = circles.get(key);
  if (hit) return hit;
  if (circles.size > 4000) circles.clear();
  const c = geoCircle()
    .center([lon, lat])
    .radius(kmToArcDeg(km))
    .precision(km < 150 ? 6 : 2)();
  circles.set(key, c);
  return c;
};

const ring = (p: GeoProjection, ctx: Ctx, lon: number, lat: number, km: number): void => {
  ctx.beginPath();
  geoPath(p, ctx)(circleOf(lon, lat, km));
};

/** The sweep: a fading wedge turning inside the coverage. Decoration only. */
const sweep = (ctx: Ctx, s: Scene, sensor: Sensor, at: Position, km: number): void => {
  const p = s.projection;
  const centre = p([at.lon, at.lat]);
  const edge = p([at.lon, at.lat + kmToArcDeg(km)]);
  const r = centre && edge ? Math.abs(centre[1] - edge[1]) : 0;
  if (!centre || r < 6) return;
  const a = ((s.sweep + sensor.id.length * 47) * Math.PI) / 180;
  const g = ctx.createRadialGradient(centre[0], centre[1], 0, centre[0], centre[1], r);
  g.addColorStop(0, THEME.redSweep);
  g.addColorStop(1, 'rgba(224, 82, 76, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(centre[0], centre[1]);
  ctx.arc(centre[0], centre[1], r, a - 0.45, a);
  ctx.closePath();
  ctx.fill();
};

/**
 * Coverage for every radar, filled as one shape so overlaps do not pile up into solid red, then each
 * edge dashed and a faint sweep on top.
 */
/** Range against the chosen height; sensors that only see ships are drawn against a ship's mast. */
const ringKm = (sensor: Sensor, at: Position, coverageAltM: number): number =>
  detectionRangeKm(
    sensor.spec,
    at.altM,
    sensor.spec.domains.includes('air') || sensor.spec.domains.includes('ads-b') ? coverageAltM : SHIP_MAST_M,
  );

/** More sensors than this count as a crowded map. */
const CROWDED = 60;
/** Below this projection scale the whole continent is in view. */
const FAR_SCALE = 2000;

/** Backdrop sensors stay faint until this close. */
const CLOSE_SCALE = 4000;

/**
 * Whether a sensor is drawn as shading and a dot, with no ring or name: backdrop sensors until you
 * zoom in, and every sensor on a crowded map with the whole continent in view.
 */
const plain = (s: Scene, sensor: Sensor): boolean => {
  const { backdrop, cover, sensors } = s.scenario;
  if (backdrop?.has(sensor.id)) return s.projection.scale() < CLOSE_SCALE;
  const own = sensors.length - (backdrop?.size ?? 0) - (cover?.size ?? 0);
  return own > CROWDED && s.projection.scale() < FAR_SCALE;
};

/** ADS-B and AIS cover: one soft fill per layer with faint edges, under the radar. */
const broadcastLayer = (ctx: Ctx, s: Scene, kind: 'ads-b' | 'ais', fill: string, edge: string): void => {
  const path = geoPath(s.projection, ctx);
  const rings = s.frame.sensors
    .filter(({ sensor }) => sensor.kind === kind)
    .map(({ sensor, position }) =>
      circleOf(position.lon, position.lat, ringKm(sensor, position, s.coverageAltM)),
    );
  if (rings.length === 0) return;
  ctx.beginPath();
  for (const r of rings) path(r);
  ctx.fillStyle = fill;
  ctx.fill('nonzero');
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.75;
  if (s.frame.sensors.some(({ sensor }) => sensor.kind === kind && !plain(s, sensor))) ctx.stroke();
};

const coverageLayer = (ctx: Ctx, s: Scene): void => {
  broadcastLayer(ctx, s, 'ads-b', THEME.adsbFill, THEME.adsbEdge);
  broadcastLayer(ctx, s, 'ais', THEME.aisFill, THEME.aisEdge);
  const p = s.projection;
  const path = geoPath(p, ctx);
  const rings = s.frame.sensors
    .filter(
      ({ sensor }) =>
        sensor.kind !== 'early-warning' &&
        sensor.kind !== 'infrared' &&
        sensor.kind !== 'ads-b' &&
        sensor.kind !== 'ais',
    )
    .map(({ sensor, position }) => ({
      sensor,
      at: position,
      km: ringKm(sensor, position, s.coverageAltM),
    }));
  ctx.beginPath();
  for (const r of rings) path(circleOf(r.at.lon, r.at.lat, r.km));
  ctx.fillStyle = THEME.redFill;
  ctx.fill('nonzero');
  const full = rings.filter((r) => !plain(s, r.sensor));
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = 'rgba(224, 82, 76, 0.4)';
  ctx.lineWidth = 1;
  for (const r of full) {
    ring(p, ctx, r.at.lon, r.at.lat, r.km);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const r of full) sweep(ctx, s, r.sensor, r.at, r.km);
  for (const { sensor, position } of s.frame.sensors) {
    if (sensor.kind !== 'early-warning') continue;
    // Space-watching radars reach thousands of kilometres: an outline only, or it would cover the map.
    ring(p, ctx, position.lon, position.lat, sensor.spec.rangeKm);
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = 'rgba(224, 82, 76, 0.5)';
    ctx.stroke();
    ctx.setLineDash([]);
  }
};

/**
 * The strip of ground an imaging satellite pictures: its ground track widened by the swath. The part
 * already flown is brighter than the part to come.
 */
const swathStrip = (ctx: Ctx, s: Scene, v: Vehicle, track: Trail): void => {
  const width = v.swathKm;
  if (width === undefined || track.length < 3) return;
  const edges = track.map((pos, i) => {
    const a = track[Math.max(0, i - 1)] ?? pos;
    const b = track[Math.min(track.length - 1, i + 1)] ?? pos;
    const heading = bearingDeg([a.lon, a.lat], [b.lon, b.lat]);
    const here: LonLat = [pos.lon, pos.lat];
    return [destination(here, heading - 90, width / 2), destination(here, heading + 90, width / 2)] as const;
  });
  const mid = Math.floor(track.length / 2);
  const fillPart = (from: number, to: number, alpha: number): void => {
    const part = edges.slice(from, to + 1);
    const ring = [...part.map(([l]) => l), ...part.map(([, r]) => r).reverse()];
    const pts = ring.map((ll) => s.projection(ll as [number, number]));
    // Skip a part that crosses the date line or leaves the projection: it would smear across the map.
    const lons = ring.map(([lon]) => lon);
    if (pts.some((pt) => !pt) || Math.max(...lons) - Math.min(...lons) > 180) return;
    ctx.beginPath();
    for (const pt of pts) if (pt) ctx.lineTo(pt[0], pt[1]);
    ctx.closePath();
    ctx.fillStyle = `rgba(127, 180, 220, ${alpha})`;
    ctx.fill();
  };
  fillPart(0, mid, 0.16);
  fillPart(mid, track.length - 1, 0.06);
};

/** What a map label looks like; where it goes is decided by labels.ts. */
type MapLabel = Label & {
  readonly colour: string;
  readonly boxed: boolean;
  readonly seen: boolean;
  readonly filled: boolean;
};

const mapLabel = (ctx: Ctx, base: Omit<MapLabel, 'w' | 'h' | 'optional'>): MapLabel => {
  ctx.font = base.boxed ? font(10, 600) : font(9);
  ctx.letterSpacing = '1px';
  const w = ctx.measureText(base.text).width + (base.boxed ? 12 : 2);
  return { ...base, w, h: base.boxed ? 18 : 12, optional: !base.boxed };
};

const drawLabel = (
  ctx: Ctx,
  l: MapLabel & { readonly box: { x: number; y: number; w: number; h: number } },
): void => {
  const { x, y, w, h } = l.box;
  ctx.letterSpacing = '1px';
  if (!l.boxed) {
    ctx.font = font(9);
    ctx.fillStyle = l.colour;
    ctx.fillText(l.text, x, y + 9);
    return;
  }
  ctx.font = font(10, 600);
  ctx.fillStyle = l.filled ? 'rgba(11, 13, 16, 0.92)' : 'rgba(11, 13, 16, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = l.colour;
  ctx.globalAlpha = l.seen ? 1 : 0.55;
  ctx.setLineDash(l.seen ? [] : [3, 3]);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
  ctx.fillStyle = l.colour;
  ctx.fillText(l.text, x + 6, y + 13);
  ctx.globalAlpha = 1;
};

const diamond = (ctx: Ctx, x: number, y: number, r: number): void => {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
};

const sensorMark = (ctx: Ctx, s: Scene, sensor: Sensor, at: Position): readonly MapLabel[] => {
  // Carried sensors are drawn with their vehicle; the infrared satellite sits far off the map.
  if (sensor.mount.type === 'vehicle' || sensor.kind === 'infrared') return [];
  const xy = s.projection([at.lon, at.lat]);
  if (!xy) return [];
  // Your own sensors are filled, and their labels always kept, so they stand out from the built-in ones.
  const yours = sensor.id.startsWith('yours-');
  if (!yours && plain(s, sensor) && sensor.kind !== 'early-warning') {
    if (sensor.kind !== 'ads-b' && sensor.kind !== 'ais') {
      ctx.fillStyle = THEME.red;
      ctx.fillRect(xy[0] - 1.5, xy[1] - 1.5, 3, 3);
    }
    return [];
  }
  // Receivers are many and small: a dot for ADS-B, a triangle for AIS, no label.
  if (sensor.kind === 'ads-b' || sensor.kind === 'ais') {
    ctx.fillStyle = sensor.kind === 'ads-b' ? THEME.adsb : THEME.ais;
    ctx.beginPath();
    if (sensor.kind === 'ads-b') ctx.arc(xy[0], xy[1], 2, 0, Math.PI * 2);
    else {
      ctx.moveTo(xy[0], xy[1] - 3);
      ctx.lineTo(xy[0] + 3, xy[1] + 2.5);
      ctx.lineTo(xy[0] - 3, xy[1] + 2.5);
      ctx.closePath();
    }
    ctx.fill();
    return [];
  }
  const r = sensor.kind === 'early-warning' ? 9 : sensor.kind === 'coastal' ? 4 : 6;
  diamond(ctx, xy[0], xy[1], r);
  ctx.strokeStyle = THEME.red;
  ctx.lineWidth = 1.5;
  if (yours) {
    ctx.fillStyle = THEME.red;
    ctx.fill();
  }
  ctx.stroke();
  // On a crowded map, notional sites go unlabelled; their names are in the panel.
  if (
    !yours &&
    s.frame.sensors.length > CROWDED &&
    (sensor.source.startsWith('Notional') || sensor.id.startsWith('civ-'))
  )
    return [];
  const label = mapLabel(ctx, {
    text: sensor.name.toUpperCase(),
    x: xy[0],
    y: xy[1],
    gap: r + 5,
    colour: 'rgba(224, 82, 76, 0.85)',
    boxed: false,
    seen: true,
    filled: false,
    priority: yours ? 0 : sensor.kind === 'early-warning' ? 2 : sensor.kind === 'coastal' ? 4 : 3,
  });
  return [yours ? { ...label, optional: false, colour: THEME.red } : label];
};

const projectedTrail = (
  p: GeoProjection,
  trail: Trail,
  width: number,
): readonly (readonly [number, number] | null)[] =>
  trail.map((pos, i) => {
    const xy = p([pos.lon, pos.lat]);
    const prev = i > 0 ? trail[i - 1] : undefined;
    // A satellite crossing the date line jumps across the map; break the line there.
    const jump = prev && Math.abs(prev.lon - pos.lon) > 180;
    return xy && !jump && Number.isFinite(xy[0]) && Math.abs(xy[0]) < width * 4 ? xy : null;
  });

const trailLine = (ctx: Ctx, s: Scene, v: Vehicle, trail: Trail): void => {
  const pts = projectedTrail(s.projection, trail, s.width);
  ctx.strokeStyle = colourOf(v.affiliation);
  ctx.lineWidth = v.kind === 'satellite' ? 1 : 1.4;
  if (v.kind === 'satellite') ctx.setLineDash([3, 5]);
  pts.forEach((pt, i) => {
    const prev = pts[i - 1];
    if (!pt || !prev) return;
    ctx.globalAlpha = 0.15 + 0.7 * (i / pts.length);
    ctx.beginPath();
    ctx.moveTo(prev[0], prev[1]);
    ctx.lineTo(pt[0], pt[1]);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
};

const arrowhead = (ctx: Ctx, x: number, y: number, headingDeg: number, size: number): void => {
  const a = ((headingDeg - 90) * Math.PI) / 180;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, -size * 0.6);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, size * 0.6);
  ctx.closePath();
  ctx.restore();
};

const contactMark = (
  ctx: Ctx,
  s: Scene,
  v: Vehicle,
  pos: Position,
  seenBy: readonly string[],
): readonly MapLabel[] => {
  const xy = s.projection([pos.lon, pos.lat]);
  if (!xy || xy[0] < -50 || xy[1] < -50 || xy[0] > s.width + 50 || xy[1] > s.height + 50) return [];
  const [x, y] = xy;
  const colour = colourOf(v.affiliation);
  const seen = seenBy.length > 0;
  const heading = s.headings.get(v.id) ?? null;
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 1.4;
  if (v.kind === 'satellite') {
    ctx.setLineDash([2, 2]);
    diamond(ctx, x, y, 7);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (v.kind === 'ship' || v.kind === 'warship') {
    ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
    if (v.kind === 'warship') ctx.fillRect(x - 2, y - 2, 4, 4);
  } else {
    arrowhead(ctx, x, y, heading ?? 0, v.kind === 'cruise-missile' || v.kind === 'drone' ? 6 : 8);
    ctx.fill();
  }
  if (seen && v.kind !== 'satellite') {
    ctx.strokeStyle = 'rgba(224, 82, 76, 0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 10.5, y - 10.5, 21, 21);
  }
  const alt =
    pos.altM >= 100_000
      ? `${Math.round(pos.altM / 1000).toLocaleString('en-GB')} KM`
      : `${Math.round(pos.altM).toLocaleString('en-GB')} M`;
  const phase = s.phases.get(v.id);
  const extra = [phase ? PHASE_TAG[phase] : null, seen || v.kind === 'satellite' ? null : 'UNSEEN'].filter(
    Boolean,
  );
  const label = [v.callsign, alt, ...extra].join(' · ');
  return [
    mapLabel(ctx, {
      text: label,
      x,
      y,
      gap: 14,
      colour,
      boxed: true,
      seen: seen || v.kind === 'satellite',
      filled: s.selected === v.id,
      priority: s.selected === v.id ? -1 : v.affiliation === 'unknown' ? 0 : 1,
    }),
  ];
};

const objective = (ctx: Ctx, s: Scene): readonly MapLabel[] => {
  const o = s.scenario.objective;
  const xy = o ? s.projection([o.lon, o.lat]) : null;
  if (!o || !xy) return [];
  const [x, y] = xy;
  const imagedBy = s.frame.contacts
    .filter(
      (c) =>
        c.vehicle.swathKm !== undefined &&
        covers([c.position.lon, c.position.lat], [o.lon, o.lat], c.vehicle.swathKm),
    )
    .map((c) => c.vehicle.callsign);
  if (imagedBy.length > 0) {
    ctx.strokeStyle = THEME.friendly;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = THEME.unknown;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.moveTo(x - 26, y);
  ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + 26, y);
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x, y - 8);
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x, y + 26);
  ctx.stroke();
  ctx.fillStyle = THEME.unknown;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  return [
    {
      ...mapLabel(ctx, {
        text: imagedBy.length > 0 ? `${o.label} · IMAGED NOW BY ${imagedBy.join(', ')}` : o.label,
        x,
        y,
        gap: imagedBy.length > 0 ? 40 : 32,
        colour: THEME.unknown,
        boxed: false,
        seen: true,
        filled: false,
        priority: -2,
      }),
      optional: false,
    },
  ];
};

/**
 * Once a ballistic missile has been seen, its path is predictable: a dashed line along the rest of
 * the ground track and a cross where it will land.
 */
const predictedImpacts = (ctx: Ctx, s: Scene): readonly MapLabel[] =>
  s.frame.contacts.flatMap(({ vehicle: v, position }) => {
    if (v.motion.type !== 'ballistic') return [];
    const first = s.firstSeen.get(v.id);
    if (!first || first.t > s.frame.t) return [];
    const launch: [number, number] = [...v.motion.spec.launch];
    const target: [number, number] = [...v.motion.spec.target];
    const p = s.projection;
    const path = geoPath(p, ctx);
    ctx.strokeStyle = THEME.red;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    path({ type: 'LineString', coordinates: [[position.lon, position.lat], target] });
    ctx.stroke();
    ctx.setLineDash([]);
    const from = p(launch);
    const to = p(target);
    if (from) {
      ctx.beginPath();
      ctx.arc(from[0], from[1], 4, 0, Math.PI * 2);
      ctx.strokeStyle = THEME.unknown;
      ctx.stroke();
    }
    if (!to) return [];
    const [x, y] = to;
    ctx.strokeStyle = THEME.red;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 7);
    ctx.lineTo(x + 7, y + 7);
    ctx.moveTo(x + 7, y - 7);
    ctx.lineTo(x - 7, y + 7);
    ctx.stroke();
    const labels = [
      {
        ...mapLabel(ctx, {
          text: `PREDICTED IMPACT · ${clock(impactTime(v.motion.spec))}`,
          x,
          y,
          gap: 12,
          colour: THEME.red,
          boxed: false,
          seen: true,
          filled: false,
          priority: -2,
        }),
        optional: false,
      },
    ];
    return from
      ? [
          ...labels,
          mapLabel(ctx, {
            text: 'LAUNCH POINT (NOTIONAL)',
            x: from[0],
            y: from[1],
            gap: 8,
            colour: THEME.unknown,
            boxed: false,
            seen: true,
            filled: false,
            priority: 1,
          }),
        ]
      : labels;
  });

/** The line between the two air forces, in a scenario with a hand-over. */
const boundaryLine = (ctx: Ctx, s: Scene): void => {
  const points = (s.scenario.alert?.handOver?.boundary ?? []).flatMap((at) => {
    const xy = s.projection([at[0], at[1]]);
    return xy ? [xy] : [];
  });
  if (points.length === 0) return;
  ctx.strokeStyle = THEME.labelDim;
  ctx.lineWidth = 1;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) ctx[i === 0 ? 'moveTo' : 'lineTo'](x, y);
  ctx.stroke();
  ctx.setLineDash([]);
};

/** Fighter bases, and once a fighter is on its way, a dashed line to where it will meet the track. */
const reactions = (ctx: Ctx, s: Scene): readonly MapLabel[] => {
  boundaryLine(ctx, s);
  const p = s.projection;
  const fields = [
    ...(s.scenario.responders ?? []).flatMap((r) => (r.from.type === 'base' ? [r.from] : [])),
    ...(s.scenario.alert?.bases ?? []),
  ];
  const bases = fields.flatMap((field) => {
    const xy = p([field.lon, field.lat]);
    if (!xy) return [];
    ctx.strokeStyle = THEME.friendly;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(xy[0] - 5.5, xy[1] - 5.5, 11, 11);
    ctx.beginPath();
    ctx.moveTo(xy[0] - 3, xy[1]);
    ctx.lineTo(xy[0] + 3, xy[1]);
    ctx.stroke();
    return [
      mapLabel(ctx, {
        text: `${field.name.toUpperCase()} · QRA`,
        x: xy[0],
        y: xy[1],
        gap: 10,
        colour: THEME.friendly,
        boxed: false,
        seen: true,
        filled: false,
        priority: 1,
      }),
    ];
  });
  const meets = s.plans.flatMap((plan) => {
    const { launchT, interceptT, point } = plan;
    if (launchT === null || interceptT === null || !point || s.frame.t < launchT || s.frame.t > interceptT)
      return [];
    const at = p([point[0], point[1]]);
    const fighter = s.frame.contacts.find((c) => c.vehicle.id === plan.responder.id);
    const from = fighter ? p([fighter.position.lon, fighter.position.lat]) : null;
    if (!at) return [];
    if (from) {
      ctx.strokeStyle = THEME.friendly;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(at[0], at[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = THEME.friendly;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(at[0] - 5, at[1] - 5);
    ctx.lineTo(at[0] + 5, at[1] + 5);
    ctx.moveTo(at[0] + 5, at[1] - 5);
    ctx.lineTo(at[0] - 5, at[1] + 5);
    ctx.stroke();
    return [
      mapLabel(ctx, {
        text: `MEETS ${plan.responder.callsign} · ${clock(interceptT)}`,
        x: at[0],
        y: at[1],
        gap: 9,
        colour: THEME.friendly,
        boxed: false,
        seen: true,
        filled: false,
        priority: 0,
      }),
    ];
  });
  return [...bases, ...meets];
};

/** The track being drawn: a dashed white line through the points clicked so far. */
const draftLine = (ctx: Ctx, s: Scene): void => {
  if (s.draft.length === 0) return;
  const pts = s.draft.map((p) => s.projection([p[0], p[1]]));
  ctx.strokeStyle = THEME.white;
  ctx.fillStyle = THEME.white;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  for (const pt of pts) if (pt) ctx.lineTo(pt[0], pt[1]);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const pt of pts) {
    if (!pt) continue;
    ctx.beginPath();
    ctx.arc(pt[0], pt[1], 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
};

const PROFILE_W = 400;
const PROFILE_H = 170;

export const drawScene = (ctx: Ctx, s: Scene): void => {
  ctx.fillStyle = THEME.sea;
  ctx.fillRect(0, 0, s.width, s.height);
  grid(ctx, s.width, s.height);
  ctx.beginPath();
  geoPath(s.projection, ctx)(s.land);
  ctx.fillStyle = THEME.land;
  ctx.fill();
  ctx.strokeStyle = THEME.coast;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  placeLabels(ctx, s.projection);
  coverageLayer(ctx, s);
  drawTraffic(ctx, s.traffic);
  for (const v of s.scenario.vehicles) swathStrip(ctx, s, v, s.swaths.get(v.id) ?? []);
  const sites = s.frame.sensors.flatMap(({ sensor, position }) => sensorMark(ctx, s, sensor, position));
  const target = objective(ctx, s);
  const impacts = predictedImpacts(ctx, s);
  const reacts = reactions(ctx, s);
  for (const c of s.frame.contacts) trailLine(ctx, s, c.vehicle, s.trails.get(c.vehicle.id) ?? []);
  const tags = s.frame.contacts.flatMap((c) => contactMark(ctx, s, c.vehicle, c.position, c.seenBy));
  draftLine(ctx, s);
  for (const l of place([...target, ...impacts, ...reacts, ...tags, ...sites], {
    x: 0,
    y: 0,
    w: s.width,
    h: s.height,
  }))
    drawLabel(ctx, l);
  const v = profileVehicle(s.scenario, s.selected);
  const roomy = s.width > PROFILE_W + 40 && s.height > PROFILE_H + 120;
  if (v && roomy) {
    drawProfile(ctx, profileOf(s.scenario, v, s.detections), s.frame.t, {
      x: 16,
      y: 52,
      w: PROFILE_W,
      h: PROFILE_H,
    });
  } else if (roomy && s.passes.length > 0) {
    drawPasses(ctx, s.scenario, s.passes, s.frame.t, { x: 16, y: 52, w: PROFILE_W, h: 96 });
  } else if (roomy && s.alerts.length > 0) {
    const [only, ...more] = s.alerts as readonly [AlertPlan, ...AlertPlan[]];
    const rows = more.length > 0 ? s.alerts.length : only.options.length;
    const box = {
      x: 16,
      y: 52,
      w: PROFILE_W,
      h: 64 + 30 * rows,
    };
    if (more.length > 0) drawRaids(ctx, s.scenario, s.alerts, s.frame.t, box);
    else drawAlert(ctx, s.scenario, only, s.frame.t, box);
  } else if (roomy && s.plans.length > 0) {
    drawReactions(ctx, s.scenario, s.plans, s.frame.t, {
      x: 16,
      y: 52,
      w: PROFILE_W,
      h: 52 + 30 * s.plans.length,
    });
  }
};
