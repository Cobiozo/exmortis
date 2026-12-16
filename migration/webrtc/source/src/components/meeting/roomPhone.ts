export interface PhoneTouchPoint {
  x: number;
  y: number;
}

/** A deliberate horizontal swipe changes one slide; scrolling and short touches do not. */
export const slideSwipeStep = (start: PhoneTouchPoint, end: PhoneTouchPoint): -1 | 0 | 1 => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.6) return 0;
  return dx < 0 ? 1 : -1;
};
