// Draws the camera picture with a changed background: the person is cut out
// with the silhouette model and laid over a blurred frame or a chosen picture.
// Everything runs on the person's device; the result is an ordinary video track.
import { blurWidth, coverRect, FRAME_ERROR_LIMIT, maskAlpha, nextBackgroundStep, outputSize, segmentSize, softenMask, type CameraBackground, type GiveUpReason } from "./cameraBackground";

const base = () => (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
// 17.12.2026: plik .wasm (ok. 15 MB) przekracza limit 5 MB na plik przy wdrożeniu (CodeMindAI), więc binarka idzie
// z jsDelivr w wersji zgodnej z package.json; mały loader .js zostaje u nas (v2/tlo/wasm). Przy aktualizacji
// @mediapipe/tasks-vision zmień też MEDIAPIPE_VERSION (vite.config.js pilnuje zgodności przy budowaniu).
export const MEDIAPIPE_VERSION = "1.4.0";
const WASM_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

let segmenterPromise: Promise<any> | null = null;
/** Loaded once and only when somebody switches a background on (files come from the app's own address). */
const loadSegmenter = () =>
  (segmenterPromise ??= (async () => {
    const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = {
      wasmLoaderPath: `${base()}v2/tlo/wasm/vision_wasm_internal.js`,
      wasmBinaryPath: `${WASM_CDN}/vision_wasm_internal.wasm`,
    };
    const make = (delegate: "GPU" | "CPU") =>
      ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${base()}v2/tlo/selfie_segmenter.tflite`, delegate },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    // The mask is read back as numbers for every frame; on the graphics card that read-back stalls,
    // so the small silhouette model runs on the processor, with the graphics card only as a fallback.
    try { return await make("CPU"); } catch { return await make("GPU"); }
  })().catch((e) => { segmenterPromise = null; throw e; }));

let lastStamp = 0;
const nextStamp = () => (lastStamp = Math.max(lastStamp + 1, performance.now()));

export const backgroundSupported = () =>
  typeof document !== "undefined" && typeof HTMLCanvasElement !== "undefined" &&
  typeof (HTMLCanvasElement.prototype as any).captureStream === "function" && typeof WebAssembly !== "undefined";

export interface BackgroundEngine {
  /** The processed picture, sent and shown instead of the camera track. */
  track: MediaStreamTrack;
  setChoice: (choice: CameraBackground, image: CanvasImageSource | null) => void;
  stop: () => void;
}

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
};

export async function startBackgroundEngine(raw: MediaStreamTrack, opts: { onGiveUp: (reason: GiveUpReason, detail: string) => void }): Promise<BackgroundEngine> {
  const segmenter = await loadSegmenter();

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  // iPhones decode a camera picture reliably only for an element that is on the page
  video.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
  document.body.appendChild(video);
  video.srcObject = new MediaStream([raw]);
  await new Promise<void>((resolve) => {
    if (video.readyState >= 1) return resolve();
    video.onloadedmetadata = () => resolve();
    setTimeout(resolve, 3000);
  });
  await video.play().catch(() => {});

  const settings = raw.getSettings();
  const { width: W, height: H } = outputSize(video.videoWidth || settings.width || 0, video.videoHeight || settings.height || 0);
  const out = canvasOf(W, H);
  const person = canvasOf(W, H);
  const outCtx = out.getContext("2d")!;
  const personCtx = person.getContext("2d")!;
  // The silhouette model gets a small copy of the frame: its mask is as large as its input (segmentSize)
  const seg = segmentSize(W, H);
  const segCanvas = canvasOf(seg.width, seg.height);
  const segCtx = segCanvas.getContext("2d")!;
  let light = false, frameNo = 0, errorsInRow = 0, lastError = "", gaveUp = false;
  let small = canvasOf(1, 1), mid = canvasOf(1, 1), maskCanvas = canvasOf(1, 1);
  let maskImage: ImageData | null = null;
  // Silhouette smoothing between frames and across neighbouring points (softenMask)
  let maskState = new Float32Array(0), maskSoft = new Float32Array(0), maskTmp = new Float32Array(0);
  let maskFresh = true;

  let choice: CameraBackground = { kind: "blur-strong" };
  let image: CanvasImageSource | null = null;
  let stopped = false;
  let lastDraw = 0;
  let frames = 0;
  let windowStart = performance.now();
  const windows: number[] = [];

  const drawBackground = () => {
    outCtx.globalCompositeOperation = "source-over";
    if (choice.kind === "image" && image) {
      const iw = (image as any).width || (image as any).videoWidth || W;
      const ih = (image as any).height || (image as any).videoHeight || H;
      const r = coverRect(iw, ih, W, H);
      outCtx.drawImage(image, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
      return;
    }
    // Blur without canvas filters (not available on older iPhones): shrink, then stretch back in two steps
    const bw = blurWidth(choice.kind) || W;
    const bh = Math.max(1, Math.round((bw * H) / W));
    if (small.width !== bw || small.height !== bh) { small = canvasOf(bw, bh); mid = canvasOf(Math.min(W, bw * 4), Math.min(H, bh * 4)); }
    const sctx = small.getContext("2d")!, mctx = mid.getContext("2d")!;
    sctx.imageSmoothingQuality = "high"; mctx.imageSmoothingQuality = "high"; outCtx.imageSmoothingQuality = "high";
    sctx.drawImage(video, 0, 0, bw, bh);
    mctx.drawImage(small, 0, 0, mid.width, mid.height);
    outCtx.drawImage(mid, 0, 0, W, H);
  };

  const drawFrame = () => {
    if (!raw.enabled || raw.readyState !== "live" || video.readyState < 2) {
      outCtx.globalCompositeOperation = "source-over";
      outCtx.fillStyle = "#000";
      outCtx.fillRect(0, 0, W, H);
      return false;
    }
    if (choice.kind === "none") { maskFresh = true; outCtx.globalCompositeOperation = "source-over"; outCtx.drawImage(video, 0, 0, W, H); return false; }

    // Lighter mode: the silhouette is worked out for every second frame and reused in between
    frameNo++;
    if (!light || frameNo % 2 === 0 || !maskImage) {
      segCtx.drawImage(video, 0, 0, seg.width, seg.height);
      const result = segmenter.segmentForVideo(segCanvas, nextStamp());
      const masks = result?.confidenceMasks;
      const mask = masks?.[masks.length > 1 ? 1 : 0];
      if (!mask) { outCtx.fillStyle = "#000"; outCtx.fillRect(0, 0, W, H); result?.close?.(); return true; }
      const mw = mask.width, mh = mask.height;
      const values: Float32Array = mask.getAsFloat32Array();
      if (!maskImage || maskCanvas.width !== mw || maskCanvas.height !== mh) {
        maskCanvas = canvasOf(mw, mh);
        maskImage = new ImageData(mw, mh);
      }
      if (maskState.length !== values.length) {
        maskState = new Float32Array(values.length); maskSoft = new Float32Array(values.length); maskTmp = new Float32Array(values.length);
        maskFresh = true;
      }
      const soft = softenMask(values, maskState, mw, mh, maskSoft, maskTmp, maskFresh);
      maskFresh = false;
      const px = maskImage.data;
      for (let i = 0; i < soft.length; i++) px[i * 4 + 3] = maskAlpha(soft[i]);
      maskCanvas.getContext("2d")!.putImageData(maskImage, 0, 0);
      result.close?.();
    }

    // The person only: the stretched mask keeps what lies under it from the camera frame
    personCtx.globalCompositeOperation = "source-over";
    personCtx.clearRect(0, 0, W, H);
    personCtx.imageSmoothingQuality = "high";
    personCtx.drawImage(maskCanvas, 0, 0, W, H);
    personCtx.globalCompositeOperation = "source-in";
    personCtx.drawImage(video, 0, 0, W, H);

    drawBackground();
    outCtx.drawImage(person, 0, 0);
    return true;
  };

  const tick = () => {
    if (stopped) return;
    const now = performance.now();
    if (now - lastDraw >= 38) {
      lastDraw = now;
      let worked = false;
      try { worked = drawFrame(); errorsInRow = 0; }
      catch (e) {
        // A frame that fails is a fault of this browser, never "a slow device"
        errorsInRow++;
        lastError = String((e as any)?.message || e).slice(0, 120);
        if (errorsInRow === 1) console.warn("[camera background] frame failed", e);
        try { outCtx.globalCompositeOperation = "source-over"; outCtx.fillStyle = "#000"; outCtx.fillRect(0, 0, W, H); } catch { /* nothing to draw on */ }
        if (errorsInRow >= FRAME_ERROR_LIMIT && !gaveUp) { gaveUp = true; opts.onGiveUp("error", lastError); }
      }
      // Speed is judged only while the page is visible, the camera is on and frames do not fail
      if (worked && document.visibilityState === "visible") frames++;
      if (now - windowStart >= 4000) {
        const judged = document.visibilityState === "visible" && raw.enabled && raw.readyState === "live" && video.readyState >= 2 && choice.kind !== "none" && errorsInRow === 0;
        if (judged) {
          const fps = (frames * 1000) / (now - windowStart);
          windows.push(fps);
          const step = nextBackgroundStep(windows, light);
          if (step === "lighter") { light = true; windows.length = 0; }
          else if (step === "give-up" && !gaveUp) { gaveUp = true; opts.onGiveUp("slow", `${fps.toFixed(1)} kl./s`); }
        }
        frames = 0; windowStart = now;
      }
    }
    schedule();
  };
  // EXLIVE (19.12.2026): klatki z requestVideoFrameCallback, ale zawsze z zapasowym zegarem. Ukryty (1 px, opacity 0)
  // element wideo bywa przez przeglądarkę pomijany przy składaniu obrazu — wtedy callback nie przychodzi i podgląd
  // oraz obraz wysyłany zamierały na ostatniej klatce („miniaturka wisi”). Wygrywa to, co przyjdzie pierwsze;
  // drugie jest anulowane, żeby zaległe wywołania się nie mnożyły.
  let rvfcId = 0, timerId = 0, token = 0;
  const schedule = () => {
    const mine = ++token;
    const run = () => {
      if (mine !== token) return;
      token++;
      clearTimeout(timerId);
      if (rvfcId && (video as any).cancelVideoFrameCallback) { try { (video as any).cancelVideoFrameCallback(rvfcId); } catch { /* */ } }
      rvfcId = 0;
      tick();
    };
    const rvfc = (video as any).requestVideoFrameCallback;
    if (typeof rvfc === "function" && raw.enabled) rvfcId = rvfc.call(video, run);
    timerId = window.setTimeout(run, 90);
  };

  outCtx.fillStyle = "#000";
  outCtx.fillRect(0, 0, W, H);
  const track = (out as any).captureStream(24).getVideoTracks()[0] as MediaStreamTrack;
  schedule();

  return {
    track,
    setChoice: (c, img) => {
      // Poprzedni obraz tła zwalniany od razu (wcześniej zostawał w pamięci przy każdej zmianie tła).
      if (image && image !== img && typeof (image as any).close === "function") { try { (image as any).close(); } catch { /* */ } }
      choice = c; image = img; windows.length = 0; frames = 0; windowStart = performance.now(); errorsInRow = 0;
    },
    stop: () => {
      stopped = true;
      token++;
      clearTimeout(timerId);
      if (image && typeof (image as any).close === "function") { try { (image as any).close(); } catch { /* */ } }
      image = null;
      try { track.stop(); } catch { /* already stopped */ }
      video.pause();
      video.srcObject = null;
      video.remove();
    },
  };
}

/** Loads a picture so that it can be drawn into the outgoing frame (fetched as a file, never hot-linked). */
export async function loadBackgroundImage(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`image ${response.status}`);
  return createImageBitmap(await response.blob());
}
