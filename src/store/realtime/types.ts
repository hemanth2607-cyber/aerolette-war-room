import type { RealtimeEvent, SyncMode } from '../../types';

export interface RealtimeAdapter {
  readonly mode: SyncMode;
  connect(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus?: (mode: SyncMode, detail?: string) => void
  ): void;
  send(event: RealtimeEvent): void;
  disconnect(): void;
}
