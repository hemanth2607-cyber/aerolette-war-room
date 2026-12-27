import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Minimize2,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { screenShareEngine } from '../../audio/screenShareEngine';
import { usePlannerStore } from '../../store/plannerStore';
import { resolveMediaUrl } from '../../store/realtime/manager';
import { useRoomStore } from '../../store/roomStore';
import { detectUploadKind, renderDocumentPageToCanvas } from '../../utils/documentRenderer';

export function ScreenFullscreenOverlay() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isOpen = useRoomStore((s) => s.isScreenFullscreen);
  const screenContent = useRoomStore((s) => s.screenContent);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const planner = usePlannerStore((s) => s.planner);

  const isHost =
    Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const canFlipPages = meetingMode === 'conference' || isHost;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [pageCount, setPageCount] = useState(1);

  // Sync live WebRTC screen-share stream
  useEffect(() => {
    if (!isOpen) return;
    return screenShareEngine.subscribeStream((s) => setStream(s));
  }, [isOpen]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (screenContent.kind === 'screenshare' && stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [screenContent.kind, stream, isOpen]);

  // Enter/exit native browser fullscreen gracefully
  useEffect(() => {
    if (!isOpen) return;
    const node = rootRef.current;
    if (node && document.fullscreenEnabled && !document.fullscreenElement) {
      void node.requestFullscreen?.().catch(() => {});
    }
    return () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [isOpen]);

  // Keyboard shortcuts: Esc to exit, Left/Right arrows to flip slides
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        useRoomStore.getState().setScreenFullscreen(false);
        return;
      }
      if (screenContent.kind !== 'upload' || !canFlipPages) return;
      const total = screenContent.pageCount ?? pageCount;
      const cur = screenContent.currentPage ?? 1;
      if (total <= 1) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (cur < total) useRoomStore.getState().setScreenPage(cur + 1, total);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (cur > 1) useRoomStore.getState().setScreenPage(cur - 1, total);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, screenContent, canFlipPages, pageCount]);

  // Render high-res PDF / PPTX / TXT / MD slide directly onto the full-viewport canvas
  useEffect(() => {
    if (!isOpen || screenContent.kind !== 'upload') return;
    const kind = detectUploadKind(screenContent.fileName, screenContent.mimeType);
    if (kind === 'image') {
      setPageCount(1);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const render = async () => {
      setLoadingDoc(true);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = Math.max(640, window.innerWidth - 48);
      const vh = Math.max(360, window.innerHeight - 140);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      try {
        const res = await renderDocumentPageToCanvas(
          resolveMediaUrl(screenContent.url),
          screenContent.fileName,
          screenContent.mimeType,
          screenContent.currentPage ?? 1,
          canvas
        );
        if (!cancelled) {
          setPageCount(res.pageCount);
          if (res.pageCount > 0 && res.pageCount !== screenContent.pageCount) {
            useRoomStore.getState().setScreenPageCountLocal(res.pageCount);
          }
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    };
    void render();
    const onResize = () => void render();
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
    };
  }, [
    isOpen,
    screenContent.kind === 'upload' ? screenContent.url : '',
    screenContent.kind === 'upload' ? screenContent.currentPage : 1,
  ]);

  if (!isOpen) return null;

  const isUpload = screenContent.kind === 'upload';
  const uploadKind = isUpload
    ? detectUploadKind(screenContent.fileName, screenContent.mimeType)
    : null;
  const totalPages = isUpload ? screenContent.pageCount ?? pageCount : 1;
  const currentPage = isUpload ? screenContent.currentPage ?? 1 : 1;
  const showPagination = isUpload && totalPages > 1;
  const close = () => useRoomStore.getState().setScreenFullscreen(false);

  const notePalette =
    screenContent.kind === 'note'
      ? screenContent.theme === 'light'
        ? 'bg-gradient-to-br from-slate-50 to-slate-200 text-slate-900'
        : screenContent.theme === 'sky'
        ? 'bg-gradient-to-br from-[#0c2d48] to-[#145374] text-sky-50'
        : 'bg-gradient-to-br from-[#1b202d] to-[#262c3d] text-slate-50'
      : '';

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[80] flex flex-col bg-[#0c1018] text-white"
    >
      {/* Top Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#121722]/95 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          {screenContent.kind === 'screenshare' && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 ring-1 ring-rose-400/40">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              LIVE
            </span>
          )}
          <span className="truncate text-sm font-semibold text-white">
            {screenContent.kind === 'screenshare'
              ? `${screenContent.presenterName} is presenting`
              : screenContent.kind === 'upload'
              ? screenContent.fileName
              : screenContent.kind === 'note'
              ? screenContent.title || 'Shared Note'
              : 'Smart Board'}
          </span>
          {showPagination && (
            <span className="shrink-0 rounded-full bg-teal-400/15 px-2.5 py-0.5 text-[11px] font-bold text-teal-300">
              Page {currentPage} / {totalPages}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {screenContent.kind === 'screenshare' && (
            <button
              onClick={() => {
                setMuted((v) => !v);
                if (videoRef.current) videoRef.current.muted = !muted;
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
            </button>
          )}
          {screenContent.kind === 'upload' && (
            <a
              href={resolveMediaUrl(screenContent.url)}
              download={screenContent.fileName}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
          )}
          <button
            onClick={close}
            className="flex items-center gap-1.5 rounded-xl bg-teal-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-teal-300"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      </div>

      {/* Main Content Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        {screenContent.kind === 'screenshare' ? (
          stream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted={muted}
              className="max-h-full max-w-full rounded-xl bg-black object-contain shadow-2xl"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 text-slate-300">
              <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
              <p className="text-sm font-medium">
                Connecting to {screenContent.presenterName}’s screen…
              </p>
            </div>
          )
        ) : screenContent.kind === 'upload' ? (
          uploadKind === 'image' ? (
            <img
              src={resolveMediaUrl(screenContent.url)}
              alt={screenContent.fileName}
              className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            />
          ) : (
            <div className="relative flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="rounded-xl bg-[#111827] shadow-2xl"
              />
              {loadingDoc && (
                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40">
                  <Loader2 className="h-8 w-8 animate-spin text-teal-300" />
                </div>
              )}
            </div>
          )
        ) : screenContent.kind === 'note' ? (
          <div
            className={`flex h-full w-full max-w-5xl flex-col justify-center rounded-3xl p-10 shadow-2xl sm:p-16 ${notePalette}`}
          >
            <div className="h-2 w-24 rounded-full bg-teal-400" />
            <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
              {screenContent.title || 'Untitled Note'}
            </h1>
            <p className="mt-6 whitespace-pre-wrap text-xl leading-relaxed opacity-90 sm:text-2xl">
              {screenContent.body}
            </p>
            <p className="mt-10 text-sm font-semibold opacity-60">
              Shared by {screenContent.updatedBy}
            </p>
          </div>
        ) : (
          <div className="w-full max-w-5xl rounded-3xl border border-white/10 bg-[#181e2b] p-8 shadow-2xl">
            <p className="text-xs font-bold tracking-wider text-teal-300 uppercase">
              Today’s Agenda
            </p>
            <h1 className="mt-2 text-3xl font-bold text-white">{planner.agenda}</h1>
            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {planner.phases.slice(0, 3).map((phase) => {
                const done = phase.gates.filter((g) => g.checked).length;
                return (
                  <div
                    key={phase.id}
                    className="rounded-2xl border border-white/10 bg-[#232938] p-5"
                  >
                    <div
                      className="h-2 w-12 rounded-full"
                      style={{ backgroundColor: phase.accentColor }}
                    />
                    <h2 className="mt-3 text-lg font-bold text-white">{phase.title}</h2>
                    <p className="text-xs text-slate-400">{phase.ownerName}</p>
                    <p className="mt-4 text-sm font-semibold text-teal-200">
                      {done} / {phase.gates.length} completed
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Crisp Side / Bottom Page Arrows for PDFs, PPTX, TXT/MD */}
        {showPagination && (
          <>
            {canFlipPages && (
              <>
                <button
                  disabled={currentPage <= 1}
                  onClick={() => useRoomStore.getState().setScreenPage(currentPage - 1, totalPages)}
                  title="Previous page (Left Arrow)"
                  className="absolute top-1/2 left-5 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#121722]/85 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-teal-400 hover:bg-teal-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => useRoomStore.getState().setScreenPage(currentPage + 1, totalPages)}
                  title="Next page (Right Arrow)"
                  className="absolute top-1/2 right-5 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#121722]/85 text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-teal-400 hover:bg-teal-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}

            <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-[#121722]/90 px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md">
              {canFlipPages && (
                <button
                  disabled={currentPage <= 1}
                  onClick={() => useRoomStore.getState().setScreenPage(currentPage - 1, totalPages)}
                  className="rounded-full p-1 text-slate-200 transition hover:bg-white/15 disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              <span className="font-mono text-teal-300">
                Page {currentPage} / {totalPages}
              </span>
              {canFlipPages && (
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => useRoomStore.getState().setScreenPage(currentPage + 1, totalPages)}
                  className="rounded-full p-1 text-slate-200 transition hover:bg-white/15 disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              {!canFlipPages && (
                <span className="text-[11px] font-normal text-slate-400">
                  Synced with host
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
