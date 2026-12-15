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

export function useBottomViewport() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const root = document.documentElement;
    const update = () => {
      const field = document.activeElement?.matches("textarea, [contenteditable=true], input:not([type]), input[type=search], input[type=text], input[type=email], input[type=tel], input[type=password], input[type=number], input[type=url]");
      const keyboard = field && viewport.scale === 1 && window.innerHeight - viewport.height > 120;
      root.toggleAttribute("data-exm-keyboard", Boolean(keyboard));
    };
    viewport.addEventListener("resize", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();
    return () => {
      viewport.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      root.removeAttribute("data-exm-keyboard");
    };
  }, []);
}
