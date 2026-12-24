// Falling snow over Christmas and New Year: when it falls, and the visitor's choice to turn it off.
import { useSyncExternalStore } from "react";

export const snowStorageKey = "crystal-tavern:snow";
const changeEvent = "crystal-tavern:snow-change";

/** 20 December to 6 January, every year, by the visitor's own calendar. */
export function isSnowSeason(date: Date) {
  const day = date.getDate();
  return (date.getMonth() === 11 && day >= 20) || (date.getMonth() === 0 && day <= 6);
}

/** How many flakes fit a screen: sparse on phones, never a blizzard on large monitors. */
export function flakeCount(width: number, height: number) {
  return Math.min(70, Math.max(16, Math.round((width * height) / 22_000)));
}

// Used when storage is blocked: the choice then lasts for this page view.
let turnedOff = false;

function snowOn() {
  try {
    return localStorage.getItem(snowStorageKey) !== "off";
  } catch {
    return !turnedOff;
  }
}

export function setSnow(on: boolean) {
  turnedOff = !on;
  try {
    if (on) localStorage.removeItem(snowStorageKey);
    else localStorage.setItem(snowStorageKey, "off");
  } catch {
    // Storage blocked: see turnedOff.
  }
  window.dispatchEvent(new Event(changeEvent));
}

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribe(listener: () => void) {
  const motion = window.matchMedia(motionQuery);
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);
  motion.addEventListener("change", listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
    motion.removeEventListener("change", listener);
  };
}

function snapshot() {
  if (!isSnowSeason(new Date()) || window.matchMedia(motionQuery).matches) return "none";
  return snowOn() ? "on" : "off";
}

/** "none" out of season, for visitors who prefer reduced motion, and on the server. */
export function useSnow(): "on" | "off" | "none" {
  return useSyncExternalStore(subscribe, snapshot, () => "none");
}
