import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BACKGROUND_CHANGED, announceChange, giveUpText, COMPANY_BACKGROUNDS_KEY, NO_BACKGROUND, OWN_IMAGE_ID, imageUrlFor, loadChoice, ownImageProblem, readCompanyBackgrounds, readPresetChanges, offeredPresets,
  sameChoice, saveChoice, usableChoice, type CameraBackground,
} from "@/lib/cameraBackground";
import { backgroundSupported, loadBackgroundImage, startBackgroundEngine, type BackgroundEngine } from "@/lib/cameraBackgroundEngine";
import { readOwnImage, removeOwnImage, saveOwnImage } from "@/lib/cameraBackgroundStore";
import { useV2Setting } from "@/lib/v2PageSettings";

interface Options {
  /** The camera + microphone stream as the room keeps it (never modified here). */
  stream: MediaStream | null;
  /** Account id, or a stable key for a guest: the own picture is kept per person. */
  userKey: string;
  /**
   * Called with the processed track for sending. `hold` = a background is chosen but its picture is not
   * ready yet: the room must send nothing of the camera meanwhile, so the real background never goes out.
   */
  onTrack?: (track: MediaStreamTrack | null, hold: boolean) => void;
}

const trackKey = (stream: MediaStream | null) => (stream ? stream.getTracks().map((t) => t.id).join(",") : "");

/** "Tło kamery": the person's choice, the processed picture for preview and sending. */
export function useCameraBackground({ stream, userKey, onTrack }: Options) {
  const supported = useMemo(backgroundSupported, []);
  const { value: companyRaw, loading: companyLoading } = useV2Setting<unknown>(COMPANY_BACKGROUNDS_KEY, []);
  const company = useMemo(() => readCompanyBackgrounds(companyRaw), [companyRaw]);
  const presetChanges = useMemo(() => readPresetChanges(companyRaw), [companyRaw]);
  const appBase = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
  /** Pictures shipped with the app, as the administrator left them (hidden ones out, replaced ones swapped). */
  const presets = useMemo(() => offeredPresets(presetChanges, appBase), [presetChanges, appBase]);

  const [choice, setChoice] = useState<CameraBackground>(() => (supported ? loadChoice() : NO_BACKGROUND));
  const [ownUrl, setOwnUrl] = useState<string | null>(null);
  const [ownReady, setOwnReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewStream, setViewStream] = useState<MediaStream | null>(null);
  const engineRef = useRef<BackgroundEngine | null>(null);
  const [engineTick, setEngineTick] = useState(0);
  const onTrackRef = useRef(onTrack);
  onTrackRef.current = onTrack;

  // The check before entering and the room each use this hook: a change made in one reaches the other
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    const onChange = () => { setChoice((prev) => { const next = loadChoice(); return sameChoice(prev, next) ? prev : next; }); setChanges((n) => n + 1); };
    window.addEventListener(BACKGROUND_CHANGED, onChange);
    return () => window.removeEventListener(BACKGROUND_CHANGED, onChange);
  }, []);

  // Own picture kept on this device
  useEffect(() => {
    let url: string | null = null, alive = true;
    readOwnImage(userKey).then((blob) => {
      if (!alive) return;
      url = blob ? URL.createObjectURL(blob) : null;
      setOwnUrl(url);
      setOwnReady(true);
    });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [userKey, changes]);

  const imageUrl = imageUrlFor(choice.imageId, company, ownUrl, appBase, presetChanges);
  // The chosen picture may still be on its way (own picture read from the device, company list from the server)
  const pending = choice.kind === "image" && !imageUrl &&
    ((choice.imageId === OWN_IMAGE_ID && !ownReady) || (!!choice.imageId?.startsWith("company:") && companyLoading));
  // A picture that is no longer offered means the plain camera
  const effective = pending ? choice : usableChoice(choice, imageUrl);
  const active = supported && effective.kind !== "none" && !pending;
  const hold = supported && effective.kind !== "none";

  // The room swaps camera tracks (camera on again, quality, recovery): follow the current one
  const [tracks, setTracks] = useState(() => trackKey(stream));
  useEffect(() => {
    setTracks(trackKey(stream));
    if (!stream) return;
    const timer = setInterval(() => setTracks(trackKey(stream)), 700);
    return () => clearInterval(timer);
  }, [stream]);
  const rawTrack = useMemo(() => stream?.getVideoTracks()[0] ?? null, [stream, tracks]); // eslint-disable-line react-hooks/exhaustive-deps
  const rawId = rawTrack?.id ?? "";

  const choose = useCallback((next: CameraBackground, remember = true) => {
    setChoice((prev) => (sameChoice(prev, next) ? prev : next));
    if (remember) saveChoice(next);
  }, []);

  // Engine lifetime: one per camera track, only while a background is switched on
  useEffect(() => {
    if (!active || !rawTrack) return;
    let cancelled = false;
    let engine: BackgroundEngine | null = null;
    setBusy(true);
    startBackgroundEngine(rawTrack, {
      onGiveUp: (reason, detail) => {
        // The short detail lets the owner tell a slow device from a browser fault on a screenshot
        toast.info(giveUpText(reason), { description: detail ? `Szczegóły: ${detail}` : undefined, duration: 10000 });
        choose(NO_BACKGROUND);
      },
    })
      .then((e) => {
        if (cancelled) { e.stop(); return; }
        engine = e;
        engineRef.current = e;
        setEngineTick((n) => n + 1);
      })
      .catch((err) => {
        console.error("[camera background] could not start", err);
        if (!cancelled) { toast.error("Nie udało się włączyć tła kamery na tym urządzeniu."); choose(NO_BACKGROUND, false); }
      })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => {
      cancelled = true;
      if (engineRef.current === engine) engineRef.current = null;
      engine?.stop();
      setEngineTick((n) => n + 1);
    };
  }, [active, rawId]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the room sends: the processed picture, nothing while it is being prepared, the camera when switched off
  useEffect(() => {
    onTrackRef.current?.(engineRef.current?.track ?? null, hold);
  }, [engineTick, hold]);

  // Choice and picture handed to the running engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (effective.kind !== "image" || !imageUrl) { engine.setChoice(effective, null); return; }
    let alive = true;
    loadBackgroundImage(imageUrl)
      .then((bitmap) => { if (alive && engineRef.current === engine) engine.setChoice(effective, bitmap); })
      .catch(() => { if (alive) { toast.error("Nie udało się wczytać tej grafiki."); choose(NO_BACKGROUND, false); } });
    return () => { alive = false; };
  }, [engineTick, effective.kind, effective.imageId, imageUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the person sees of themselves: the processed picture with the same sound
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !stream) { setViewStream(null); return; }
    setViewStream(new MediaStream([engine.track, ...stream.getAudioTracks()]));
  }, [engineTick, stream, tracks]);

  const setOwnImage = useCallback(async (file: File) => {
    const problem = ownImageProblem(file);
    if (problem) { toast.error(problem); return; }
    try {
      await saveOwnImage(userKey, file);
      // saving the choice announces the change; the picture is then read again from the device
      saveChoice({ kind: "image", imageId: OWN_IMAGE_ID });
    } catch {
      toast.error("Nie udało się wczytać tego obrazu.");
    }
  }, [userKey]);

  const clearOwnImage = useCallback(async () => {
    await removeOwnImage(userKey);
    const saved = loadChoice();
    if (saved.kind === "image" && saved.imageId === OWN_IMAGE_ID) saveChoice(NO_BACKGROUND);
    else announceChange();
  }, [userKey]);

  return {
    supported, choice: effective, choose, busy: busy || pending, company, presets, ownUrl, setOwnImage, clearOwnImage,
    /** Stream to show as "me": processed when a background is on, otherwise the camera itself. */
    viewStream: viewStream ?? stream,
  };
}

export type CameraBackgroundState = ReturnType<typeof useCameraBackground>;
