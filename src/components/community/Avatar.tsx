import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { avatarRing } from "@/lib/avatar-ring";
import { framePath, frameScale, frameUrl, type FramePicture } from "@/lib/frames";
import { frameMask } from "@/lib/frame-mask";
import type { Author } from "@/lib/community-types";
import { FrameLightning } from "@/components/community/FrameLightning";
import { FrameSmoke } from "@/components/community/FrameFire";
import { shownColour, shownEffect, type FrameEffect } from "@/lib/frames";

// Where sparkles appear around a frame: angle in degrees, distance from the
// centre (share of the frame's width), delay and length of one cycle in seconds.
const sparks = [
  [-60, 0.44, 0, 3.4],
  [10, 0.46, 1.3, 4.1],
  [70, 0.43, 2.4, 3.7],
  [130, 0.45, 0.7, 4.4],
  [190, 0.44, 1.9, 3.2],
  [235, 0.46, 3.1, 4.6],
  [290, 0.42, 2.8, 3.9],
  [160, 0.47, 3.8, 4.2],
] as const;

// Glitch bands: left edge and width (shares of the frame's width), delay and
// length of one cycle in seconds, and how far the torn strip jumps (share of
// the avatar's height). Different lengths keep them out of step, so the
// glitches show up in different places.
const glitchBands = [
  [0.17, 0.07, 0.6, 3.7, -0.07],
  [0.4, 0.12, 2.2, 4.9, 0.05],
  [0.62, 0.05, 1.3, 5.6, -0.04],
  [0.77, 0.09, 3.4, 4.3, 0.08],
  [0.29, 0.04, 4.6, 6.4, 0.04],
] as const;

/** The shape of the inside of a frame, worked out in the browser after the first render. */
function useFrameMask(url: string | null) {
  const [mask, setMask] = useState<{ url: string; mask: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let current = true;
    void frameMask(url).then((value) => {
      if (current) setMask({ url, mask: value });
    });
    return () => {
      current = false;
    };
  }, [url]);
  return mask && mask.url === url ? mask.mask : null;
}

/**
 * A member's picture, or their initials, with the ring for their role. If they
 * wear an avatar frame, the ring is replaced by the frame and the picture fills
 * the whole inside of the frame. `sparkle` turns on the frame's effect
 * (sparkles, glitch, lightning, aurora or smoke) where the avatar is large enough to show it (profiles,
 * posts and replies), if the worn frame comes with effects.
 */
export function Avatar({
  author,
  name,
  className,
  sparkle = false,
}: {
  author?: Author | undefined;
  name?: string;
  className?: string;
  sparkle?: boolean;
}) {
  const displayName = name ?? author?.display_name ?? "The Crystal Tavern";
  const ring = avatarRing(author);
  const title = ring?.label;
  const worn = author?.frame?.frame ? { ...author.frame, frame: author.frame.frame } : null;
  const url = worn ? frameUrl(framePath(worn)) : null;
  const mask = useFrameMask(url);

  if (!worn || !url) {
    const border = ring ? ring.className : "border border-primary/40";
    return author?.avatar_url ? (
      <img
        src={author.avatar_url}
        alt=""
        title={title}
        className={cn("size-10 shrink-0 rounded-full object-cover", border, className)}
      />
    ) : (
      <span
        title={title}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xs font-bold text-primary",
          border,
          className,
        )}
        aria-hidden="true"
      >
        {initials(displayName)}
      </span>
    );
  }

  const scale = frameScale(worn.frame.hole);
  const width = `${scale * 100}%`;
  // Until the frame's inside is known (and if it can't be found), a circle that
  // fills the frame's round middle; then the exact shape of the inside.
  const fill: CSSProperties = mask
    ? {
        width,
        maskImage: `url(${mask})`,
        WebkitMaskImage: `url(${mask})`,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
      }
    : { width: "100%", borderRadius: "9999px" };
  const layers = (
    <>
      <span className="avatar-frame-fill" style={fill} aria-hidden="true">
        {author?.avatar_url ? (
          <img src={author.avatar_url} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center bg-secondary font-display font-bold text-primary">
            {initials(displayName)}
          </span>
        )}
      </span>
      <img
        src={url}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        draggable={false}
        className="avatar-frame"
        style={{ width }}
      />
    </>
  );
  const chosen = shownEffect(worn.effect_choice, worn.frame.effect, worn.legendary ?? false);
  const picture = {
    ...worn.frame,
    spark_color: shownColour(worn.effect_color, worn.frame.spark_color),
  };
  const effect: FrameEffect | null = sparkle && worn.effects ? chosen : null;
  return (
    <span
      title={title}
      className={cn("relative isolate inline-flex size-10 shrink-0 text-xs", className)}
    >
      {effect === "aurora" && <FrameAurora url={url} color={picture.spark_color} width={width} />}
      {effect === "runes" && <FrameRunes color={picture.spark_color} width={width} />}
      {layers}
      {effect === "sparkles" && <FrameSparks picture={picture} width={width} />}
      {effect === "glitch" && (
        <FrameGlitch picture={picture} scale={scale}>
          {layers}
        </FrameGlitch>
      )}
      {effect === "lightning" && (
        <FrameLightning url={url} color={picture.spark_color} width={width} />
      )}
      {effect === "smoke" && <FrameSmoke url={url} color={picture.spark_color} width={width} />}
      {effect === "crystals" && <FrameCrystals color={picture.spark_color} width={width} />}
    </span>
  );
}

/**
 * Film-style glitch: for a moment, narrow vertical strips of the avatar (the
 * picture and the frame) jump up or down, tinted green, with a thin neon edge in
 * the frame's colour. Each strip holds a copy of the avatar lined up with the
 * real one, so only the strip appears torn.
 */
function FrameGlitch({
  picture,
  scale,
  children,
}: {
  picture: FramePicture;
  scale: number;
  children: ReactNode;
}) {
  // Strips are placed in the avatar's own box (100% = the picture), and reach
  // over the whole frame, which overhangs it by `scale`.
  const top = 50 - scale * 50;
  const height = scale * 100;
  return (
    <span
      className="avatar-glitch"
      aria-hidden="true"
      style={{ "--neon": picture.spark_color } as CSSProperties}
    >
      {glitchBands.map(([start, share, delay, duration, jump]) => {
        const left = 50 + (start - 0.5) * scale * 100;
        const width = share * scale * 100;
        return (
          <span
            key={start}
            className="avatar-glitch-band"
            style={
              {
                left: `${left}%`,
                width: `${width}%`,
                top: `${top}%`,
                height: `${height}%`,
                "--glitch-delay": `${delay}s`,
                "--glitch-length": `${duration}s`,
                "--glitch-jump": `${jump * 100}%`,
              } as CSSProperties
            }
          >
            <span
              className="avatar-glitch-copy"
              style={{
                left: `${(-left / width) * 100}%`,
                width: `${(100 / width) * 100}%`,
                top: `${(-top / height) * 100}%`,
                height: `${(100 / height) * 100}%`,
              }}
            >
              {children}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Aurora: a neon glow behind the frame, all the way round, in the frame's own
 * shape. Three blurred layers in shades of the colour fade in and out at
 * different, uneven rhythms, so the glow shimmers like the northern lights.
 * Drawn behind the picture, so it only shows around the outside. Plain CSS:
 * only opacity changes, which the browser handles cheaply.
 */
function FrameAurora({ url, color, width }: { url: string; color: string; width: string }) {
  const mask = `url("${url}")`;
  return (
    <span
      className="avatar-aurora"
      aria-hidden="true"
      style={{ width, "--aurora": color } as CSSProperties}
    >
      {[1, 2, 3].map((layer) => (
        <span key={layer} className={`avatar-aurora-layer avatar-aurora-${layer}`}>
          <span
            className="avatar-aurora-light"
            style={{ maskImage: mask, WebkitMaskImage: mask }}
          />
        </span>
      ))}
    </span>
  );
}

// Elder Futhark runes, drawn as strokes in a 4 × 6 box.
const runePaths = [
  "M1 0V6M1 2L3.5 .5M1 3.5L3.5 2",
  "M.8 6V0L3.2 1.5V6",
  "M1 0V6M1 1.5L3 3L1 4.5",
  "M1 0V6M1 .5L3.2 2M1 2.5L3.2 4",
  "M1 0V6M1 0L3 1.5L1 3L3 6",
  "M3 0L1 3L3 6",
  "M.5 .5L3.5 5.5M3.5 .5L.5 5.5",
  "M1 0V6M1 0L3 1.5L1 3",
  "M1 0V6M3 0V6M1 2L3 4",
  "M2 0V6M.8 2.2L3.2 3.8",
  "M2 0V6",
  "M1.8 .5L.6 2L1.8 3.5M2.2 2.5L3.4 4L2.2 5.5",
];
// When each rune flares up (seconds into its cycle) and how long its cycle is.
const runeFlares = [
  [0.4, 6.1],
  [3.9, 7.3],
  [1.7, 5.4],
  [5.2, 8.2],
  [2.6, 6.7],
  [0.9, 7.9],
  [4.4, 5.8],
  [3.1, 8.6],
  [6.3, 7.1],
  [1.2, 6.4],
  [5.7, 9.1],
  [2.2, 5.1],
] as const;

/**
 * Legendary: a magic circle of runes behind the frame, a little larger than
 * it, turning slowly; now and then single runes flare up. Plain CSS: the ring
 * only rotates and the runes only change opacity.
 */
function FrameRunes({ color, width }: { color: string; width: string }) {
  return (
    <span
      className="avatar-runes"
      aria-hidden="true"
      style={{ width, "--rune": color } as CSSProperties}
    >
      <svg viewBox="0 0 100 100" className="avatar-runes-ring">
        <circle cx="50" cy="50" r="48.5" className="avatar-runes-line" />
        <circle cx="50" cy="50" r="40" className="avatar-runes-line" />
        {runePaths.map((path, index) => (
          <g key={path} transform={`rotate(${index * 30} 50 50) translate(48 2.6)`}>
            <path
              d={path}
              className="avatar-rune"
              style={{
                animationDelay: `-${runeFlares[index]![0]}s`,
                animationDuration: `${runeFlares[index]![1]}s`,
              }}
            />
          </g>
        ))}
      </svg>
    </span>
  );
}

/**
 * Legendary: four small crystals orbiting the avatar on a flat ellipse,
 * bigger and in front when passing below it, smaller and behind it above.
 * Plain CSS: each crystal only moves (two eased back-and-forth motions make
 * the ellipse) and scales.
 */
function FrameCrystals({ color, width }: { color: string; width: string }) {
  const period = 9;
  return (
    <>
      {[0, 1, 2, 3].map((index) => {
        const delay = { animationDelay: `${-(index * period) / 4}s` };
        return (
          <span
            key={index}
            className="avatar-crystal-y"
            aria-hidden="true"
            style={{ width, "--crystal": color, ...delay } as CSSProperties}
          >
            <span
              className="avatar-crystal-x"
              style={{ animationDelay: `${-(index * period) / 4 - period / 4}s` }}
            >
              <svg viewBox="0 0 10 16" className="avatar-crystal" style={delay}>
                <polygon points="5,0 1,5 5,16" className="avatar-crystal-dark" />
                <polygon points="5,0 9,5 5,16" className="avatar-crystal-light" />
                <polygon points="5,0 1,5 5,6.5 9,5" className="avatar-crystal-top" />
              </svg>
            </span>
          </span>
        );
      })}
    </>
  );
}

function FrameSparks({ picture, width }: { picture: FramePicture; width: string }) {
  return (
    <span
      className="avatar-sparks"
      aria-hidden="true"
      style={{ width, "--spark": picture.spark_color } as CSSProperties}
    >
      {sparks.map(([angle, distance, delay, duration]) => {
        const radians = (angle * Math.PI) / 180;
        return (
          <span
            key={angle}
            className="avatar-spark"
            style={{
              left: `${50 + distance * 100 * Math.cos(radians)}%`,
              top: `${50 + distance * 100 * Math.sin(radians)}%`,
              animationDelay: `${delay}s`,
              animationDuration: `${duration}s`,
            }}
          />
        );
      })}
    </span>
  );
}
