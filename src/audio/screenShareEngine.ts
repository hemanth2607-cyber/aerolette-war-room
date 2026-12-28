import { realtimeManager } from '../store/realtime/manager';
import {
  registerLeaveCleanup,
  registerPresenterBusyHandler,
  registerScreenSignalHandler,
  useRoomStore,
} from '../store/roomStore';
import type { RealtimeEvent, SignalingMessage } from '../types';
import { buildRtcConfig } from './voiceEngine';

/**
 * Dedicated WebRTC Live Screen Sharing Engine (Zoom / Google Meet style).
 * Opens the native OS/browser picker for Entire Screen / App Window / Tab,
 * transmits video (+ optional audio) to all room participants via rtc:screen-signal,
 * and exposes a shared <video> element for Three.js VideoTexture & Full Screen view.
 */
class ScreenShareEngine {
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private streamListeners = new Set<(stream: MediaStream | null) => void>();
  private videoEl: HTMLVideoElement;
  private started = false;
  private prevMemberIds = new Set<string>();
  private unsubStore: (() => void) | null = null;
  private unregisterLeave: (() => void) | null = null;

  constructor() {
    this.videoEl = document.createElement('video');
    this.videoEl.autoplay = true;
    this.videoEl.playsInline = true;
    this.videoEl.muted = true; // Smart board canvas/texture stays muted; fullscreen overlay controls audio
    this.videoEl.style.position = 'fixed';
    this.videoEl.style.width = '1px';
    this.videoEl.style.height = '1px';
    this.videoEl.style.opacity = '0';
    this.videoEl.style.pointerEvents = 'none';
  }

  init(): void {
    if (this.started) return;
    this.started = true;
    if (!this.videoEl.parentElement) {
      document.body.appendChild(this.videoEl);
    }
    registerScreenSignalHandler((evt) => void this.handleSignal(evt));
    this.unregisterLeave = registerLeaveCleanup(() => this.stopPresenting(false));
    registerPresenterBusyHandler(() => this.stopPresenting(false));

    this.unsubStore = useRoomStore.subscribe((state) => {
      const nextIds = new Set(state.members.filter((m) => m.isOnline).map((m) => m.id));
      const changed =
        nextIds.size !== this.prevMemberIds.size ||
        [...nextIds].some((id) => !this.prevMemberIds.has(id));
      if (changed) {
        this.prevMemberIds = nextIds;
        if (this.localStream) {
          this.connectToAllPeers();
        }
      }
      // If someone else cleared the screenshare state, release remote stream cleanly
      if (
        state.screenContent.kind !== 'screenshare' &&
        !this.localStream &&
        this.remoteStream
      ) {
        this.clearRemoteStream();
      }
    });
  }

  dispose(): void {
    this.unregisterLeave?.();
    this.unregisterLeave = null;
    registerPresenterBusyHandler(null);
    this.stopPresenting(false);
    this.clearRemoteStream();
    registerScreenSignalHandler(null);
    this.unsubStore?.();
    this.unsubStore = null;
    this.videoEl.remove();
    this.started = false;
  }

  getVideoElement(): HTMLVideoElement {
    return this.videoEl;
  }

  getActiveStream(): MediaStream | null {
    return this.localStream ?? this.remoteStream;
  }

  isPresenting(): boolean {
    return Boolean(this.localStream);
  }

  subscribeStream(cb: (stream: MediaStream | null) => void): () => void {
    this.streamListeners.add(cb);
    cb(this.getActiveStream());
    return () => this.streamListeners.delete(cb);
  }

  private emitStream(): void {
    const active = this.getActiveStream();
    if (active) {
      this.videoEl.srcObject = active;
      void this.videoEl.play().catch(() => {});
    } else {
      this.videoEl.srcObject = null;
    }
    this.streamListeners.forEach((cb) => cb(active));
  }

  private clearRemoteStream(): void {
    this.remoteStream = null;
    for (const pc of this.peers.values()) {
      pc.close();
    }
    this.peers.clear();
    this.pendingIce.clear();
    this.emitStream();
  }

  async startPresenting(): Promise<boolean> {
    this.init();
    const room = useRoomStore.getState();
    const self = room.members.find((m) => m.id === room.selfId);
    if (!self) return false;

    if (room.meetingMode === 'auditorium') {
      const isHost =
        Boolean(room.selfId && room.hostMemberId === room.selfId) ||
        (!room.hostMemberId && room.isCreatedHost);
      if (!isHost) {
        room.pushToast('Only the host can present in the Auditorium.', 'warning');
        return false;
      }
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      room.pushToast('Screen presenting is not supported in this browser.', 'warning');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 24, max: 30 },
          width: { ideal: 1920, max: 2560 },
          height: { ideal: 1080, max: 1440 },
        },
        audio: true,
      });

      this.stopPresenting(false);
      this.localStream = stream;

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          this.stopPresenting(true);
        };
      }

      this.emitStream();
      room.setScreenShareActive(self.id, self.name);
      this.connectToAllPeers();
      room.pushToast('Presenting your screen live on the Smart Board!', 'success');
      return true;
    } catch {
      // User cancelled picker or denied permission
      return false;
    }
  }

  stopPresenting(revertScreen = true): void {
    const hadStream = Boolean(this.localStream);
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const [peerId, pc] of this.peers.entries()) {
      this.sendSignal(peerId, 'bye', {});
      pc.close();
    }
    this.peers.clear();
    this.pendingIce.clear();
    if (hadStream) {
      this.emitStream();
      if (revertScreen) {
        const room = useRoomStore.getState();
        if (
          room.screenContent.kind === 'screenshare' &&
          room.screenContent.presenterId === room.selfId
        ) {
          void room.clearScreenContent();
        }
      }
    }
  }

  private sendSignal(
    toId: string,
    kind: SignalingMessage['kind'],
    payload: SignalingMessage['payload']
  ): void {
    const { roomId, selfId } = useRoomStore.getState();
    if (!roomId || !selfId) return;
    realtimeManager.send({
      type: 'rtc:screen-signal',
      signal: { roomId, fromId: selfId, toId, kind, payload },
    });
  }

  private connectToAllPeers(): void {
    const { members, selfId } = useRoomStore.getState();
    if (!this.localStream) return;
    for (const m of members) {
      if (m.id === selfId || !m.isOnline || m.isSimulated) continue;
      if (this.peers.has(m.id)) continue;
      void this.offerToPeer(m.id);
    }
  }

  private createPeer(peerId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection(buildRtcConfig());
    this.peers.set(peerId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal(peerId, 'ice', e.candidate.toJSON());
    };

    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (stream) {
        this.remoteStream = stream;
        this.emitStream();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.dropPeer(peerId);
      }
    };
    return pc;
  }

  private async offerToPeer(peerId: string): Promise<void> {
    if (!this.localStream) return;
    const pc = this.createPeer(peerId);
    this.localStream.getTracks().forEach((t) => pc.addTrack(t, this.localStream!));
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.sendSignal(peerId, 'offer', pc.localDescription.toJSON());
      }
    } catch (err) {
      console.warn('Screen share offer failed', err);
      this.dropPeer(peerId);
    }
  }

  private dropPeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      this.peers.delete(peerId);
    }
    this.pendingIce.delete(peerId);
  }

  async handleSignal(event: Extract<RealtimeEvent, { type: 'rtc:screen-signal' }>): Promise<void> {
    const room = useRoomStore.getState();
    const sig = event.signal;
    if (sig.toId !== room.selfId || sig.roomId !== room.roomId) return;

    if (sig.kind === 'bye') {
      this.dropPeer(sig.fromId);
      if (!this.localStream) {
        this.remoteStream = null;
        this.emitStream();
      }
      return;
    }

    let pc = this.peers.get(sig.fromId);
    if (!pc) {
      pc = this.createPeer(sig.fromId);
    }

    try {
      if (sig.kind === 'ice') {
        const cand = sig.payload as RTCIceCandidateInit;
        if (!pc.remoteDescription || !pc.remoteDescription.type) {
          const list = this.pendingIce.get(sig.fromId) ?? [];
          if (list.length < 64) list.push(cand);
          this.pendingIce.set(sig.fromId, list);
          return;
        }
        await pc.addIceCandidate(cand);
        return;
      }

      await pc.setRemoteDescription(sig.payload as RTCSessionDescriptionInit);
      const queued = this.pendingIce.get(sig.fromId);
      if (queued?.length) {
        this.pendingIce.delete(sig.fromId);
        for (const c of queued) {
          await pc.addIceCandidate(c).catch(() => {});
        }
      }

      if (sig.kind === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          this.sendSignal(sig.fromId, 'answer', pc.localDescription.toJSON());
        }
      }
    } catch (err) {
      console.warn('Screen share signal error', err);
    }
  }
}

export const screenShareEngine = new ScreenShareEngine();
