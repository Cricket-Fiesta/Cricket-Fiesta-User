/**
 * Duckworth-Lewis-Stern (DLS) Resource & Par Score Engine
 * Supports any tournament format (4 to 50 overs, custom balls-per-over & max wickets).
 */

export interface DlsState {
  enabled: boolean;
  originalOvers: number;
  inn1Resources: number;
  inn2Resources: number;
}

export function calculateDlsResourceRemaining(
  oversRemaining: number,
  originalOvers: number,
  wicketsLost: number,
  maxWickets: number = 10
): number {
  const safeOrig = Math.max(1, originalOvers);
  const safeMaxWkts = Math.max(1, maxWickets);
  const safeOversLeft = Math.max(0, Math.min(safeOrig, oversRemaining));
  const safeWkts = Math.max(0, Math.min(safeMaxWkts, wicketsLost));

  if (safeOversLeft <= 0 || safeWkts >= safeMaxWkts) return 0;

  const t = safeOversLeft / safeOrig;
  const wFrac = safeWkts / safeMaxWkts;

  const b = 1.4;
  const oversFactor = (1 - Math.exp(-b * t)) / (1 - Math.exp(-b));
  const wicketFactor = Math.max(0, 1 - 0.88 * Math.pow(wFrac, 1.25) - 0.12 * wFrac);

  const resourcePct = 100 * oversFactor * wicketFactor;
  return Number(Math.max(0, Math.min(100, resourcePct)).toFixed(2));
}

export function oversDecimalToBalls(overs: number, ballsPerOver: number = 6): number {
  const whole = Math.floor(overs);
  const partial = Math.round((overs - whole) * 10);
  return Math.max(0, whole * ballsPerOver + partial);
}

export function calculateDlsParScore(params: {
  team1Runs: number;
  currentOvers: number;
  currentWickets: number;
  currentTotalOvers: number;
  originalOvers: number;
  ballsPerOver?: number;
  maxWickets?: number;
  inn1Resources?: number;
  inn2Resources?: number;
}): {
  parScore: number;
  resourcesRemaining: number;
  resourcesUsed: number;
} {
  const bpo = params.ballsPerOver || 6;
  const maxWkts = params.maxWickets || 10;
  const r1 = params.inn1Resources && params.inn1Resources > 0 ? params.inn1Resources : 100;
  const r2 = params.inn2Resources && params.inn2Resources > 0 ? params.inn2Resources : 100;

  const ballsBowled = oversDecimalToBalls(params.currentOvers, bpo);
  const totalBallsNow = params.currentTotalOvers * bpo;
  const ballsRemainingNow = Math.max(0, totalBallsNow - ballsBowled);
  const oversRemainingNow = ballsRemainingNow / bpo;

  const resourcesRemaining = calculateDlsResourceRemaining(
    oversRemainingNow,
    params.originalOvers,
    params.currentWickets,
    maxWkts
  );

  const resourcesUsed = Math.max(0, Number((r2 - resourcesRemaining).toFixed(2)));
  const parScore = Math.floor(params.team1Runs * (resourcesUsed / r1));

  return {
    parScore,
    resourcesRemaining,
    resourcesUsed,
  };
}
