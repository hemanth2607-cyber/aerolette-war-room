import { io, type Socket } from 'socket.io-client';
import type { MeetingMode, RealtimeEvent, SyncMode } from '../../types';
import type { RealtimeAdapter } from './types';

function getOrCreateTabClientKey(): string {
  try {
    const existing = window.sessionStorage.getItem('awr:tab-client-key');
    if (existing && existing.length >= 8) return existing;
    const created = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
    window.sessionStorage.setItem('awr:tab-client-key', created);
    return created;
  } catch {
    return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
  }
}

export const CLIENT_KEY = getOrCreateTabClientKey();

export interface RoomErrorPayload {
  code?: string;
  message?: string;
}

export interface RoomJoinMeta {
  mode?: MeetingMode;
  allowAudienceChat?: boolean;
  hostMemberId?: string | null;
  isHostClient?: boolean;
  sessionToken?: string;
}

export class SocketIoAdapter implements RealtimeAdapter {
  readonly mode: SyncMode = 'socket';
  private socket: Socket | null = null;
  private roomId = '';
  private url: string;

  constructor(url: string) {
    this.url = url;
  }

  connect(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus?: (mode: SyncMode, detail?: string) => void,
    onConnectError?: () => void,
    onRoomError?: (err: RoomErrorPayload) => void,
    password?: string,
    onJoinMeta?: (meta: RoomJoinMeta) => void
  ): void {
    this.disconnect();
    this.roomId = roomId;
    onStatus?.('connecting', 'Connecting to sync server…');

    const socket = io(this.url, {
      transports: ['websocket', 'polling'],
      timeout: 20000,
      autoConnect: true,
    });

    this.socket = socket;

    socket.on('connect', () => {
      socket.emit(
        'room:join',
        { roomId, clientKey: CLIENT_KEY, password: password ?? '' },
        (ack?: {
          ok?: boolean;
          code?: string;
          message?: string;
          mode?: MeetingMode;
          allowAudienceChat?: boolean;
          hostMemberId?: string | null;
          isHostClient?: boolean;
          sessionToken?: string;
        }) => {
          if (ack && !ack.ok) {
            onRoomError?.({ code: ack.code, message: ack.message });
          } else if (ack?.ok) {
            onJoinMeta?.({
              mode: ack.mode,
              allowAudienceChat: ack.allowAudienceChat,
              hostMemberId: ack.hostMemberId,
              isHostClient: ack.isHostClient,
              sessionToken: ack.sessionToken,
            });
            // Only signal connected AFTER room:join ack succeeds (prevents lost upsert during async password check)
            onStatus?.('socket', `Live Server (${this.url})`);
          }
        });
    });

    socket.on('room:event', (event: RealtimeEvent) => {
      onEvent(event);
    });

    socket.on('room:error', (payload: RoomErrorPayload) => {
      onRoomError?.(payload);
    });

    socket.on('connect_error', () => {
      onConnectError?.();
    });

    socket.on('disconnect', () => {
      onStatus?.('local', 'Disconnected — retrying server…');
    });
  }

  send(event: RealtimeEvent): void {
    if (this.socket?.connected) {
      this.socket.emit('room:event', { roomId: this.roomId, event });
    }
  }

  disbandMeeting(cb?: (res: { ok: boolean; message?: string }) => void): void {
    if (this.socket?.connected) {
      this.socket.emit('meeting:disband', {}, (res: { ok: boolean; message?: string }) => cb?.(res));
    } else {
      cb?.({ ok: false, message: 'Not connected to server.' });
    }
  }

  transferHost(newHostMemberId: string, cb?: (res: { ok: boolean; message?: string }) => void): void {
    if (this.socket?.connected) {
      this.socket.emit(
        'meeting:transfer-host',
        { newHostMemberId },
        (res: { ok: boolean; message?: string }) => cb?.(res)
      );
    } else {
      cb?.({ ok: false, message: 'Not connected to server.' });
    }
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
