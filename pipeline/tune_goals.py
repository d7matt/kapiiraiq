"""Try to improve the goals markets. Tune on 2425 only, then check later seasons once."""
import csv
import math
from dataclasses import replace
from datetime import timedelta
from itertools import product
from pathlib import Path

import numpy as np

from pipeline.history import load_all_seasons
from pipeline.model import DixonColesModel

TUNE, TEST, DAYS_AHEAD = ["2425"], ["2526", "2627"], 2
RIDGES, XIS, SHOT_SHARES = [0.05, 1.0, 3.0], [0.002, 0.005], [0.0, 0.5, 1.0]
BLENDS = [0.0, 0.25, 0.5, 0.75, 1.0]  # weight on the model; 0 means the plain average
DATA_DIR = Path(__file__).resolve().parent.parent / "data"
MARKETS = ["Over 2.5", "Over 3.5", "Both score"]


def happened(m):
    total = m.home_goals + m.away_goals
    return np.array([total > 2, total > 3, m.home_goals > 0 and m.away_goals > 0])


def load_shots(seasons):
    shots = {}
    for season in seasons:
        with open(DATA_DIR / f"{season}.csv", encoding="utf-8-sig", errors="replace") as f:
            for r in csv.DictReader(f):
                if r.get("HST") and r.get("AST"):
                    shots[(season, r["HomeTeam"], r["AwayTeam"])] = (float(r["HST"]), float(r["AST"]))
    return shots


def mix_shots(past, shots, share):
    """Replace part of each score with shots on target, scaled to the same average."""
    if share == 0:
        return past
    known = [m for m in past if (m.season, m.home_team, m.away_team) in shots]
    if not known:
        print("WARNING: no shots data found.")
        return past
    rate = sum(m.home_goals + m.away_goals for m in known) / sum(
        sum(shots[(m.season, m.home_team, m.away_team)]) for m in known
    )
    mixed = []
    for m in past:
        s = shots.get((m.season, m.home_team, m.away_team))
        if s:
            m = replace(
                m,
                home_goals=(1 - share) * m.home_goals + share * rate * s[0],
                away_goals=(1 - share) * m.away_goals + share * rate * s[1],
            )
        mixed.append(m)
    return mixed


def forecasts(matches, shots, seasons, config):
    ridge, xi, share = config
    tests = [m for m in matches if m.season in seasons]
    model_p, base_p, actual = [], [], []
    for day in sorted({m.date for m in tests}):
        cutoff = day - timedelta(days=DAYS_AHEAD)
        past = [m for m in matches if m.date < cutoff]
        average = np.mean([happened(m) for m in past], axis=0)
        model = DixonColesModel.fit(mix_shots(past, shots, share), cutoff, xi=xi, ridge=ridge)
        for match in (m for m in tests if m.date == day):
            p = model.predict(match.home_team, match.away_team)
            mean = p.home_expected_goals + p.away_expected_goals
            over35 = 1 - math.exp(-mean) * (1 + mean + mean**2 / 2 + mean**3 / 6)
            model_p.append([p.p_over_2_5, over35, p.p_btts])
            base_p.append(average)
            actual.append(happened(match))
    return np.array(model_p), np.array(base_p), np.array(actual)


def losses(p, y):
    p = np.clip(p, 1e-15, 1 - 1e-15)
    return -np.where(y, np.log(p), np.log(1 - p))


def main():
    matches = load_all_seasons(data_dir=DATA_DIR, download=False)
    shots = load_shots(sorted({m.season for m in matches}))
    print(f"Matches with shots on target: {len(shots)} of {len(matches)}")

    best = [None, None, None]
    configs = list(product(RIDGES, XIS, SHOT_SHARES))
    for number, config in enumerate(configs, start=1):
        print(f"Tuning {number}/{len(configs)} (ridge, xi, shots) = {config}", flush=True)
        model_p, base_p, actual = forecasts(matches, shots, TUNE, config)
        for blend in BLENDS:
            score = losses(blend * model_p + (1 - blend) * base_p, actual).mean(axis=0)
            for i in range(3):
                if best[i] is None or score[i] < best[i][0]:
                    best[i] = (score[i], config, blend)

    lines = ["Settings chosen on 2425 only, then checked on 2526 and 2627:"]
    cache = {}
    for i, name in enumerate(MARKETS):
        _, config, blend = best[i]
        lines.append(f"\n{name}: ridge={config[0]}, xi={config[1]}, shots={config[2]}, model weight={blend}")
        if blend == 0:
            lines.append("  The plain average was best on 2425. Do not publish this market.")
            continue
        if config not in cache:
            cache[config] = forecasts(matches, shots, TEST, config)
        model_p, base_p, actual = cache[config]
        mixed = losses(blend * model_p[:, i] + (1 - blend) * base_p[:, i], actual[:, i])
        base = losses(base_p[:, i], actual[:, i])
        diff = mixed - base
        error = diff.std(ddof=1) / math.sqrt(len(diff))
        verdict = "PASS" if diff.mean() <= -2 * error else "experimental" if diff.mean() < 0 else "FAIL"
        lines.append(
            f"  log loss {mixed.mean():.4f}, average {base.mean():.4f}, "
            f"diff {diff.mean():+.4f} (SE {error:.4f}) on {len(diff)} matches: {verdict}"
        )
    text = "\n".join(lines)
    print("\n" + text)
    (DATA_DIR / "tune_goals.txt").write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
