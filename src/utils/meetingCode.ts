const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates a 12-character alphanumeric code formatted like Google Meet (XXXX-XXXX-XXXX). */
export function generateMeetingCode(): string {
  const chars: string[] = [];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 12; i++) {
      chars.push(ALPHABET[bytes[i] % ALPHABET.length]);
    }
  } else {
    for (let i = 0; i < 12; i++) {
      chars.push(ALPHABET[Math.floor(Math.random() * ALPHABET.length)]);
    }
  }
  const raw = chars.join('');
  return formatMeetingCode(raw);
}

/** Strips non-alphanumerics and returns uppercase raw 12-char code (up to 12 chars). */
export function normalizeMeetingCode(input: string): string {
  const trimmed = input.trim();
  // Support pasting a full invite link containing ?room=...
  const match = trimmed.match(/[?&]room=([A-Za-z0-9-]+)/);
  const candidate = match ? match[1] : trimmed;
  return candidate.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
}

/** Formats raw code as XXXX-XXXX-XXXX. */
export function formatMeetingCode(rawOrFormatted: string): string {
  const clean = normalizeMeetingCode(rawOrFormatted);
  const parts: string[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    parts.push(clean.slice(i, i + 4));
  }
  return parts.join('-');
}

export function isValidMeetingCode(input: string): boolean {
  return normalizeMeetingCode(input).length === 12;
}

export function getInviteUrl(formattedCode: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('room', formattedCode);
  return url.toString();
}
