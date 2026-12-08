import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveVoiceEngine,
  VoiceEngineProvider,
  VoiceSyncState,
  WordToken,
} from '../types/teleprompter';
import {
  isFuzzyWordMatch,
  normalizeTranscriptSequence,
} from '../utils/scriptParser';
import {
  getOfflineVoskModelMeta,
  resolveOfflineVoskModel,
} from '../utils/offlineModelStore';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export interface UseVoiceSyncOptions {
  enabled: boolean;
  language: string;
  provider?: VoiceEngineProvider;
  spokenTokens: WordToken[];
  onWordMatched: (tokenId: string, spokenIndex: number) => void;
  onDisableRequested?: () => void;
}

export interface VoiceSyncApi {
  voiceState: VoiceSyncState;
  setWordPointer: (spokenIndex: number) => void;
  resetWordPointer: () => void;
  refreshOfflineModelMeta: () => Promise<void>;
}

const LOOK_AHEAD_WINDOW = 18;
const LOOK_BEHIND_BUFFER = 3;

export function useVoiceSync(options: UseVoiceSyncOptions): VoiceSyncApi {
  const {
    enabled,
    language,
    provider = 'auto',
    spokenTokens,
    onWordMatched,
    onDisableRequested,
  } = options;

  const isElectronDesktop =
    typeof window !== 'undefined' && Boolean(window.cueglassDesktop?.isDesktop);
  const webSpeechSupported = isSpeechRecognitionSupported();

  const [voiceState, setVoiceState] = useState<VoiceSyncState>({
    enabled: false,
    status: 'idle',
    activeEngine: isElectronDesktop
      ? 'offline-vosk'
      : webSpeechSupported
      ? 'web-speech'
      : 'manual',
    modelReady: false,
    modelLabel: null,
    modelProgress: 0,
    errorMessage: null,
    lastHeard: '',
    matchedSpokenIndex: 0,
    matchedTokenId: null,
    audioLevel: 0,
    lastMatchAt: 0,
  });

  const currentWordIndexRef = useRef<number>(0);
  const spokenTokensRef = useRef<WordToken[]>(spokenTokens);
  const onWordMatchedRef = useRef(onWordMatched);
  const onDisableRef = useRef(onDisableRequested);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const shouldKeepListeningRef = useRef<boolean>(false);

  spokenTokensRef.current = spokenTokens;
  onWordMatchedRef.current = onWordMatched;
  onDisableRef.current = onDisableRequested;

  const refreshOfflineModelMeta = useCallback(async () => {
    const meta = await getOfflineVoskModelMeta();
    setVoiceState((prev) => ({
      ...prev,
      modelReady: Boolean(meta),
      modelLabel: meta ? meta.name : null,
    }));
  }, []);

  useEffect(() => {
    void refreshOfflineModelMeta();
  }, [refreshOfflineModelMeta]);

  useEffect(() => {
    if (currentWordIndexRef.current >= spokenTokens.length) {
      currentWordIndexRef.current = 0;
    }
  }, [spokenTokens]);

  const matchTranscriptWords = useCallback((transcript: string) => {
    const tokens = spokenTokensRef.current;
    if (tokens.length === 0) return;

    const incomingWords = normalizeTranscriptSequence(transcript);
    if (incomingWords.length === 0) return;

    const recentWords = incomingWords.slice(-5);
    const pointer = currentWordIndexRef.current;
    const windowStart = Math.max(0, pointer - LOOK_BEHIND_BUFFER);
    const windowEnd = Math.min(tokens.length - 1, pointer + LOOK_AHEAD_WINDOW);

    let bestMatchIdx = -1;
    let bestScore = -1;

    // Pass 1: Consecutive 2-word (bigram) fuzzy match with number & contraction equivalence
    if (recentWords.length >= 2) {
      const wPrev = recentWords[recentWords.length - 2];
      const wLast = recentWords[recentWords.length - 1];
      const mergedLastTwo = `${wPrev}${wLast}`;

      for (let i = windowStart; i < windowEnd; i++) {
        if (
          isFuzzyWordMatch(wPrev, tokens[i].normalizedWord) &&
          isFuzzyWordMatch(wLast, tokens[i + 1].normalizedWord)
        ) {
          const dist = Math.abs(i + 1 - pointer);
          const forwardBonus = i + 1 >= pointer ? 3 : 0;
          const score = 100 + forwardBonus - dist;
          if (score > bestScore) {
            bestScore = score;
            bestMatchIdx = i + 1;
          }
        } else if (isFuzzyWordMatch(mergedLastTwo, tokens[i].normalizedWord)) {
          const dist = Math.abs(i - pointer);
          const forwardBonus = i >= pointer ? 3 : 0;
          const score = 92 + forwardBonus - dist;
          if (score > bestScore) {
            bestScore = score;
            bestMatchIdx = i;
          }
        }
      }
    }

    // Pass 2: Single-word fuzzy match
    if (bestMatchIdx === -1) {
      const lastWord = recentWords[recentWords.length - 1];
      const isShortStopWord = lastWord.length <= 3 && !/^\d+$/.test(lastWord);
      const singleEnd = isShortStopWord
        ? Math.min(tokens.length - 1, pointer + 5)
        : windowEnd;

      for (let i = windowStart; i <= singleEnd; i++) {
        if (isFuzzyWordMatch(lastWord, tokens[i].normalizedWord)) {
          const dist = Math.abs(i - pointer);
          const forwardBonus = i >= pointer ? 4 : 0;
          const score = 50 + forwardBonus - dist * 1.5;
          if (score > bestScore) {
            bestScore = score;
            bestMatchIdx = i;
          }
        }
      }
    }

    if (bestMatchIdx !== -1) {
      currentWordIndexRef.current = bestMatchIdx;
      const matchedToken = tokens[bestMatchIdx];
      const now = performance.now();
      onWordMatchedRef.current(matchedToken.id, bestMatchIdx);
      setVoiceState((prev) => ({
        ...prev,
        lastHeard: incomingWords.slice(-4).join(' '),
        matchedSpokenIndex: bestMatchIdx,
        matchedTokenId: matchedToken.id,
        lastMatchAt: now,
      }));
    } else {
      setVoiceState((prev) => ({
        ...prev,
        lastHeard: incomingWords.slice(-4).join(' '),
      }));
    }
  }, []);

  // Unified multi-engine lifecycle: Offline Vosk WASM -> Web Speech API -> Silent Hotkey Fallback
  useEffect(() => {
    let cancelled = false;
    let vuStream: MediaStream | null = null;
    let vuAudioCtx: AudioContext | null = null;
    let vuRafId = 0;

    // Vosk resources
    let voskModel: { terminate: () => void } | null = null;
    let voskRecognizer: { remove: () => void } | null = null;
    let voskProcessor: ScriptProcessorNode | null = null;
    let voskRevokeUrl: (() => void) | null = null;

    const clearRestartTimer = () => {
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    };

    const stopWebSpeech = () => {
      shouldKeepListeningRef.current = false;
      clearRestartTimer();
      const rec = recognitionRef.current;
      if (rec) {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.stop();
        } catch {
          try {
            rec.abort();
          } catch {
            // Already stopped
          }
        }
        recognitionRef.current = null;
      }
    };

    const stopAudioAndVosk = () => {
      window.cancelAnimationFrame(vuRafId);
      if (voskProcessor) {
        try {
          voskProcessor.disconnect();
        } catch {
          // Ignore
        }
        voskProcessor = null;
      }
      if (voskRecognizer) {
        try {
          voskRecognizer.remove();
        } catch {
          // Ignore
        }
        voskRecognizer = null;
      }
      if (voskModel) {
        try {
          voskModel.terminate();
        } catch {
          // Ignore
        }
        voskModel = null;
      }
      if (voskRevokeUrl) {
        voskRevokeUrl();
        voskRevokeUrl = null;
      }
      if (vuStream) {
        vuStream.getTracks().forEach((t) => t.stop());
        vuStream = null;
      }
      if (vuAudioCtx) {
        void vuAudioCtx.close().catch(() => undefined);
        vuAudioCtx = null;
      }
    };

    if (!enabled) {
      stopWebSpeech();
      stopAudioAndVosk();
      setVoiceState((prev) => ({
        ...prev,
        enabled: false,
        status: 'idle',
        audioLevel: 0,
        errorMessage: null,
      }));
      return;
    }

    if (provider === 'manual-only') {
      setVoiceState((prev) => ({
        ...prev,
        enabled: false,
        activeEngine: 'manual',
        status: 'manual-fallback',
        audioLevel: 0,
        errorMessage:
          'Silent Hotkey Mode active (zero mic usage). Use Space or Ctrl+Shift+Space to scroll.',
      }));
      onDisableRef.current?.();
      return;
    }

    const startVuMeterOnStream = (stream: MediaStream, ctx: AudioContext) => {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastUiPush = 0;

      const sample = (now: number) => {
        if (cancelled) return;
        if (now - lastUiPush >= 90) {
          lastUiPush = now;
          analyser.getByteTimeDomainData(data);
          let sumSquares = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sumSquares += v * v;
          }
          const rms = Math.sqrt(sumSquares / data.length);
          const normalized = Math.min(1, rms * 4.2);
          setVoiceState((prev) => ({ ...prev, audioLevel: normalized }));
        }
        vuRafId = window.requestAnimationFrame(sample);
      };
      vuRafId = window.requestAnimationFrame(sample);
      return source;
    };

    const startOfflineVosk = async (): Promise<boolean> => {
      const resolved = await resolveOfflineVoskModel();
      if (!resolved) {
        return false;
      }
      if (cancelled) {
        resolved.revoke();
        return false;
      }

      voskRevokeUrl = resolved.revoke;
      setVoiceState((prev) => ({
        ...prev,
        enabled: true,
        activeEngine: 'offline-vosk',
        status: 'loading-model',
        modelReady: true,
        modelLabel: resolved.label,
        modelProgress: 25,
        errorMessage: null,
      }));

      try {
        const Vosk = await import('vosk-browser');
        if (cancelled) return false;

        setVoiceState((prev) => ({ ...prev, modelProgress: 60 }));
        const model = await Vosk.createModel(resolved.url, -1);
        if (cancelled) {
          model.terminate();
          return false;
        }
        voskModel = model;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            channelCount: 1,
          },
          video: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        vuStream = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) {
          throw new Error('AudioContext unavailable');
        }

        const audioCtx = new AudioCtx({ sampleRate: 16000 });
        vuAudioCtx = audioCtx;
        const sampleRate = audioCtx.sampleRate;

        const recognizer = new model.KaldiRecognizer(sampleRate);
        voskRecognizer = recognizer;

        recognizer.on('partialresult', (message: unknown) => {
          const partial = (
            message as { result?: { partial?: string } }
          )?.result?.partial;
          if (partial && partial.trim()) {
            matchTranscriptWords(partial);
          }
        });

        recognizer.on('result', (message: unknown) => {
          const text = (message as { result?: { text?: string } })?.result?.text;
          if (text && text.trim()) {
            matchTranscriptWords(text);
          }
        });

        const source = startVuMeterOnStream(stream, audioCtx);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        voskProcessor = processor;

        processor.onaudioprocess = (event) => {
          if (cancelled) return;
          try {
            const input = event.inputBuffer.getChannelData(0);
            recognizer.acceptWaveformFloat(input, sampleRate);
          } catch {
            // Ignore transient audio buffer framing errors
          }
        };

        // Route through silent gain node so mic never feeds back to speakers
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(audioCtx.destination);

        setVoiceState((prev) => ({
          ...prev,
          enabled: true,
          activeEngine: 'offline-vosk',
          status: 'listening',
          modelReady: true,
          modelLabel: resolved.label,
          modelProgress: 100,
          errorMessage: null,
        }));
        return true;
      } catch (err) {
        stopAudioAndVosk();
        const isDenied =
          err instanceof Error &&
          (err.name === 'NotAllowedError' || err.name === 'SecurityError');
        setVoiceState((prev) => ({
          ...prev,
          enabled: false,
          activeEngine: 'manual',
          status: isDenied ? 'denied' : 'manual-fallback',
          audioLevel: 0,
          errorMessage: isDenied
            ? 'Microphone permission denied. Switched to Hotkey Scroll Mode.'
            : 'Offline Vosk model could not initialize (or mic busy with Zoom). Using Hotkey Scroll Mode.',
        }));
        onDisableRef.current?.();
        return true; // Handled cleanly
      }
    };

    const startWebSpeech = async (): Promise<boolean> => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return false;

      // Start lightweight VU meter in parallel (fails silently if mic is exclusive)
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          if (!cancelled) {
            vuStream = stream;
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
            if (AudioCtx) {
              vuAudioCtx = new AudioCtx();
              startVuMeterOnStream(stream, vuAudioCtx);
            }
          } else {
            stream.getTracks().forEach((t) => t.stop());
          }
        } catch {
          // Continue Web Speech even if concurrent VU capture is disallowed
        }
      }

      if (cancelled) return true;

      shouldKeepListeningRef.current = true;
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language || 'en-US';
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        setVoiceState((prev) => ({
          ...prev,
          enabled: true,
          activeEngine: 'web-speech',
          status: 'listening',
          errorMessage: null,
        }));
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result && result[0]) {
            combined += ' ' + result[0].transcript;
          }
        }
        if (combined.trim()) {
          matchTranscriptWords(combined);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (
          event.error === 'not-allowed' ||
          event.error === 'service-not-allowed'
        ) {
          shouldKeepListeningRef.current = false;
          setVoiceState((prev) => ({
            ...prev,
            enabled: false,
            activeEngine: 'manual',
            status: 'denied',
            errorMessage:
              'Microphone permission denied. Allow mic access or use Hotkey Scroll Mode.',
          }));
          onDisableRef.current?.();
        } else if (
          event.error === 'network' ||
          event.error === 'audio-capture'
        ) {
          shouldKeepListeningRef.current = false;
          setVoiceState((prev) => ({
            ...prev,
            enabled: false,
            activeEngine: 'manual',
            status: 'manual-fallback',
            errorMessage:
              event.error === 'network'
                ? 'Cloud Web Speech is unavailable offline/in Electron. Load a local Vosk model in Settings or use Hotkey Scroll.'
                : 'Microphone busy or unavailable (Zoom exclusive mode). Using Hotkey Scroll Mode.',
          }));
          onDisableRef.current?.();
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: `Speech engine warning: ${event.error}`,
          }));
        }
      };

      recognition.onend = () => {
        if (
          shouldKeepListeningRef.current &&
          recognitionRef.current === recognition
        ) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            if (
              shouldKeepListeningRef.current &&
              recognitionRef.current === recognition
            ) {
              try {
                recognition.start();
              } catch {
                // Ignore rapid restart race
              }
            }
          }, 180);
        }
      };

      try {
        recognition.start();
        return true;
      } catch {
        return false;
      }
    };

    const boot = async () => {
      const preferOffline =
        provider === 'offline-vosk' ||
        (provider === 'auto' && isElectronDesktop);

      if (preferOffline) {
        const started = await startOfflineVosk();
        if (started || cancelled) return;

        // If user forced offline-vosk or we are inside Electron without a model yet, degrade cleanly to Hotkey Fallback
        if (provider === 'offline-vosk' || isElectronDesktop) {
          setVoiceState((prev) => ({
            ...prev,
            enabled: false,
            activeEngine: 'manual',
            status: 'manual-fallback',
            audioLevel: 0,
            errorMessage:
              'No offline Vosk model loaded yet. Load a .tar.gz model in Settings → Voice-Sync, or use Hotkey Scroll (Ctrl+Shift+Space).',
          }));
          onDisableRef.current?.();
          return;
        }
      }

      if (provider === 'auto') {
        // In browser auto mode: use local Vosk if the user already imported one, else Web Speech API
        const hasOffline = Boolean(await getOfflineVoskModelMeta());
        if (hasOffline) {
          const started = await startOfflineVosk();
          if (started || cancelled) return;
        }
      }

      const webStarted = await startWebSpeech();
      if (!webStarted && !cancelled) {
        const fallbackEngine: ActiveVoiceEngine = 'manual';
        setVoiceState((prev) => ({
          ...prev,
          enabled: false,
          activeEngine: fallbackEngine,
          status: 'manual-fallback',
          audioLevel: 0,
          errorMessage:
            'Voice recognition unavailable here. Switched cleanly to Hotkey Scroll Mode.',
        }));
        onDisableRef.current?.();
      }
    };

    void boot();

    return () => {
      cancelled = true;
      stopWebSpeech();
      stopAudioAndVosk();
    };
  }, [enabled, isElectronDesktop, language, matchTranscriptWords, provider]);

  const setWordPointer = useCallback((spokenIndex: number) => {
    const maxIdx = Math.max(0, spokenTokensRef.current.length - 1);
    const clamped = Math.min(maxIdx, Math.max(0, spokenIndex));
    currentWordIndexRef.current = clamped;
    const token = spokenTokensRef.current[clamped] || null;
    setVoiceState((prev) => ({
      ...prev,
      matchedSpokenIndex: clamped,
      matchedTokenId: token ? token.id : null,
    }));
  }, []);

  const resetWordPointer = useCallback(() => {
    currentWordIndexRef.current = 0;
    setVoiceState((prev) => ({
      ...prev,
      matchedSpokenIndex: 0,
      matchedTokenId: null,
      lastHeard: '',
      lastMatchAt: 0,
    }));
  }, []);

  return {
    voiceState,
    setWordPointer,
    resetWordPointer,
    refreshOfflineModelMeta,
  };
}
