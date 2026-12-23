import type { RealtimeEvent, SyncMode } from '../../types';
import { LocalBroadcastAdapter } from './localAdapter';
import { SocketIoAdapter, type RoomErrorPayload } from './socketAdapter';

const CONFIGURED_SIGNALING_URL = import.meta.env.VITE_SIGNALING_URL;
const DEFAULT_SERVER_URL =
  CONFIGURED_SIGNALING_URL ||
  (window.location.port === '5173'
    ? `${window.location.protocol}//${window.location.hostname}:3001`
    : window.location.origin);

/**
 * Coordinates Socket.io server sync when explicitly configured (or running on port 3001)
 * and falls back cleanly to zero-config BroadcastChannel multi-tab sync.
 */
class RealtimeManager {
  private local = new LocalBroadcastAdapter();
  private socket: SocketIoAdapter | null = null;
  private activeMode: SyncMode = 'local';
  private roomId = '';
  private listener: ((event: RealtimeEvent) => void) | null = null;
  private statusListener: ((mode: SyncMode, detail: string) => void) | null = null;
  private errorListener: ((err: RoomErrorPayload) => void) | null = null;

  start(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus: (mode: SyncMode, detail: string) => void,
    tryServer = false,
    onError?: (err: RoomErrorPayload) => void
  ): void {
    this.roomId = roomId;
    this.listener = onEvent;
    this.statusListener = onStatus;
    this.errorListener = onError ?? null;

    // Only receive BroadcastChannel events when NOT connected to Socket.io (prevents split-brain)
    this.local.connect(
      roomId,
      (event) => {
        if (this.activeMode !== 'socket') {
          this.listener?.(event);
        }
      },
      (mode, detail) => {
        if (this.activeMode !== 'socket') {
          onStatus(mode, detail || 'Local + Multi-Tab Sync');
        }
      }
    );

    const isDirectUnifiedPort = window.location.port === '3001';
    if (tryServer || Boolean(CONFIGURED_SIGNALING_URL) || isDirectUnifiedPort) {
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
        this.activeMode = 'local';
        this.statusListener?.('local', 'Local + Multi-Tab Sync (server unreachable, retrying)');
      },
      (err) => {
        this.errorListener?.(err);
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
    this.listener = null;
    this.statusListener = null;
    this.errorListener = null;
  }
}

export const realtimeManager = new RealtimeManager();
