// Device choices made in "Sprawdź kamerę i mikrofon" before entering a meeting room.

export const SPEAKER_STORAGE_KEY = "meetingSpeakerId";

type DeviceLike = { kind: string; label: string };
const kindName = (kind: string) => kind === "videoinput" ? "Kamera" : kind === "audioinput" ? "Mikrofon" : "Głośnik";

/** Whole-label names phones and browsers give in English, in Polish. First match wins. */
const LABEL_RULES: [RegExp, string][] = [
  [/facing front|front camera|\bfront\b|user[- ]facing/i, "Kamera przednia"],
  [/ultra ?wide/i, "Kamera szerokokątna"],
  [/telephoto/i, "Kamera z teleobiektywem"],
  [/facing back|back .*camera|rear camera|\bback\b|environment/i, "Kamera tylna"],
  [/facing external|external camera/i, "Kamera zewnętrzna"],
  [/speakerphone/i, "Głośnik telefonu"],
  [/earpiece/i, "Słuchawka telefonu"],
  [/bluetooth/i, "Bluetooth"],
  [/wired headset|headset microphone|\bheadset\b/i, "Zestaw słuchawkowy"],
  [/wired headphones|\bheadphones?\b/i, "Słuchawki"],
  [/usb audio|usb headset/i, "Urządzenie USB"],
  [/^iphone microphone$|^ipad microphone$|built-in microphone|internal microphone/i, "Mikrofon urządzenia"],
  [/built-in speakers?|internal speakers?/i, "Głośniki urządzenia"],
];
/** English words left inside a product name ("Microphone (Realtek Audio)"). */
const WORD_RULES: [RegExp, string][] = [
  [/^default\s*[-–]\s*/i, "Domyślne – "],
  [/^communications\s*[-–]\s*/i, "Komunikacja – "],
  [/\bmicrophone array\b/gi, "Mikrofony"],
  [/\bmicrophone\b/gi, "Mikrofon"],
  [/\bintegrated webcam\b/gi, "Wbudowana kamera"],
  [/\bwebcam\b/gi, "Kamera"],
  [/\bcamera\b/gi, "Kamera"],
  [/\bspeakers\b/gi, "Głośniki"],
  [/\bspeaker\b/gi, "Głośnik"],
  [/\bintegrated\b/gi, "Wbudowane"],
  [/\bbuilt-in\b/gi, "Wbudowane"],
];

/** Name shown in the device lists, in Polish; browsers hide labels until access is granted. */
export const deviceLabel = (device: DeviceLike, index: number): string => {
  const label = (device.label || "").trim();
  if (!label) return `${kindName(device.kind)} ${index + 1}`;
  if (/^default$/i.test(label)) return device.kind === "audiooutput" ? "Domyślny głośnik" : device.kind === "audioinput" ? "Domyślny mikrofon" : "Domyślna kamera";
  const whole = LABEL_RULES.find(([pattern]) => pattern.test(label));
  if (whole) return whole[1];
  return WORD_RULES.reduce((text, [pattern, word]) => text.replace(pattern, word), label);
};

/** Labels of one list; devices that end up with the same name get a number ("Kamera tylna 2"). */
export const deviceLabels = (devices: DeviceLike[]): string[] => {
  const seen = new Map<string, number>();
  return devices.map((device, index) => {
    const name = deviceLabel(device, index);
    const count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    return count > 1 ? `${name} ${count}` : name;
  });
};

/** Speaker to route room audio to; null means the system default. */
export const chosenSpeakerId = (): string | null => {
  try {
    const id = sessionStorage.getItem(SPEAKER_STORAGE_KEY);
    return id && id !== "default" ? id : null;
  } catch {
    return null;
  }
};

/** Routes an audio element to the chosen speaker where the browser allows it. */
export const applySpeaker = (el: HTMLMediaElement | null, speakerId: string | null = chosenSpeakerId()) => {
  const target = el as (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }) | null;
  if (!target || !speakerId || typeof target.setSinkId !== "function") return;
  target.setSinkId(speakerId).catch(() => {});
};

/** Short tone so the person can hear which speaker is selected. */
export const playTestTone = (speakerId: string) => {
  try {
    const ctx = new AudioContext();
    const dest = ctx.createMediaStreamDestination();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.value = 0.2;
    osc.connect(gain).connect(dest);
    const audio = new Audio();
    audio.srcObject = dest.stream;
    applySpeaker(audio, speakerId && speakerId !== "default" ? speakerId : null);
    audio.play().catch(() => {});
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    osc.onended = () => { audio.pause(); ctx.close().catch(() => {}); };
  } catch {
    /* no audio output available */
  }
};

/** Picture quality choices of the camera menu in the room. */
export const CAMERA_QUALITIES = [
  { id: "low", label: "Oszczędna (360p)", height: 360 },
  { id: "standard", label: "Standardowa (720p)", height: 720 },
  { id: "high", label: "Wysoka (1080p)", height: 1080 },
] as const;
export type CameraQualityId = (typeof CAMERA_QUALITIES)[number]["id"];

/** Camera settings asked of the browser for a quality choice (16:9). */
export const cameraQualityConstraints = (id: CameraQualityId): MediaTrackConstraints => {
  const height = (CAMERA_QUALITIES.find((q) => q.id === id) ?? CAMERA_QUALITIES[1]).height;
  return { width: { ideal: Math.round((height * 16) / 9) }, height: { ideal: height } };
};

/** Changes the quality of the camera already in use; false when the camera refuses. */
export const applyCameraQuality = async (stream: MediaStream | null | undefined, id: CameraQualityId): Promise<boolean> => {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints(cameraQualityConstraints(id));
    return true;
  } catch {
    return false;
  }
};

export const MIRROR_STORAGE_KEY = "meetingCameraMirror";
/** Own preview flipped like a mirror; others always see the real picture. */
export const mirrorChosen = (): boolean => {
  try { return localStorage.getItem(MIRROR_STORAGE_KEY) === "1"; } catch { return false; }
};
export const saveMirror = (on: boolean) => {
  try { localStorage.setItem(MIRROR_STORAGE_KEY, on ? "1" : "0"); } catch { /* private mode */ }
};
