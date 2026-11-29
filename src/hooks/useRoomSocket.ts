import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientGameSnapshot, ClientPrivateCard, NotificationRecord } from '../engine/types';
import type { MqttRelayClient } from './mqttFallback';

export interface ConnectedClientInfo {
  token: string;
  playerName: string | null;
}

export interface IncomingClientAction {
  token: string;
  action: {
    type: 'JOIN_ROOM' | 'RENAME_PLAYER' | 'CLAIM_HYBRID_ROLE' | 'CLIENT_VOTE' | 'CLIENT_VERDICT' | 'REQUEST_SYNC';
    desiredName?: string;
    newName?: string;
    roleId?: string;
    targetIdx?: number;
    verdictType?: 'kill' | 'save';
  };
}

interface UseRoomSocketOptions {
  onClientAction?: (incoming: IncomingClientAction) => void;
  onNotificationAck?: (notificationId: string, deliveredCount: number) => void;
  onClientJoinAccepted?: (playerName: string, roomCode: string) => void;
  onClientJoinRejected?: (reason: string) => void;
  onClientPublicSync?: (snapshot: ClientGameSnapshot) => void;
  onClientPrivateSync?: (privateCard: ClientPrivateCard) => void;
  onClientTimerSync?: (payload: { remain: number; total: number; running: boolean; endsAt: number | null }) => void;
  onClientDefenseSync?: (payload: { remain: number; duration: number; endsAt: number | null; killCnt: number; saveCnt: number }) => void;
  onClientNotification?: (notification: NotificationRecord) => void;
  onClientActionRejected?: (reason: string) => void;
  onRoomClosed?: () => void;
}

export function getClientToken(): string {
  try {
    let tk = sessionStorage.getItem('ww_v3_client_token');
    if (!tk) {
      tk = `tk_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      sessionStorage.setItem('ww_v3_client_token', tk);
    }
    return tk;
  } catch {
    return `tk_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getWsUrl(): string {
  const envUrl = (import.meta.env?.VITE_WS_URL as string | undefined)?.trim();
  if (envUrl) return envUrl;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function generateLocalRoomCode(): string {
  return String(Math.floor(10000 + Math.random() * 90000));
}

export function useRoomSocket(options: UseRoomSocketOptions) {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [mode, setMode] = useState<'offline' | 'host' | 'client'>('offline');
  const [connected, setConnected] = useState(false);
  const [onlineClients, setOnlineClients] = useState<ConnectedClientInfo[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const mqttRef = useRef<MqttRelayClient | null>(null);
  const transportRef = useRef<'ws' | 'mqtt'>('ws');
  const reconnectTimerRef = useRef<number | null>(null);
  const modeRef = useRef<'offline' | 'host' | 'client'>('offline');
  const roomCodeRef = useRef<string | null>(null);
  const joinNameRef = useRef<string>('');
  const mqttClientsRef = useRef<Map<string, ConnectedClientInfo>>(new Map());
  const mqttLastPrivateHashRef = useRef<Record<string, string>>({});
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const cleanupTransport = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (mqttRef.current) {
      try {
        mqttRef.current.close();
      } catch {
        // ignore
      }
      mqttRef.current = null;
    }
    setConnected(false);
  }, []);

  const sendRawWs = useCallback((payload: unknown): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleServerMessage = useCallback(
    (msg: Record<string, unknown>) => {
      const t = msg.type;
      if (t === 'ROOM_READY' && typeof msg.roomCode === 'string') {
        roomCodeRef.current = msg.roomCode;
        setRoomCode(msg.roomCode);
        try {
          sessionStorage.setItem('ww_v3_host_room', msg.roomCode);
        } catch {
          // ignore
        }
        return;
      }
      if (t === 'PRESENCE_UPDATE' && Array.isArray(msg.clients)) {
        setOnlineClients(msg.clients as ConnectedClientInfo[]);
        return;
      }
      if (t === 'CLIENT_ACTION' && typeof msg.token === 'string' && msg.action) {
        optionsRef.current.onClientAction?.({
          token: msg.token,
          action: msg.action as IncomingClientAction['action'],
        });
        return;
      }
      if (t === 'NOTIFICATION_ACK' && typeof msg.notificationId === 'string') {
        optionsRef.current.onNotificationAck?.(msg.notificationId, Number(msg.deliveredCount) || 0);
        return;
      }
      if (t === 'HOST_PING' && modeRef.current === 'client' && roomCodeRef.current) {
        if (transportRef.current === 'ws') {
          sendRawWs({
            type: 'CLIENT_JOIN_ROOM',
            roomCode: roomCodeRef.current,
            token: getClientToken(),
            desiredName: joinNameRef.current,
          });
        } else if (mqttRef.current) {
          mqttRef.current.publish(`masoi_v3/${roomCodeRef.current}/in`, {
            type: 'CLIENT_ACTION',
            token: getClientToken(),
            action: { type: 'JOIN_ROOM', desiredName: joinNameRef.current },
          });
        }
        return;
      }
      if (t === 'JOIN_ACCEPTED' && typeof msg.playerName === 'string' && typeof msg.roomCode === 'string') {
        optionsRef.current.onClientJoinAccepted?.(msg.playerName, msg.roomCode);
        return;
      }
      if (t === 'JOIN_REJECTED' && typeof msg.reason === 'string') {
        modeRef.current = 'offline';
        setMode('offline');
        roomCodeRef.current = null;
        setRoomCode(null);
        cleanupTransport();
        optionsRef.current.onClientJoinRejected?.(msg.reason);
        return;
      }
      if (t === 'PUBLIC_SYNC' && msg.snapshot) {
        optionsRef.current.onClientPublicSync?.(msg.snapshot as ClientGameSnapshot);
        return;
      }
      if (t === 'PRIVATE_SYNC' && msg.privateCard) {
        optionsRef.current.onClientPrivateSync?.(msg.privateCard as ClientPrivateCard);
        return;
      }
      if (t === 'TIMER_SYNC' && msg.payload) {
        optionsRef.current.onClientTimerSync?.(
          msg.payload as { remain: number; total: number; running: boolean; endsAt: number | null },
        );
        return;
      }
      if (t === 'DEFENSE_SYNC' && msg.payload) {
        optionsRef.current.onClientDefenseSync?.(
          msg.payload as { remain: number; duration: number; endsAt: number | null; killCnt: number; saveCnt: number },
        );
        return;
      }
      if (t === 'NOTIFICATION' && msg.notification) {
        optionsRef.current.onClientNotification?.(msg.notification as NotificationRecord);
        return;
      }
      if (t === 'ACTION_REJECTED' && typeof msg.reason === 'string') {
        optionsRef.current.onClientActionRejected?.(msg.reason);
        return;
      }
      if (t === 'ROOM_CLOSED') {
        modeRef.current = 'offline';
        setMode('offline');
        roomCodeRef.current = null;
        setRoomCode(null);
        cleanupTransport();
        optionsRef.current.onRoomClosed?.();
      }
    },
    [cleanupTransport, sendRawWs],
  );

  // Automatic fallback for pure static deployments (e.g., Cloudflare Pages without a Node server)
  const connectMqttFallback = useCallback(
    async (targetMode: 'host' | 'client', targetRoomCode?: string) => {
      cleanupTransport();
      transportRef.current = 'mqtt';
      const code = targetRoomCode || roomCodeRef.current || generateLocalRoomCode();
      roomCodeRef.current = code;
      setRoomCode(code);

      const { createMqttRelayClient } = await import('./mqttFallback');
      if (modeRef.current !== targetMode) return;

      const myToken = getClientToken();
      const clientId = `ms3_${targetMode}_${myToken.slice(-8)}_${Math.random().toString(36).slice(2, 6)}`;
      const base = `masoi_v3/${code}`;

      const client = createMqttRelayClient({
        clientId,
        onConnect: () => {
          setConnected(true);
          if (targetMode === 'host') {
            client.subscribe([`${base}/in`]);
            try {
              sessionStorage.setItem('ww_v3_host_room', code);
            } catch {
              // ignore
            }
            client.publish(`${base}/pub`, { type: 'HOST_PING', roomCode: code });
          } else {
            client.subscribe([`${base}/pub`, `${base}/priv/${myToken}`]);
            client.publish(`${base}/in`, {
              type: 'CLIENT_ACTION',
              token: myToken,
              action: { type: 'JOIN_ROOM', desiredName: joinNameRef.current },
            });
          }
        },
        onMessage: (_topic, data) => {
          if (!data || typeof data !== 'object') return;
          const msg = data as Record<string, unknown>;
          if (targetMode === 'host' && msg.type === 'CLIENT_ACTION' && typeof msg.token === 'string') {
            const action = msg.action as IncomingClientAction['action'] | undefined;
            if (action?.type === 'JOIN_ROOM') {
              mqttClientsRef.current.set(msg.token, {
                token: msg.token,
                playerName: action.desiredName || null,
              });
              setOnlineClients(Array.from(mqttClientsRef.current.values()));
            }
          }
          handleServerMessage(msg);
        },
        onClose: () => {
          setConnected(false);
          if (modeRef.current !== 'offline' && roomCodeRef.current) {
            reconnectTimerRef.current = window.setTimeout(() => {
              if (modeRef.current !== 'offline') {
                void connectMqttFallback(modeRef.current, roomCodeRef.current || undefined);
              }
            }, 2200);
          }
        },
      });
      mqttRef.current = client;
    },
    [cleanupTransport, handleServerMessage],
  );

  const connectSocket = useCallback(
    (targetMode: 'host' | 'client', targetRoomCode?: string, desiredName?: string) => {
      cleanupTransport();
      modeRef.current = targetMode;
      setMode(targetMode);
      if (targetRoomCode) {
        roomCodeRef.current = targetRoomCode;
        setRoomCode(targetRoomCode);
      }
      if (desiredName !== undefined) joinNameRef.current = desiredName;

      // If we already detected static hosting earlier in this session, go straight to MQTT relay
      if (transportRef.current === 'mqtt') {
        void connectMqttFallback(targetMode, roomCodeRef.current || undefined);
        return;
      }

      let opened = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(getWsUrl());
      } catch {
        void connectMqttFallback(targetMode, roomCodeRef.current || undefined);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        opened = true;
        transportRef.current = 'ws';
        setConnected(true);
        if (targetMode === 'host') {
          sendRawWs({
            type: 'HOST_OPEN_ROOM',
            roomCode: roomCodeRef.current || undefined,
            hostToken: getClientToken(),
          });
        } else if (targetMode === 'client' && roomCodeRef.current) {
          sendRawWs({
            type: 'CLIENT_JOIN_ROOM',
            roomCode: roomCodeRef.current,
            token: getClientToken(),
            desiredName: joinNameRef.current,
          });
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg && typeof msg.type === 'string') handleServerMessage(msg);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (modeRef.current === 'offline') return;
        // Static host (e.g. Cloudflare Pages) rejects `/ws` before opening -> auto-switch to MQTT relay
        if (!opened) {
          void connectMqttFallback(targetMode, roomCodeRef.current || undefined);
          return;
        }
        if (roomCodeRef.current) {
          reconnectTimerRef.current = window.setTimeout(() => {
            if (modeRef.current !== 'offline') {
              connectSocket(modeRef.current, roomCodeRef.current || undefined, joinNameRef.current);
            }
          }, 1800);
        }
      };
    },
    [cleanupTransport, connectMqttFallback, handleServerMessage, sendRawWs],
  );

  const openHostRoom = useCallback(
    (existingCode?: string) => {
      connectSocket('host', existingCode);
    },
    [connectSocket],
  );

  const closeHostRoom = useCallback(() => {
    const code = roomCodeRef.current;
    if (code) {
      if (transportRef.current === 'ws') {
        sendRawWs({ type: 'HOST_CLOSE_ROOM', roomCode: code });
      } else {
        mqttRef.current?.publish(`masoi_v3/${code}/pub`, { type: 'ROOM_CLOSED', roomCode: code });
      }
    }
    modeRef.current = 'offline';
    setMode('offline');
    roomCodeRef.current = null;
    setRoomCode(null);
    mqttClientsRef.current.clear();
    mqttLastPrivateHashRef.current = {};
    setOnlineClients([]);
    try {
      sessionStorage.removeItem('ww_v3_host_room');
    } catch {
      // ignore
    }
    cleanupTransport();
  }, [cleanupTransport, sendRawWs]);

  const joinRoomAsClient = useCallback(
    (code: string, desiredName: string) => {
      connectSocket('client', code.trim().toUpperCase(), desiredName.trim());
    },
    [connectSocket],
  );

  const leaveClientRoom = useCallback(() => {
    modeRef.current = 'offline';
    setMode('offline');
    roomCodeRef.current = null;
    setRoomCode(null);
    cleanupTransport();
    try {
      sessionStorage.removeItem('ww_v3_client_room');
    } catch {
      // ignore
    }
  }, [cleanupTransport]);

  const sendPublicSnapshot = useCallback(
    (snapshot: ClientGameSnapshot) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({ type: 'HOST_PUBLIC_SYNC', roomCode: code, snapshot });
      } else {
        mqttRef.current?.publish(`masoi_v3/${code}/pub`, { type: 'PUBLIC_SYNC', roomCode: code, snapshot });
      }
    },
    [sendRawWs],
  );

  const sendPrivateCards = useCallback(
    (cards: Record<string, ClientPrivateCard>, force = false) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({ type: 'HOST_PRIVATE_CARDS', roomCode: code, cards, force });
      } else if (mqttRef.current) {
        for (const [token, privateCard] of Object.entries(cards)) {
          const serialized = JSON.stringify(privateCard);
          if (force || mqttLastPrivateHashRef.current[token] !== serialized) {
            mqttLastPrivateHashRef.current[token] = serialized;
            mqttRef.current.publish(`masoi_v3/${code}/priv/${token}`, {
              type: 'PRIVATE_SYNC',
              roomCode: code,
              privateCard,
            });
          }
        }
      }
    },
    [sendRawWs],
  );

  const sendTimerSync = useCallback(
    (payload: { remain: number; total: number; running: boolean; endsAt: number | null }) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({ type: 'HOST_TIMER_SYNC', roomCode: code, payload });
      } else {
        mqttRef.current?.publish(`masoi_v3/${code}/pub`, { type: 'TIMER_SYNC', roomCode: code, payload });
      }
    },
    [sendRawWs],
  );

  const sendDefenseSync = useCallback(
    (payload: { remain: number; duration: number; endsAt: number | null; killCnt: number; saveCnt: number }) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({ type: 'HOST_DEFENSE_SYNC', roomCode: code, payload });
      } else {
        mqttRef.current?.publish(`masoi_v3/${code}/pub`, { type: 'DEFENSE_SYNC', roomCode: code, payload });
      }
    },
    [sendRawWs],
  );

  const broadcastNotification = useCallback(
    (notification: NotificationRecord): boolean => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return false;
      if (transportRef.current === 'ws') {
        return sendRawWs({
          type: 'HOST_BROADCAST_NOTIFICATION',
          roomCode: code,
          notification,
        });
      }
      const ok = mqttRef.current?.publish(`masoi_v3/${code}/pub`, {
        type: 'NOTIFICATION',
        roomCode: code,
        notification,
      });
      if (ok) {
        optionsRef.current.onNotificationAck?.(notification.id, mqttClientsRef.current.size);
      }
      return Boolean(ok);
    },
    [sendRawWs],
  );

  const replyToClient = useCallback(
    (targetToken: string, payload: unknown, replyType?: string, playerName?: string) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'host' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({
          type: 'HOST_CLIENT_REPLY',
          roomCode: code,
          targetToken,
          replyType,
          playerName,
          payload,
        });
      } else {
        if (replyType === 'JOIN_ACCEPTED' && playerName) {
          mqttClientsRef.current.set(targetToken, { token: targetToken, playerName });
          setOnlineClients(Array.from(mqttClientsRef.current.values()));
        }
        mqttRef.current?.publish(`masoi_v3/${code}/priv/${targetToken}`, payload);
      }
    },
    [sendRawWs],
  );

  const sendClientAction = useCallback(
    (action: IncomingClientAction['action']) => {
      const code = roomCodeRef.current;
      if (modeRef.current !== 'client' || !code) return;
      if (transportRef.current === 'ws') {
        sendRawWs({
          type: 'CLIENT_ACTION',
          roomCode: code,
          token: getClientToken(),
          action,
        });
      } else {
        mqttRef.current?.publish(`masoi_v3/${code}/in`, {
          type: 'CLIENT_ACTION',
          token: getClientToken(),
          action,
        });
      }
    },
    [sendRawWs],
  );

  // Re-sync automatically when waking mobile screen or coming back online
  useEffect(() => {
    const onWake = () => {
      if (document.hidden || modeRef.current === 'offline' || !roomCodeRef.current) return;
      const alive =
        transportRef.current === 'ws'
          ? wsRef.current?.readyState === WebSocket.OPEN
          : Boolean(mqttRef.current?.isConnected());
      if (!alive) {
        connectSocket(modeRef.current, roomCodeRef.current, joinNameRef.current);
      } else if (modeRef.current === 'client') {
        sendClientAction({ type: 'REQUEST_SYNC' });
      }
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    return () => {
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
      cleanupTransport();
    };
  }, [cleanupTransport, connectSocket, sendClientAction]);

  return {
    roomCode,
    mode,
    connected,
    onlineClients,
    openHostRoom,
    closeHostRoom,
    joinRoomAsClient,
    leaveClientRoom,
    sendPublicSnapshot,
    sendPrivateCards,
    sendTimerSync,
    sendDefenseSync,
    broadcastNotification,
    replyToClient,
    sendClientAction,
  };
}
