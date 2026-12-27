import type { RealtimeEvent, SyncMode } from '../../types';
import { LocalBroadcastAdapter } from './localAdapter';
import { CLIENT_KEY, SocketIoAdapter, type RoomErrorPayload } from './socketAdapter';

const CONFIGURED_SIGNALING_URL = import.meta.env.VITE_SIGNALING_URL;
const DEFAULT_SERVER_URL =
  CONFIGURED_SIGNALING_URL ||
  (window.location.port === '5173'
    ? `${window.location.protocol}//${window.location.hostname}:3001`
    : window.location.origin);

export function shouldUseRemoteServer(): boolean {
  return Boolean(CONFIGURED_SIGNALING_URL) || window.location.port === '3001';
}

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
  private password = '';

  start(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus: (mode: SyncMode, detail: string) => void,
    tryServer = false,
    onError?: (err: RoomErrorPayload) => void,
    password = ''
  ): void {
    this.roomId = roomId;
    this.listener = onEvent;
    this.statusListener = onStatus;
    this.errorListener = onError ?? null;
    this.password = password;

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
      },
      this.password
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

  getClientKey(): string {
    return CLIENT_KEY;
  }

  async createMeetingOnServer(options?: {
    name?: string;
    agenda?: string;
    password?: string;
  }): Promise<
    | { ok: true; code: string; name: string; agenda: string; hasPassword: boolean }
    | { ok: false; error: string }
  > {
    if (!shouldUseRemoteServer()) {
      return { ok: false, error: 'local' };
    }
    try {
      const res = await fetch(`${DEFAULT_SERVER_URL}/api/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientKey: CLIENT_KEY,
          name: options?.name ?? '',
          agenda: options?.agenda ?? '',
          password: options?.password ?? '',
        }),
      });
      if (!res.ok) return { ok: false, error: 'Could not create meeting on server.' };
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        name?: string;
        agenda?: string;
        hasPassword?: boolean;
      };
      if (!data.code) return { ok: false, error: 'Invalid response from server.' };
      return {
        ok: true,
        code: data.code,
        name: typeof data.name === 'string' ? data.name : 'Aerolette War Room',
        agenda: typeof data.agenda === 'string' ? data.agenda : '',
        hasPassword: Boolean(data.hasPassword),
      };
    } catch {
      return { ok: false, error: 'Could not reach server. Please retry in a moment.' };
    }
  }

  async getMeetingInfo(code: string): Promise<{
    status: 'exists' | 'missing' | 'offline';
    name: string | null;
    agenda: string | null;
    hasPassword: boolean;
  }> {
    if (!shouldUseRemoteServer()) {
      return { status: 'offline', name: null, agenda: null, hasPassword: false };
    }
    try {
      const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const res = await fetch(`${DEFAULT_SERVER_URL}/api/meetings/${encodeURIComponent(clean)}`);
      if (res.status === 404) {
        return { status: 'missing', name: null, agenda: null, hasPassword: false };
      }
      if (res.ok) {
        const data = (await res.json()) as {
          name?: string;
          agenda?: string;
          hasPassword?: boolean;
        };
        return {
          status: 'exists',
          name: typeof data.name === 'string' ? data.name : null,
          agenda: typeof data.agenda === 'string' ? data.agenda : null,
          hasPassword: Boolean(data.hasPassword),
        };
      }
      return { status: 'offline', name: null, agenda: null, hasPassword: false };
    } catch {
      return { status: 'offline', name: null, agenda: null, hasPassword: false };
    }
  }

  async verifyMeetingPassword(
    code: string,
    password: string
  ): Promise<'ok' | 'wrong' | 'missing' | 'offline'> {
    if (!shouldUseRemoteServer()) return 'offline';
    try {
      const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const res = await fetch(`${DEFAULT_SERVER_URL}/api/meetings/${encodeURIComponent(clean)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.status === 404) return 'missing';
      if (res.status === 401) return 'wrong';
      if (res.ok) return 'ok';
      return 'offline';
    } catch {
      return 'offline';
    }
  }

  async checkMeetingExists(code: string): Promise<'exists' | 'missing' | 'offline'> {
    if (!shouldUseRemoteServer()) return 'offline';
    try {
      const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const res = await fetch(`${DEFAULT_SERVER_URL}/api/meetings/${encodeURIComponent(clean)}`);
      if (res.status === 404) return 'missing';
      if (res.ok) return 'exists';
      return 'offline';
    } catch {
      return 'offline';
    }
  }

  disbandMeeting(cb?: (res: { ok: boolean; message?: string }) => void): boolean {
    if (this.activeMode === 'socket' && this.socket) {
      this.socket.disbandMeeting(cb);
      return true;
    }
    return false;
  }

  transferHost(newHostMemberId: string, cb?: (res: { ok: boolean; message?: string }) => void): boolean {
    if (this.activeMode === 'socket' && this.socket) {
      this.socket.transferHost(newHostMemberId, cb);
      return true;
    }
    return false;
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
