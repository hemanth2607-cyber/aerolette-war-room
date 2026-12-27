import { useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { resolveMediaUrl, realtimeManager } from '../../store/realtime/manager';
import { useRoomStore } from '../../store/roomStore';

const MAX_MB = 105;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadTab() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const meetingCode = useRoomStore((s) => s.meetingCode);
  const screenContent = useRoomStore((s) => s.screenContent);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Host';

  const isHost =
    Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const canFlipPages = meetingMode === 'conference' || isHost;

  const handleFile = async (file: File) => {
    if (!meetingCode) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`File is too large (max ${MAX_MB} MB).`);
      return;
    }
    setError(null);
    setProgress(0);
    setUploading(true);
    try {
      const res = await realtimeManager.uploadScreenFile(
        meetingCode,
        file,
        selfName,
        (pct) => setProgress(pct)
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      useRoomStore.getState().setScreenUploadContent(res.content);
      useRoomStore.getState().pushToast(`Showing "${file.name}" on the Smart Board!`, 'success');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleRemove = async () => {
    await useRoomStore.getState().clearScreenContent();
  };

  const activeUpload = screenContent.kind === 'upload' ? screenContent : null;
  const pageCount = activeUpload?.pageCount ?? 1;
  const currentPage = activeUpload?.currentPage ?? 1;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h3 className="font-display text-lg font-semibold text-white">
          Upload a File to the Smart Board
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          PDFs, PPTX decks, text files, and images display directly on the room screen for everyone — with synced page arrows (up to 105 MB).
        </p>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${
          dragging
            ? 'border-teal-400 bg-teal-400/10'
            : 'border-white/15 bg-[#252a38] hover:border-teal-400/50 hover:bg-[#2a3142]'
        }`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-400/15 text-teal-300">
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <UploadCloud className="h-6 w-6" />
          )}
        </div>
        <p className="mt-3 text-sm font-semibold text-white">
          {uploading ? `Uploading to Smart Board… ${progress}%` : 'Click to upload or drag & drop'}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          PDF, PPTX, PPT, DOC, DOCX, PNG, JPG, WEBP, GIF, TXT, or MD • Max 105 MB
        </p>
        {uploading && (
          <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-[#181c26]">
            <div
              className="h-full rounded-full bg-teal-400 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.ppt,.pptx,.doc,.docx,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,image/png,image/jpeg,image/webp,image/gif,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleFile(f);
          }}
        />
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}

      {/* Currently Showing Card */}
      {activeUpload ? (
        <div className="overflow-hidden rounded-3xl border border-teal-400/35 bg-[#252a38]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {activeUpload.mimeType.startsWith('image/') ? (
                <ImageIcon className="h-4 w-4 shrink-0 text-teal-300" />
              ) : (
                <FileText className="h-4 w-4 shrink-0 text-sky-300" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {activeUpload.fileName}
                </p>
                <p className="text-[11px] text-slate-400">
                  Live on Smart Board • {formatBytes(activeUpload.size)} • by {activeUpload.uploadedBy}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  useRoomStore.getState().setPlannerOpen(false);
                  useRoomStore.getState().setScreenFullscreen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-teal-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-teal-300"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Full Screen
              </button>
              <a
                href={resolveMediaUrl(activeUpload.url)}
                download={activeUpload.fileName}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
              <button
                onClick={() => void handleRemove()}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>

          {/* Synced Page / Slide Arrows for PDF, PPTX, TXT/MD */}
          {pageCount > 1 && (
            <div className="flex items-center justify-between border-b border-white/10 bg-[#1e2330] px-4 py-2.5">
              <span className="text-xs font-medium text-slate-300">
                Slide / Page Controls (synced to everyone)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={!canFlipPages || currentPage <= 1}
                  onClick={() =>
                    useRoomStore.getState().setScreenPage(currentPage - 1, pageCount)
                  }
                  className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-teal-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <span className="min-w-[78px] text-center font-mono text-xs font-bold text-teal-300">
                  {currentPage} / {pageCount}
                </span>
                <button
                  disabled={!canFlipPages || currentPage >= pageCount}
                  onClick={() =>
                    useRoomStore.getState().setScreenPage(currentPage + 1, pageCount)
                  }
                  className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-teal-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {activeUpload.mimeType.startsWith('image/') && (
            <div className="flex max-h-72 items-center justify-center bg-[#181c26] p-4">
              <img
                src={resolveMediaUrl(activeUpload.url)}
                alt={activeUpload.fileName}
                className="max-h-64 rounded-xl object-contain"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#252a38]/60 px-4 py-3 text-center text-xs text-slate-400">
          No file is currently on the Smart Board. Upload a PDF, PPTX, image, or text file above anytime.
        </div>
      )}
    </div>
  );
}
