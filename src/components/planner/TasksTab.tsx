import { useState } from 'react';
import { Check, Pin, Plus, Trash2 } from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import type { TaskPriority } from '../../types';
import { createId, formatDateTime } from '../../utils/id';

export function TasksTab() {
  const tasks = usePlannerStore((s) => s.planner.tasks);
  const decisions = usePlannerStore((s) => s.planner.decisions);
  const members = useRoomStore((s) => s.members);
  const selfId = useRoomStore((s) => s.selfId);
  const self = members.find((m) => m.id === selfId);
  const selfName = self?.name ?? 'Host';

  const ownerOptions = Array.from(
    new Set([
      selfName,
      'Host',
      ...members.map((m) => m.name),
      ...tasks.map((t) => t.assigneeName),
    ])
  );

  const [title, setTitle] = useState('');
  const [assigneeName, setAssigneeName] = useState(selfName);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueLabel, setDueLabel] = useState('This Week');
  const [decisionText, setDecisionText] = useState('');

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const memberMatch = members.find((m) => m.name === assigneeName);
    usePlannerStore.getState().addTask(
      {
        title: title.trim(),
        assigneeName,
        assigneeColor: memberMatch?.avatarColor ?? '#0f9d8f',
        priority,
        dueLabel: dueLabel.trim() || 'TBD',
      },
      selfName
    );
    setTitle('');
  };

  const handleAddDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionText.trim()) return;
    usePlannerStore.getState().addDecision(
      {
        id: createId('dec'),
        text: decisionText.trim(),
        authorName: self?.name ?? 'Founder',
        authorRole: self?.role ?? 'Team',
        timestamp: Date.now(),
      },
      true
    );
    setDecisionText('');
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Team Action Items */}
      <section className="flex flex-col rounded-2xl border border-white/10 bg-[#2a2f3e] p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">
            Team Action Items
          </h3>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
            {tasks.filter((t) => !t.done).length} open
          </span>
        </div>

        <form onSubmit={handleAddTask} className="mt-3 space-y-2 rounded-xl bg-[#202432] p-2.5">
          <input
            type="text"
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a team action item…"
            className="w-full rounded-lg border border-white/10 bg-[#2a2f3e] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            <select
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#2a2f3e] px-2 py-1 text-[11px] text-white focus:outline-none"
            >
              {ownerOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-white/10 bg-[#2a2f3e] px-2 py-1 text-[11px] text-white focus:outline-none"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <input
              type="text"
              maxLength={80}
              value={dueLabel}
              onChange={(e) => setDueLabel(e.target.value)}
              placeholder="Due"
              className="w-24 rounded-lg border border-white/10 bg-[#2a2f3e] px-2 py-1 text-[11px] text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!title.trim()}
              className="ml-auto flex items-center gap-1 rounded-lg bg-sky-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        <div className="mt-3 space-y-2">
          {tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
              No action items yet. Add one above.
            </div>
          ) : (
            tasks.map((task) => (
            <div
              key={task.id}
              className={`group flex items-start gap-2.5 rounded-xl border p-2.5 transition ${
                task.done
                  ? 'border-emerald-400/20 bg-emerald-400/[0.06] opacity-75'
                  : 'border-white/8 bg-[#232735]'
              }`}
            >
              <button
                onClick={() => usePlannerStore.getState().toggleTask(task.id, selfName)}
                className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                  task.done
                    ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                    : 'border-slate-500 hover:border-white'
                }`}
              >
                {task.done && <Check className="h-3 w-3 stroke-[3]" />}
              </button>

              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  maxLength={300}
                  value={task.title}
                  onChange={(e) =>
                    usePlannerStore
                      .getState()
                      .updateTask(task.id, { title: e.target.value }, selfName)
                  }
                  className={`w-full bg-transparent text-xs font-medium focus:outline-none ${
                    task.done ? 'text-slate-300 line-through' : 'text-white'
                  }`}
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <select
                    value={task.assigneeName}
                    onChange={(e) => {
                      const match = members.find((m) => m.name === e.target.value);
                      usePlannerStore.getState().updateTask(
                        task.id,
                        {
                          assigneeName: e.target.value,
                          assigneeColor: match?.avatarColor ?? task.assigneeColor,
                        },
                        selfName
                      );
                    }}
                    className="rounded-md border border-white/10 bg-white/6 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 focus:outline-none"
                  >
                    {ownerOptions.map((name) => (
                      <option key={name} value={name} className="bg-[#232735]">
                        {name}
                      </option>
                    ))}
                  </select>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      task.priority === 'high'
                        ? 'bg-rose-400/20 text-rose-200'
                        : task.priority === 'medium'
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'bg-slate-400/20 text-slate-300'
                    }`}
                  >
                    {task.priority}
                  </span>
                  <span className="text-[10px] text-slate-400">{task.dueLabel}</span>
                </div>
              </div>

              <button
                onClick={() => usePlannerStore.getState().deleteTask(task.id, selfName)}
                className="rounded-lg p-1 text-slate-500 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-300"
                title="Delete task"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            ))
          )}
        </div>
      </section>

      {/* Auto-collected Decisions Log */}
      <section className="flex flex-col rounded-2xl border border-amber-300/20 bg-[#2a2f3e] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Pin className="h-4 w-4 text-amber-300" />
            <h3 className="font-display text-sm font-semibold text-white">
              Meeting Decisions Log
            </h3>
          </div>
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
            {decisions.length} logged
          </span>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          Messages pinned from chat appear here automatically with timestamps.
        </p>

        <form onSubmit={handleAddDecision} className="mt-3 flex gap-2">
          <input
            type="text"
            maxLength={2000}
            value={decisionText}
            onChange={(e) => setDecisionText(e.target.value)}
            placeholder="Record a new decision directly…"
            className="flex-1 rounded-xl border border-white/12 bg-[#202432] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!decisionText.trim()}
            className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
          >
            Log
          </button>
        </form>

        <div className="mt-3 space-y-2">
          {decisions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-300/20 py-6 text-center text-xs text-amber-100/60">
              No decisions logged yet. Pin a chat message or log one above.
            </div>
          ) : (
            decisions.map((d) => (
            <div
              key={d.id}
              className="group flex items-start justify-between gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] p-3"
            >
              <div className="min-w-0">
                <p className="text-xs leading-relaxed text-amber-50">{d.text}</p>
                <p className="mt-1 text-[10px] text-amber-200/70">
                  {d.authorName} ({d.authorRole}) • {formatDateTime(d.timestamp)}
                </p>
              </div>
              <button
                onClick={() => usePlannerStore.getState().deleteDecision(d.id, selfName)}
                title="Remove decision"
                className="rounded-lg p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
