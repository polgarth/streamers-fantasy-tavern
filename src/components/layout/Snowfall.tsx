import { useEffect, useRef } from "react";
import { flakeCount, useSnow } from "@/lib/snow";

type Flake = {
  x: number;
  y: number;
  /** 0 = far away (small, slow, faint) … 1 = close. */
  depth: number;
  phase: number;
};

const newFlake = (width: number, height: number): Flake => ({
  x: Math.random() * width,
  y: Math.random() * height,
  depth: Math.random() ** 2,
  phase: Math.random() * Math.PI * 2,
});

/** Subtle seasonal snow over the page: under the header and dialogs, and never in the way of clicks. */
export function Snowfall() {
  return useSnow() === "on" ? <SnowCanvas /> : null;
}

function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas!.clientWidth;
      height = canvas!.clientHeight;
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      context!.fillStyle = "#eef5ff";
      const count = flakeCount(width, height);
      // Keep the flakes already falling: phones resize whenever the address bar hides.
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(newFlake(width, height));
    }

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      // The browser stops frames in hidden tabs; don't let flakes jump on return.
      const seconds = Math.min((now - last) / 1000, 0.1);
      last = now;
      context!.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        const radius = 1 + flake.depth * 2;
        flake.y += (14 + flake.depth * 26) * seconds;
        flake.x += Math.sin(now / 2600 + flake.phase) * (4 + flake.depth * 6) * seconds;
        if (flake.y - radius > height) {
          flake.y = -radius;
          flake.x = Math.random() * width;
        }
        context!.globalAlpha = 0.25 + flake.depth * 0.35;
        context!.beginPath();
        context!.arc(flake.x, flake.y, radius, 0, Math.PI * 2);
        context!.fill();
      }
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frame = requestAnimationFrame((now) => {
      last = now;
      draw(now);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-snowfall
      className="pointer-events-none fixed inset-0 z-40 size-full animate-in fade-in duration-1000 print:hidden"
    />
  );
}
