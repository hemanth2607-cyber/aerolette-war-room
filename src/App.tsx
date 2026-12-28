import { useEffect, useState } from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { voiceEngine } from './audio/voiceEngine';
import { PlannerDrawer } from './components/planner/PlannerDrawer';
import { SpatialRoom } from './components/room/SpatialRoom';
import { CosmeticsModal } from './components/ui/CosmeticsModal';
import { HomeScreen } from './components/ui/HomeScreen';
import { HostExitModal } from './components/ui/HostExitModal';
import { ProfileModal } from './components/ui/ProfileModal';
import { TopBar } from './components/ui/TopBar';
import { ChatDrawer } from './components/voice/ChatDrawer';
import { VoiceBar } from './components/voice/VoiceBar';
import { useRoomStore } from './store/roomStore';
import { realtimeManager } from './store/realtime/manager';
import { isValidMeetingCode, normalizeMeetingCode } from './utils/meetingCode';

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
  const narrowTouch =
    typeof window !== 'undefined' &&
    window.innerWidth <= 768 &&
    window.matchMedia('(pointer: coarse)').matches;
  return mobileUA || narrowTouch;
}

function getDirectInviteCode(): string {
  if (typeof window === 'undefined') return '';
  const raw = new URLSearchParams(window.location.search).get('room') ?? '';
  if (!raw) return '';
  return isValidMeetingCode(raw) ? normalizeMeetingCode(raw) : '';
}

function isCurrentUserHost(): boolean {
  const s = useRoomStore.getState();
  return (
    s.hasJoined &&
    Boolean(s.meetingCode) &&
    (Boolean(s.selfId && s.hostMemberId === s.selfId) || (!s.hostMemberId && s.isCreatedHost))
  );
}

export default function App() {
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileDevice());
  const meetingCode = useRoomStore((s) => s.meetingCode);
  const toasts = useRoomStore((s) => s.toasts);

  useEffect(() => {
    const onResize = () => {
      // Never kick a user out of an active meeting just for narrowing a laptop window
      if (useRoomStore.getState().hasJoined) return;
      setIsMobile(detectMobileDevice());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (isMobile) return undefined;

    voiceEngine.init();

    // If someone opened a direct invite link (?room=XXXX-XXXX-XXXX), validate it exists on the server
    const inviteCode = getDirectInviteCode();
    if (inviteCode && !useRoomStore.getState().meetingCode) {
      void useRoomStore.getState().joinExistingMeeting(inviteCode).then((res) => {
        if (!res.ok) {
          if (res.requiresPassword) {
            // Stay on the home screen and ask for the room password
            useRoomStore.getState().setPendingJoin({ code: inviteCode, name: res.name ?? null });
            return;
          }
          try {
            const clean = new URL(window.location.href);
            clean.searchParams.delete('room');
            window.history.replaceState(null, '', clean.toString());
          } catch {
            // ignore
          }
          useRoomStore.getState().pushToast(res.error || 'Meeting does not exist.', 'warning');
        }
      });
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isCurrentUserHost()) {
        // Trigger native browser close/refresh confirmation popup and surface the Host Exit modal
        e.preventDefault();
        e.returnValue = '';
        useRoomStore.getState().setHostExitModalOpen(true);
        useRoomStore
          .getState()
          .pushToast('Transfer author rights or disband the meeting before leaving.', 'warning');
        return '';
      }
      return undefined;
    };

    const handleKeyRefresh = (e: KeyboardEvent) => {
      const isRefreshKey =
        e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
      if (isRefreshKey && isCurrentUserHost()) {
        e.preventDefault();
        useRoomStore.getState().setHostExitModalOpen(true);
        useRoomStore
          .getState()
          .pushToast('Transfer author rights or disband the meeting before refreshing.', 'warning');
      }
    };

    const handlePageHide = () => {
      useRoomStore.getState().announceLeave();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('keydown', handleKeyRefresh);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('keydown', handleKeyRefresh);
      window.removeEventListener('pagehide', handlePageHide);
      handlePageHide();
      voiceEngine.dispose();
      realtimeManager.stop();
    };
  }, [isMobile]);

  // Show ONLY the incompatibility notice on mobile — nothing else rendered
  if (isMobile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#232631] p-6 text-center text-slate-100">
        <p className="max-w-xs text-sm font-medium text-slate-200">
          This app is not compatible for this device. Please open it on a desktop or laptop.
        </p>
      </div>
    );
  }

  // Show clean Home Screen (Start a Meeting / Join with 12-char code) before entering a room
  if (!meetingCode) {
    return <HomeScreen />;
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#282b36] text-slate-100">
      <TopBar />

      {/* Main Workspace: 3D Room Centerpiece + Collapsible Chat Drawer */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative min-w-0 flex-1">
          <SpatialRoom />
          <VoiceBar />
        </div>

        {/* Collapsible Right-Side Chat Drawer */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-30 flex sm:pointer-events-auto sm:static">
          <div className="pointer-events-auto h-full">
            <ChatDrawer />
          </div>
        </div>
      </main>

      {/* Live Startup Planner Workspace (opens from whiteboard or top bar) */}
      <PlannerDrawer />

      {/* Initial Join Modal (before joining only) */}
      <ProfileModal />

      {/* Mid-Meeting Cosmetics Only Modal */}
      <CosmeticsModal />

      {/* Author/Host Transfer or Disband Modal */}
      <HostExitModal />

      {/* Non-blocking Toast Notifications */}
      <div className="pointer-events-none fixed top-16 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-float-in pointer-events-auto flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-2xl backdrop-blur-xl ${
              t.tone === 'success'
                ? 'border-emerald-400/40 bg-[#1d2b2b]/95 text-emerald-100'
                : t.tone === 'warning'
                ? 'border-amber-400/40 bg-[#2d261e]/95 text-amber-100'
                : 'border-sky-400/35 bg-[#202636]/95 text-sky-100'
            }`}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : t.tone === 'warning' ? (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Info className="h-3.5 w-3.5 text-sky-300" />
            )}
            <span>{t.text}</span>
            <button
              onClick={() => useRoomStore.getState().dismissToast(t.id)}
              className="rounded-full p-0.5 text-white/50 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
