/**
 * Client-side profanity and abusive language check for Tadabbur comments.
 * Mirrors the server-side validator in `backend/apps/common/validators.py`
 * using word-boundary matching + basic leetspeak normalization to prevent false positives.
 */
const BLOCKED_TERMS = [
  "fuck",
  "fucker",
  "fucking",
  "motherfucker",
  "shit",
  "bullshit",
  "shitty",
  "bitch",
  "bitches",
  "bastard",
  "asshole",
  "dumbass",
  "jackass",
  "dick",
  "dickhead",
  "cock",
  "pussy",
  "cunt",
  "slut",
  "whore",
  "faggot",
  "nigger",
  "nigga",
  "retard",
  "retarded",
  "kys",
  "stfu",
  "wtf",
  "idiot",
  "moron",
  "imbecile",
  "scumbag",
  "trash",
];

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "!": "i",
};

const BLOCKED_REGEX = new RegExp(
  `\\b(?:${BLOCKED_TERMS.join("|")})\\b`,
  "i"
);

const MASKED_VOWEL_REGEX =
  /\b(?:f[*_@#$!]+ck|sh[*_@#$!]+t|b[*_@#$!]+tch|a[*_@#$!]+shole|c[*_@#$!]+nt|d[*_@#$!]+ck)\b/i;

function normalizeForModeration(input: string): string {
  const lowered = input.toLowerCase();
  const deLeeted = lowered.replace(/[013457@$!]/g, (ch) => LEET_MAP[ch] ?? ch);
  // Collapse masked punctuation inside words (e.g., "f.u.c.k", "s.h.i.t")
  return deLeeted.replace(/([a-z])[*_.-]+(?=[a-z])/g, "$1");
}

export function containsProfanity(text: string): boolean {
  if (!text || !text.trim()) return false;
  const normalized = normalizeForModeration(text);
  return (
    BLOCKED_REGEX.test(normalized) ||
    BLOCKED_REGEX.test(text.toLowerCase()) ||
    MASKED_VOWEL_REGEX.test(text)
  );
}
