import { registerVoiceSignalHandler, useRoomStore } from '../store/roomStore';
import { realtimeManager } from '../store/realtime/manager';
import type { RealtimeEvent, SignalingMessage } from '../types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

/**
 * Encapsulates WebRTC peer-to-peer mesh audio + Web Audio API speaking-level detection.
 * Gracefully degrades when microphone permissions are denied or absent so testing still works.
 */
class VoiceEngine {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private active = false;
  private lastSpokeAt = 0;

  init(): void {
    registerVoiceSignalHandler((event) => {
      void this.handleSignal(event);
    });
  }

  dispose(): void {
    registerVoiceSignalHandler(null);
    this.stopVoice();
  }

  async enableVoice(): Promise<boolean> {
    const room = useRoomStore.getState();
    room.setVoiceMode('voice');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      room.setMicPermission(
        'unavailable',
        'No microphone API detected — using simulated visual mode.'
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

      this.localStream = stream;
      this.active = true;
      room.setMicPermission('granted', null);
      this.setupAnalyser(stream);
      this.syncLocalMute();

      // Initiate offers to any real online peers
      const selfId = room.selfId;
      for (const m of room.members) {
        if (m.id !== selfId && !m.isSimulated && m.isOnline) {
          if (selfId < m.id) {
            void this.createOfferFor(m.id);
          }
        }
      }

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
    }
  }

  stopVoice(): void {
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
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
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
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

  /** Visual speaking test pulse for demoing rings without needing a live mic */
  triggerSelfTestPulse(): void {
    const room = useRoomStore.getState();
    if (!room.selfId) return;
    const self = room.members.find((m) => m.id === room.selfId);
    if (!self || self.isDeafened) return;
    room.setMemberAudioLevel(room.selfId, 0.85, true);
    window.setTimeout(() => {
      useRoomStore.getState().setMemberAudioLevel(room.selfId, 0, false);
    }, 1800);
  }

  private setupAnalyser(stream: MediaStream): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    const source = this.audioCtx.createMediaStreamSource(stream);
    const analyser = this.audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);
    this.analyser = analyser;

    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!this.active || !this.analyser) return;
      const room = useRoomStore.getState();
      const self = room.members.find((m) => m.id === room.selfId);

      const canSpeak =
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

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private ensurePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(peerId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const room = useRoomStore.getState();
      const signal: SignalingMessage = {
        roomId: room.roomId,
        fromId: room.selfId,
        toId: peerId,
        kind: 'ice',
        payload: e.candidate.toJSON(),
      };
      realtimeManager.send({ type: 'rtc:signal', signal });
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
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        pc.close();
        this.peers.delete(peerId);
        const el = this.remoteAudioEls.get(peerId);
        if (el) {
          el.remove();
          this.remoteAudioEls.delete(peerId);
        }
      }
    };

    return pc;
  }

  private async createOfferFor(peerId: string): Promise<void> {
    const room = useRoomStore.getState();
    const pc = this.ensurePeer(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    realtimeManager.send({
      type: 'rtc:signal',
      signal: {
        roomId: room.roomId,
        fromId: room.selfId,
        toId: peerId,
        kind: 'offer',
        payload: offer,
      },
    });
  }

  private async handleSignal(
    event: Extract<RealtimeEvent, { type: 'rtc:signal' }>
  ): Promise<void> {
    const room = useRoomStore.getState();
    const sig = event.signal;
    if (sig.toId !== room.selfId || sig.roomId !== room.roomId) return;

    const pc = this.ensurePeer(sig.fromId);
    if (sig.kind === 'offer') {
      await pc.setRemoteDescription(sig.payload as RTCSessionDescriptionInit);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      realtimeManager.send({
        type: 'rtc:signal',
        signal: {
          roomId: room.roomId,
          fromId: room.selfId,
          toId: sig.fromId,
          kind: 'answer',
          payload: answer,
        },
      });
    } else if (sig.kind === 'answer') {
      await pc.setRemoteDescription(sig.payload as RTCSessionDescriptionInit);
    } else if (sig.kind === 'ice') {
      await pc.addIceCandidate(sig.payload as RTCIceCandidateInit).catch(() => {});
    }
  }
}

export const voiceEngine = new VoiceEngine();
