import { registerLeaveCleanup, registerVoiceSignalHandler, useRoomStore } from '../store/roomStore';
import { realtimeManager } from '../store/realtime/manager';
import type { RealtimeEvent, SignalingMessage } from '../types';

export function buildRtcConfig(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      username: import.meta.env.VITE_TURN_USERNAME || undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
    });
  }
  return { iceServers };
}

/**
 * Encapsulates WebRTC peer-to-peer mesh audio + Web Audio API speaking-level detection.
 * Uses Perfect Negotiation with ICE candidate queueing and graceful mic-permission fallback.
 */
class VoiceEngine {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterInterval: number | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private offering = new Set<string>();
  private ignoreOffer = new Set<string>();
  private active = false;
  private enabling = false;
  private prevMemberIds = new Set<string>();
  private unsubscribe: (() => void) | null = null;
  private unregisterLeave: (() => void) | null = null;
  private lastSpokeAt = 0;

  init(): void {
    this.prevMemberIds = new Set(useRoomStore.getState().members.map((m) => m.id));
    this.unsubscribe = useRoomStore.subscribe((state, prev) => {
      if (state.members === prev.members) return;
      const liveIds = new Set(state.members.map((m) => m.id));
      let changed = liveIds.size !== this.prevMemberIds.size;
      if (!changed) {
        for (const id of liveIds) {
          if (!this.prevMemberIds.has(id)) {
            changed = true;
            break;
          }
        }
      }
      this.prevMemberIds = liveIds;

      for (const id of [...this.peers.keys()]) {
        if (!liveIds.has(id)) this.dropPeer(id);
      }
      if (this.active && changed) {
        this.connectPeers();
      }
    });

    window.addEventListener('visibilitychange', this.handleVisibilityChange);
    registerVoiceSignalHandler((event) => {
      void this.handleSignal(event);
    });
    this.unregisterLeave = registerLeaveCleanup(() => this.fullDisconnect());
  }

  dispose(): void {
    this.unregisterLeave?.();
    this.unregisterLeave = null;
    registerVoiceSignalHandler(null);
    window.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.fullDisconnect();
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      const room = useRoomStore.getState();
      if (room.selfId) {
        room.setMemberAudioLevel(room.selfId, 0, false);
      }
    }
  };

  async enableVoice(): Promise<boolean> {
    if (this.enabling) return false;
    if (this.active && this.localStream) return true;

    const room = useRoomStore.getState();
    const isAudHost =
      room.meetingMode !== 'auditorium' ||
      room.hostMemberId === room.selfId ||
      (!room.hostMemberId && room.isCreatedHost);
    if (!isAudHost) {
      room.pushToast('Only the host can speak in Townhall Auditorium.', 'warning');
      return false;
    }

    this.enabling = true;
    room.setVoiceMode('voice');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.enabling = false;
      room.setMicPermission(
        'unavailable',
        'No microphone API detected — using visual mode.'
      );
      room.pushToast('Microphone unavailable; visual speaking mode active.', 'warning');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      // If voice was stopped while awaiting permission, clean up immediately
      if (useRoomStore.getState().voiceMode !== 'voice') {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      // Close any stale stream/context before replacing
      this.cleanupLocalAudio();

      this.localStream = stream;
      this.active = true;
      room.setMicPermission('granted', null);
      this.setupAnalyser(stream);
      this.syncLocalMute();
      this.connectPeers();

      room.pushToast('Voice enabled — mic ready.', 'success');
      return true;
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission denied — click mic to retry or stay in visual mode.'
          : 'Could not access microphone — visual speaking mode remains active.';
      room.setMicPermission('denied', message);
      room.setSelfMuted(true);
      room.pushToast(message, 'warning');
      return false;
    } finally {
      this.enabling = false;
    }
  }

  private cleanupLocalAudio(): void {
    if (this.meterInterval !== null) {
      window.clearInterval(this.meterInterval);
      this.meterInterval = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
  }

  /** H3: Turns off only your own microphone without disconnecting remote audio you hear. */
  stopVoice(): void {
    this.active = false;
    this.cleanupLocalAudio();
    for (const pc of this.peers.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'audio') {
          void sender.replaceTrack(null).catch(() => {});
        }
      }
    }

    const room = useRoomStore.getState();
    if (room.selfId) {
      room.setMemberAudioLevel(room.selfId, 0, false);
    }
    room.setVoiceMode('chat-only');
  }

  /** H1: Full teardown on room leave, disband, or unmount. */
  private fullDisconnect(): void {
    this.active = false;
    this.cleanupLocalAudio();
    for (const [peerId, pc] of this.peers.entries()) {
      this.signal(peerId, 'bye', {});
      pc.close();
    }
    this.peers.clear();
    this.offering.clear();
    this.ignoreOffer.clear();
    this.pendingIce.clear();
    this.remoteAudioEls.forEach((el) => {
      el.pause();
      el.srcObject = null;
      el.remove();
    });
    this.remoteAudioEls.clear();

    const room = useRoomStore.getState();
    if (room.selfId) {
      room.setMemberAudioLevel(room.selfId, 0, false);
    }
    room.setVoiceMode('chat-only');
  }

  syncLocalMute(): void {
    const room = useRoomStore.getState();
    const self = room.members.find((m) => m.id === room.selfId);
    if (!self) return;

    const shouldTransmit =
      this.active &&
      !self.isMuted &&
      !self.isDeafened &&
      (!room.pushToTalk || room.pttActive);

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = shouldTransmit;
      });
    }

    this.remoteAudioEls.forEach((el) => {
      el.muted = self.isDeafened;
    });
  }

  /** Local-only visual ring check (does NOT broadcast fake speaking to teammates). */
  triggerLocalTestPulse(): void {
    const room = useRoomStore.getState();
    if (!room.selfId) return;
    const self = room.members.find((m) => m.id === room.selfId);
    if (!self || self.isDeafened) return;
    room.setLocalAudioPulse(0.85, true);
    window.setTimeout(() => {
      useRoomStore.getState().setLocalAudioPulse(0, false);
    }, 1800);
  }

  private setupAnalyser(stream: MediaStream): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    void ctx.resume().catch(() => {});
    this.audioCtx = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);
    this.analyser = analyser;

    const data = new Uint8Array(analyser.frequencyBinCount);

    // Use setInterval instead of rAF so background tabs keep accurate speaking state
    this.meterInterval = window.setInterval(() => {
      if (!this.active || !this.analyser) return;
      const room = useRoomStore.getState();
      const self = room.members.find((m) => m.id === room.selfId);

      const canSpeak =
        !document.hidden &&
        self &&
        !self.isMuted &&
        !self.isDeafened &&
        (!room.pushToTalk || room.pttActive);

      if (canSpeak && self) {
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          sum += data[i];
        }
        const avg = sum / data.length / 255;
        const normalized = Math.min(1, avg * 3.4);
        const now = performance.now();
        if (normalized > 0.14) this.lastSpokeAt = now;
        const speaking = now - this.lastSpokeAt < 260;
        room.setMemberAudioLevel(self.id, speaking ? Math.max(0.25, normalized) : 0, speaking);
      } else if (self && self.isSpeaking) {
        room.setMemberAudioLevel(self.id, 0, false);
      }
    }, 100);
  }

  private ensurePeer(peerId: string, attachLocalTracks: boolean): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(buildRtcConfig());
    this.peers.set(peerId, pc);

    if (attachLocalTracks && this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) this.signal(peerId, 'ice', e.candidate.toJSON());
    };

    pc.onnegotiationneeded = async () => {
      if (pc.signalingState !== 'stable') return;
      try {
        this.offering.add(peerId);
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.signal(peerId, 'offer', pc.localDescription.toJSON());
        }
      } catch (err) {
        console.warn('Voice negotiation failed', err);
      } finally {
        this.offering.delete(peerId);
      }
    };

    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (!stream) return;
      let el = this.remoteAudioEls.get(peerId);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        el.style.display = 'none';
        document.body.appendChild(el);
        this.remoteAudioEls.set(peerId, el);
      }
      el.srcObject = stream;
      const self = useRoomStore
        .getState()
        .members.find((m) => m.id === useRoomStore.getState().selfId);
      el.muted = Boolean(self?.isDeafened);
      void el.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.dropPeer(peerId);
      }
    };

    return pc;
  }

  private signal(
    toId: string,
    kind: SignalingMessage['kind'],
    payload: SignalingMessage['payload']
  ): void {
    const { roomId, selfId } = useRoomStore.getState();
    if (!roomId || !selfId) return;
    realtimeManager.send({ type: 'rtc:signal', signal: { roomId, fromId: selfId, toId, kind, payload } });
  }

  /** C6: Safely attaches or replaces local audio track on an existing transceiver so audio stays two-way. */
  private attachLocalAudioTracks(pc: RTCPeerConnection): void {
    if (!this.localStream) return;
    const [audioTrack] = this.localStream.getAudioTracks();
    if (!audioTrack) return;

    const existingSender = pc
      .getSenders()
      .find((s) => s.track?.kind === 'audio' || (s.track === null && pc.getTransceivers().some((t) => t.sender === s && t.receiver.track?.kind === 'audio')));
    if (existingSender) {
      const tx = pc.getTransceivers().find((t) => t.sender === existingSender);
      if (tx && tx.direction !== 'sendrecv') {
        tx.direction = 'sendrecv';
      }
      if (existingSender.track !== audioTrack) {
        void existingSender.replaceTrack(audioTrack).catch(() => {});
      }
      return;
    }
    pc.addTrack(audioTrack, this.localStream);
  }

  private connectPeers(): void {
    const { members, selfId, meetingMode, hostMemberId } = useRoomStore.getState();
    // In Townhall Auditorium, only the host broadcasts audio to audience (prevents 150x150 mesh overload)
    if (meetingMode === 'auditorium' && hostMemberId && hostMemberId !== selfId) {
      return;
    }
    for (const m of members) {
      if (m.id === selfId || m.isSimulated || !m.isOnline || !this.localStream) continue;
      const pc = this.ensurePeer(m.id, false);
      this.attachLocalAudioTracks(pc);
    }
  }

  private dropPeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.onnegotiationneeded = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      this.peers.delete(peerId);
    }
    this.offering.delete(peerId);
    this.ignoreOffer.delete(peerId);
    this.pendingIce.delete(peerId);
    const el = this.remoteAudioEls.get(peerId);
    if (el) {
      el.pause();
      el.srcObject = null;
      el.remove();
      this.remoteAudioEls.delete(peerId);
    }
  }

  private async flushPendingIce(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingIce.get(peerId);
    if (!queued || queued.length === 0) return;
    this.pendingIce.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(cand);
      } catch (err) {
        console.warn('Queued ICE candidate failed', err);
      }
    }
  }

  /** Perfect negotiation with ignoreOffer and ICE candidate queueing. */
  private async handleSignal(event: Extract<RealtimeEvent, { type: 'rtc:signal' }>): Promise<void> {
    const room = useRoomStore.getState();
    const sig = event.signal;
    if (sig.toId !== room.selfId || sig.roomId !== room.roomId) return;
    if (sig.kind === 'bye') {
      this.dropPeer(sig.fromId);
      return;
    }

    // Do not attach local tracks before processing an incoming offer (avoids spurious renegotiation)
    const pc = this.ensurePeer(sig.fromId, sig.kind !== 'offer');
    try {
      if (sig.kind === 'ice') {
        if (this.ignoreOffer.has(sig.fromId)) return;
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

      const polite = room.selfId > sig.fromId;
      const offerCollision =
        sig.kind === 'offer' && (this.offering.has(sig.fromId) || pc.signalingState !== 'stable');
      if (offerCollision && !polite) {
        this.ignoreOffer.add(sig.fromId);
        return;
      }
      this.ignoreOffer.delete(sig.fromId);

      await pc.setRemoteDescription(sig.payload as RTCSessionDescriptionInit);
      await this.flushPendingIce(sig.fromId, pc);

      if (sig.kind === 'offer') {
        this.attachLocalAudioTracks(pc);
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.signal(sig.fromId, 'answer', pc.localDescription.toJSON());
        }
      }
    } catch (err) {
      if (!this.ignoreOffer.has(sig.fromId)) {
        console.warn('Voice signal ignored', err);
      }
    }
  }
}

export const voiceEngine = new VoiceEngine();
