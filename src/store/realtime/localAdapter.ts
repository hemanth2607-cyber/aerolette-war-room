import type { RealtimeEvent, SyncMode } from '../../types';
import type { RealtimeAdapter } from './types';

/**
 * Zero-backend realtime adapter using BroadcastChannel for instant multi-tab sync.
 * localStorage persistence is handled cleanly inside the stores so refreshes keep all edits.
 */
export class LocalBroadcastAdapter implements RealtimeAdapter {
  readonly mode: SyncMode = 'local';
  private channel: BroadcastChannel | null = null;
  private onEvent: ((event: RealtimeEvent) => void) | null = null;

  connect(
    roomId: string,
    onEvent: (event: RealtimeEvent) => void,
    onStatus?: (mode: SyncMode, detail?: string) => void
  ): void {
    this.disconnect();
    this.onEvent = onEvent;
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`awr-sync:${roomId}`);
      this.channel.onmessage = (e: MessageEvent<RealtimeEvent>) => {
        if (e.data && this.onEvent) {
          this.onEvent(e.data);
        }
      };
      onStatus?.('local', 'Local + Multi-Tab Sync');
    } else {
      onStatus?.('local', 'Local Browser Storage');
    }
  }

  send(event: RealtimeEvent): void {
    if (this.channel) {
      try {
        this.channel.postMessage(event);
      } catch {
        // Ignore serialization issues for unexpected payloads
      }
    }
  }

  disconnect(): void {
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    this.onEvent = null;
  }
}
