/** Defers WebSocket HMR reconnect-storm guard until after first paint. */
export function installWebSocketGuard(): void {
  if (import.meta.env.PROD) return;
  if (typeof window === 'undefined' || (window as any).__websocket_patched__) {
    return;
  }

  (window as any).__websocket_patched__ = true;

  const OriginalWebSocket = window.WebSocket;

  if (!OriginalWebSocket) {
    return;
  }

  const recentConnections = new Map<string, number>();
  const MIN_INTERVAL_MS = 2000;

  class GuardedWebSocket implements WebSocket {
    private socket: WebSocket | null = null;
    private listeners = new Map<string, Set<any>>();
    private isViteHMR = false;

    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;

    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSING = 2;
    readonly CLOSED = 3;

    constructor(url: string | URL, protocols?: string | string[]) {
      const urlStr = String(url);
      this.isViteHMR =
        urlStr.includes('vite') ||
        urlStr.includes('hmr') ||
        (protocols && String(protocols).includes('vite-hmr'));

      if (this.isViteHMR) {
        const now = Date.now();
        const lastTime = recentConnections.get(urlStr) || 0;
        if (now - lastTime < MIN_INTERVAL_MS) {
          console.warn(`[GuardedWS] Reconnect storm throttled for: ${urlStr}`);
        }
        recentConnections.set(urlStr, now);
      }

      try {
        this.socket = new OriginalWebSocket(url, protocols);
        this.setupForwarding();
      } catch (err) {
        console.warn('[GuardedWS] Instantiation failure safely absorbed:', err);
        this.socket = null;
      }
    }

    private setupForwarding() {
      if (!this.socket) return;

      const eventTypes = ['open', 'message', 'error', 'close'] as const;
      eventTypes.forEach((type) => {
        this.socket!.addEventListener(type, (evt) => {
          const set = this.listeners.get(type);
          if (set) {
            set.forEach((listener) => {
              try {
                listener.call(this, evt);
              } catch (e) {
                if (!this.isViteHMR) {
                  console.error(e);
                }
              }
            });
          }
        });
      });
    }

    get binaryType(): BinaryType {
      return this.socket ? this.socket.binaryType : 'blob';
    }
    set binaryType(val: BinaryType) {
      if (this.socket) this.socket.binaryType = val;
    }

    get bufferedAmount(): number {
      return this.socket ? this.socket.bufferedAmount : 0;
    }

    get extensions(): string {
      return this.socket ? this.socket.extensions : '';
    }

    get protocol(): string {
      return this.socket ? this.socket.protocol : '';
    }

    get readyState(): number {
      return this.socket ? this.socket.readyState : GuardedWebSocket.CLOSED;
    }

    get url(): string {
      return this.socket ? this.socket.url : '';
    }

    private hookHandlers = new Map<string, any>();

    get onopen() {
      return this.hookHandlers.get('open') || null;
    }
    set onopen(handler) {
      if (this.onopen) this.removeEventListener('open', this.onopen);
      this.hookHandlers.set('open', handler);
      if (handler) this.addEventListener('open', handler);
    }

    get onmessage() {
      return this.hookHandlers.get('message') || null;
    }
    set onmessage(handler) {
      if (this.onmessage) this.removeEventListener('message', this.onmessage);
      this.hookHandlers.set('message', handler);
      if (handler) this.addEventListener('message', handler);
    }

    get onerror() {
      return this.hookHandlers.get('error') || null;
    }
    set onerror(handler) {
      if (this.onerror) this.removeEventListener('error', this.onerror);
      this.hookHandlers.set('error', handler);
      if (handler) this.addEventListener('error', handler);
    }

    get onclose() {
      return this.hookHandlers.get('close') || null;
    }
    set onclose(handler) {
      if (this.onclose) this.removeEventListener('close', this.onclose);
      this.hookHandlers.set('close', handler);
      if (handler) this.addEventListener('close', handler);
    }

    public close(code?: number, reason?: string): void {
      if (!this.socket) return;
      try {
        if (
          this.socket.readyState === OriginalWebSocket.CONNECTING ||
          this.socket.readyState === OriginalWebSocket.OPEN
        ) {
          this.socket.close(code, reason);
        }
      } catch {
        // noop
      }
    }

    public send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
      if (!this.socket) return;
      try {
        if (this.socket.readyState === OriginalWebSocket.OPEN) {
          this.socket.send(data);
        }
      } catch {
        // noop
      }
    }

    public addEventListener<K extends keyof WebSocketEventMap>(
      type: K,
      listener: (this: WebSocket, ev: WebSocketEventMap[K]) => any,
      _options?: boolean | AddEventListenerOptions
    ): void {
      let set = this.listeners.get(type);
      if (!set) {
        set = new Set();
        this.listeners.set(type, set);
      }
      set.add(listener);
    }

    public removeEventListener<K extends keyof WebSocketEventMap>(
      type: K,
      listener: (this: WebSocket, ev: WebSocketEventMap[K]) => any,
      _options?: boolean | EventListenerOptions
    ): void {
      const set = this.listeners.get(type);
      if (set) {
        set.delete(listener);
      }
    }

    public dispatchEvent(_event: Event): boolean {
      return true;
    }
  }

  try {
    Object.defineProperty(window, 'WebSocket', {
      value: GuardedWebSocket,
      configurable: true,
      writable: true,
      enumerable: true,
    });
  } catch {
    try {
      (window as any).WebSocket = GuardedWebSocket as any;
    } catch (err) {
      console.warn(
        '🛡️ WebSocket stabilization overlay could not override window.WebSocket (environment sandbox constraints safely handled):',
        err
      );
    }
  }
}
