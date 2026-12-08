import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignLeft,
  AlignRight,
  Camera,
  CameraOff,
  Circle,
  Download,
  Film,
  FlipHorizontal2,
  Grid3X3,
  Play,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { CameraDockPosition } from '../types/teleprompter';
import { formatTimeMMSS } from '../utils/scriptParser';

export interface RecordedTake {
  id: string;
  takeNumber: number;
  url: string;
  durationSec: number;
  createdAt: number;
}

export interface CameraMonitorProps {
  scriptTitle: string;
  isRolling: boolean;
  autoRecordOnRoll: boolean;
  dockPosition: CameraDockPosition;
  opacity: number; // 40 - 100
  detectedMeetingApp?: string | null;
  autoDisableInZoom?: boolean;
  onChangeDockPosition: (pos: CameraDockPosition) => void;
  onChangeOpacity: (opacity: number) => void;
  onToggleAutoRecord: (enabled: boolean) => void;
  onAutoYieldCamera?: (reason: string) => void;
  onClose: () => void;
}

export function CameraMonitor({
  scriptTitle,
  isRolling,
  autoRecordOnRoll,
  dockPosition,
  opacity,
  detectedMeetingApp = null,
  autoDisableInZoom = true,
  onChangeDockPosition,
  onChangeOpacity,
  onToggleAutoRecord,
  onAutoYieldCamera,
  onClose,
}: CameraMonitorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const recordSecondsRef = useRef<number>(0);
  const takeCounterRef = useRef<number>(1);
  const prevRollingRef = useRef<boolean>(isRolling);

  const [status, setStatus] = useState<'initializing' | 'ready' | 'error'>(
    'initializing'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasAudio, setHasAudio] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordSeconds, setRecordSeconds] = useState<number>(0);
  const [mirrorPreview, setMirrorPreview] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [showDeviceDrawer, setShowDeviceDrawer] = useState<boolean>(false);
  const [showTakesTray, setShowTakesTray] = useState<boolean>(false);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');

  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const [previewTakeId, setPreviewTakeId] = useState<string | null>(null);
  const takesRef = useRef<RecordedTake[]>([]);
  takesRef.current = takes;

  const stopTracksOnly = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore teardown stop error
      }
    }
    recorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Revoke all recorded Blob URLs strictly on unmount
  useEffect(() => {
    return () => {
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // Ignore enumeration errors
    }
  }, []);

  // Auto-release webcam immediately when Zoom / Teams / Webex is active on Windows
  useEffect(() => {
    if (autoDisableInZoom && detectedMeetingApp) {
      stopTracksOnly();
      onAutoYieldCamera?.(
        `Camera Monitor paused automatically so ${detectedMeetingApp} retains full webcam access.`
      );
      onClose();
    }
  }, [
    autoDisableInZoom,
    detectedMeetingApp,
    onAutoYieldCamera,
    onClose,
    stopTracksOnly,
  ]);

  // Acquire webcam + mic stream whenever selected devices change
  useEffect(() => {
    if (autoDisableInZoom && detectedMeetingApp) return;
    let cancelled = false;

    const startCamera = async () => {
      stopTracksOnly();
      setStatus('initializing');
      setErrorMsg(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorMsg('Camera capture is not supported in this browser.');
        return;
      }

      const videoConstraint: MediaTrackConstraints = selectedVideoId
        ? {
            deviceId: { exact: selectedVideoId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      const audioConstraint: boolean | MediaTrackConstraints = selectedAudioId
        ? { deviceId: { exact: selectedAudioId } }
        : true;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: audioConstraint,
          });
          if (!cancelled) setHasAudio(true);
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false,
          });
          if (!cancelled) setHasAudio(false);
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatus('ready');
        void refreshDevices();
      } catch (err) {
        if (cancelled) return;
        const isBusy =
          err instanceof Error &&
          (err.name === 'NotReadableError' || err.name === 'AbortError');
        if (isBusy && autoDisableInZoom) {
          stopTracksOnly();
          onAutoYieldCamera?.(
            'Webcam is currently in use by Zoom or another meeting app. Camera Monitor was released automatically.'
          );
          onClose();
          return;
        }
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in browser settings.'
            : 'Unable to access selected camera. Verify no other app is locking the device.';
        setStatus('error');
        setErrorMsg(message);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopTracksOnly();
    };
  }, [
    autoDisableInZoom,
    detectedMeetingApp,
    onAutoYieldCamera,
    onClose,
    selectedVideoId,
    selectedAudioId,
    stopTracksOnly,
    refreshDevices,
  ]);

  const handleStartRecording = useCallback(() => {
    const stream = streamRef.current;
    if (
      !stream ||
      typeof MediaRecorder === 'undefined' ||
      (recorderRef.current && recorderRef.current.state === 'recording')
    ) {
      return;
    }

    setPreviewTakeId(null);
    chunksRef.current = [];
    const preferredTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType =
      preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';

    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerIntervalRef.current !== null) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        setIsRecording(false);
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, {
            type: mimeType || 'video/webm',
          });
          const url = URL.createObjectURL(blob);
          const takeNum = takeCounterRef.current++;
          const newTake: RecordedTake = {
            id: `take_${Date.now()}_${takeNum}`,
            takeNumber: takeNum,
            url,
            durationSec: Math.max(1, recordSecondsRef.current),
            createdAt: Date.now(),
          };
          setTakes((prev) => [newTake, ...prev]);
          setShowTakesTray(true);
        }
      };

      recorder.start(500);
      recorderRef.current = recorder;
      recordSecondsRef.current = 0;
      setRecordSeconds(0);
      setIsRecording(true);
      timerIntervalRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      setErrorMsg('Failed to start browser MediaRecorder session.');
    }
  }, []);

  const handleStopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  // Auto-Record synced cleanly to Stage Roll / Pause transitions
  useEffect(() => {
    const wasRolling = prevRollingRef.current;
    prevRollingRef.current = isRolling;
    if (!autoRecordOnRoll || status !== 'ready') return;

    if (!wasRolling && isRolling && !isRecording) {
      handleStartRecording();
    } else if (wasRolling && !isRolling && isRecording) {
      handleStopRecording();
    }
  }, [
    autoRecordOnRoll,
    handleStartRecording,
    handleStopRecording,
    isRecording,
    isRolling,
    status,
  ]);

  const handleDownloadTake = useCallback(
    (take: RecordedTake) => {
      const safeTitle =
        scriptTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'teleprompter-take';
      const a = document.createElement('a');
      a.href = take.url;
      a.download = `${safeTitle}-take-${take.takeNumber}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [scriptTitle]
  );

  const handleDeleteTake = useCallback((takeId: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === takeId);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== takeId);
    });
    setPreviewTakeId((curr) => (curr === takeId ? null : curr));
  }, []);

  const activePreviewTake = takes.find((t) => t.id === previewTakeId) || null;

  const dockClass =
    dockPosition === 'top-center'
      ? 'top-16 left-1/2 -translate-x-1/2'
      : dockPosition === 'top-left'
      ? 'top-16 left-4'
      : 'top-16 right-4';

  return (
    <div
      className={`fixed ${dockClass} z-40 w-80 sm:w-[340px] rounded-xl bg-[#0F172A] border border-slate-700/80 shadow-2xl backdrop-blur-md overflow-hidden transition-opacity`}
      style={{ opacity: opacity / 100 }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-xs font-medium text-slate-200 truncate">
            Camera Monitor
          </span>
          {isRecording && (
            <span className="font-mono-tabular text-[11px] font-semibold text-red-400 whitespace-nowrap">
              REC {formatTimeMMSS(recordSeconds)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            title="Toggle framing grid"
            className={`p-1.5 rounded-md transition-colors ${
              showGuides
                ? 'text-sky-400 bg-sky-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMirrorPreview((v) => !v)}
            title="Mirror preview"
            className={`p-1.5 rounded-md transition-colors ${
              mirrorPreview
                ? 'text-sky-400 bg-sky-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowDeviceDrawer((v) => !v)}
            title="Camera/Mic inputs, Dock position & Opacity"
            className={`p-1.5 rounded-md transition-colors ${
              showDeviceDrawer
                ? 'text-sky-400 bg-sky-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopTracksOnly();
              onClose();
            }}
            title="Close camera monitor"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Device / Dock / Opacity Controls */}
      {showDeviceDrawer && (
        <div className="p-3 bg-slate-950/90 border-b border-slate-800 space-y-2.5 text-[11px]">
          <div className="space-y-1">
            <label className="text-slate-400 block">Camera Input</label>
            <select
              value={selectedVideoId}
              onChange={(e) => setSelectedVideoId(e.target.value)}
              className="w-full px-2 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value="">Default Camera</option>
              {videoDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-slate-400 block">Microphone Input</label>
            <select
              value={selectedAudioId}
              onChange={(e) => setSelectedAudioId(e.target.value)}
              className="w-full px-2 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none focus:border-sky-500"
            >
              <option value="">Default Microphone</option>
              {audioDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-slate-400">Lens Alignment</span>
            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-md border border-slate-800">
              <button
                type="button"
                onClick={() => onChangeDockPosition('top-left')}
                title="Dock Top-Left"
                className={`p-1 rounded ${
                  dockPosition === 'top-left'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeDockPosition('top-center')}
                title="Dock Top-Center (Under Lens)"
                className={`p-1 rounded ${
                  dockPosition === 'top-center'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignCenterHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeDockPosition('top-right')}
                title="Dock Top-Right"
                className={`p-1 rounded ${
                  dockPosition === 'top-right'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-400 shrink-0">Opacity</span>
            <input
              type="range"
              min={40}
              max={100}
              step={5}
              value={opacity}
              onChange={(e) => onChangeOpacity(Number(e.target.value))}
              className="studio-slider flex-1"
            />
            <span className="font-mono-tabular text-slate-200 w-8 text-right">
              {opacity}%
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-300">Auto-REC with Stage Roll</span>
            <button
              type="button"
              onClick={() => onToggleAutoRecord(!autoRecordOnRoll)}
              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                autoRecordOnRoll
                  ? 'bg-red-500/20 text-red-300 border-red-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700'
              }`}
            >
              {autoRecordOnRoll ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      )}

      {/* Video Viewport (Live Feed OR Recorded Take Playback) */}
      <div className="relative aspect-video bg-black overflow-hidden">
        {activePreviewTake ? (
          <div className="relative w-full h-full">
            <video
              key={activePreviewTake.id}
              src={activePreviewTake.url}
              controls
              autoPlay
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setPreviewTakeId(null)}
              className="absolute top-2 right-2 px-2 py-1 rounded bg-black/80 text-[11px] font-medium text-white border border-slate-700 hover:bg-slate-900"
            >
              Back to Live
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className="w-full h-full object-cover"
              style={{
                transform: mirrorPreview ? 'scaleX(-1)' : 'none',
              }}
            />

            {status === 'initializing' && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-xs text-slate-400">
                Connecting camera...
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-slate-950/95">
                <CameraOff className="w-6 h-6 text-red-400 mb-2" />
                <p className="text-xs text-slate-300 leading-relaxed">
                  {errorMsg}
                </p>
              </div>
            )}

            {status === 'ready' && showGuides && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
                <div className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 w-5 h-5 border border-sky-400/60 rounded-full" />
              </div>
            )}
          </>
        )}
      </div>

      {/* Recorder Controls */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-900/95 border-t border-slate-800">
        {!isRecording ? (
          <button
            type="button"
            disabled={status !== 'ready'}
            onClick={handleStartRecording}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Circle className="w-3 h-3 fill-current" />
            Record Take
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200 hover:bg-white text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="w-3 h-3 fill-current" />
            Stop
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          {takes.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowTakesTray((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                showTakesTray
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Takes ({takes.length})
            </button>
          ) : (
            <span className="text-[11px] text-slate-400 truncate">
              {status === 'ready'
                ? autoRecordOnRoll
                  ? 'Auto-REC armed'
                  : hasAudio
                  ? '720p · Audio ready'
                  : '720p · Video only'
                : 'Offline'}
            </span>
          )}
        </div>
      </div>

      {/* Session Take History Tray */}
      {showTakesTray && takes.length > 0 && (
        <div className="max-h-40 overflow-y-auto border-t border-slate-800 bg-slate-950/95 divide-y divide-slate-800/70">
          {takes.map((take) => (
            <div
              key={take.id}
              className="flex items-center justify-between px-3 py-2 text-xs gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-slate-200 whitespace-nowrap">
                  Take {take.takeNumber}
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {formatTimeMMSS(take.durationSec)}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewTakeId(
                      previewTakeId === take.id ? null : take.id
                    )
                  }
                  title="Preview take"
                  className={`p-1.5 rounded ${
                    previewTakeId === take.id
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTake(take)}
                  title="Download .webm"
                  className="p-1.5 rounded text-sky-400 hover:text-sky-300 hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTake(take.id)}
                  title="Delete take"
                  className="p-1.5 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
