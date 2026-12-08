import { useCallback, useEffect, useRef, useState } from 'react';
import type { PauseDwellState, PrompterTelemetry } from '../types/teleprompter';
import { calculateDurationSeconds } from '../utils/scriptParser';

export interface PauseCueMeasurement {
  tokenId: string;
  label: string;
  seconds: number;
  triggerOffsetY: number;
}

export interface BlockPacingSegment {
  startOffsetY: number;
  endOffsetY: number;
  spokenWords: number;
  height: number;
}

export interface UsePrompterEngineOptions {
  wpm: number;
  spokenWordCount: number;
  isPlaying: boolean;
  isVoiceSyncActive: boolean;
  voiceHybridCruise: boolean;
  lastVoiceMatchAt: number;
  honorPauseCues: boolean;
  mirrorV: boolean;
  eyelinePosition: number; // 15 - 50 (%)
  measurePauseCues?: () => PauseCueMeasurement[];
  measureBlockSegments?: () => BlockPacingSegment[];
  onReachEnd?: () => void;
  onUserScrubEnd?: (currentOffsetY: number) => void;
  onProgressSync?: (progress: number) => void;
}

export interface PrompterEngineApi {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  textBodyRef: React.RefObject<HTMLDivElement | null>;
  telemetry: PrompterTelemetry;
  eyelineInnerY: number;
  viewportHeight: number;
  resetToTop: () => void;
  nudgeByPixels: (deltaPx: number) => void;
  seekToProgress: (ratio: number, suppressCallback?: boolean) => void;
  smoothSyncToProgress: (ratio: number, instant?: boolean) => void;
  scrollToElementOffset: (
    elementTopWithinContent: number,
    instant?: boolean
  ) => void;
  skipActivePause: () => void;
  setShuttleInput: (axis: number) => void;
  consumeDragFlag: () => boolean;
  handleWheel: (e: React.WheelEvent) => void;
  handlePointerDown: (e: React.PointerEvent) => void;
  handlePointerMove: (e: React.PointerEvent) => void;
  handlePointerUp: (e: React.PointerEvent) => void;
  getCurrentOffsetY: () => number;
  getCurrentProgress: () => number;
}

export function usePrompterEngine(
  options: UsePrompterEngineOptions
): PrompterEngineApi {
  const {
    wpm,
    spokenWordCount,
    isPlaying,
    isVoiceSyncActive,
    voiceHybridCruise,
    lastVoiceMatchAt,
    honorPauseCues,
    mirrorV,
    eyelinePosition,
    measurePauseCues,
    measureBlockSegments,
    onReachEnd,
    onUserScrubEnd,
    onProgressSync,
  } = options;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const textBodyRef = useRef<HTMLDivElement | null>(null);

  // Mutable animation-frame state (NEVER triggers React renders per frame)
  const offsetYRef = useRef<number>(0);
  const targetOffsetYRef = useRef<number | null>(null);
  const currentVelocityRef = useRef<number>(0);
  const maxOffsetYRef = useRef<number>(0);
  const viewportHeightRef = useRef<number>(800);
  const eyelineInnerYRef = useRef<number>(256);
  const shuttleAxisRef = useRef<number>(0);

  // Pause-cue auto-dwell tracking
  const pauseCuesRef = useRef<PauseCueMeasurement[]>([]);
  const triggeredPauseIdsRef = useRef<Set<string>>(new Set());
  const activePauseRef = useRef<PauseDwellState | null>(null);

  // Piecewise paragraph density map
  const blockSegmentsRef = useRef<BlockPacingSegment[]>([]);

  // Live option refs read directly inside rAF loop
  const wpmRef = useRef<number>(wpm);
  const spokenWordCountRef = useRef<number>(spokenWordCount);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const isVoiceSyncRef = useRef<boolean>(isVoiceSyncActive);
  const voiceHybridCruiseRef = useRef<boolean>(voiceHybridCruise);
  const lastVoiceMatchAtRef = useRef<number>(lastVoiceMatchAt);
  const honorPauseCuesRef = useRef<boolean>(honorPauseCues);
  const mirrorVRef = useRef<boolean>(mirrorV);
  const eyelinePositionRef = useRef<number>(eyelinePosition);
  const measurePauseCuesRef = useRef(measurePauseCues);
  const measureBlockSegmentsRef = useRef(measureBlockSegments);
  const onReachEndRef = useRef(onReachEnd);
  const onUserScrubEndRef = useRef(onUserScrubEnd);
  const onProgressSyncRef = useRef(onProgressSync);

  wpmRef.current = wpm;
  spokenWordCountRef.current = spokenWordCount;
  isPlayingRef.current = isPlaying;
  isVoiceSyncRef.current = isVoiceSyncActive;
  voiceHybridCruiseRef.current = voiceHybridCruise;
  lastVoiceMatchAtRef.current = lastVoiceMatchAt;
  honorPauseCuesRef.current = honorPauseCues;
  mirrorVRef.current = mirrorV;
  eyelinePositionRef.current = eyelinePosition;
  measurePauseCuesRef.current = measurePauseCues;
  measureBlockSegmentsRef.current = measureBlockSegments;
  onReachEndRef.current = onReachEnd;
  onUserScrubEndRef.current = onUserScrubEnd;
  onProgressSyncRef.current = onProgressSync;

  const elapsedSecondsRef = useRef<number>(0);
  const lastTelemetrySyncRef = useRef<number>(0);
  const lastProgressSyncRef = useRef<number>(0);
  const reachedEndNotifiedRef = useRef<boolean>(false);

  // Drag-to-scrub & drag-vs-tap disambiguation
  const isDraggingRef = useRef<boolean>(false);
  const dragLastYRef = useRef<number>(0);
  const dragTotalTravelRef = useRef<number>(0);
  const wasDragGestureRef = useRef<boolean>(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const wheelScrubDebounceRef = useRef<number | null>(null);

  const [viewportHeight, setViewportHeight] = useState<number>(800);
  const [eyelineInnerY, setEyelineInnerY] = useState<number>(256);

  const [telemetry, setTelemetry] = useState<PrompterTelemetry>({
    progress: 0,
    elapsedSeconds: 0,
    remainingSeconds: calculateDurationSeconds(spokenWordCount, wpm),
    offsetY: 0,
    maxOffsetY: 0,
    activePauseDwell: null,
  });

  const applyGpuTransform = useCallback((y: number) => {
    const el = contentRef.current;
    if (el) {
      el.style.transform = `translate3d(0, ${-y.toFixed(3)}px, 0)`;
    }
  }, []);

  const syncTelemetryNow = useCallback(() => {
    const maxY = maxOffsetYRef.current;
    const curY = offsetYRef.current;
    const progress = maxY > 0 ? Math.min(1, Math.max(0, curY / maxY)) : 0;
    const totalSec = calculateDurationSeconds(
      spokenWordCountRef.current,
      wpmRef.current
    );
    const remainingSeconds = Math.max(0, totalSec * (1 - progress));

    setTelemetry({
      progress,
      elapsedSeconds: elapsedSecondsRef.current,
      remainingSeconds,
      offsetY: curY,
      maxOffsetY: maxY,
      activePauseDwell: activePauseRef.current
        ? { ...activePauseRef.current }
        : null,
    });
  }, []);

  const clearPassedPausesAfterOffset = useCallback((newOffsetY: number) => {
    // Allow re-triggering any pause cues that sit ahead of the new scrub position
    for (const cue of pauseCuesRef.current) {
      if (cue.triggerOffsetY > newOffsetY + 8) {
        triggeredPauseIdsRef.current.delete(cue.tokenId);
      }
    }
    activePauseRef.current = null;
  }, []);

  // Re-measure viewport, script height, pause cue offsets, and block density segments via ResizeObserver
  // Preserves exact proportional reading position so zooming fontSize mid-take keeps the active sentence pinned!
  useEffect(() => {
    const measure = () => {
      const vpH = viewportRef.current?.clientHeight || window.innerHeight || 800;
      const bodyH = textBodyRef.current?.offsetHeight || 0;

      const prevMaxY = maxOffsetYRef.current;
      const prevRatio =
        prevMaxY > 0 ? Math.min(1, Math.max(0, offsetYRef.current / prevMaxY)) : 0;

      const eyelineVisualY = (vpH * eyelinePositionRef.current) / 100;
      const innerY = mirrorVRef.current ? vpH - eyelineVisualY : eyelineVisualY;

      viewportHeightRef.current = vpH;
      eyelineInnerYRef.current = innerY;
      maxOffsetYRef.current = Math.max(0, bodyH);

      setViewportHeight(vpH);
      setEyelineInnerY(innerY);

      // Anchor proportional reading position when layout height changes (fontSize/lineHeight/margin reflow)
      if (
        prevMaxY > 0 &&
        maxOffsetYRef.current > 0 &&
        Math.abs(maxOffsetYRef.current - prevMaxY) > 4 &&
        offsetYRef.current > 0
      ) {
        const preservedY = prevRatio * maxOffsetYRef.current;
        offsetYRef.current = Math.min(
          maxOffsetYRef.current,
          Math.max(0, preservedY)
        );
        if (targetOffsetYRef.current !== null) {
          targetOffsetYRef.current = offsetYRef.current;
        }
        applyGpuTransform(offsetYRef.current);
      } else if (offsetYRef.current > maxOffsetYRef.current) {
        offsetYRef.current = maxOffsetYRef.current;
        applyGpuTransform(offsetYRef.current);
      }

      // Measure pause cue positions and piecewise block segments after layout settles
      if (measurePauseCuesRef.current) {
        pauseCuesRef.current = measurePauseCuesRef.current();
      }
      if (measureBlockSegmentsRef.current) {
        blockSegmentsRef.current = measureBlockSegmentsRef.current();
      }

      syncTelemetryNow();
    };

    measure();

    const observer = new ResizeObserver(() => {
      measure();
    });

    if (viewportRef.current) observer.observe(viewportRef.current);
    if (textBodyRef.current) observer.observe(textBodyRef.current);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [
    eyelinePosition,
    mirrorV,
    spokenWordCount,
    applyGpuTransform,
    syncTelemetryNow,
  ]);

  useEffect(() => {
    syncTelemetryNow();
  }, [wpm, spokenWordCount, syncTelemetryNow]);

  useEffect(() => {
    return () => {
      if (wheelScrubDebounceRef.current !== null) {
        window.clearTimeout(wheelScrubDebounceRef.current);
      }
    };
  }, []);

  // Compute local piecewise WPM-calibrated velocity at current offsetY
  const getLocalCalibratedPxPerSec = (
    y: number,
    maxY: number,
    totalDurationSec: number
  ): number => {
    const globalPxPerSec =
      totalDurationSec > 0 && maxY > 0 ? maxY / totalDurationSec : 0;
    if (globalPxPerSec <= 0) return 0;

    const segments = blockSegmentsRef.current;
    if (segments.length === 0) return globalPxPerSec;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (y >= seg.startOffsetY && y <= seg.endOffsetY) {
        if (seg.spokenWords >= 3 && seg.height > 10) {
          const segDuration = (seg.spokenWords / wpmRef.current) * 60;
          const localRate = seg.height / segDuration;
          // Clamp local density modulation within 0.65x..1.5x of global average so transitions feel silky
          return Math.min(
            globalPxPerSec * 1.5,
            Math.max(globalPxPerSec * 0.65, localRate)
          );
        }
        break;
      }
    }
    return globalPxPerSec;
  };

  // Core 60/120fps requestAnimationFrame delta-time GPU loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
      lastTime = now;

      const maxY = maxOffsetYRef.current;
      let y = offsetYRef.current;
      const prevY = y;

      const totalDurationSec = calculateDurationSeconds(
        spokenWordCountRef.current,
        wpmRef.current
      );
      const calibratedPxPerSec = getLocalCalibratedPxPerSec(
        y,
        maxY,
        totalDurationSec
      );

      if (!isDraggingRef.current) {
        const shuttle = shuttleAxisRef.current;

        if (Math.abs(shuttle) > 0.01) {
          // Analog gamepad / studio shuttle wheel smoothly overrides velocity (forward or reverse)
          targetOffsetYRef.current = null;
          activePauseRef.current = null;
          const baseMaxSpeed = Math.max(220, calibratedPxPerSec * 3.2);
          const targetShuttleVel = shuttle * baseMaxSpeed;
          const factor = 1 - Math.exp(-12 * dt);
          currentVelocityRef.current +=
            (targetShuttleVel - currentVelocityRef.current) * factor;
          y = Math.min(maxY, Math.max(0, y + currentVelocityRef.current * dt));
        } else if (activePauseRef.current && isPlayingRef.current && !isVoiceSyncRef.current) {
          // Active [PAUSE Xs] auto-dwell countdown
          currentVelocityRef.current *= Math.exp(-16 * dt);
          activePauseRef.current.remainingSeconds -= dt;
          elapsedSecondsRef.current += dt;
          if (activePauseRef.current.remainingSeconds <= 0) {
            activePauseRef.current = null;
          }
        } else if (targetOffsetYRef.current !== null) {
          const target = Math.min(maxY, Math.max(0, targetOffsetYRef.current));
          const diff = target - y;

          if (Math.abs(diff) < 0.35) {
            y = target;
            if (!isVoiceSyncRef.current) {
              targetOffsetYRef.current = null;
            }
          } else {
            const lerpFactor = 1 - Math.exp(-11 * dt);
            y += diff * lerpFactor;
          }

          // Hybrid Voice-Sync gentle cruise between anchor matches while speaker is actively talking
          if (
            isVoiceSyncRef.current &&
            voiceHybridCruiseRef.current &&
            lastVoiceMatchAtRef.current > 0 &&
            now - lastVoiceMatchAtRef.current < 1800 &&
            Math.abs(diff) < 35
          ) {
            const gentleCruisePx = calibratedPxPerSec * 0.52 * dt;
            const cruised = Math.min(maxY, y + gentleCruisePx);
            y = cruised;
            targetOffsetYRef.current = Math.max(
              targetOffsetYRef.current ?? target,
              cruised
            );
          }

          currentVelocityRef.current *= Math.exp(-12 * dt);

          if (isPlayingRef.current || isVoiceSyncRef.current) {
            elapsedSecondsRef.current += dt;
          }
        } else if (isPlayingRef.current && !isVoiceSyncRef.current) {
          const accelFactor = 1 - Math.exp(-10 * dt);
          currentVelocityRef.current +=
            (calibratedPxPerSec - currentVelocityRef.current) * accelFactor;

          const nextY = y + currentVelocityRef.current * dt;
          elapsedSecondsRef.current += dt;

          // Check if rolling crossed an untriggered [PAUSE Xs] cue
          let triggeredPause: PauseCueMeasurement | null = null;
          if (honorPauseCuesRef.current && pauseCuesRef.current.length > 0) {
            for (const cue of pauseCuesRef.current) {
              if (
                !triggeredPauseIdsRef.current.has(cue.tokenId) &&
                cue.triggerOffsetY >= prevY - 2 &&
                cue.triggerOffsetY <= nextY + 2
              ) {
                triggeredPause = cue;
                break;
              }
            }
          }

          if (triggeredPause) {
            triggeredPauseIdsRef.current.add(triggeredPause.tokenId);
            y = Math.min(maxY, Math.max(0, triggeredPause.triggerOffsetY));
            currentVelocityRef.current = 0;
            activePauseRef.current = {
              tokenId: triggeredPause.tokenId,
              label: triggeredPause.label,
              totalSeconds: triggeredPause.seconds,
              remainingSeconds: triggeredPause.seconds,
            };
          } else {
            y = nextY;
          }

          if (y >= maxY && maxY > 0) {
            y = maxY;
            currentVelocityRef.current = 0;
            if (!reachedEndNotifiedRef.current) {
              reachedEndNotifiedRef.current = true;
              onReachEndRef.current?.();
            }
          } else {
            reachedEndNotifiedRef.current = false;
          }
        } else {
          if (Math.abs(currentVelocityRef.current) > 0.5) {
            currentVelocityRef.current *= Math.exp(-14 * dt);
            y = Math.min(maxY, Math.max(0, y + currentVelocityRef.current * dt));
          } else {
            currentVelocityRef.current = 0;
          }
        }

        if (y !== offsetYRef.current) {
          offsetYRef.current = Math.min(maxY, Math.max(0, y));
          applyGpuTransform(offsetYRef.current);
        }
      }

      // High-frequency (~16Hz) zero-render progress broadcast for silky secondary monitor sync
      if (now - lastProgressSyncRef.current >= 60) {
        lastProgressSyncRef.current = now;
        const liveProgress =
          maxY > 0 ? Math.min(1, Math.max(0, offsetYRef.current / maxY)) : 0;
        onProgressSyncRef.current?.(liveProgress);
      }

      // Throttled telemetry HUD update (10Hz when pause countdown active, 4Hz otherwise)
      const syncInterval = activePauseRef.current ? 100 : 250;
      if (now - lastTelemetrySyncRef.current >= syncInterval) {
        lastTelemetrySyncRef.current = now;
        const progress =
          maxY > 0 ? Math.min(1, Math.max(0, offsetYRef.current / maxY)) : 0;
        const remainingSeconds = Math.max(0, totalDurationSec * (1 - progress));
        const pauseSnapshot = activePauseRef.current
          ? { ...activePauseRef.current }
          : null;

        setTelemetry((prev) => {
          if (
            !pauseSnapshot &&
            !prev.activePauseDwell &&
            Math.abs(prev.progress - progress) < 0.0005 &&
            Math.floor(prev.elapsedSeconds) ===
              Math.floor(elapsedSecondsRef.current) &&
            Math.ceil(prev.remainingSeconds) === Math.ceil(remainingSeconds)
          ) {
            return prev;
          }
          return {
            progress,
            elapsedSeconds: elapsedSecondsRef.current,
            remainingSeconds,
            offsetY: offsetYRef.current,
            maxOffsetY: maxY,
            activePauseDwell: pauseSnapshot,
          };
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [applyGpuTransform]);

  const resetToTop = useCallback(() => {
    targetOffsetYRef.current = null;
    currentVelocityRef.current = 0;
    offsetYRef.current = 0;
    elapsedSecondsRef.current = 0;
    reachedEndNotifiedRef.current = false;
    triggeredPauseIdsRef.current.clear();
    activePauseRef.current = null;
    applyGpuTransform(0);
    syncTelemetryNow();
    onUserScrubEndRef.current?.(0);
  }, [applyGpuTransform, syncTelemetryNow]);

  const skipActivePause = useCallback(() => {
    activePauseRef.current = null;
    syncTelemetryNow();
  }, [syncTelemetryNow]);

  const setShuttleInput = useCallback((axis: number) => {
    shuttleAxisRef.current = Math.min(1, Math.max(-1, axis));
  }, []);

  const nudgeByPixels = useCallback(
    (deltaPx: number) => {
      const base =
        targetOffsetYRef.current !== null
          ? targetOffsetYRef.current
          : offsetYRef.current;
      const next = Math.min(maxOffsetYRef.current, Math.max(0, base + deltaPx));
      targetOffsetYRef.current = next;
      reachedEndNotifiedRef.current = false;
      clearPassedPausesAfterOffset(next);
      syncTelemetryNow();
      onUserScrubEndRef.current?.(next);
    },
    [clearPassedPausesAfterOffset, syncTelemetryNow]
  );

  const seekToProgress = useCallback(
    (ratio: number, suppressCallback = false) => {
      const clamped = Math.min(1, Math.max(0, ratio));
      const target = clamped * maxOffsetYRef.current;
      targetOffsetYRef.current = null;
      currentVelocityRef.current = 0;
      offsetYRef.current = target;
      reachedEndNotifiedRef.current = clamped >= 0.999;
      clearPassedPausesAfterOffset(target);
      applyGpuTransform(target);
      syncTelemetryNow();
      if (!suppressCallback) {
        onUserScrubEndRef.current?.(target);
      }
    },
    [applyGpuTransform, clearPassedPausesAfterOffset, syncTelemetryNow]
  );

  const smoothSyncToProgress = useCallback(
    (ratio: number, instant = false) => {
      const clamped = Math.min(1, Math.max(0, ratio));
      const maxY = maxOffsetYRef.current;
      if (maxY <= 0) return;
      const target = clamped * maxY;
      const delta = Math.abs(target - offsetYRef.current);

      reachedEndNotifiedRef.current = clamped >= 0.999;

      if (instant || delta > viewportHeightRef.current * 1.15) {
        targetOffsetYRef.current = null;
        currentVelocityRef.current = 0;
        offsetYRef.current = target;
        applyGpuTransform(target);
        syncTelemetryNow();
      } else if (delta > 1.5) {
        targetOffsetYRef.current = target;
      }
    },
    [applyGpuTransform, syncTelemetryNow]
  );

  const scrollToElementOffset = useCallback(
    (elementTopWithinContent: number, instant = false) => {
      const desired = Math.min(
        maxOffsetYRef.current,
        Math.max(0, elementTopWithinContent - eyelineInnerYRef.current)
      );
      reachedEndNotifiedRef.current = false;
      if (instant) {
        targetOffsetYRef.current = null;
        offsetYRef.current = desired;
        applyGpuTransform(desired);
        syncTelemetryNow();
      } else {
        targetOffsetYRef.current = desired;
      }
    },
    [applyGpuTransform, syncTelemetryNow]
  );

  const consumeDragFlag = useCallback(() => {
    const dragged = wasDragGestureRef.current;
    wasDragGestureRef.current = false;
    return dragged;
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      const dir = mirrorVRef.current ? -1 : 1;
      const delta = e.deltaY * 0.85 * dir;
      targetOffsetYRef.current = null;
      currentVelocityRef.current = 0;
      const nextY = Math.min(
        maxOffsetYRef.current,
        Math.max(0, offsetYRef.current + delta)
      );
      offsetYRef.current = nextY;
      reachedEndNotifiedRef.current = false;
      clearPassedPausesAfterOffset(nextY);
      applyGpuTransform(nextY);
      syncTelemetryNow();

      if (wheelScrubDebounceRef.current !== null) {
        window.clearTimeout(wheelScrubDebounceRef.current);
      }
      wheelScrubDebounceRef.current = window.setTimeout(() => {
        onUserScrubEndRef.current?.(offsetYRef.current);
      }, 120);
    },
    [applyGpuTransform, clearPassedPausesAfterOffset, syncTelemetryNow]
  );

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isDraggingRef.current = true;
    dragLastYRef.current = e.clientY;
    dragTotalTravelRef.current = 0;
    wasDragGestureRef.current = false;
    dragPointerIdRef.current = e.pointerId;
    targetOffsetYRef.current = null;
    currentVelocityRef.current = 0;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDraggingRef.current || dragPointerIdRef.current !== e.pointerId) {
        return;
      }
      const dy = e.clientY - dragLastYRef.current;
      dragLastYRef.current = e.clientY;
      dragTotalTravelRef.current += Math.abs(dy);
      if (dragTotalTravelRef.current > 6) {
        wasDragGestureRef.current = true;
      }
      const dir = mirrorVRef.current ? 1 : -1;
      const nextY = Math.min(
        maxOffsetYRef.current,
        Math.max(0, offsetYRef.current + dy * dir)
      );
      offsetYRef.current = nextY;
      reachedEndNotifiedRef.current = false;
      clearPassedPausesAfterOffset(nextY);
      applyGpuTransform(nextY);
    },
    [applyGpuTransform, clearPassedPausesAfterOffset]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isDraggingRef.current || dragPointerIdRef.current !== e.pointerId) {
        return;
      }
      isDraggingRef.current = false;
      dragPointerIdRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      syncTelemetryNow();
      if (wasDragGestureRef.current) {
        onUserScrubEndRef.current?.(offsetYRef.current);
      }
    },
    [syncTelemetryNow]
  );

  const getCurrentOffsetY = useCallback(() => offsetYRef.current, []);
  const getCurrentProgress = useCallback(() => {
    const maxY = maxOffsetYRef.current;
    return maxY > 0 ? Math.min(1, Math.max(0, offsetYRef.current / maxY)) : 0;
  }, []);

  return {
    viewportRef,
    contentRef,
    textBodyRef,
    telemetry,
    eyelineInnerY,
    viewportHeight,
    resetToTop,
    nudgeByPixels,
    seekToProgress,
    smoothSyncToProgress,
    scrollToElementOffset,
    skipActivePause,
    setShuttleInput,
    consumeDragFlag,
    handleWheel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    getCurrentOffsetY,
    getCurrentProgress,
  };
}
