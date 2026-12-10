import { useEffect, useRef, type CSSProperties } from "react";
import { frameRing, type FrameRing } from "@/lib/frame-ring";

// Timing, all picked at random within these ranges for every bolt.
const pauseMs = [900, 5200] as const; // quiet time before the next bolt
const crawlMs = [380, 1300] as const; // how long one bolt crawls
const lengthShare = [0.12, 0.6] as const; // how far round the frame it crawls
const tailShare = [0.07, 0.16] as const; // how long the lit part is
const flickerMs = 45; // a new jagged shape this often
const jitter = 1.9; // how far the bolt zigzags off the line (viewBox units)

const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

type Bolt = {
  start: number;
  direction: 1 | -1;
  length: number;
  tail: number;
  began: number;
  duration: number;
};

/**
 * Lightning crawling around a frame: small jagged bolts that appear at random
 * moments, run along the frame (following its shape) for a random distance and
 * time, and flicker. Drawn into one SVG with no React updates per frame; it
 * only runs while the avatar is on screen and the tab is open, and not at all
 * with reduced motion.
 */
export function FrameLightning({
  url,
  color,
  width,
}: {
  url: string;
  color: string;
  width: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const paths = useRef<SVGPathElement[]>([]);

  useEffect(() => {
    const element = svg.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ring: FrameRing | null = null;
    let visible = false;
    let bolts: Bolt[] = [];
    let timer = 0;
    let frame = 0;
    let lastFlicker = 0;
    let stopped = false;

    const draw = (d: string) => {
      for (const path of paths.current) path.setAttribute("d", d);
    };

    // One jagged line through ring points from `from` for `count` points.
    const jagged = (points: FrameRing, from: number, count: number, direction: 1 | -1) => {
      const total = points.length;
      let d = "";
      const at = (index: number) => points[((index % total) + total) % total]!;
      for (let step = 0; step <= count; step++) {
        const index = from + step * direction;
        const here = at(index),
          before = at(index - 1),
          after = at(index + 1);
        // Off the line at right angles, less at the two ends so the bolt tapers.
        const nx = -(after.y - before.y),
          ny = after.x - before.x;
        const norm = Math.hypot(nx, ny) || 1;
        const taper = Math.sin((step / Math.max(1, count)) * Math.PI);
        const offset = (Math.random() * 2 - 1) * jitter * (0.35 + taper);
        const x = here.x * 100 + (nx / norm) * offset;
        const y = here.y * 100 + (ny / norm) * offset;
        d += `${step ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
        // Now and then a short fork off the bolt.
        if (step > 1 && step < count - 1 && Math.random() < 0.12) {
          const side = Math.random() < 0.5 ? -1 : 1;
          const reach = 2 + Math.random() * 3;
          d += `M${x.toFixed(2)} ${y.toFixed(2)}L${(x + (nx / norm) * reach * side + (Math.random() - 0.5) * 2).toFixed(2)} ${(y + (ny / norm) * reach * side + (Math.random() - 0.5) * 2).toFixed(2)}M${x.toFixed(2)} ${y.toFixed(2)}`;
        }
      }
      return d;
    };

    const tick = (now: number) => {
      frame = 0;
      if (stopped || !ring) return;
      bolts = bolts.filter((bolt) => now - bolt.began < bolt.duration);
      if (!bolts.length) {
        draw("");
        schedule();
        return;
      }
      if (now - lastFlicker >= flickerMs) {
        lastFlicker = now;
        const total = ring.length;
        let d = "";
        for (const bolt of bolts) {
          const progress = (now - bolt.began) / bolt.duration;
          // The lit part moves from the start along the frame; it grows in at
          // the beginning and shrinks away at the end.
          const head = Math.round(bolt.length * progress);
          const tail = Math.round(bolt.tail * Math.min(1, progress * 4, (1 - progress) * 4));
          const count = Math.max(2, Math.min(head, tail));
          const from = bolt.start + (head - count) * bolt.direction;
          d += jagged(ring, from, Math.min(count, total - 1), bolt.direction);
        }
        draw(d);
      }
      frame = requestAnimationFrame(tick);
    };

    const fire = () => {
      timer = 0;
      if (stopped || !ring) return;
      if (!visible || document.hidden) {
        schedule();
        return;
      }
      const total = ring.length;
      const make = (): Bolt => ({
        start: Math.floor(Math.random() * total),
        direction: Math.random() < 0.5 ? 1 : -1,
        length: Math.round(between(lengthShare) * total),
        tail: Math.max(3, Math.round(between(tailShare) * total)),
        began: performance.now(),
        duration: between(crawlMs),
      });
      bolts = Math.random() < 0.25 ? [make(), make()] : [make()];
      if (!frame) frame = requestAnimationFrame(tick);
    };

    function schedule() {
      if (!timer && !stopped) timer = window.setTimeout(fire, between(pauseMs));
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
    });
    observer.observe(element);
    void frameRing(url).then((found) => {
      if (stopped || !found) return;
      ring = found;
      schedule();
    });

    return () => {
      stopped = true;
      observer.disconnect();
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [url]);

  return (
    <svg
      ref={svg}
      className="avatar-lightning"
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{ width, "--neon": color } as CSSProperties}
    >
      {(["glow", "bolt", "core"] as const).map((kind, index) => (
        <path
          key={kind}
          ref={(path) => {
            if (path) paths.current[index] = path;
          }}
          className={`avatar-lightning-${kind}`}
        />
      ))}
    </svg>
  );
}
