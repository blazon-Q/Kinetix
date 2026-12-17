import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveParticipantState } from '../types';

export function useRaceWebSocket(
  channel: string | null,
  uid: string | null,
  displayName: string
) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [participants, setParticipants] = useState<Record<string, LiveParticipantState>>({});
  const lastSendRef = useRef(0);

  useEffect(() => {
    if (!channel || !uid) {
      setConnected(false);
      setParticipants({});
      return;
    }

    let closedByUser = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            channel,
            uid,
            displayName,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type: string;
            channel?: string;
            onlineCount?: number;
            participants?: LiveParticipantState[];
            participant?: LiveParticipantState;
          };
          if (msg.type === 'channel:init') {
            setOnlineCount(msg.onlineCount ?? 1);
            const next: Record<string, LiveParticipantState> = {};
            for (const p of msg.participants ?? []) {
              next[p.uid] = p;
            }
            setParticipants(next);
          } else if (msg.type === 'presence:update') {
            setOnlineCount(msg.onlineCount ?? 1);
          } else if (msg.type === 'telemetry:state' && msg.participant) {
            const incoming = msg.participant;
            setParticipants((prev) => ({
              ...prev,
              [incoming.uid]: incoming,
            }));
          }
        } catch (err) {
          console.error('WS parse error:', err);
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [channel, uid, displayName]);

  const sendTelemetry = useCallback((state: Omit<LiveParticipantState, 'updatedAt'>, force = false) => {
    const now = Date.now();
    if (!force && now - lastSendRef.current < 900) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      lastSendRef.current = now;
      wsRef.current.send(
        JSON.stringify({
          type: 'telemetry:update',
          state,
        })
      );
    }
  }, []);

  return {
    connected,
    onlineCount,
    participants,
    sendTelemetry,
  };
}
