/** Placing map labels so they do not cover each other. Pure: give it sizes, get back positions. */

export type Label = {
  readonly text: string;
  /** The point the label belongs to. */
  readonly x: number;
  readonly y: number;
  /** Space to leave between the point and the label. */
  readonly gap: number;
  readonly w: number;
  readonly h: number;
  /** Lower goes first and gets the best spot. */
  readonly priority: number;
  /** Optional labels are left out when there is no free spot; the rest go in their first choice. */
  readonly optional: boolean;
};

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

export type Placed<L extends Label> = L & { readonly box: Rect };

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Candidate spots in order of preference: right, below right, left, above, above right. */
const spots = (l: Label): readonly Rect[] => [
  { x: l.x + l.gap, y: l.y - l.h / 2, w: l.w, h: l.h },
  { x: l.x + l.gap, y: l.y + l.gap / 2, w: l.w, h: l.h },
  { x: l.x - l.gap - l.w, y: l.y - l.h / 2, w: l.w, h: l.h },
  { x: l.x - l.w / 2, y: l.y - l.gap - l.h, w: l.w, h: l.h },
  { x: l.x + l.gap, y: l.y - l.gap / 2 - l.h, w: l.w, h: l.h },
];

const inside = (r: Rect, area: Rect): boolean =>
  r.x >= area.x && r.y >= area.y && r.x + r.w <= area.x + area.w && r.y + r.h <= area.y + area.h;

/** Spots that would run off the area (the canvas) are only used when nothing else fits inside it. */
export const placeLabels = <L extends Label>(labels: readonly L[], area?: Rect): readonly Placed<L>[] => {
  // Built up locally for speed (this runs every frame); nothing outside sees it change.
  const placed: Placed<L>[] = [];
  for (const l of [...labels].sort((a, b) => a.priority - b.priority)) {
    const all = spots(l);
    const fitting = area ? all.filter((r) => inside(r, area)) : all;
    const options = fitting.length > 0 ? fitting : all;
    const free = options.find((r) => !placed.some((p) => overlaps(r, p.box)));
    if (free || !l.optional) placed.push({ ...l, box: free ?? (options[0] as Rect) });
  }
  return placed;
};
