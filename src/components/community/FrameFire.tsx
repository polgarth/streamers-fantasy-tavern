import { useEffect, useRef, type CSSProperties } from "react";
import { frameRing } from "@/lib/frame-ring";
import { heatAt, sidesAndTop } from "@/lib/frame-heat";

// Smoke along the sides and top of a frame, never the bottom, and always
// rising up and away from the picture, so it doesn't cover the avatar. It
// smokes all the time: short-lived puffs keep appearing all along the frame,
// and their size and number follow a "heat" that changes slowly along the frame and over time,
// with a quicker flicker on top, like logs burning in a fireplace. Particles
// are plain elements animated by CSS and removed when done; nothing re-renders.

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Away from the picture's centre, leaning upwards (unit vector, y down). */
function upAndOut(point: { x: number; y: number }, lift: number) {
  const ox = point.x - 0.5,
    oy = point.y - 0.5;
  const length = Math.hypot(ox, oy) || 1;
  const x = ox / length,
    y = oy / length - lift;
  const norm = Math.hypot(x, y) || 1;
  return { x: x / norm, y: y / norm };
}

type Steady = { everyMs: number; perTick: number };
type Spawn = (layer: HTMLElement, point: { x: number; y: number }, heat: number) => void;

function useSteadyParticles(
  layer: React.RefObject<HTMLSpanElement | null>,
  url: string,
  steady: Steady,
  spawn: Spawn,
) {
  useEffect(() => {
    const element = layer.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let stopped = false;
    let timer = 0;
    const phases = [Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3] as const;

    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
    });
    observer.observe(element);
    void frameRing(url).then((ring) => {
      if (stopped || !ring) return;
      const allowed = sidesAndTop(ring);
      if (!allowed.length) return;
      const tick = () => {
        if (stopped) return;
        if (visible && !document.hidden) {
          const seconds = performance.now() / 1000;
          for (
            let made = 0, tries = 0;
            made < steady.perTick && tries < steady.perTick * 4;
            tries++
          ) {
            const index = allowed[Math.floor(Math.random() * allowed.length)]!;
            const heat = heatAt(index / ring.length, seconds, phases);
            // Hotter places get more particles, cooler ones fewer.
            if (Math.random() > heat) continue;
            spawn(element, ring[index]!, heat);
            made++;
          }
        }
        timer = window.setTimeout(tick, steady.everyMs * between(0.8, 1.2));
      };
      tick();
    });
    return () => {
      stopped = true;
      observer.disconnect();
      window.clearTimeout(timer);
      element.replaceChildren();
    };
  }, [layer, url, steady, spawn]);
}

function particle(
  layer: HTMLElement,
  className: string,
  point: { x: number; y: number },
  style: Record<string, string>,
) {
  const element = document.createElement("span");
  element.className = className;
  element.style.left = `${point.x * 100}%`;
  element.style.top = `${point.y * 100}%`;
  for (const [name, value] of Object.entries(style)) element.style.setProperty(name, value);
  element.addEventListener("animationend", () => element.remove(), { once: true });
  layer.appendChild(element);
}

// Smoke -------------------------------------------------------------------------

const smokeSteady: Steady = { everyMs: 210, perTick: 1 };
const spawnSmoke: Spawn = (layer, point, heat) => {
  // Up off the top; off the sides mostly up, drifting a little outwards.
  const toward = upAndOut(point, 2.2);
  const rise = between(20, 32) * (0.7 + heat * 0.5);
  particle(layer, "avatar-smoke", point, {
    "--size": `${between(7, 11) + heat * 5}%`,
    "--life": `${between(2400, 3600)}ms`,
    "--peak": `${(0.35 + heat * 0.35).toFixed(2)}`,
    // Where it drifts to: translate % of the puff itself (about 1/9 of the frame).
    "--dx": `${(toward.x * rise + between(-3, 3)) * 9}%`,
    "--dy": `${(toward.y * rise - between(3, 8)) * 9}%`,
  });
};

/** The frame smokes all the time: off the sides slightly outwards and upwards, off the top straight up. */
export function FrameSmoke({ url, color, width }: { url: string; color: string; width: string }) {
  const layer = useRef<HTMLSpanElement>(null);
  useSteadyParticles(layer, url, smokeSteady, spawnSmoke);
  return (
    <span
      ref={layer}
      className="avatar-fire"
      aria-hidden="true"
      style={{ width, "--smoke": color } as CSSProperties}
    />
  );
}
