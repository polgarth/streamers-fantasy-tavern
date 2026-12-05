import { useEffect, useRef, type CSSProperties } from "react";
import { frameRing, type FrameRing } from "@/lib/frame-ring";

// Flames and smoke along the sides and top of a frame, never the bottom, and
// always pointing up and away from the picture, so they don't cover the
// avatar. Both work the same way: at random moments a run starts at a random
// point on the frame and crawls along it for a random distance, leaving short-
// lived particles (tongues of fire or puffs of smoke) behind. Particles are
// plain elements animated by CSS and removed when done; nothing re-renders.

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Ring points on the sides and top only: not the bottom arc (angles 40°–140°, y pointing down). */
export function sidesAndTop(ring: FrameRing) {
  return ring.map((_, index) => index).filter((index) => {
    const angle = ((index / ring.length) * 360) % 360;
    return angle < 40 || angle > 140;
  });
}

/** Away from the picture's centre, leaning upwards (unit vector, y down). */
function upAndOut(point: { x: number; y: number }, lift: number) {
  const ox = point.x - 0.5, oy = point.y - 0.5;
  const length = Math.hypot(ox, oy) || 1;
  const x = ox / length, y = oy / length - lift;
  const norm = Math.hypot(x, y) || 1;
  return { x: x / norm, y: y / norm };
}

type Run = { pause: [number, number]; step: [number, number]; length: [number, number] };
type Spawn = (layer: HTMLElement, point: { x: number; y: number }) => void;

function useCrawlingParticles(layer: React.RefObject<HTMLSpanElement | null>, url: string, run: Run, spawn: Spawn, idle?: { every: [number, number] }) {
  useEffect(() => {
    const element = layer.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ring: FrameRing | null = null;
    let allowed: number[] = [];
    let visible = false;
    let stopped = false;
    const timers = new Set<number>();
    const later = (ms: number, work: () => void) => { const id = window.setTimeout(() => { timers.delete(id); work(); }, ms); timers.add(id); };
    const active = () => !stopped && visible && !document.hidden && ring !== null;

    const crawl = () => {
      if (!ring || !active()) { later(between(...run.pause), crawl); return; }
      const points = ring;
      const total = points.length;
      const allowedSet = new Set(allowed);
      let index = allowed[Math.floor(Math.random() * allowed.length)]!;
      const direction = Math.random() < 0.5 ? 1 : -1;
      let left = Math.round(between(...run.length) * total);
      const stepMs = between(...run.step);
      const next = () => {
        if (!active() || left-- <= 0 || !allowedSet.has(index)) { later(between(...run.pause), crawl); return; }
        spawn(element, points[index]!);
        index = (index + direction + total) % total;
        later(stepMs * between(0.7, 1.3), next);
      };
      next();
    };
    // Single particles now and then, between runs.
    const drift = () => {
      if (!idle) return;
      if (ring && active()) spawn(element, ring[allowed[Math.floor(Math.random() * allowed.length)]!]!);
      later(between(...idle.every), drift);
    };

    const observer = new IntersectionObserver(([entry]) => { visible = Boolean(entry?.isIntersecting); });
    observer.observe(element);
    void frameRing(url).then((found) => {
      if (stopped || !found) return;
      ring = found;
      allowed = sidesAndTop(found);
      if (!allowed.length) return;
      later(between(200, 1500), crawl);
      later(between(500, 2000), drift);
    });
    return () => {
      stopped = true;
      observer.disconnect();
      for (const id of timers) window.clearTimeout(id);
      element.replaceChildren();
    };
    // run/spawn/idle are module constants below.
  }, [layer, url, run, spawn, idle]);
}

function particle(layer: HTMLElement, className: string, point: { x: number; y: number }, style: Record<string, string>) {
  const element = document.createElement("span");
  element.className = className;
  element.style.left = `${point.x * 100}%`;
  element.style.top = `${point.y * 100}%`;
  for (const [name, value] of Object.entries(style)) element.style.setProperty(name, value);
  element.addEventListener("animationend", () => element.remove(), { once: true });
  layer.appendChild(element);
}

// Flames ------------------------------------------------------------------------

const flameRun: Run = { pause: [700, 3800], step: [40, 75], length: [0.08, 0.32] };
const spawnFlame: Spawn = (layer, point) => {
  const toward = upAndOut(point, 1.1);
  particle(layer, "avatar-flame", point, {
    "--rot": `${(Math.atan2(toward.x, -toward.y) * 180) / Math.PI + between(-8, 8)}deg`,
    "--size": `${between(10, 18)}%`,
    "--life": `${between(520, 900)}ms`,
  });
};

/** Tongues of fire crawling along the sides and top of the frame, in the frame's colour. */
export function FrameFlames({ url, color, width }: { url: string; color: string; width: string }) {
  const layer = useRef<HTMLSpanElement>(null);
  useCrawlingParticles(layer, url, flameRun, spawnFlame);
  return <span ref={layer} className="avatar-fire" aria-hidden="true" style={{ width, "--flame": color } as CSSProperties} />;
}

// Smoke -------------------------------------------------------------------------

const smokeRun: Run = { pause: [1500, 5000], step: [140, 260], length: [0.06, 0.2] };
const smokeIdle = { every: [600, 2200] as [number, number] };
const spawnSmoke: Spawn = (layer, point) => {
  const toward = upAndOut(point, 1.6);
  const rise = between(18, 32);
  particle(layer, "avatar-smoke", point, {
    "--size": `${between(8, 15)}%`,
    "--life": `${between(2200, 3800)}ms`,
    // Where it drifts to, in shares of the frame (translate % of the puff itself, so scaled up).
    "--dx": `${(toward.x * rise + between(-4, 4)) * 9}%`,
    "--dy": `${(toward.y * rise - between(4, 10)) * 9}%`,
  });
};

/** Wisps of smoke rising off the sides and top of the frame, tinted with the frame's colour. */
export function FrameSmoke({ url, color, width }: { url: string; color: string; width: string }) {
  const layer = useRef<HTMLSpanElement>(null);
  useCrawlingParticles(layer, url, smokeRun, spawnSmoke, smokeIdle);
  return <span ref={layer} className="avatar-fire" aria-hidden="true" style={{ width, "--smoke": color } as CSSProperties} />;
}
