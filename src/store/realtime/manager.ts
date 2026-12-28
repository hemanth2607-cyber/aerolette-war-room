import type { MeetingMode, RealtimeEvent, ScreenContent, SyncMode } from '../../types';
import { LocalBroadcastAdapter } from './localAdapter';
import { CLIENT_KEY, SocketIoAdapter, type RoomErrorPayload, type RoomJoinMeta } from './socketAdapter';

const CONFIGURED_SIGNALING_URL = import.meta.env.VITE_SIGNALING_URL;
const FALLBACK_RENDER_URL = 'https://aerolette-war-room-server.onrender.com';

const DEFAULT_SERVER_URL =
  CONFIGURED_SIGNALING_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? window.location.port === '3001'
      ? window.location.origin
      : `${window.location.protocol}//${window.location.hostname}:3001`
    : FALLBACK_RENDER_URL);

export function getBackendOrigin(): string {
  return DEFAULT_SERVER_URL.replace(/\/$/, '');
}

let activeSessionToken = '';

export function setActiveSessionToken(token: string): void {
  activeSessionToken = token;
}

export function getActiveSessionToken(): string {
  return activeSessionToken;
}

export function resolveMediaUrl(relativeOrAbsolute: string): string {
  const base =
    /^https?:\/\//i.test(relativeOrAbsolute) || relativeOrAbsolute.startsWith('data:')
      ? relativeOrAbsolute
      : `${getBackendOrigin()}${
          relativeOrAbsolute.startsWith('/') ? relativeOrAbsolute : `/${relativeOrAbsolute}`
        }`;
  if (
    activeSessionToken &&
    base.includes('/screen-upload/') &&
    !base.includes('token=')
  ) {
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}token=${encodeURIComponent(activeSessionToken)}`;
  }
  return base;
}

export function shouldUseRemoteServer(): boolean {
  return true;
}

/**
 * Always-live Socket.io realtime manager backed by Render/local Node server.
 */
class RealtimeManager {
  private local = new LocalBroadcastAdapter();
  private socket: SocketIoAdapter | null = null;
  private activeMode: SyncMode = 'connecting';
  private roomId = '';
  private password = '';
  private listener: ((event: RealtimeEvent) => void) | null = null;
  private statusListener: ((mode: SyncMode, detail: string) => void) | null = null;
  private errorListener: ((err: RoomErrorPayload) => void) | null = null;
  private joinMetaListener: ((meta: RoomJoinMeta) => void) | null = null;

  start(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus: (mode: SyncMode, detail: string) => void,
    _tryServer = true,
    onError?: (err: RoomErrorPayload) => void,
    password = '',
    onJoinMeta?: (meta: RoomJoinMeta) => void
  ): void {
    this.roomId = roomId;
    this.password = password;
    this.listener = onEvent;
    this.statusListener = onStatus;
    this.errorListener = onError ?? null;
    this.joinMetaListener = onJoinMeta ?? null;

    // Silent same-machine fallback only if the live server is temporarily unreachable
    this.local.connect(roomId, (event) => {
      if (this.activeMode !== 'socket') {
        this.listener?.(event);
      }
    });

    this.attemptSocketConnect();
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
        this.activeMode = 'connecting';
        this.statusListener?.('connecting', 'Reconnecting to server…');
      },
      (err) => {
        this.errorListener?.(err);
      },
      this.password,
      (meta) => {
        if (meta.sessionToken) {
          setActiveSessionToken(meta.sessionToken);
        }
        this.joinMetaListener?.(meta);
      }
    );
  }

  useLocalOnly(): void {
    this.attemptSocketConnect();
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
    mode?: MeetingMode;
  }): Promise<
    | {
        ok: true;
        code: string;
        name: string;
        agenda: string;
        mode: MeetingMode;
        allowAudienceChat: boolean;
        hasPassword: boolean;
      }
    | { ok: false; error: string }
  > {
    try {
      const res = await fetch(`${getBackendOrigin()}/api/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientKey: CLIENT_KEY,
          name: options?.name ?? '',
          agenda: options?.agenda ?? '',
          password: options?.password ?? '',
          mode: options?.mode ?? 'conference',
        }),
      });
      if (!res.ok) return { ok: false, error: 'Could not create meeting on server.' };
      const data = (await res.json()) as {
        code?: string;
        name?: string;
        agenda?: string;
        mode?: MeetingMode;
        allowAudienceChat?: boolean;
        hasPassword?: boolean;
      };
      if (!data.code) return { ok: false, error: 'Invalid response from server.' };
      const mode: MeetingMode = data.mode === 'auditorium' ? 'auditorium' : 'conference';
      return {
        ok: true,
        code: data.code,
        name: typeof data.name === 'string' ? data.name : 'Aerolette War Room',
        agenda: typeof data.agenda === 'string' ? data.agenda : '',
        mode,
        allowAudienceChat: typeof data.allowAudienceChat === 'boolean' ? data.allowAudienceChat : mode === 'conference',
        hasPassword: Boolean(data.hasPassword),
      };
    } catch {
      return { ok: false, error: 'Server is waking up — please retry in a few seconds.' };
    }
  }

  async getMeetingInfo(code: string): Promise<{
    status: 'exists' | 'missing' | 'offline';
    name: string | null;
    agenda: string | null;
    mode: MeetingMode;
    allowAudienceChat: boolean;
    screenContent: ScreenContent;
    hasPassword: boolean;
  }> {
    try {
      const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const res = await fetch(`${getBackendOrigin()}/api/meetings/${encodeURIComponent(clean)}`);
      if (res.status === 404) {
        return {
          status: 'missing',
          name: null,
          agenda: null,
          mode: 'conference',
          allowAudienceChat: true,
          screenContent: { kind: 'planner' },
          hasPassword: false,
        };
      }
      if (res.ok) {
        const data = (await res.json()) as {
          name?: string;
          agenda?: string;
          mode?: MeetingMode;
          allowAudienceChat?: boolean;
          screenContent?: ScreenContent;
          hasPassword?: boolean;
        };
        const mode: MeetingMode = data.mode === 'auditorium' ? 'auditorium' : 'conference';
        return {
          status: 'exists',
          name: typeof data.name === 'string' ? data.name : null,
          agenda: typeof data.agenda === 'string' ? data.agenda : null,
          mode,
          allowAudienceChat:
            typeof data.allowAudienceChat === 'boolean'
              ? data.allowAudienceChat
              : mode === 'conference',
          screenContent: data.screenContent ?? { kind: 'planner' },
          hasPassword: Boolean(data.hasPassword),
        };
      }
      return {
        status: 'offline',
        name: null,
        agenda: null,
        mode: 'conference',
        allowAudienceChat: true,
        screenContent: { kind: 'planner' },
        hasPassword: false,
      };
    } catch {
      return {
        status: 'offline',
        name: null,
        agenda: null,
        mode: 'conference',
        allowAudienceChat: true,
        screenContent: { kind: 'planner' },
        hasPassword: false,
      };
    }
  }

  async verifyMeetingPassword(
    code: string,
    password: string
  ): Promise<'ok' | 'wrong' | 'missing' | 'offline'> {
    try {
      const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const res = await fetch(
        `${getBackendOrigin()}/api/meetings/${encodeURIComponent(clean)}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        }
      );
      if (res.ok) return 'ok';
      if (res.status === 401) return 'wrong';
      if (res.status === 404) return 'missing';
      return 'offline';
    } catch {
      return 'offline';
    }
  }

  uploadScreenFile(
    code: string,
    file: File,
    uploadedBy: string,
    onProgress?: (pct: number) => void
  ): Promise<{ ok: true; content: ScreenContent } | { ok: false; error: string }> {
    const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open(
        'POST',
        `${getBackendOrigin()}/api/meetings/${encodeURIComponent(clean)}/screen-upload`
      );
      const mimeType =
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.name.toLowerCase().endsWith('.pptx')
          ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
          : file.name.toLowerCase().endsWith('.ppt')
          ? 'application/vnd.ms-powerpoint'
          : file.name.toLowerCase().endsWith('.md')
          ? 'text/markdown'
          : file.name.toLowerCase().endsWith('.txt')
          ? 'text/plain'
          : 'application/octet-stream');

      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
      xhr.setRequestHeader('X-Mime-Type', mimeType);
      xhr.setRequestHeader('X-Uploaded-By', encodeURIComponent(uploadedBy));
      if (activeSessionToken) {
        xhr.setRequestHeader('X-Session-Token', activeSessionToken);
      }

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
        }
      };

      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText || '{}') as {
            ok?: boolean;
            content?: ScreenContent;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && body.content) {
            resolve({ ok: true, content: body.content });
          } else {
            resolve({ ok: false, error: body.error || `Upload failed (HTTP ${xhr.status}).` });
          }
        } catch {
          resolve({ ok: false, error: 'Upload failed — invalid server response.' });
        }
      };

      xhr.onerror = () => {
        resolve({
          ok: false,
          error: 'Upload failed — check connection and file size (max 105 MB).',
        });
      };

      xhr.send(file);
    });
  }

  async removeScreenUpload(code: string): Promise<boolean> {
    const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    try {
      const res = await fetch(
        `${getBackendOrigin()}/api/meetings/${encodeURIComponent(clean)}/screen-upload`,
        {
          method: 'DELETE',
          headers: activeSessionToken ? { 'X-Session-Token': activeSessionToken } : undefined,
        }
      );
      return res.ok;
    } catch {
      return false;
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
    this.activeMode = 'connecting';
    this.listener = null;
    this.statusListener = null;
    this.errorListener = null;
    this.joinMetaListener = null;
    this.password = '';
    setActiveSessionToken('');
  }
}

export const realtimeManager = new RealtimeManager();
