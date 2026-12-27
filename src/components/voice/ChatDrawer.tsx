import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Pin,
  Send,
  SmilePlus,
  X,
} from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';
import { formatTime } from '../../utils/id';

const QUICK_EMOJIS = ['👍', '🔥', '✅', '🚀', '💡'];

export function ChatDrawer() {
  const isChatOpen = useRoomStore((s) => s.isChatOpen);
  const messages = useRoomStore((s) => s.messages);
  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const allowAudienceChat = useRoomStore((s) => s.allowAudienceChat);
  const typingUsers = useRoomStore((s) => s.typingUsers);

  const isHost = Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const chatLockedForMe = meetingMode === 'auditorium' && !allowAudienceChat && !isHost;

  const [draft, setDraft] = useState('');
  const [emojiMenuFor, setEmojiMenuFor] = useState<string | null>(null);
  const [, setClockTick] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const hasTypers = Object.keys(typingUsers).length > 0;
    if (!hasTypers) return undefined;
    const id = window.setInterval(() => setClockTick((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [typingUsers]);

  useEffect(() => {
    if (!isChatOpen) return;
    const scroller = scrollContainerRef.current;
    // Only auto-scroll if the user is already near the bottom
    if (!scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isChatOpen]);

  if (!isChatOpen) return null;

  const activeTypers = Object.values(typingUsers).filter((t) => t.until > Date.now());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    useRoomStore.getState().sendChatMessage(draft);
    setDraft('');
  };

  const handleChange = (val: string) => {
    setDraft(val);
    useRoomStore.getState().broadcastTyping(val.length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      useRoomStore.getState().broadcastTyping(false);
    }, 1800);
  };

  return (
    <aside className="animate-float-in z-30 flex h-full w-full flex-col border-l border-white/10 bg-[#232735]/94 backdrop-blur-xl sm:w-80 lg:w-[340px]">
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-white">
            {meetingMode === 'auditorium' ? 'Auditorium Chat' : 'War Room Chat'}
          </h2>
          <p className="text-[11px] text-slate-400">
            Messages pop above heads like Roblox
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {meetingMode === 'auditorium' && isHost && (
            <button
              onClick={() => useRoomStore.getState().setAllowAudienceChat(!allowAudienceChat)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                allowAudienceChat
                  ? 'bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
                  : 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
              }`}
            >
              {allowAudienceChat ? 'Unlocked' : 'Locked'}
            </button>
          )}
          <button
            onClick={() => useRoomStore.getState().setChatOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title="Collapse chat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages List */}
      <div
        ref={scrollContainerRef}
        className="war-scroll flex-1 space-y-2.5 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-xs text-slate-400">
            <p className="font-semibold text-slate-300">No messages yet</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Start chatting once the team connects—pin any message to log it as a decision.
            </p>
          </div>
        )}
        {messages.map((msg) => {
          if (msg.kind === 'system') {
            return (
              <div
                key={msg.id}
                className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-400"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/70" />
                <span className="flex-1">{msg.text}</span>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {formatTime(msg.timestamp)}
                </span>
              </div>
            );
          }

          const isSelf = msg.senderId === selfId;
          return (
            <div
              key={msg.id}
              className={`group relative rounded-2xl border p-2.5 transition ${
                msg.pinnedDecisionId
                  ? 'border-amber-300/35 bg-amber-400/[0.08]'
                  : isSelf
                  ? 'border-sky-300/20 bg-sky-400/[0.08]'
                  : 'border-white/8 bg-[#2b3040]'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: msg.senderColor }}
                  />
                  <span className="truncate text-xs font-semibold text-white">
                    {msg.senderName}
                  </span>
                  <span className="truncate rounded bg-white/8 px-1.5 py-0.5 text-[9px] font-medium text-slate-300">
                    {msg.senderRole}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {formatTime(msg.timestamp)}
                </span>
              </div>

              {/* Message text */}
              <p className="mt-1.5 text-xs leading-relaxed text-slate-100">{msg.text}</p>

              {/* Bottom bar: reactions + actions */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  {msg.reactions.map((r) => {
                    const active = r.userIds.includes(selfId);
                    return (
                      <button
                        key={r.emoji}
                        onClick={() => useRoomStore.getState().toggleReaction(msg.id, r.emoji)}
                        className={`flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                          active
                            ? 'border-sky-300/50 bg-sky-400/20 text-sky-100'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <span>{r.emoji}</span>
                        <span>{r.userIds.length}</span>
                      </button>
                    );
                  })}

                  {msg.pinnedDecisionId && (
                    <span className="flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Decision
                    </span>
                  )}
                </div>

                <div className="relative flex items-center gap-1 opacity-75 transition group-hover:opacity-100">
                  <button
                    onClick={() =>
                      setEmojiMenuFor(emojiMenuFor === msg.id ? null : msg.id)
                    }
                    title="Add reaction"
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <SmilePlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => useRoomStore.getState().pinMessageAsDecision(msg.id)}
                    title={
                      msg.pinnedDecisionId
                        ? 'Already pinned as decision'
                        : 'Pin as Decision'
                    }
                    className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-semibold transition ${
                      msg.pinnedDecisionId
                        ? 'text-amber-300'
                        : 'text-slate-300 hover:bg-amber-400/20 hover:text-amber-200'
                    }`}
                  >
                    <Pin className="h-3 w-3" />
                    <span className="hidden xl:inline">
                      {msg.pinnedDecisionId ? 'Pinned' : 'Pin'}
                    </span>
                  </button>

                  {emojiMenuFor === msg.id && (
                    <div className="absolute right-0 bottom-7 z-20 flex items-center gap-1 rounded-full border border-white/15 bg-[#1b1e29] p-1 shadow-xl">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          onClick={() => {
                            useRoomStore.getState().toggleReaction(msg.id, em);
                            setEmojiMenuFor(null);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-xs transition hover:scale-125 hover:bg-white/10"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={scrollEndRef} />
      </div>

      {/* Typing indicator + Slash hint */}
      <div className="px-3 pt-1">
        {activeTypers.length > 0 ? (
          <p className="text-[11px] text-sky-300">
            {activeTypers.map((t) => t.name).join(', ')} typing…
          </p>
        ) : (
          <p className="text-[10px] text-slate-500">
            Commands: <span className="font-mono text-slate-400">/stage</span>{' '}
            <span className="font-mono text-slate-400">/seat</span>{' '}
            <span className="font-mono text-slate-400">/hand</span>{' '}
            <span className="font-mono text-slate-400">/plan</span>
          </p>
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3 pt-2">
        {chatLockedForMe ? (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-3 py-2.5 text-center text-[11px] font-medium text-amber-200">
            Chat is paused — only the host can allow messages right now.
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-2xl border border-white/12 bg-[#1c1f2b] p-1.5 pl-3 focus-within:border-sky-400/60">
            <input
              type="text"
              maxLength={2000}
              value={draft}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="Send a message (shows above your head)…"
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-400 text-slate-950 transition hover:bg-sky-300 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </form>
    </aside>
  );
}
