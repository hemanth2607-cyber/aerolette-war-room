import { io, type Socket } from 'socket.io-client';
import type { RealtimeEvent, SyncMode } from '../../types';
import type { RealtimeAdapter } from './types';

const CLIENT_KEY = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);

export interface RoomErrorPayload {
  code?: string;
  message?: string;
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
    onRoomError?: (err: RoomErrorPayload) => void
  ): void {
    this.disconnect();
    this.roomId = roomId;
    onStatus?.('connecting', 'Connecting to sync server…');

    const socket = io(this.url, {
      transports: ['websocket', 'polling'],
      timeout: 20000, // free hosts can take a while to wake; keep retrying
      autoConnect: true,
    });

    this.socket = socket;

    socket.on('connect', () => {
      socket.emit('room:join', { roomId, clientKey: CLIENT_KEY });
      onStatus?.('socket', `Live Server (${this.url})`);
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

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
