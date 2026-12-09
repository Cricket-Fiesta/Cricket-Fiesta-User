import { DlsState } from './dls';

export interface ParsedMatchRules {
  cleanNote: string | null;
  ballsPerOver?: number;
  maxWickets?: number;
  dls?: DlsState;
}

const RULE_TAG_REGEX = /\s*\[bpo=(\d+)(?:,w=(\d+))?\]\s*/i;
const DLS_TAG_REGEX = /\s*\[dls=1(?:,o1=(\d+))?(?:,r1=([\d.]+))?(?:,r2=([\d.]+))?\]\s*/i;

export function parseMatchRules(statusNote?: string | null): ParsedMatchRules {
  if (!statusNote) return { cleanNote: null };

  const ruleMatch = statusNote.match(RULE_TAG_REGEX);
  const ballsPerOver = ruleMatch ? parseInt(ruleMatch[1], 10) : undefined;
  const maxWickets = ruleMatch && ruleMatch[2] ? parseInt(ruleMatch[2], 10) : undefined;

  const dlsMatch = statusNote.match(DLS_TAG_REGEX);
  const dls: DlsState | undefined = dlsMatch
    ? {
        enabled: true,
        originalOvers: dlsMatch[1] ? parseInt(dlsMatch[1], 10) : 10,
        inn1Resources: dlsMatch[2] ? parseFloat(dlsMatch[2]) : 100,
        inn2Resources: dlsMatch[3] ? parseFloat(dlsMatch[3]) : 100,
      }
    : undefined;

  const cleaned = statusNote
    .replace(RULE_TAG_REGEX, ' ')
    .replace(DLS_TAG_REGEX, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    cleanNote: cleaned || null,
    ballsPerOver: ballsPerOver && !isNaN(ballsPerOver) && ballsPerOver > 0 ? ballsPerOver : undefined,
    maxWickets: maxWickets && !isNaN(maxWickets) && maxWickets > 0 ? maxWickets : undefined,
    dls,
  };
}

export function getMatchBallsPerOver(match?: {
  balls_per_over?: number | null;
  status_note?: string | null;
} | null): number {
  if (!match) return 6;
  if (match.balls_per_over && match.balls_per_over > 0) return match.balls_per_over;
  return parseMatchRules(match.status_note).ballsPerOver || 6;
}

export function getMatchMaxWickets(match?: {
  max_wickets?: number | null;
  status_note?: string | null;
} | null): number {
  if (!match) return 10;
  if (match.max_wickets && match.max_wickets > 0) return match.max_wickets;
  return parseMatchRules(match.status_note).maxWickets || 10;
}

export function getMatchDlsState(match?: { status_note?: string | null } | null): DlsState | null {
  if (!match) return null;
  return parseMatchRules(match.status_note).dls || null;
}
