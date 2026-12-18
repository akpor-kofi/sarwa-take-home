import { streamURL } from './api';
import type { Connection, Stock } from './types';

export class Feed {
  private socket?: WebSocket;
  private timer?: ReturnType<typeof setTimeout>;
  private subscription?: ReturnType<typeof setTimeout>;
  private retryMs = 500;
  private symbols: string[] = [];
  constructor(
    private update: (stocks: Stock[]) => void,
    private status: (status: Connection) => void,
  ) {}

  subscribe(names: string[]) {
    const symbols = [...new Set(names)].slice(0, 250);
    if (this.symbols.join() === symbols.join()) return;
    this.symbols = symbols;
    // A list render may mount dozens of rows in a single frame.
    clearTimeout(this.subscription);
    this.subscription = setTimeout(() => this.send(), 40);
  }

  private send() {
    if (this.socket?.readyState === 1)
      this.socket.send(JSON.stringify({ type: 'subscribe', symbols: this.symbols }));
  }

  stop() {
    clearTimeout(this.timer);
    clearTimeout(this.subscription);
    const old = this.socket;
    this.socket = undefined;
    old?.close();
  }

  start = () => {
    this.stop();
    const socket = new WebSocket(streamURL);
    this.socket = socket;
    const reconnect = () => {
      if (socket !== this.socket) return;
      this.stop();
      this.status('offline');
      this.timer = setTimeout(this.start, this.retryMs + Math.random() * 250);
      this.retryMs = Math.min(this.retryMs * 2, 15000);
    };
    const deadline = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(reconnect, 18000);
    };
    deadline();
    socket.onopen = () => {
      if (socket === this.socket) this.send();
    };
    socket.onmessage = (event) => {
      if (socket !== this.socket) return;
      try {
        const frame = JSON.parse(event.data);
        if (frame.type !== 'quotes' || !Array.isArray(frame.updates)) return;
        deadline();
        this.retryMs = 500;
        this.update(frame.updates);
        this.status('online');
      } catch {
        reconnect();
      }
    };
    socket.onerror = socket.onclose = reconnect;
  };
}
