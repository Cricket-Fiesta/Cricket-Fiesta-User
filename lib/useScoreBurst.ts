'use client';

import { useEffect, useRef, useState } from 'react';
import { ScorecardSummary } from '@/types/cricket';

export type ScoreBurstType = '1' | '2' | '3' | '4' | '6' | 'W';

export interface ScoreBurstEvent {
  id: number;
  type: ScoreBurstType;
  label: string;
}

/**
 * Detects newly scored runs (1, 2, 3, 4, 6) or Wickets from live scorecard updates
 * and emits a temporary burst event for Google-style floating animations.
 */
export function useScoreBurst(scorecard?: ScorecardSummary | null): ScoreBurstEvent | null {
  const [burst, setBurst] = useState<ScoreBurstEvent | null>(null);
  const prevRef = useRef<{
    matchId: string;
    innings: number;
    runs: number;
    wickets: number;
    ballsCount: number;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!scorecard) {
      prevRef.current = null;
      return;
    }

    const balls = scorecard.recent_balls
      ? scorecard.recent_balls.split(',').filter(Boolean)
      : [];
    const currentInnings = scorecard.current_innings || 1;
    const prev = prevRef.current;

    // Initialize or reset baseline on match/innings switch without firing
    if (!prev || prev.matchId !== scorecard.match_id || prev.innings !== currentInnings) {
      prevRef.current = {
        matchId: scorecard.match_id,
        innings: currentInnings,
        runs: scorecard.runs ?? 0,
        wickets: scorecard.wickets ?? 0,
        ballsCount: balls.length,
      };
      return;
    }

    const runsDiff = (scorecard.runs ?? 0) - prev.runs;
    const wicketsDiff = (scorecard.wickets ?? 0) - prev.wickets;
    const ballsDiff = balls.length - prev.ballsCount;
    const lastBall = balls.length > 0 ? balls[balls.length - 1] : '';

    prevRef.current = {
      matchId: scorecard.match_id,
      innings: currentInnings,
      runs: scorecard.runs ?? 0,
      wickets: scorecard.wickets ?? 0,
      ballsCount: balls.length,
    };

    // Never fire on undo (balls decreased or stats decreased)
    if (ballsDiff < 0 || wicketsDiff < 0 || runsDiff < 0) return;

    let detected: ScoreBurstType | null = null;
    if (wicketsDiff > 0 || (ballsDiff > 0 && lastBall === 'W')) {
      detected = 'W';
    } else if ((ballsDiff > 0 && lastBall === '6') || runsDiff === 6) {
      detected = '6';
    } else if ((ballsDiff > 0 && lastBall === '4') || runsDiff === 4) {
      detected = '4';
    } else if ((ballsDiff > 0 && lastBall === '3') || runsDiff === 3) {
      detected = '3';
    } else if ((ballsDiff > 0 && lastBall === '2') || runsDiff === 2) {
      detected = '2';
    } else if ((ballsDiff > 0 && lastBall === '1') || runsDiff === 1) {
      detected = '1';
    }

    if (!detected) return;

    const label = detected === 'W' ? 'WICKET!' : `+${detected}`;
    setBurst({ id: Date.now(), type: detected, label });

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setBurst(null);
    }, 1850);
  }, [
    scorecard?.match_id,
    scorecard?.current_innings,
    scorecard?.runs,
    scorecard?.wickets,
    scorecard?.recent_balls,
  ]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return burst;
}
