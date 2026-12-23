export function createId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeProjectedProjectsPerMonth(math: {
  outreachPerWeek: number;
  replyRatePct: number;
  proposalRatePct: number;
  closeRatePct: number;
}): {
  monthlyOutreach: number;
  monthlyReplies: number;
  monthlyProposals: number;
  projectedWins: number;
} {
  const monthlyOutreach = math.outreachPerWeek * 4;
  const monthlyReplies = monthlyOutreach * (math.replyRatePct / 100);
  const monthlyProposals = monthlyReplies * (math.proposalRatePct / 100);
  const projectedWins = monthlyProposals * (math.closeRatePct / 100);
  return {
    monthlyOutreach,
    monthlyReplies,
    monthlyProposals,
    projectedWins,
  };
}
