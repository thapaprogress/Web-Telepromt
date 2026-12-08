import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyAction, KeyBindings } from '../types/teleprompter';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

/**
 * Screen Wake Lock API hook:
 * Automatically acquires wake lock while active and re-acquires on visibilitychange.
 */
export function useWakeLock(active: boolean) {
  const [isWakeLocked, setIsWakeLocked] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    Boolean(navigator.wakeLock);

  useEffect(() => {
    if (!isSupported) return;
    let cancelled = false;

    const releaseLock = async () => {
      if (sentinelRef.current) {
        try {
          await sentinelRef.current.release();
        } catch {
          // Ignore already released sentinel
        }
        sentinelRef.current = null;
      }
      if (!cancelled) {
        setIsWakeLocked(false);
      }
    };

    const requestLock = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      try {
        const sentinel = (await navigator.wakeLock?.request(
          'screen'
        )) as unknown as WakeLockSentinelLike | undefined;
        if (cancelled) {
          await sentinel?.release();
          return;
        }
        if (sentinel) {
          sentinelRef.current = sentinel;
          setIsWakeLocked(true);
          sentinel.addEventListener?.('release', () => {
            if (!cancelled) setIsWakeLocked(false);
          });
        }
      } catch {
        if (!cancelled) setIsWakeLocked(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && active) {
        void requestLock();
      }
    };

    if (active) {
      void requestLock();
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } else {
      void releaseLock();
    }

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseLock();
    };
  }, [active, isSupported]);

  return { isWakeLocked, isSupported };
}

/**
 * Fullscreen API hook with clean Escape-key state synchronization.
 */
export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleChange);
    };
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      if (
        !document.fullscreenElement &&
        document.documentElement.requestFullscreen
      ) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked inside restricted iframes; stay resilient
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit errors
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen]);

  return { isFullscreen, enterFullscreen, exitFullscreen, toggleFullscreen };
}

/**
 * Web Audio API subtle broadcast studio countdown synthesizer (100% offline).
 */
export function useCountdownBeep() {
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playBeep = useCallback((isFinalGo: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(isFinalGo ? 880 : 620, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(
        isFinalGo ? 0.14 : 0.09,
        now + 0.015
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + (isFinalGo ? 0.22 : 0.12)
      );

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + (isFinalGo ? 0.24 : 0.14));
    } catch {
      // Ignore Web Audio autoplay restrictions silently
    }
  }, []);

  return playBeep;
}

export interface PeripheralCallbacks {
  onAction: (action: KeyAction) => void;
  onJumpChapter: (chapterOneBasedIndex: number) => void;
  onShuttleAxis?: (normalizedAxis: number) => void; // -1 (reverse) .. 0 .. +1 (forward)
}

const ANALOG_DEADZONE = 0.18;

/**
 * Unified Keyboard Shortcut + Digital & Analog Gamepad / Bluetooth Pedal listener.
 * Strictly ignores key events when typing inside inputs/textareas.
 */
export function usePeripheralControls(
  active: boolean,
  keyBindings: KeyBindings,
  callbacks: PeripheralCallbacks
) {
  const [connectedGamepads, setConnectedGamepads] = useState<string[]>([]);
  const bindingsRef = useRef(keyBindings);
  const callbacksRef = useRef(callbacks);
  const prevButtonStatesRef = useRef<Map<number, boolean[]>>(new Map());
  const lastShuttleValueRef = useRef<number>(0);

  bindingsRef.current = keyBindings;
  callbacksRef.current = callbacks;

  // Keyboard listener
  useEffect(() => {
    if (!active) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code.startsWith('Digit')) {
        const num = Number(e.code.slice(5));
        if (num >= 1 && num <= 9) {
          e.preventDefault();
          callbacksRef.current.onJumpChapter(num);
          return;
        }
      }

      const bindings = bindingsRef.current;
      const entries = Object.entries(bindings) as Array<[KeyAction, string]>;
      for (const [action, code] of entries) {
        if (e.code === code) {
          e.preventDefault();
          callbacksRef.current.onAction(action);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [active]);

  // Digital button + Analog shuttle axis Gamepad / Bluetooth Pedal polling via rAF
  useEffect(() => {
    const syncGamepadList = () => {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
      const pads = Array.from(navigator.getGamepads()).filter(
        (gp): gp is Gamepad => Boolean(gp && gp.connected)
      );
      setConnectedGamepads(pads.map((p) => p.id));
    };

    window.addEventListener('gamepadconnected', syncGamepadList);
    window.addEventListener('gamepaddisconnected', syncGamepadList);
    syncGamepadList();

    let rafId = 0;
    const pollGamepads = () => {
      if (active && typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        let strongestAxis = 0;

        for (let i = 0; i < pads.length; i++) {
          const pad = pads[i];
          if (!pad || !pad.connected) continue;

          // Digital buttons (rising edge)
          const prev = prevButtonStatesRef.current.get(pad.index) || [];
          const curr = pad.buttons.map((b) => b.pressed);
          const isRising = (btnIdx: number) =>
            Boolean(curr[btnIdx]) && !Boolean(prev[btnIdx]);

          if (isRising(0) || isRising(9)) {
            callbacksRef.current.onAction('togglePlay');
          } else if (isRising(1)) {
            callbacksRef.current.onAction('resetTop');
          } else if (isRising(2)) {
            callbacksRef.current.onAction('toggleVoiceSync');
          } else if (isRising(3)) {
            callbacksRef.current.onAction('toggleMirrorH');
          } else if (isRising(12) || isRising(5)) {
            callbacksRef.current.onAction('speedUp');
          } else if (isRising(13) || isRising(4)) {
            callbacksRef.current.onAction('speedDown');
          } else if (isRising(14)) {
            callbacksRef.current.onAction('nudgeBack');
          } else if (isRising(15)) {
            callbacksRef.current.onAction('nudgeForward');
          }

          prevButtonStatesRef.current.set(pad.index, curr);

          // Analog stick / expression pedal shuttle axis (axes[1] left stick Y or axes[3] right stick Y)
          const rawAxisY =
            Math.abs(pad.axes[1] ?? 0) >= Math.abs(pad.axes[3] ?? 0)
              ? (pad.axes[1] ?? 0)
              : (pad.axes[3] ?? 0);

          if (Math.abs(rawAxisY) > ANALOG_DEADZONE) {
            const sign = Math.sign(rawAxisY);
            const scaled =
              (Math.abs(rawAxisY) - ANALOG_DEADZONE) / (1 - ANALOG_DEADZONE);
            // Smooth quadratic response curve for fine slow-speed control
            const curved = sign * scaled * scaled;
            if (Math.abs(curved) > Math.abs(strongestAxis)) {
              strongestAxis = curved;
            }
          }
        }

        if (
          Math.abs(strongestAxis - lastShuttleValueRef.current) > 0.005 ||
          (strongestAxis === 0 && lastShuttleValueRef.current !== 0)
        ) {
          lastShuttleValueRef.current = strongestAxis;
          callbacksRef.current.onShuttleAxis?.(strongestAxis);
        }
      }
      rafId = window.requestAnimationFrame(pollGamepads);
    };

    rafId = window.requestAnimationFrame(pollGamepads);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('gamepadconnected', syncGamepadList);
      window.removeEventListener('gamepaddisconnected', syncGamepadList);
      if (lastShuttleValueRef.current !== 0) {
        lastShuttleValueRef.current = 0;
        callbacksRef.current.onShuttleAxis?.(0);
      }
    };
  }, [active]);

  return { connectedGamepads };
}
