import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { RoomManager } from './RoomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.set('trust proxy', 1);
app.use(express.json());

const roomManager = new RoomManager();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'machi-koro-2-3d',
    uptimeSec: Math.round(process.uptime()),
    ...roomManager.getStats()
  });
});

if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      }
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let nextPlayerId = 1;

wss.on('connection', (ws) => {
  const playerId = `mk-${nextPlayerId++}-${Math.random().toString(36).slice(2, 6)}`;
  let currentRoom = null;

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.send(JSON.stringify({ type: 'hello', playerId, stats: roomManager.getStats() }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      if (currentRoom) {
        roomManager.leaveRoom(currentRoom.id, playerId);
        roomManager.broadcastState(currentRoom);
        currentRoom = null;
      }

      const res = roomManager.joinRoom({
        mode: msg.mode || 'public',
        roomCode: msg.roomCode,
        playerId,
        ws,
        name: msg.name,
        color: msg.color
      });

      if (!res.ok) {
        ws.send(JSON.stringify({ type: 'error', error: res.error }));
        return;
      }

      currentRoom = res.room;
      ws.send(
        JSON.stringify({
          type: 'joined',
          playerId,
          roomId: currentRoom.id,
          seatIndex: res.seatIndex,
          state: currentRoom.game.getState(),
          events: currentRoom.game.drainEvents()
        })
      );
      roomManager.broadcastState(currentRoom);
      return;
    }

    if (!currentRoom) return;
    const game = currentRoom.game;
    let res = null;

    switch (msg.type) {
      case 'start_game':
        res = game.startGame(playerId, msg.fillWithBots !== false, Number(msg.totalSeats) || 4);
        break;
      case 'roll':
        res = game.rollDice(playerId, Number(msg.diceCount) || 1);
        break;
      case 'keep_roll':
        res = game.keepRoll(playerId);
        break;
      case 'swap':
        res = game.performSwap(playerId, msg.myCardId, Number(msg.targetSeat), msg.theirCardId, Boolean(msg.skip));
        break;
      case 'buy':
        res = game.buyCard(playerId, msg.rowKey, msg.cardId);
        break;
      case 'pass':
        res = game.passBuy(playerId);
        break;
      case 'chat': {
        const chatMsg = game.addChat(playerId, msg.text);
        if (chatMsg) {
          roomManager.broadcast(currentRoom, { type: 'chat', message: chatMsg });
        }
        return;
      }
      default:
        return;
    }

    if (res && !res.ok) {
      ws.send(JSON.stringify({ type: 'toast', level: 'error', text: res.error }));
    } else if (res && res.ok) {
      roomManager.broadcastState(currentRoom);
    }
  });

  ws.on('close', () => {
    if (currentRoom) {
      const room = currentRoom;
      roomManager.leaveRoom(room.id, playerId);
      if (room.clients.size > 0) {
        roomManager.broadcastState(room);
      }
    }
  });
});

// Keep-alive ping for Render / proxies
const pingTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

// Smooth AI bot turn cadence (1.35s per bot action so players can enjoy 3D dice & coins!)
const aiTimer = setInterval(() => {
  roomManager.stepAllAI();
}, 1350);

server.listen(PORT, HOST, () => {
  console.log(`🎲 Machi Koro 2 — 3D Multiplayer Server running on http://${HOST}:${PORT}`);
});

process.on('SIGTERM', () => {
  clearInterval(pingTimer);
  clearInterval(aiTimer);
  server.close(() => process.exit(0));
});
