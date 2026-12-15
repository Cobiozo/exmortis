import { useLayoutEffect, useSyncExternalStore } from "react";

const bars = new Map();
const listeners = new Set();
let offerVisible = false;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function apply() {
  const heights = { offer: 0, navigation: 0, player: 0, cookies: 0 };
  for (const { slot, height } of bars.values()) {
    heights[slot] = Math.max(heights[slot], height);
  }
  const base = Math.max(heights.offer, heights.navigation);
  const css = document.documentElement.style;
  css.setProperty("--exm-bottom-bar", `${base}px`);
  css.setProperty("--exm-player-h", `${heights.player}px`);
  css.setProperty("--exm-control-stack", `${base + heights.player}px`);
  css.setProperty("--exm-bottom-stack", `${base + heights.player + heights.cookies}px`);
  const visible = heights.offer > 0;
  if (visible !== offerVisible) {
    offerVisible = visible;
    listeners.forEach((listener) => listener());
  }
}

export function useOfferBarVisible() {
  return useSyncExternalStore(subscribe, () => offerVisible, () => false);
}

export function useBottomBar(ref, slot = "offer", enabled = true) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return undefined;
    const update = () => {
      bars.set(element, { slot, height: element.offsetHeight });
      apply();
    };
    update();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      bars.delete(element);
      apply();
    };
  }, [ref, slot, enabled]);
}
