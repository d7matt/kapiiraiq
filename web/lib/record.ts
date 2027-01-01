// Scoring for the public track record. No imports, so it can be tested on its own.

export type Score = { kickoff: string; competition: string; homeGoals: number; awayGoals: number };
export type Published = Score & {
  pHome: number; pDraw: number; pAway: number;
  pOver15: number | null; pOver25: number; pOver35: number | null; pBtts: number;
};

// 0 home win, 1 draw, 2 away win.
export const outcome = (m: Score) => (m.homeGoals > m.awayGoals ? 0 : m.homeGoals === m.awayGoals ? 1 : 2);

const total = (m: Score) => m.homeGoals + m.awayGoals;
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / (values.length || 1);
const earlier = (all: Score[], m: Score) =>
  all.filter((o) => o.competition === m.competition && Date.parse(o.kickoff) < Date.parse(m.kickoff));

// Simple average: how often each result happened in this competition before this kickoff.
// One is added to each count so that an empty history gives equal chances.
export function average(all: Score[], m: Score): number[] {
  const past = earlier(all, m);
  return [0, 1, 2].map((k) => (past.filter((o) => outcome(o) === k).length + 1) / (past.length + 3));
}

// Brier score for win, draw, away: 0 is perfect, 2 is the worst.
export const brier = (probs: number[], happened: number) =>
  probs.reduce((sum, p, k) => sum + (p - (k === happened ? 1 : 0)) ** 2, 0);

export const logLoss = (probs: number[], happened: number) => -Math.log(Math.max(probs[happened], 1e-15));

export const probs = (p: Published) => [p.pHome, p.pDraw, p.pAway];
export const hit = (p: Published) => probs(p)[outcome(p)] >= Math.max(...probs(p));

export function summary(published: Published[], all: Score[]) {
  const base = published.map((p) => average(all, p));
  return {
    count: published.length,
    hits: published.filter(hit).length,
    expectedHits: published.reduce((sum, p) => sum + Math.max(...probs(p)), 0),
    brier: mean(published.map((p) => brier(probs(p), outcome(p)))),
    baseBrier: mean(published.map((p, i) => brier(base[i], outcome(p)))),
    logLoss: mean(published.map((p) => logLoss(probs(p), outcome(p)))),
    baseLogLoss: mean(published.map((p, i) => logLoss(base[i], outcome(p)))),
  };
}

const MARKETS: [string, (p: Published) => number | null, (m: Score) => boolean][] = [
  ["Home or draw", (p) => p.pHome + p.pDraw, (m) => outcome(m) !== 2],
  ["Home or away", (p) => p.pHome + p.pAway, (m) => outcome(m) !== 1],
  ["Draw or away", (p) => p.pDraw + p.pAway, (m) => outcome(m) !== 0],
  ["Over 1.5 goals", (p) => p.pOver15, (m) => total(m) > 1],
  ["Over 2.5 goals", (p) => p.pOver25, (m) => total(m) > 2],
  ["Over 3.5 goals (removed)", (p) => p.pOver35, (m) => total(m) > 3],
  ["Both teams score", (p) => p.pBtts, (m) => m.homeGoals > 0 && m.awayGoals > 0],
];

// Yes/no markets. Brier here runs from 0 (perfect) to 1.
export function markets(published: Published[], all: Score[]) {
  return MARKETS.map(([label, chance, happened]) => {
    const rows = published.filter((p) => chance(p) !== null);
    const result = rows.map((p) => (happened(p) ? 1 : 0));
    const base = rows.map((p) => {
      const past = earlier(all, p);
      return (past.filter(happened).length + 1) / (past.length + 2);
    });
    return {
      label,
      count: rows.length,
      said: mean(rows.map((p) => chance(p)!)),
      happened: mean(result),
      brier: mean(rows.map((p, i) => (chance(p)! - result[i]) ** 2)),
      baseBrier: mean(base.map((b, i) => (b - result[i]) ** 2)),
    };
  });
}

// All three result chances of every match, grouped by size.
export function calibration(published: Published[]) {
  const bands = [0, 1, 2, 3, 4].map(() => ({ said: 0, happened: 0, count: 0 }));
  for (const p of published) {
    probs(p).forEach((chance, k) => {
      const band = bands[Math.min(4, Math.floor(chance * 5))];
      band.count += 1;
      band.said += chance;
      band.happened += outcome(p) === k ? 1 : 0;
    });
  }
  return bands.map((b, i) => ({
    label: `${i * 20}-${i * 20 + 20}%`,
    count: b.count,
    said: b.said / (b.count || 1),
    happened: b.happened / (b.count || 1),
  }));
}
