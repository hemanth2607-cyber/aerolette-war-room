import { useEffect, useState } from 'react';
import {
  Armchair,
  AudioLines,
  Hand,
  HeadphoneOff,
  Headphones,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Music,
  Presentation,
  Radio,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { screenShareEngine } from '../../audio/screenShareEngine';
import { SOUNDBOARD_ITEMS } from '../../audio/soundboard';
import { voiceEngine } from '../../audio/voiceEngine';
import { useRoomStore } from '../../store/roomStore';

export function VoiceBar() {
  const [showQueue, setShowQueue] = useState(false);
  const [showSoundboard, setShowSoundboard] = useState(false);

  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const allowAudienceChat = useRoomStore((s) => s.allowAudienceChat);
  const screenContent = useRoomStore((s) => s.screenContent);
  const members = useRoomStore((s) => s.members);
  const isHost = Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const isAudienceOnly = meetingMode === 'auditorium' && !isHost;
  const isSelfPresenting =
    screenContent.kind === 'screenshare' && screenContent.presenterId === selfId;
  const activeSpeakerId = useRoomStore((s) => s.activeSpeakerId);
  const voiceMode = useRoomStore((s) => s.voiceMode);
  const pushToTalk = useRoomStore((s) => s.pushToTalk);
  const pttActive = useRoomStore((s) => s.pttActive);
  const micPermission = useRoomStore((s) => s.micPermission);
  const micError = useRoomStore((s) => s.micError);

  const self = members.find((m) => m.id === selfId);
  const isSelfOnStage = activeSpeakerId === selfId;
  const handQueue = members
    .filter((m) => m.handRaisedAt !== null)
    .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0));

  // Keep WebRTC tracks in sync with store toggles
  useEffect(() => {
    voiceEngine.syncLocalMute();
  }, [self?.isMuted, self?.isDeafened, pushToTalk, pttActive, voiceMode]);

  // Push-to-Talk Spacebar listener (resets cleanly on window blur; ignores buttons & inputs)
  useEffect(() => {
    if (!pushToTalk || voiceMode !== 'voice') return;
    const isInteractive = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t.tagName) ||
        t.isContentEditable);

    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !isInteractive(e.target)) {
        e.preventDefault();
        useRoomStore.getState().setPttActive(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        useRoomStore.getState().setPttActive(false);
      }
    };
    const onBlur = () => {
      useRoomStore.getState().setPttActive(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [pushToTalk, voiceMode]);

  const handleToggleVoiceMode = async () => {
    if (voiceMode === 'chat-only') {
      await voiceEngine.enableVoice();
      if (useRoomStore.getState().micPermission === 'granted') {
        useRoomStore.getState().setSelfMuted(false);
      }
    } else {
      voiceEngine.stopVoice();
      useRoomStore.getState().setSelfMuted(true);
      useRoomStore.getState().pushToast('Switched to Chat-Only mode.', 'info');
    }
  };

  const handleMicClick = async () => {
    if (!self) return;
    if (voiceMode === 'chat-only') {
      const ok = await voiceEngine.enableVoice();
      if (ok) useRoomStore.getState().setSelfMuted(false);
      return;
    }
    if (micPermission === 'denied' || micPermission === 'unavailable') {
      const ok = await voiceEngine.enableVoice();
      if (!ok) {
        voiceEngine.triggerLocalTestPulse();
        return;
      }
    }
    useRoomStore.getState().toggleMute();
  };

  if (!self) return null;

  return (
    <div className="pointer-events-none absolute right-0 bottom-3 left-0 z-20 flex flex-col items-center gap-2 px-3">
      {/* Mic warning banner when permission denied / unavailable */}
      {voiceMode === 'voice' && micError && (
        <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-full border border-amber-300/35 bg-[#2a2530]/92 px-3 py-1 text-[11px] text-amber-200 shadow-lg backdrop-blur-md">
          <AudioLines className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate">{micError}</span>
          <button
            onClick={() => voiceEngine.triggerLocalTestPulse()}
            className="shrink-0 rounded-full bg-amber-300/20 px-2 py-0.5 font-semibold text-amber-200 transition hover:bg-amber-300/30"
          >
            Test Ring
          </button>
        </div>
      )}

      {/* Soundboard Popover */}
      {showSoundboard && (
        <div className="animate-float-in pointer-events-auto rounded-2xl border border-white/15 bg-[#232735]/95 p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Music className="h-3.5 w-3.5 text-sky-300" />
              Soundboard
            </div>
            <button
              onClick={() => setShowSoundboard(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {SOUNDBOARD_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => useRoomStore.getState().playSoundEffect(item.id)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#2d3242] px-3 py-2 text-center transition hover:scale-105 hover:border-sky-300/50 hover:bg-[#353c50] active:scale-95"
              >
                <span className="text-lg leading-none">{item.emoji}</span>
                <span className="text-[10px] font-semibold text-slate-200">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Raise-Hand Queue Popover */}
      {showQueue && (
        <div className="animate-float-in pointer-events-auto w-72 rounded-2xl border border-white/15 bg-[#232735]/95 p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Hand className="h-3.5 w-3.5 text-amber-300" />
              Stage Queue ({handQueue.length})
            </div>
            <button
              onClick={() => setShowQueue(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {handQueue.length === 0 ? (
            <p className="py-3 text-center text-[11px] text-slate-400">
              No hands raised yet. Teammates line up here to speak next.
            </p>
          ) : (
            <div className="space-y-1.5">
              {handQueue.map((m, idx) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#2d3242] px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[10px] font-bold text-amber-300">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{m.name}</p>
                      <p className="truncate text-[10px] text-slate-400">{m.role}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => useRoomStore.getState().takeStage(m.id)}
                      className="rounded-lg bg-sky-400 px-2 py-1 text-[10px] font-bold text-slate-950 transition hover:bg-sky-300"
                    >
                      Stage
                    </button>
                    <button
                      onClick={() => useRoomStore.getState().lowerHandFor(m.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      title="Lower hand"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
              <button
                onClick={() => {
                  useRoomStore.getState().callNextInQueue();
                  setShowQueue(false);
                }}
                className="mt-1 w-full rounded-xl bg-amber-400 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                Bring Next Speaker to Podium
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Floating Voice Bar */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#202432]/90 px-2.5 py-2 shadow-2xl backdrop-blur-xl">
        {/* Voice / Chat-Only Mode Toggle (hidden for Auditorium audience — Host speaks only) */}
        {isAudienceOnly ? (
          <span className="flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-2 text-[11px] font-semibold text-slate-300">
            <Headphones className="h-3.5 w-3.5 text-teal-300" />
            <span>Listening</span>
          </span>
        ) : (
          <>
            <button
              onClick={() => void handleToggleVoiceMode()}
              title="Switch between Chat-Only and Voice-Enabled mode"
              className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${
                voiceMode === 'voice'
                  ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-400/30'
                  : 'bg-white/8 text-slate-200 hover:bg-white/14'
              }`}
            >
              {voiceMode === 'voice' ? (
                <>
                  <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-300" />
                  <span className="hidden sm:inline">Voice On</span>
                </>
              ) : (
                <>
                  <MessageSquare className="h-3.5 w-3.5 text-sky-300" />
                  <span className="hidden sm:inline">Chat-Only</span>
                </>
              )}
            </button>

            <div className="mx-0.5 h-6 w-px bg-white/12" />

            {/* Mic Mute / Unmute */}
            <button
              onClick={() => void handleMicClick()}
              title={self.isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                self.isMuted || voiceMode === 'chat-only'
                  ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                  : self.isSpeaking
                  ? 'bg-emerald-400 text-slate-950 ring-4 ring-emerald-400/30'
                  : 'bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
              }`}
            >
              {self.isMuted || voiceMode === 'chat-only' ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            {/* Push-to-Talk Toggle */}
            <button
              onClick={() => useRoomStore.getState().setPushToTalk(!pushToTalk)}
              title={pushToTalk ? 'Push-to-Talk ON (hold Space)' : 'Enable Push-to-Talk (Space)'}
              className={`flex items-center gap-1 rounded-full px-2.5 py-2 text-[11px] font-semibold transition ${
                pushToTalk
                  ? pttActive
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-sky-400/20 text-sky-200 ring-1 ring-sky-400/40'
                  : 'bg-white/6 text-slate-300 hover:bg-white/12'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{pushToTalk ? 'PTT (Space)' : 'PTT'}</span>
            </button>
          </>
        )}

        {/* Deafen / Audio Output */}
        <button
          onClick={() => useRoomStore.getState().toggleDeafen()}
          title={self.isDeafened ? 'Undeafen audio' : 'Deafen room audio'}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            self.isDeafened
              ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/40'
              : 'bg-white/8 text-slate-200 hover:bg-white/14'
          }`}
        >
          {self.isDeafened ? (
            <HeadphoneOff className="h-4 w-4" />
          ) : (
            <Headphones className="h-4 w-4" />
          )}
        </button>

        {/* Test speaking pulse button (local visual check only) */}
        <button
          onClick={() => voiceEngine.triggerLocalTestPulse()}
          title="Test your glowing avatar speaking ring locally"
          className="hidden h-9 w-9 items-center justify-center rounded-full bg-white/6 text-slate-300 transition hover:bg-emerald-400/20 hover:text-emerald-200 sm:flex"
        >
          <Sparkles className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-6 w-px bg-white/12" />

        {meetingMode === 'auditorium' ? (
          isHost && (
            <button
              onClick={() => useRoomStore.getState().setAllowAudienceChat(!allowAudienceChat)}
              title="Toggle whether audience members can send chat messages"
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                allowAudienceChat
                  ? 'bg-emerald-400/25 text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-400/35'
                  : 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/40 hover:bg-amber-400/35'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{allowAudienceChat ? 'Chat Open' : 'Chat Locked'}</span>
            </button>
          )
        ) : (
          <>
            {/* Take Stage / Return to Seat */}
            <button
              onClick={() =>
                isSelfOnStage
                  ? useRoomStore.getState().returnToSeat()
                  : useRoomStore.getState().takeStage()
              }
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                isSelfOnStage
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/25 hover:bg-amber-300'
                  : 'bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/20 hover:bg-sky-300'
              }`}
            >
              {isSelfOnStage ? (
                <>
                  <Armchair className="h-3.5 w-3.5" />
                  <span>Return to Seat</span>
                </>
              ) : (
                <>
                  <Presentation className="h-3.5 w-3.5" />
                  <span>Take Stage</span>
                </>
              )}
            </button>

            {/* Raise Hand + Queue Badge */}
            <div className="relative flex items-center">
              <button
                onClick={() => useRoomStore.getState().toggleRaiseHand()}
                className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${
                  self.handRaisedAt
                    ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/50'
                    : 'bg-white/8 text-slate-200 hover:bg-white/14'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {self.handRaisedAt ? 'Hand Up' : 'Raise Hand'}
                </span>
              </button>

              <button
                onClick={() => {
                  setShowQueue((v) => !v);
                  setShowSoundboard(false);
                }}
                title="View raise-hand speaker queue"
                className={`ml-1 flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[11px] font-bold transition ${
                  handQueue.length > 0
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-white/8 text-slate-400 hover:bg-white/14 hover:text-white'
                }`}
              >
                {handQueue.length}
              </button>
            </div>
          </>
        )}

        <div className="mx-0.5 h-6 w-px bg-white/12" />

        {/* Present App / Window / Screen Button (Zoom / Meet style) */}
        {!isAudienceOnly && (
          <button
            onClick={() => {
              if (isSelfPresenting) {
                screenShareEngine.stopPresenting(true);
              } else {
                void screenShareEngine.startPresenting();
              }
            }}
            title={
              isSelfPresenting
                ? 'Stop presenting your screen'
                : 'Present an app, window, or tab live on the Smart Board'
            }
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
              isSelfPresenting
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30 hover:bg-rose-600'
                : 'bg-teal-400 text-slate-950 shadow-lg shadow-teal-400/20 hover:bg-teal-300'
            }`}
          >
            {isSelfPresenting ? (
              <>
                <MonitorOff className="h-3.5 w-3.5" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <MonitorUp className="h-3.5 w-3.5" />
                <span>Present</span>
              </>
            )}
          </button>
        )}

        <div className="mx-0.5 h-6 w-px bg-white/12" />

        {/* Soundboard Toggle */}
        <button
          onClick={() => {
            setShowSoundboard((v) => !v);
            setShowQueue(false);
          }}
          title="Open Soundboard (Clap, Laugh, Cricket, Sad Horn)"
          className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${
            showSoundboard
              ? 'bg-violet-400 text-slate-950 shadow-lg shadow-violet-400/20'
              : 'bg-white/8 text-slate-200 hover:bg-white/14'
          }`}
        >
          <Music className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">SFX</span>
        </button>

        <div className="mx-0.5 h-6 w-px bg-white/12" />

        {/* Disband Meeting Button (Author/Host ONLY) */}
        {isHost && (
          <button
            onClick={() => {
              if (!window.confirm('Disband this meeting and remove everyone?')) return;
              voiceEngine.stopVoice();
              screenShareEngine.stopPresenting(false);
              useRoomStore.getState().disbandMeeting();
            }}
            title="Disband meeting for everyone (Author only)"
            className="flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-600/25 px-3 py-2 text-xs font-bold text-rose-100 transition hover:bg-rose-600 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Disband</span>
          </button>
        )}

        {/* Leave Conference Button (Author is routed to Transfer/Disband modal) */}
        <button
          onClick={() => {
            if (!isHost) {
              if (!window.confirm('Leave this conference room?')) return;
              voiceEngine.stopVoice();
              screenShareEngine.stopPresenting(false);
              useRoomStore.getState().leaveConference();
              return;
            }
            useRoomStore.getState().requestLeaveConference();
          }}
          title={isHost ? 'Transfer author or disband to leave' : 'Leave conference'}
          className="flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 ring-1 ring-rose-400/35 transition hover:bg-rose-500 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </div>
  );
}
