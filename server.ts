import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ClientSession {
  ws: WebSocket;
  token: string;
  playerName: string | null;
  lastPrivateHash: string;
  alive: boolean;
}

interface RoomRecord {
  code: string;
  hostWs: WebSocket | null;
  hostToken: string;
  publicSnapshot: unknown | null;
  timerPayload: unknown | null;
  defensePayload: unknown | null;
  clients: Map<string, ClientSession>;
  lastActivity: number;
}

const rooms = new Map<string, RoomRecord>();

function safeSend(ws: WebSocket | null | undefined, payload: unknown): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function broadcastPresence(room: RoomRecord) {
  const connectedClients = Array.from(room.clients.values())
    .filter((c) => c.ws.readyState === WebSocket.OPEN)
    .map((c) => ({ token: c.token, playerName: c.playerName }));

  safeSend(room.hostWs, {
    type: 'PRESENCE_UPDATE',
    roomCode: room.code,
    onlineCount: connectedClients.length,
    clients: connectedClients,
  });
}

function generateRoomCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = String(Math.floor(10000 + Math.random() * 90000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-5);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Fast health check & lightweight server metrics
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      timestamp: Date.now(),
    });
  });

  // Fast server-side SVG QR code generation (zero external dependency)
  app.get('/api/rooms/:code/qr', async (req, res) => {
    const code = String(req.params.code || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
    const origin = String(req.query.origin || '').trim();
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const baseUrl = origin.startsWith('http') ? origin : `http://localhost:${PORT}`;
    const joinUrl = `${baseUrl}/?room=${encodeURIComponent(code)}`;
    try {
      const svg = await QRCode.toString(joinUrl, {
        type: 'svg',
        margin: 1,
        width: 220,
        color: { dark: '#111827', light: '#ffffff' },
      });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(svg);
    } catch {
      res.status(500).json({ error: 'QR generation failed' });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });

  wss.on('connection', (ws) => {
    let boundRoomCode: string | null = null;
    let role: 'host' | 'client' | null = null;
    let boundToken = '';
    let isAlive = true;

    ws.on('pong', () => {
      isAlive = true;
      if (boundRoomCode && role === 'client') {
        const room = rooms.get(boundRoomCode);
        const sess = room?.clients.get(boundToken);
        if (sess) sess.alive = true;
      }
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      const type = msg.type;

      if (type === 'HOST_OPEN_ROOM') {
        const requestedCode = typeof msg.roomCode === 'string' && msg.roomCode.length >= 4
          ? msg.roomCode.trim().toUpperCase().slice(0, 8)
          : generateRoomCode();
        const hostToken = String(msg.hostToken || `host_${Date.now()}`);

        let room = rooms.get(requestedCode);
        if (!room) {
          room = {
            code: requestedCode,
            hostWs: ws,
            hostToken,
            publicSnapshot: null,
            timerPayload: null,
            defensePayload: null,
            clients: new Map(),
            lastActivity: Date.now(),
          };
          rooms.set(requestedCode, room);
        } else {
          room.hostWs = ws;
          room.hostToken = hostToken;
          room.lastActivity = Date.now();
        }

        boundRoomCode = requestedCode;
        role = 'host';
        boundToken = hostToken;

        safeSend(ws, {
          type: 'ROOM_READY',
          roomCode: requestedCode,
          onlineCount: room.clients.size,
        });

        // Ask already-connected clients to re-identify after host reload
        for (const client of room.clients.values()) {
          safeSend(client.ws, { type: 'HOST_PING', roomCode: requestedCode });
        }
        broadcastPresence(room);
        return;
      }

      if (type === 'HOST_CLOSE_ROOM') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (room && room.hostWs === ws) {
          for (const client of room.clients.values()) {
            safeSend(client.ws, { type: 'ROOM_CLOSED', roomCode: code });
          }
          rooms.delete(code);
        }
        boundRoomCode = null;
        return;
      }

      if (type === 'HOST_PUBLIC_SYNC') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        room.publicSnapshot = msg.snapshot;
        room.lastActivity = Date.now();
        for (const client of room.clients.values()) {
          safeSend(client.ws, {
            type: 'PUBLIC_SYNC',
            roomCode: code,
            snapshot: msg.snapshot,
          });
        }
        return;
      }

      if (type === 'HOST_PRIVATE_CARDS') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        room.lastActivity = Date.now();
        const cards = (msg.cards || {}) as Record<string, unknown>;
        for (const [token, privateCard] of Object.entries(cards)) {
          const client = room.clients.get(token);
          if (!client) continue;
          const serialized = JSON.stringify(privateCard);
          if (serialized !== client.lastPrivateHash || msg.force) {
            client.lastPrivateHash = serialized;
            safeSend(client.ws, {
              type: 'PRIVATE_SYNC',
              roomCode: code,
              privateCard,
            });
          }
        }
        return;
      }

      if (type === 'HOST_TIMER_SYNC') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        room.timerPayload = msg.payload;
        room.lastActivity = Date.now();
        for (const client of room.clients.values()) {
          safeSend(client.ws, { type: 'TIMER_SYNC', roomCode: code, payload: msg.payload });
        }
        return;
      }

      if (type === 'HOST_DEFENSE_SYNC') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        room.defensePayload = msg.payload;
        room.lastActivity = Date.now();
        for (const client of room.clients.values()) {
          safeSend(client.ws, { type: 'DEFENSE_SYNC', roomCode: code, payload: msg.payload });
        }
        return;
      }

      if (type === 'HOST_BROADCAST_NOTIFICATION') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        room.lastActivity = Date.now();
        const notification = msg.notification;
        let deliveredCount = 0;
        for (const client of room.clients.values()) {
          if (safeSend(client.ws, { type: 'NOTIFICATION', roomCode: code, notification })) {
            deliveredCount += 1;
          }
        }
        safeSend(ws, {
          type: 'NOTIFICATION_ACK',
          roomCode: code,
          notificationId: (notification as { id?: string })?.id,
          deliveredCount,
        });
        return;
      }

      if (type === 'HOST_CLIENT_REPLY') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const room = rooms.get(code);
        if (!room || room.hostWs !== ws) return;
        const targetToken = String(msg.targetToken || '');
        const client = room.clients.get(targetToken);
        if (!client) return;
        if (msg.replyType === 'JOIN_ACCEPTED' && typeof msg.playerName === 'string') {
          client.playerName = msg.playerName;
          broadcastPresence(room);
        }
        safeSend(client.ws, msg.payload);
        if (msg.replyType === 'JOIN_ACCEPTED' && room.publicSnapshot) {
          safeSend(client.ws, { type: 'PUBLIC_SYNC', roomCode: code, snapshot: room.publicSnapshot });
        }
        if (msg.replyType === 'JOIN_ACCEPTED' && room.timerPayload) {
          safeSend(client.ws, { type: 'TIMER_SYNC', roomCode: code, payload: room.timerPayload });
        }
        return;
      }

      // Client actions forwarded directly to host with sub-5ms latency
      if (type === 'CLIENT_JOIN_ROOM') {
        const code = String(msg.roomCode || '').trim().toUpperCase();
        const token = String(msg.token || '').trim();
        const room = rooms.get(code);
        if (!room || !room.hostWs || room.hostWs.readyState !== WebSocket.OPEN) {
          safeSend(ws, {
            type: 'JOIN_REJECTED',
            roomCode: code,
            reason: `Không tìm thấy phòng #${code} đang hoạt động. Kiểm tra lại mã hoặc nhờ Quản trò mở phòng.`,
          });
          return;
        }
        if (!token) return;

        boundRoomCode = code;
        role = 'client';
        boundToken = token;
        room.lastActivity = Date.now();
        room.clients.set(token, {
          ws,
          token,
          playerName: typeof msg.desiredName === 'string' ? msg.desiredName : null,
          lastPrivateHash: '',
          alive: true,
        });

        safeSend(room.hostWs, {
          type: 'CLIENT_ACTION',
          roomCode: code,
          token,
          action: { type: 'JOIN_ROOM', desiredName: msg.desiredName },
        });
        broadcastPresence(room);
        return;
      }

      if (type === 'CLIENT_ACTION') {
        const code = String(msg.roomCode || boundRoomCode || '').toUpperCase();
        const token = String(msg.token || boundToken || '');
        const room = rooms.get(code);
        if (!room || !room.hostWs || !token) return;
        room.lastActivity = Date.now();
        safeSend(room.hostWs, {
          type: 'CLIENT_ACTION',
          roomCode: code,
          token,
          action: msg.action,
        });
      }
    });

    ws.on('close', () => {
      if (!boundRoomCode) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;
      if (role === 'client' && boundToken) {
        const existing = room.clients.get(boundToken);
        if (existing && existing.ws === ws) {
          room.clients.delete(boundToken);
          broadcastPresence(room);
        }
      } else if (role === 'host' && room.hostWs === ws) {
        room.hostWs = null;
      }
    });

    // Heartbeat flag check
    const pingTimer = setInterval(() => {
      if (!isAlive) {
        clearInterval(pingTimer);
        ws.terminate();
        return;
      }
      isAlive = false;
      if (ws.readyState === WebSocket.OPEN) ws.ping();
    }, 25000);

    ws.on('close', () => clearInterval(pingTimer));
  });

  // Periodic stale room garbage collection (rooms inactive > 4 hours)
  setInterval(() => {
    const cutoff = Date.now() - 4 * 60 * 60 * 1000;
    for (const [code, room] of rooms.entries()) {
      if (room.lastActivity < cutoff && (!room.hostWs || room.hostWs.readyState !== WebSocket.OPEN)) {
        rooms.delete(code);
      }
    }
  }, 15 * 60 * 1000);

  // Mount Vite middleware in dev or static dist in production
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ma Soi GM server ready at http://0.0.0.0:${PORT}`);
  });
}

startServer();
