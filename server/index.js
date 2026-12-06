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
app.use(express.json());

const roomManager = new RoomManager();

// Health & lobby stats API (used by Render health check & client lobby)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'metromall-tycoon-3d',
    uptimeSec: Math.round(process.uptime()),
    ...roomManager.getStats()
  });
});

// Serve built frontend in production
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let nextPlayerId = 1;

wss.on('connection', (ws) => {
  const playerId = `p-${nextPlayerId++}-${Math.random().toString(36).slice(2, 6)}`;
  let currentRoom = null;
  let mySlotIndex = -1;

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
        currentRoom = null;
        mySlotIndex = -1;
      }

      const res = roomManager.joinRoom({
        mode: msg.mode || 'public',
        roomCode: msg.roomCode,
        playerId,
        ws,
        ownerName: msg.ownerName,
        mallName: msg.mallName,
        color: msg.color
      });

      if (!res.ok) {
        ws.send(JSON.stringify({ type: 'error', error: res.error }));
        return;
      }

      currentRoom = res.room;
      mySlotIndex = res.slotIndex;

      ws.send(
        JSON.stringify({
          type: 'joined',
          roomId: currentRoom.id,
          isPublic: currentRoom.sim.isPublic,
          slotIndex: mySlotIndex,
          snapshot: currentRoom.sim.getFullSnapshot()
        })
      );

      // Notify everyone else in the room immediately
      roomManager.broadcast(currentRoom, {
        type: 'state',
        data: currentRoom.sim.getTickDelta()
      });
      return;
    }

    if (!currentRoom || mySlotIndex < 0) return;
    const sim = currentRoom.sim;
    let actionRes = null;

    switch (msg.type) {
      case 'place':
        actionRes = sim.placeBuilding(mySlotIndex, msg.gx, msg.gz, msg.buildingId, msg.rotation || 0);
        break;
      case 'upgrade':
        actionRes = sim.upgradeBuilding(mySlotIndex, msg.gx, msg.gz);
        break;
      case 'set_price':
        actionRes = sim.setTilePrice(mySlotIndex, msg.gx, msg.gz, msg.priceMultiplier);
        break;
      case 'set_global_price':
        actionRes = sim.setGlobalPrice(mySlotIndex, msg.priceMultiplier);
        break;
      case 'demolish':
        actionRes = sim.demolishBuilding(mySlotIndex, msg.gx, msg.gz);
        break;
      case 'marketing':
        actionRes = sim.launchMarketing(mySlotIndex, msg.campaignId);
        break;
      case 'chat': {
        const chatMsg = sim.addChatMessage(playerId, msg.text);
        if (chatMsg) {
          roomManager.broadcast(currentRoom, { type: 'chat', message: chatMsg });
        }
        return;
      }
      default:
        return;
    }

    if (actionRes && !actionRes.ok) {
      ws.send(JSON.stringify({ type: 'toast', level: 'error', text: actionRes.error }));
    } else if (actionRes && actionRes.ok) {
      roomManager.broadcast(currentRoom, {
        type: 'state',
        data: sim.getTickDelta()
      });
    }
  });

  ws.on('close', () => {
    if (currentRoom) {
      roomManager.leaveRoom(currentRoom.id, playerId);
      roomManager.broadcast(currentRoom, {
        type: 'state',
        data: currentRoom.sim.getTickDelta()
      });
    }
  });
});

// Keep-alive ping so Render / proxies don't drop idle WebSockets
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

// Authoritative simulation tick every 500ms (2 Hz server broadcast, client interpolates at 60fps!)
const simTimer = setInterval(() => {
  roomManager.stepAll(0.5);
}, 500);

server.listen(PORT, HOST, () => {
  console.log(`🏙️  MetroMall Tycoon 3D server running on http://${HOST}:${PORT}`);
});

process.on('SIGTERM', () => {
  clearInterval(pingTimer);
  clearInterval(simTimer);
  server.close(() => process.exit(0));
});
