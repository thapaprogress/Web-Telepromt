import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DesktopGlobalShortcutAction,
  DesktopStealthState,
  PrompterSettings,
  WebcamAnchorPreset,
} from '../types/teleprompter';

export interface UseDesktopStealthOptions {
  settings: PrompterSettings;
  onGlobalShortcut?: (action: DesktopGlobalShortcutAction) => void;
  onMeetingAppDetected?: (appName: string | null) => void;
}

export interface DesktopStealthApi {
  isDesktop: boolean;
  stealthState: DesktopStealthState;
  enterInterviewOverlay: (preset?: WebcamAnchorPreset) => Promise<void>;
  exitInterviewOverlay: () => Promise<void>;
  setCaptureProtection: (enabled: boolean) => Promise<void>;
  setHideFromTaskbar: (hidden: boolean) => Promise<void>;
  setClickThroughGhost: (enabled: boolean) => Promise<void>;
  setTemporaryMouseCapture: (capture: boolean) => void;
  setOverlayOpacity: (opacityPercent: number) => Promise<void>;
  snapOverlayToWebcam: (preset: WebcamAnchorPreset) => Promise<void>;
  togglePanicHide: () => Promise<void>;
}

export function useDesktopStealth(
  options: UseDesktopStealthOptions
): DesktopStealthApi {
  const { settings, onGlobalShortcut, onMeetingAppDetected } = options;

  const isDesktop =
    typeof window !== 'undefined' && Boolean(window.cueglassDesktop?.isDesktop);

  const [stealthState, setStealthState] = useState<DesktopStealthState>({
    isDesktop,
    platform:
      typeof window !== 'undefined' && window.cueglassDesktop
        ? window.cueglassDesktop.platform
        : 'web',
    windowMode: 'studio',
    captureProtection: settings.stealthCaptureProtection,
    hideFromTaskbar: settings.stealthHideTaskbar,
    clickThroughGhost: false,
    overlayOpacity: settings.overlayOpacity,
    webcamPreset: settings.overlayWebcamPreset,
    isHidden: false,
    detectedMeetingApp: null,
    globalShortcutsRegistered: isDesktop,
  });

  const shortcutCbRef = useRef(onGlobalShortcut);
  const meetingCbRef = useRef(onMeetingAppDetected);
  shortcutCbRef.current = onGlobalShortcut;
  meetingCbRef.current = onMeetingAppDetected;

  // Hydrate live Electron stealth state and subscribe to main-process push events
  useEffect(() => {
    const bridge =
      typeof window !== 'undefined' ? window.cueglassDesktop : undefined;
    if (!bridge) return;

    let mounted = true;
    void bridge
      .getStealthState()
      .then((initial) => {
        if (mounted) {
          setStealthState(initial);
          if (initial.detectedMeetingApp) {
            meetingCbRef.current?.(initial.detectedMeetingApp);
          }
        }
      })
      .catch(() => undefined);

    const offStealth = bridge.onStealthStateChanged((next) => {
      if (mounted) setStealthState(next);
    });
    const offShortcut = bridge.onGlobalShortcut((action) => {
      shortcutCbRef.current?.(action);
    });
    const offMeeting = bridge.onMeetingAppDetected((appName) => {
      if (mounted) {
        setStealthState((prev) => ({ ...prev, detectedMeetingApp: appName }));
      }
      meetingCbRef.current?.(appName);
    });

    return () => {
      mounted = false;
      offStealth();
      offShortcut();
      offMeeting();
    };
  }, []);

  const enterInterviewOverlay = useCallback(
    async (preset?: WebcamAnchorPreset) => {
      const targetPreset = preset || settings.overlayWebcamPreset;
      const bridge = window.cueglassDesktop;
      if (bridge) {
        await bridge.setCaptureProtection(settings.stealthCaptureProtection);
        await bridge.setHideFromTaskbar(settings.stealthHideTaskbar);
        await bridge.setOverlayOpacity(settings.overlayOpacity);
        const next = await bridge.setWindowMode(
          'interview-overlay',
          targetPreset
        );
        setStealthState(next);
      } else {
        setStealthState((prev) => ({
          ...prev,
          windowMode: 'interview-overlay',
          webcamPreset: targetPreset,
          overlayOpacity: settings.overlayOpacity,
          captureProtection: settings.stealthCaptureProtection,
          hideFromTaskbar: settings.stealthHideTaskbar,
          isHidden: false,
        }));
      }
    },
    [
      settings.overlayOpacity,
      settings.overlayWebcamPreset,
      settings.stealthCaptureProtection,
      settings.stealthHideTaskbar,
    ]
  );

  const exitInterviewOverlay = useCallback(async () => {
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.setWindowMode('studio');
      setStealthState(next);
    } else {
      setStealthState((prev) => ({
        ...prev,
        windowMode: 'studio',
        clickThroughGhost: false,
        isHidden: false,
      }));
    }
  }, []);

  const setCaptureProtection = useCallback(async (enabled: boolean) => {
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.setCaptureProtection(enabled);
      setStealthState(next);
    } else {
      setStealthState((prev) => ({ ...prev, captureProtection: enabled }));
    }
  }, []);

  const setHideFromTaskbar = useCallback(async (hidden: boolean) => {
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.setHideFromTaskbar(hidden);
      setStealthState(next);
    } else {
      setStealthState((prev) => ({ ...prev, hideFromTaskbar: hidden }));
    }
  }, []);

  const setClickThroughGhost = useCallback(async (enabled: boolean) => {
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.setClickThroughGhost(enabled);
      setStealthState(next);
    } else {
      setStealthState((prev) => ({ ...prev, clickThroughGhost: enabled }));
    }
  }, []);

  const setTemporaryMouseCapture = useCallback((capture: boolean) => {
    window.cueglassDesktop?.setTemporaryMouseCapture(capture);
  }, []);

  const setOverlayOpacity = useCallback(async (opacityPercent: number) => {
    const clamped = Math.min(100, Math.max(35, opacityPercent));
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.setOverlayOpacity(clamped);
      setStealthState(next);
    } else {
      setStealthState((prev) => ({ ...prev, overlayOpacity: clamped }));
    }
  }, []);

  const snapOverlayToWebcam = useCallback(
    async (preset: WebcamAnchorPreset) => {
      const bridge = window.cueglassDesktop;
      if (bridge) {
        const next = await bridge.snapOverlayToWebcam(preset);
        setStealthState(next);
      } else {
        setStealthState((prev) => ({ ...prev, webcamPreset: preset }));
      }
    },
    []
  );

  const togglePanicHide = useCallback(async () => {
    const bridge = window.cueglassDesktop;
    if (bridge) {
      const next = await bridge.togglePanicHide();
      setStealthState(next);
    } else {
      setStealthState((prev) => ({ ...prev, isHidden: !prev.isHidden }));
    }
  }, []);

  return {
    isDesktop,
    stealthState,
    enterInterviewOverlay,
    exitInterviewOverlay,
    setCaptureProtection,
    setHideFromTaskbar,
    setClickThroughGhost,
    setTemporaryMouseCapture,
    setOverlayOpacity,
    snapOverlayToWebcam,
    togglePanicHide,
  };
}
