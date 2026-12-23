import type { RealtimeEvent, SyncMode } from '../../types';
import { LocalBroadcastAdapter } from './localAdapter';
import { SocketIoAdapter } from './socketAdapter';

const DEFAULT_SERVER_URL =
  import.meta.env.VITE_SIGNALING_URL ||
  (window.location.port === '5173'
    ? `${window.location.protocol}//${window.location.hostname}:3001`
    : window.location.origin);

/**
 * Coordinates Socket.io server sync when available and gracefully falls back
 * to zero-config BroadcastChannel multi-tab sync so the app always works immediately.
 */
class RealtimeManager {
  private local = new LocalBroadcastAdapter();
  private socket: SocketIoAdapter | null = null;
  private activeMode: SyncMode = 'local';
  private roomId = '';
  private listener: ((event: RealtimeEvent) => void) | null = null;
  private statusListener: ((mode: SyncMode, detail: string) => void) | null = null;

  start(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus: (mode: SyncMode, detail: string) => void,
    tryServer = false
  ): void {
    this.roomId = roomId;
    this.listener = onEvent;
    this.statusListener = onStatus;

    // Always connect local BroadcastChannel immediately for instant multi-tab sync
    this.local.connect(roomId, onEvent, (mode, detail) => {
      if (this.activeMode !== 'socket') {
        onStatus(mode, detail || 'Local + Multi-Tab Sync');
      }
    });

    const isUnifiedServer = window.location.port !== '5173';
    if (tryServer || Boolean(import.meta.env.VITE_SIGNALING_URL) || isUnifiedServer) {
      this.attemptSocketConnect();
    }
  }

  attemptSocketConnect(): void {
    if (!this.roomId || !this.listener) return;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    const adapter = new SocketIoAdapter(DEFAULT_SERVER_URL);
    this.socket = adapter;
    adapter.connect(
      this.roomId,
      (event) => this.listener?.(event),
      (mode, detail) => {
        this.activeMode = mode;
        this.statusListener?.(mode, detail || '');
      },
      () => {
        adapter.disconnect();
        this.socket = null;
        this.activeMode = 'local';
        this.statusListener?.('local', 'Local + Multi-Tab Sync (server offline)');
      }
    );
  }

  useLocalOnly(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.activeMode = 'local';
    this.statusListener?.('local', 'Local + Multi-Tab Sync');
  }

  send(event: RealtimeEvent): void {
    if (this.activeMode === 'socket' && this.socket) {
      this.socket.send(event);
    } else {
      this.local.send(event);
    }
  }

  getMode(): SyncMode {
    return this.activeMode;
  }

  getServerUrl(): string {
    return DEFAULT_SERVER_URL;
  }

  stop(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.local.disconnect();
    this.activeMode = 'local';
  }
}

export const realtimeManager = new RealtimeManager();
