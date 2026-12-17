import { useState, useEffect, useRef, useCallback } from "react";

interface VoiceActivityOptions {
  threshold?: number;
  smoothingTimeConstant?: number;
  checkInterval?: number;
}

const DEFAULT_OPTIONS: Required<VoiceActivityOptions> = {
  threshold: 12,
  smoothingTimeConstant: 0.8,
  checkInterval: 100,
};

// Shared RMS calculation from time-domain data
function computeRms(analyser: AnalyserNode, dataArray: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(dataArray);
  let sumSquares = 0;
  for (let i = 0; i < dataArray.length; i++) {
    const deviation = dataArray[i] - 128;
    sumSquares += deviation * deviation;
  }
  return Math.sqrt(sumSquares / dataArray.length);
}

export const useVoiceActivity = (
  stream: MediaStream | null,
  options: VoiceActivityOptions = {}
) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioLevelRef = useRef(0);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const intervalRef = useRef<number | null>(null);
  const prevSpeakingRef = useRef(false);
  const diagCounterRef = useRef(0);

  const opts = { ...DEFAULT_OPTIONS, ...options };

  const cleanup = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (analyserRef.current) {
      analyserRef.current.disconnect();
      analyserRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    prevSpeakingRef.current = false;
    setIsSpeaking(false);
    audioLevelRef.current = 0;
  }, []);

  useEffect(() => {
    if (!stream) {
      cleanup();
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      return;
    }

    try {
      const audioContext = new AudioContext();
      audioContext.resume().catch(() => {});

      // Aggressively resume AudioContext on mobile — persistent listeners until running
      const resumeOnGesture = () => {
        if (audioContext.state === "suspended") {
          audioContext.resume().catch(() => {});
        }
        if (audioContext.state === "running") {
          document.removeEventListener('click', resumeOnGesture);
          document.removeEventListener('touchstart', resumeOnGesture);
          document.removeEventListener('touchend', resumeOnGesture);
        }
      };
      if (audioContext.state !== "running") {
        document.addEventListener('click', resumeOnGesture);
        document.addEventListener('touchstart', resumeOnGesture);
        document.addEventListener('touchend', resumeOnGesture);
      }
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = opts.smoothingTimeConstant;

      const source = audioContext.createMediaStreamSource(stream);
      const gain = audioContext.createGain();
      gain.gain.value = 1;
      source.connect(gain);
      gain.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      sourceRef.current = source;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      diagCounterRef.current = 0;

      intervalRef.current = window.setInterval(() => {
        if (!analyserRef.current) return;

        // Resume AudioContext if suspended by mobile browser
        if (audioContextRef.current && audioContextRef.current.state === "suspended") {
          audioContextRef.current.resume().catch(() => {});
        }

        const rms = computeRms(analyserRef.current, dataArray);
        audioLevelRef.current = Math.round(rms);
        const nowSpeaking = rms > opts.threshold;

        // Only update state when changed
        if (nowSpeaking !== prevSpeakingRef.current) {
          prevSpeakingRef.current = nowSpeaking;
          setIsSpeaking(nowSpeaking);
        }

        // Diagnostic log every ~3s
        diagCounterRef.current++;
        if (diagCounterRef.current % 30 === 0) {
          console.log(`[VAD-local] rms=${rms.toFixed(1)} speaking=${nowSpeaking} ctx=${audioContextRef.current?.state} tracks=${stream.getAudioTracks().length}`);
        }
      }, opts.checkInterval);
    } catch (err) {
      console.error("Error initializing voice activity detection:", err);
    }

    return cleanup;
  }, [stream, opts.threshold, opts.smoothingTimeConstant, opts.checkInterval, cleanup]);

  return { isSpeaking, audioLevel: audioLevelRef.current };
};

// Hook for tracking multiple streams — single shared AudioContext
export const useMultiVoiceActivity = (
  streams: Map<string, MediaStream>,
  options: VoiceActivityOptions = {}
) => {
  const [speakingStates, setSpeakingStates] = useState<Map<string, boolean>>(new Map());
  
  // Single shared AudioContext instead of one per participant
  const contextRef = useRef<AudioContext | null>(null);
  const analyserMapRef = useRef<Map<string, {
    analyser: AnalyserNode;
    source: MediaStreamAudioSourceNode;
    gain: GainNode;
  }>>(new Map());
  const intervalRef = useRef<number | null>(null);
  // Track previous streams by key+value to avoid unnecessary re-init
  const prevStreamsRef = useRef<Map<string, MediaStream>>(new Map());

  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Effect #1 — Sync analysers with streams (NO interval management)
  useEffect(() => {
    const prev = prevStreamsRef.current;
    const changed = streams.size !== prev.size ||
      Array.from(streams.entries()).some(([k, v]) => prev.get(k) !== v);
    if (!changed) return;
    prevStreamsRef.current = new Map(streams);

    // Create or reuse shared AudioContext
    if (!contextRef.current || contextRef.current.state === "closed") {
      contextRef.current = new AudioContext();
    }
    const ctx = contextRef.current;
    ctx.resume().catch(() => {});

    // Aggressively resume shared AudioContext on mobile — persistent listeners
    const resumeOnGesture = () => {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (ctx.state === "running") {
        document.removeEventListener('click', resumeOnGesture);
        document.removeEventListener('touchstart', resumeOnGesture);
        document.removeEventListener('touchend', resumeOnGesture);
      }
    };
    if (ctx.state !== "running") {
      document.addEventListener('click', resumeOnGesture);
      document.addEventListener('touchstart', resumeOnGesture);
      document.addEventListener('touchend', resumeOnGesture);
    }

    // Remove analysers for streams that no longer exist
    analyserMapRef.current.forEach((value, key) => {
      if (!streams.has(key)) {
        value.source.disconnect();
        value.gain.disconnect();
        value.analyser.disconnect();
        analyserMapRef.current.delete(key);
      }
    });

    // Add analysers for new streams using the shared context
    streams.forEach((stream, userId) => {
      if (!analyserMapRef.current.has(userId)) {
        try {
          const audioTracks = stream.getAudioTracks();
          if (audioTracks.length === 0) return;

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = opts.smoothingTimeConstant;

          const source = ctx.createMediaStreamSource(stream);
          const gain = ctx.createGain();
          gain.gain.value = 1;
          source.connect(gain);
          gain.connect(analyser);

          analyserMapRef.current.set(userId, { analyser, source, gain });
        } catch (err) {
          console.error(`Error setting up VAD for ${userId}:`, err);
        }
      }
    });
    // NO interval created here, NO cleanup that clears interval
  }, [streams, opts.smoothingTimeConstant]);

  const prevStatesRef = useRef<Map<string, boolean>>(new Map());
  const diagCounterRef = useRef(0);

  // Effect #2 — Independent polling interval (NOT tied to streams reference)
  useEffect(() => {
    intervalRef.current = window.setInterval(() => {
      // Resume shared context if suspended by mobile browser
      if (contextRef.current && contextRef.current.state === "suspended") {
        contextRef.current.resume().catch(() => {});
      }

      const newStates = new Map<string, boolean>();

      analyserMapRef.current.forEach((value, odUserId) => {
        const dataArray = new Uint8Array(value.analyser.frequencyBinCount);
        const rms = computeRms(value.analyser, dataArray);
        newStates.set(odUserId, rms > opts.threshold);
      });

      const hasChanged = newStates.size !== prevStatesRef.current.size ||
        Array.from(newStates.entries()).some(([k, v]) => prevStatesRef.current.get(k) !== v);

      if (hasChanged) {
        prevStatesRef.current = newStates;
        setSpeakingStates(newStates);
      }

      // Diagnostic log every ~3s
      diagCounterRef.current++;
      if (diagCounterRef.current % 30 === 0) {
        const details: string[] = [];
        analyserMapRef.current.forEach((value, userId) => {
          const dataArray = new Uint8Array(value.analyser.frequencyBinCount);
          const rms = computeRms(value.analyser, dataArray);
          details.push(`${userId.slice(0, 8)}:rms=${rms.toFixed(1)}`);
        });
        console.log(`[VAD-multi] analysers=${analyserMapRef.current.size} ctx=${contextRef.current?.state} ${details.join(' ')}`);
      }
    }, opts.checkInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [opts.threshold, opts.checkInterval]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      analyserMapRef.current.forEach((value) => {
        value.source.disconnect();
        value.gain.disconnect();
        value.analyser.disconnect();
      });
      analyserMapRef.current.clear();
      if (contextRef.current && contextRef.current.state !== "closed") {
        contextRef.current.close();
      }
    };
  }, []);

  return speakingStates;
};
