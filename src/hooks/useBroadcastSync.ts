import { useCallback, useEffect, useRef, useState } from 'react';
import type { BroadcastSyncMessage } from '../types/teleprompter';

const CHANNEL_NAME = 'cueglass_stage_sync_v2';
const STORAGE_BUS_KEY = 'cueglass_stage_sync_bus_v2';

export interface UseBroadcastSyncOptions {
  enabled: boolean;
  role: 'producer' | 'monitor';
  onMessage: (msg: BroadcastSyncMessage) => void;
  onSyncRequested?: () => void;
}

/**
 * 100% offline Dual-Window Producer / Beam-Splitter Stage Sync.
 * Uses BroadcastChannel for low-latency 60Hz-ready sync, plus a localStorage
 * `storage` event fallback and explicit REQUEST_SYNC handshake so newly opened
 * Pop-Up Monitor windows ALWAYS receive the exact live file immediately.
 */
export function useBroadcastSync({
  enabled,
  role,
  onMessage,
  onSyncRequested,
}: UseBroadcastSyncOptions) {
  const senderIdRef = useRef<string>(
    `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const onMessageRef = useRef(onMessage);
  const onSyncRequestedRef = useRef(onSyncRequested);
  onMessageRef.current = onMessage;
  onSyncRequestedRef.current = onSyncRequested;

  const [peerConnected, setPeerConnected] = useState(false);
  const peerTimeoutRef = useRef<number | null>(null);

  const isSupported = typeof BroadcastChannel !== 'undefined';

  const markPeerAlive = useCallback(() => {
    setPeerConnected(true);
    if (peerTimeoutRef.current !== null) {
      window.clearTimeout(peerTimeoutRef.current);
    }
    peerTimeoutRef.current = window.setTimeout(() => {
      setPeerConnected(false);
    }, 6500);
  }, []);

  const postSync = useCallback(
    (
      type: BroadcastSyncMessage['type'],
      payload?: BroadcastSyncMessage['payload']
    ) => {
      const message: BroadcastSyncMessage = {
        senderId: senderIdRef.current,
        type,
        payload: payload
          ? { ...payload, sentAt: Date.now() }
          : { sentAt: Date.now() },
      };

      if (channelRef.current) {
        try {
          channelRef.current.postMessage(message);
        } catch {
          // Channel may be closing
        }
      }

      // Mirror non-high-frequency state/control messages through localStorage `storage` bus
      // so same-origin tabs stay synchronized even if BroadcastChannel throttles in background.
      if (type !== 'SCROLL_SYNC' && type !== 'PING' && type !== 'PONG') {
        try {
          window.localStorage.setItem(
            STORAGE_BUS_KEY,
            JSON.stringify({
              ...message,
              nonce: Math.random().toString(36).slice(2, 8),
            })
          );
        } catch {
          // Ignore quota or storage-restricted environments
        }
      }
    },
    []
  );

  const requestSync = useCallback(() => {
    postSync('REQUEST_SYNC');
  }, [postSync]);

  useEffect(() => {
    if (!enabled) {
      setPeerConnected(false);
      return;
    }

    const handleIncoming = (data: BroadcastSyncMessage | null | undefined) => {
      if (!data || !data.senderId || data.senderId === senderIdRef.current) {
        return;
      }

      markPeerAlive();

      if (data.type === 'PING') {
        postSync('PONG');
        if (role === 'producer') {
          onSyncRequestedRef.current?.();
        }
        return;
      }

      if (data.type === 'PONG') {
        return;
      }

      if (data.type === 'REQUEST_SYNC') {
        if (role === 'producer') {
          onSyncRequestedRef.current?.();
        }
        return;
      }

      onMessageRef.current(data);
    };

    let channel: BroadcastChannel | null = null;
    if (isSupported) {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = channel;
      channel.onmessage = (event: MessageEvent<BroadcastSyncMessage>) => {
        handleIncoming(event.data);
      };
    }

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== STORAGE_BUS_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as BroadcastSyncMessage;
        handleIncoming(parsed);
      } catch {
        // Ignore malformed payloads
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    // Immediate handshake on mount
    if (role === 'monitor') {
      postSync('REQUEST_SYNC');
    } else {
      postSync('PING');
    }

    const heartbeat = window.setInterval(() => {
      postSync('PING');
    }, 2500);

    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener('storage', handleStorageEvent);
      if (peerTimeoutRef.current !== null) {
        window.clearTimeout(peerTimeoutRef.current);
      }
      if (channel) {
        channel.close();
      }
      channelRef.current = null;
    };
  }, [enabled, isSupported, markPeerAlive, postSync, role]);

  return {
    isSupported,
    peerConnected,
    postSync,
    requestSync,
  };
}
