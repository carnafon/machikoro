/**
 * Resilient WebSocket client for Machi Koro 2 3D.
 * Automatically queues messages sent while connecting/waking up on Render.com Free Tier
 * and flushes them the instant the socket opens.
 */
export class GameClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.reconnectTimer = null;
    this.pendingQueue = [];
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
      this.handlers.onMessage?.(msg);
    });

    ws.addEventListener('error', (err) => {
      this.handlers.onError?.(err);
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      this.handlers.onClose?.();
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connect(), 1800);
    });
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    // Queue the latest join or action so user clicks are never lost during cold start!
    if (payload.type === 'join') {
      this.pendingQueue = this.pendingQueue.filter((p) => p.type !== 'join');
    }
    this.pendingQueue.push(payload);
    this.connect();
    return false;
  }
}
