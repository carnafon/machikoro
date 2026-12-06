/**
 * Resilient WebSocket client for Machi Koro 2 3D.
 * - Auto-queues messages sent during cold starts or reconnects
 * - Sends 15s JSON heartbeat to survive mobile 4G/5G NATs & Render proxies
 * - Reconnects immediately when a mobile user switches back from WhatsApp/background
 */
export class GameClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.pendingQueue = [];

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
          this.connect();
        } else if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        }
      }
    });
  }

  getSocketUrl() {
    if (window.location.protocol === 'file:') {
      return 'ws://127.0.0.1:3000/ws';
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    let ws;
    try {
      ws = new WebSocket(this.getSocketUrl());
    } catch (err) {
      this.handlers.onError?.(err);
      return;
    }
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      this.handlers.onOpen?.();

      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 15000);

      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const payload = this.pendingQueue.shift();
        ws.send(JSON.stringify(payload));
      }
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'pong') return;
      this.handlers.onMessage?.(msg);
    });

    ws.addEventListener('error', (err) => {
      this.handlers.onError?.(err);
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      clearInterval(this.heartbeatTimer);
      this.handlers.onClose?.();
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connect(), 1600);
    });
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    if (payload.type === 'join' || payload.type === 'rejoin') {
      this.pendingQueue = this.pendingQueue.filter((p) => p.type !== 'join' && p.type !== 'rejoin');
    }
    this.pendingQueue.push(payload);
    this.connect();
    return false;
  }
}
