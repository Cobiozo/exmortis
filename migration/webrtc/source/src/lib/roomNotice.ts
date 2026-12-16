// Browser warning above the meeting room: closed once, it stays closed on this device.

export const BROWSER_WARNING_KEY = "eq-room-browser-warning-closed";
/** On a phone the warning folds by itself after this long (not remembered). */
export const BROWSER_WARNING_PHONE_MS = 15_000;

export const browserWarningClosed = (): boolean => {
  try { return localStorage.getItem(BROWSER_WARNING_KEY) === "1"; } catch { return false; }
};
export const saveBrowserWarningClosed = () => {
  try { localStorage.setItem(BROWSER_WARNING_KEY, "1"); } catch { /* private mode */ }
};
