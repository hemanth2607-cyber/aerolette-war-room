import { useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { resolveMediaUrl, realtimeManager } from '../../store/realtime/manager';
import { useRoomStore } from '../../store/roomStore';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadTab() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meetingCode = useRoomStore((s) => s.meetingCode);
  const screenContent = useRoomStore((s) => s.screenContent);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Team';

  const handleFile = async (file: File) => {
    if (!meetingCode) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('File is too large (max 8 MB).');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const res = await realtimeManager.uploadScreenFile(meetingCode, file, selfName);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      useRoomStore.getState().setScreenUploadContent(res.content);
      useRoomStore.getState().pushToast(`Showing "${file.name}" on the big screen!`, 'success');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    await useRoomStore.getState().clearScreenContent();
  };

  const activeUpload = screenContent.kind === 'upload' ? screenContent : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h3 className="font-display text-lg font-semibold text-white">
          Upload a File to the Big Screen
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Images appear right on the 3D wall screen for everyone. PDFs and text files show a clean slide with a view link.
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
        onClick={() => inputRef.current?.click()}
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
          {uploading ? 'Uploading to screen…' : 'Click to upload or drag & drop'}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          PNG, JPG, WEBP, GIF, PDF, TXT, or MD • Max 8 MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.md,image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown"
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
                  Showing on screen • {formatBytes(activeUpload.size)} • by {activeUpload.uploadedBy}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={resolveMediaUrl(activeUpload.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open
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
          No file is currently on the big screen. Upload one above anytime—and remove it whenever you’re done.
        </div>
      )}
    </div>
  );
}
