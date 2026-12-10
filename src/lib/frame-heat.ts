import type { FrameRing } from "@/lib/frame-ring";

/** Ring points on the sides and top only: not the bottom arc (angles 40°–140°, y pointing down). */
export function sidesAndTop(ring: FrameRing) {
  return ring
    .map((_, index) => index)
    .filter((index) => {
      const angle = ((index / ring.length) * 360) % 360;
      return angle < 40 || angle > 140;
    });
}

/**
 * How strongly the frame burns at a place on it (0–1 round the frame) at a
 * moment (seconds): slow waves of heat travelling along the frame, a faster
 * ripple, never quite going out.
 */
export function heatAt(place: number, seconds: number, phases: readonly [number, number, number]) {
  const slow = Math.sin(Math.PI * 2 * place * 2 + seconds * 0.8 + phases[0]);
  const middle = Math.sin(Math.PI * 2 * place * 5 - seconds * 1.9 + phases[1]);
  const quick = Math.sin(Math.PI * 2 * place * 11 + seconds * 4.3 + phases[2]);
  return Math.min(1, Math.max(0.2, 0.58 + 0.24 * slow + 0.13 * middle + 0.07 * quick));
}
