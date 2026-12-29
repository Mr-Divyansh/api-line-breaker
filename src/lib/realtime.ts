import { useEffect, useRef, useState } from 'react';
import { getApiBaseUrl } from './api';
import { subscribeDemoDbChanges } from './localDemoDb';

export interface RealtimeQueueEvent {
  type: string;
  version: number;
  timestamp: string;
  department_id: string | null;
  token_number: string | null;
  status: string | null;
  entity_id: string | null;
  reason?: string | null;
  is_demo?: boolean | null;
}

interface UseQueueRealtimeOptions {
  departmentId?: string | null;
  enabled?: boolean;
  onEvent: (event: RealtimeQueueEvent) => void;
  fallbackPollMs?: number;
}

const TRACKED_EVENTS = [
  'queue:updated',
  'token:created',
  'message:sent',
  'message:read',
  'department:updated',
  'appointment:updated',
  'settings:updated',
  'staff:updated',
] as const;

/**
 * Subscribes to server-authoritative SSE queue updates with automatic exponential-backoff
 * reconnection and a reliable polling fallback if EventSource is unavailable or drops.
 */
export function useQueueRealtime({
  departmentId = null,
  enabled = true,
  onEvent,
  fallbackPollMs = 10_000,
}: UseQueueRealtimeOptions): { connected: boolean } {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setConnected(false);
      return;
    }

    let closed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let retryDelayMs = 1500;
    let sseConnected = false;

    const connect = () => {
      if (closed || typeof window.EventSource !== 'function') return;
      const qs = departmentId ? `?department_id=${encodeURIComponent(departmentId)}` : '';
      const base = getApiBaseUrl();
      try {
        source = new EventSource(`${base}/api/v1/events/queue${qs}`, { withCredentials: true });
      } catch {
        scheduleReconnect();
        return;
      }

      source.addEventListener('connected', () => {
        sseConnected = true;
        retryDelayMs = 1500;
        if (!closed) setConnected(true);
      });

      const handleMsg = (eventName: string) => (ev: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(ev.data) as Omit<RealtimeQueueEvent, 'type'>;
          onEventRef.current({ ...parsed, type: eventName });
        } catch {
          // Ignore malformed keepalives
        }
      };

      for (const name of TRACKED_EVENTS) {
        source.addEventListener(name, handleMsg(name) as EventListener);
      }

      source.onerror = () => {
        sseConnected = false;
        if (!closed) setConnected(false);
        source?.close();
        source = null;
        scheduleReconnect();
      };
    };

    const scheduleReconnect = () => {
      if (closed || reconnectTimer !== null) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        retryDelayMs = Math.min(15_000, retryDelayMs * 1.6);
        connect();
      }, retryDelayMs);
    };

    connect();

    const unsubscribeDemoDb = subscribeDemoDbChanges((reason) => {
      if (closed) return;
      onEventRef.current({
        type: reason === 'token:created' ? 'token:created' : 'queue:updated',
        version: Date.now(),
        timestamp: new Date().toISOString(),
        department_id: departmentId,
        token_number: null,
        status: null,
        entity_id: null,
        reason,
      });
    });

    const pollTimer =
      fallbackPollMs > 0
        ? window.setInterval(() => {
            if (!sseConnected && !closed) {
              onEventRef.current({
                type: 'poll:fallback',
                version: 0,
                timestamp: new Date().toISOString(),
                department_id: departmentId,
                token_number: null,
                status: null,
                entity_id: null,
              });
            }
          }, fallbackPollMs)
        : null;

    return () => {
      closed = true;
      setConnected(false);
      unsubscribeDemoDb();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      source?.close();
    };
  }, [departmentId, enabled, fallbackPollMs]);

  return { connected };
}
