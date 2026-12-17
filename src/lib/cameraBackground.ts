// "Tło kamery": what a person shows behind themselves — nothing, a light or
// strong blur, or a picture. The person stays sharp (silhouette recognition in
// cameraBackgroundEngine.ts); the real background never leaves the device.

export type CameraBackgroundKind = "none" | "blur-light" | "blur-strong" | "image";
export interface CameraBackground { kind: CameraBackgroundKind; imageId?: string }
export const NO_BACKGROUND: CameraBackground = { kind: "none" };

export const BACKGROUND_KINDS: { kind: Exclude<CameraBackgroundKind, "image">; label: string; hint: string }[] = [
  { kind: "none", label: "Bez zmian", hint: "Zwykły obraz z kamery" },
  { kind: "blur-light", label: "Lekkie rozmycie", hint: "Tło widać, ale nieostro" },
  { kind: "blur-strong", label: "Mocne rozmycie", hint: "Tła nie da się rozpoznać" },
];

/** Pictures shipped with the app (public/v2/tlo). */
export const PRESET_BACKGROUNDS = [
  { id: "preset:biuro", name: "Jasne biuro", file: "biuro.jpg" },
  { id: "preset:sciana", name: "Neutralna ściana", file: "sciana.jpg" },
  { id: "preset:blekit", name: "Barwy EQApp", file: "blekit.jpg" },
] as const;

/** A company picture added by an administrator (app_settings V2_CAMERA_BACKGROUNDS). */
export interface CompanyBackground { id: string; name: string; url: string }
export const COMPANY_BACKGROUNDS_KEY = "V2_CAMERA_BACKGROUNDS";
export const OWN_IMAGE_ID = "own";

export const companyImageId = (id: string) => `company:${id}`;

/** The saved setting is either the plain company list (older saves) or { items, presets }. */
const itemsOf = (raw: unknown): unknown => (raw && !Array.isArray(raw) && typeof raw === "object" ? (raw as any).items : raw);

/** Only well-formed entries of the saved company list are offered. */
export const readCompanyBackgrounds = (raw: unknown): CompanyBackground[] => {
  const list = itemsOf(raw);
  return Array.isArray(list)
    ? list
        .filter((x): x is CompanyBackground => !!x && typeof x.id === "string" && typeof x.url === "string" && !!x.url)
        .map((x) => ({ id: x.id, name: typeof x.name === "string" && x.name.trim() ? x.name.trim() : "Tło firmowe", url: x.url }))
    : [];
};

/** What an administrator changed in a picture shipped with the app: hidden, or replaced by an own picture. */
export interface PresetChange { hidden?: boolean; url?: string; name?: string }
export type PresetChanges = Record<string, PresetChange>;

/** Changes to the shipped pictures; unknown ids and empty entries are dropped. */
export const readPresetChanges = (raw: unknown): PresetChanges => {
  const saved = raw && !Array.isArray(raw) && typeof raw === "object" ? (raw as any).presets : null;
  const out: PresetChanges = {};
  if (!saved || typeof saved !== "object") return out;
  for (const p of PRESET_BACKGROUNDS) {
    const c = saved[p.id];
    if (!c || typeof c !== "object") continue;
    const change: PresetChange = {};
    if (c.hidden === true) change.hidden = true;
    if (typeof c.url === "string" && c.url) change.url = c.url;
    if (typeof c.name === "string" && c.name.trim()) change.name = c.name.trim();
    if (Object.keys(change).length) out[p.id] = change;
  }
  return out;
};

/** The shipped pictures as people see them: hidden ones left out, replaced ones with the administrator's picture. */
export const offeredPresets = (changes: PresetChanges, base = "/"): { id: string; name: string; url: string }[] =>
  PRESET_BACKGROUNDS.filter((p) => !changes[p.id]?.hidden).map((p) => ({
    id: p.id,
    name: changes[p.id]?.name || p.name,
    url: changes[p.id]?.url || `${base}v2/tlo/${p.file}`,
  }));

/** What is saved: the plain list while the shipped pictures are untouched (older app versions read it), otherwise both. */
export const backgroundSettingValue = (company: CompanyBackground[], changes: PresetChanges): unknown =>
  Object.keys(readPresetChanges({ presets: changes })).length ? { items: company, presets: readPresetChanges({ presets: changes }) } : company;

/** Address of the picture for a choice; null when it is not a picture or is no longer offered. */
export const imageUrlFor = (imageId: string | undefined, company: CompanyBackground[], ownUrl: string | null, base = "/", changes: PresetChanges = {}): string | null => {
  if (!imageId) return null;
  if (imageId === OWN_IMAGE_ID) return ownUrl;
  if (PRESET_BACKGROUNDS.some((p) => p.id === imageId)) return offeredPresets(changes, base).find((p) => p.id === imageId)?.url ?? null;
  return company.find((c) => companyImageId(c.id) === imageId)?.url ?? null;
};

/** A saved choice whose picture disappeared (removed company picture, cleared device) falls back to the plain camera. */
export const usableChoice = (choice: CameraBackground, imageUrl: string | null): CameraBackground =>
  choice.kind === "image" && !imageUrl ? NO_BACKGROUND : choice;

// ── Own picture ──
export const OWN_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const OWN_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** null = accepted; otherwise the reason shown to the person. */
export const ownImageProblem = (file: { type: string; size: number }): string | null =>
  !OWN_IMAGE_TYPES.includes(file.type) ? "Wybierz obraz JPG, PNG lub WebP."
    : file.size > OWN_IMAGE_MAX_BYTES ? "Obraz jest za duży — najwyżej 10 MB."
    : null;

// ── Picture maths ──
/** How much the frame is shrunk before being stretched back: the smaller the copy, the stronger the blur. */
export const blurWidth = (kind: CameraBackgroundKind): number => (kind === "blur-strong" ? 24 : kind === "blur-light" ? 80 : 0);

/** Output frame: the camera's shape, at most 640 wide (the work is done on the person's device). */
export const outputSize = (width: number, height: number, maxWidth = 640) => {
  if (!width || !height) return { width: maxWidth, height: Math.round((maxWidth * 9) / 16) };
  const w = Math.min(width, maxWidth);
  return { width: w, height: Math.round((w * height) / width) };
};

/** Source rectangle that fills the frame without distortion (like CSS "cover"). */
export const coverRect = (srcW: number, srcH: number, dstW: number, dstH: number) => {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const w = dstW / scale, h = dstH / scale;
  return { sx: (srcW - w) / 2, sy: (srcH - h) / 2, sw: w, sh: h };
};

/**
 * Smooths the silhouette so its outline is not stair-stepped: each point is first mixed with the previous
 * frame (`state`, kept between frames; the outline stops flickering), then averaged with its neighbours.
 * `out` receives the result; `tmp` is scratch space. All arrays hold width × height values.
 */
export const softenMask = (
  confidence: ArrayLike<number>, state: Float32Array, width: number, height: number,
  out: Float32Array, tmp: Float32Array, fresh: boolean, radius = 2, keep = 0.3,
): Float32Array => {
  const n = width * height;
  for (let i = 0; i < n; i++) state[i] = fresh ? confidence[i] : confidence[i] * (1 - keep) + state[i] * keep;
  const span = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += state[row + Math.min(width - 1, Math.max(0, x + k))];
      tmp[row + x] = sum / span;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += tmp[Math.min(height - 1, Math.max(0, y + k)) * width + x];
      out[y * width + x] = sum / span;
    }
  }
  return out;
};

/** Mask opacity of one point: clearly background → 0, clearly person → 255, a wide soft edge between. */
export const maskAlpha = (confidence: number, low = 0.15, high = 0.85): number => {
  if (confidence <= low) return 0;
  if (confidence >= high) return 255;
  const t = (confidence - low) / (high - low);
  return Math.round(t * t * (3 - 2 * t) * 255);
};

/**
 * Size of the picture handed to the silhouette model. The model answers with a mask as large as its input,
 * so a full HD camera frame made every step (reading it back, smoothing the mask) several times slower.
 */
export const segmentSize = (width: number, height: number, maxWidth = 256) => {
  if (!width || !height) return { width: maxWidth, height: Math.round((maxWidth * 9) / 16) };
  const w = Math.min(width, maxWidth);
  return { width: w, height: Math.max(1, Math.round((w * height) / width)) };
};

// ── Giving up on a slow device ──
export const MIN_FPS = 8;
/** Two measured windows in a row below the minimum: the device cannot keep up. */
export const shouldGiveUp = (fpsWindows: number[], min = MIN_FPS): boolean =>
  fpsWindows.length >= 2 && fpsWindows.slice(-2).every((fps) => fps < min);

/** Frames in a row that failed with an error before the background is switched off (a fault, not a slow device). */
export const FRAME_ERROR_LIMIT = 12;
export type BackgroundStep = "keep" | "lighter" | "give-up";
/** Too slow twice in a row: first the lighter mode (silhouette every second frame), only then the plain camera. */
export const nextBackgroundStep = (fpsWindows: number[], light: boolean): BackgroundStep =>
  !shouldGiveUp(fpsWindows) ? "keep" : light ? "give-up" : "lighter";
export type GiveUpReason = "slow" | "error";
/** What the person reads when the background is switched off by the app. */
export const giveUpText = (reason: GiveUpReason): string =>
  reason === "error"
    ? "Zmiana tła nie działa w tej przeglądarce — obraz pozostaje ukryty. Możesz wybrać inne tło lub wyłączyć efekt."
    : "To urządzenie nie nadąża ze zmianą tła — obraz pozostaje ukryty. Możesz wybrać inne tło lub wyłączyć efekt.";

// ── Remembering the choice on this device ──
const KEY = "exmortis-camera-background";
export const parseChoice = (raw: string | null): CameraBackground => {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && ["blur-light", "blur-strong"].includes(v.kind)) return { kind: v.kind };
    if (v && v.kind === "image" && typeof v.imageId === "string" && v.imageId) return { kind: "image", imageId: v.imageId };
  } catch { /* unreadable → plain camera */ }
  return NO_BACKGROUND;
};
export const loadChoice = (): CameraBackground => {
  try { return parseChoice(localStorage.getItem(KEY)); } catch { return NO_BACKGROUND; }
};
/** Fired on this page whenever the choice or the own picture changes, so every open picker and the room follow. */
export const BACKGROUND_CHANGED = "exmortis-camera-background-changed";
export const announceChange = () => { try { window.dispatchEvent(new Event(BACKGROUND_CHANGED)); } catch { /* no window */ } };
export const saveChoice = (choice: CameraBackground) => {
  try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch { /* private mode */ }
  announceChange();
};

export const sameChoice = (a: CameraBackground, b: CameraBackground) => a.kind === b.kind && (a.imageId || "") === (b.imageId || "");
