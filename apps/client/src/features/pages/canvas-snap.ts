import type { StageBox } from "./canvas-items";

export const GUIDE_AXES = ["x", "y"] as const;
export type GuideAxis = (typeof GUIDE_AXES)[number];
export const GUIDE_AXIS = { x: "x", y: "y" } as const satisfies Record<GuideAxis, GuideAxis>;

/** A line the dragged boxes snapped to: `at` on its axis, spanning `from` to `to` on the other. */
export interface Guide {
  readonly axis: GuideAxis;
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

export interface Snap {
  readonly dx: number;
  readonly dy: number;
  readonly guides: readonly Guide[];
}

type Rect = Omit<StageBox, "id">;

const NO_SNAP = Number.POSITIVE_INFINITY;

function stops(rect: Rect, axis: GuideAxis): readonly number[] {
  const start = axis === GUIDE_AXIS.x ? rect.x : rect.y;
  const size = axis === GUIDE_AXIS.x ? rect.w : rect.h;
  return [start, start + size / 2, start + size];
}

function span(rect: Rect, axis: GuideAxis): readonly [number, number] {
  return axis === GUIDE_AXIS.x ? [rect.y, rect.y + rect.h] : [rect.x, rect.x + rect.w];
}

/** The smallest shift along `axis` that lines an edge or centre of `moving` up with another box. */
function nearestShift(moving: Rect, others: readonly Rect[], axis: GuideAxis, threshold: number) {
  let best = NO_SNAP;
  for (const other of others) {
    for (const target of stops(other, axis)) {
      for (const source of stops(moving, axis)) {
        const shift = target - source;
        if (Math.abs(shift) <= threshold && Math.abs(shift) < Math.abs(best)) best = shift;
      }
    }
  }
  return best;
}

function guidesFor(moved: Rect, others: readonly Rect[], axis: GuideAxis): Guide[] {
  const guides: Guide[] = [];
  for (const other of others) {
    for (const at of stops(other, axis)) {
      if (!stops(moved, axis).some((stop) => Math.abs(stop - at) < 0.5)) continue;
      const [a1, a2] = span(moved, axis);
      const [b1, b2] = span(other, axis);
      guides.push({ axis, at, from: Math.min(a1, b1), to: Math.max(a2, b2) });
    }
  }
  return guides;
}

/** Shifts `moving` onto the nearest edges and centres of `others` within `threshold`. */
export function snapBox(moving: Rect, others: readonly Rect[], threshold: number): Snap {
  const dxBest = nearestShift(moving, others, GUIDE_AXIS.x, threshold);
  const dyBest = nearestShift(moving, others, GUIDE_AXIS.y, threshold);
  const dx = dxBest === NO_SNAP ? 0 : dxBest;
  const dy = dyBest === NO_SNAP ? 0 : dyBest;
  const moved = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides = [
    ...(dxBest === NO_SNAP ? [] : guidesFor(moved, others, GUIDE_AXIS.x)),
    ...(dyBest === NO_SNAP ? [] : guidesFor(moved, others, GUIDE_AXIS.y)),
  ];
  return { dx, dy, guides };
}

/** The box around every given box. */
export function boundsOf(boxes: readonly Rect[]): Rect {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export const ALIGNMENTS = ["left", "centre", "right", "top", "middle", "bottom"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];
export const DISTRIBUTIONS = ["horizontal", "vertical"] as const;
export type Distribution = (typeof DISTRIBUTIONS)[number];
const DISTRIBUTION = { horizontal: "horizontal", vertical: "vertical" } as const satisfies Record<
  Distribution,
  Distribution
>;

type Place = Pick<StageBox, "x" | "y">;

const ALIGN = {
  left: (box, all) => ({ x: all.x, y: box.y }),
  centre: (box, all) => ({ x: all.x + (all.w - box.w) / 2, y: box.y }),
  right: (box, all) => ({ x: all.x + all.w - box.w, y: box.y }),
  top: (box, all) => ({ x: box.x, y: all.y }),
  middle: (box, all) => ({ x: box.x, y: all.y + (all.h - box.h) / 2 }),
  bottom: (box, all) => ({ x: box.x, y: all.y + all.h - box.h }),
} as const satisfies Record<Alignment, (box: Rect, all: Rect) => Place>;

/** Where each box goes to line up with the others' shared bounds. */
export function alignBoxes(boxes: readonly StageBox[], alignment: Alignment) {
  const all = boundsOf(boxes);
  return new Map(boxes.map((box) => [box.id, roundPlace(ALIGN[alignment](box, all))]));
}

function roundPlace(place: Place): Place {
  return { x: Math.round(place.x), y: Math.round(place.y) };
}

/** Equal gaps between boxes along one axis; the first and last stay where they are. */
export function distributeBoxes(boxes: readonly StageBox[], direction: Distribution) {
  const horizontal = direction === DISTRIBUTION.horizontal;
  const start = (box: Rect) => (horizontal ? box.x : box.y);
  const size = (box: Rect) => (horizontal ? box.w : box.h);
  const sorted = [...boxes].sort((a, b) => start(a) - start(b));
  const all = boundsOf(sorted);
  const used = sorted.reduce((total, box) => total + size(box), 0);
  const gap = ((horizontal ? all.w : all.h) - used) / Math.max(1, sorted.length - 1);
  let next = horizontal ? all.x : all.y;
  const places = new Map<string, Place>();
  for (const box of sorted) {
    places.set(box.id, roundPlace(horizontal ? { x: next, y: box.y } : { x: box.x, y: next }));
    next += size(box) + gap;
  }
  return places;
}
