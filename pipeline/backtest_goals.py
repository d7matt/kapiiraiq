"""Walk-forward test of the goals calls, on match day and 2 days ahead."""
import math
from datetime import timedelta
from pathlib import Path

import numpy as np

from pipeline.history import SEASONS, load_all_seasons
from pipeline.model import DixonColesModel

XI = 0.005
TEST_SEASONS = ["2526", "2627"]
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

MARKETS = {
    "Over 2.5": lambda m: m.home_goals + m.away_goals > 2,
    "Over 3.5": lambda m: m.home_goals + m.away_goals > 3,
    "Both score": lambda m: m.home_goals > 0 and m.away_goals > 0,
}


def probabilities(p):
    mean = p.home_expected_goals + p.away_expected_goals
    over35 = 1 - math.exp(-mean) * (1 + mean + mean**2 / 2 + mean**3 / 6)
    return {"Over 2.5": p.p_over_2_5, "Over 3.5": over35, "Both score": p.p_btts}


def result_loss(p, m):
    actual = 0 if m.home_goals > m.away_goals else 1 if m.home_goals == m.away_goals else 2
    return -math.log(max((p.p_home, p.p_draw, p.p_away)[actual], 1e-15))


def loss(p, happened):
    p = min(max(p, 1e-15), 1 - 1e-15)
    return -math.log(p if happened else 1 - p)


def run(matches, days_ahead):
    rows, results = {name: [] for name in MARKETS}, []
    tests = [m for m in matches if m.season in TEST_SEASONS]
    for day in sorted({m.date for m in tests}):
        cutoff = day - timedelta(days=days_ahead)
        past = [m for m in matches if m.date < cutoff]
        model = DixonColesModel.fit(past, reference_date=cutoff, xi=XI)
        average = {name: np.mean([f(m) for m in past]) for name, f in MARKETS.items()}
        for match in (m for m in tests if m.date == day):
            p = model.predict(match.home_team, match.away_team)
            results.append(result_loss(p, match))
            for name, prob in probabilities(p).items():
                rows[name].append((prob, average[name], MARKETS[name](match)))
    return rows, results


def main():
    have_files = all((DATA_DIR / f"{s}.csv").exists() for s in SEASONS)
    matches = load_all_seasons(data_dir=DATA_DIR, download=not have_files)
    lines = []
    for days_ahead in (0, 2):
        print(f"Testing {days_ahead} days ahead (a minute or more)...", flush=True)
        rows, results = run(matches, days_ahead)
        lines.append(f"\n=== Predicted {days_ahead} days ahead, {len(results)} matches ===")
        lines.append(f"Win/draw/away log loss: {np.mean(results):.4f}")
        for name, data in rows.items():
            model = np.array([loss(p, y) for p, _, y in data])
            base = np.array([loss(b, y) for _, b, y in data])
            diff = model - base
            error = diff.std(ddof=1) / math.sqrt(len(diff))
            hit = np.mean([(p >= 0.5) == y for p, _, y in data])
            base_hit = np.mean([(b >= 0.5) == y for _, b, y in data])
            lines.append(
                f"{name:11s} log loss model {model.mean():.4f}, average {base.mean():.4f}, "
                f"diff {diff.mean():+.4f} (SE {error:.4f}) | calls right: "
                f"model {hit:.1%}, average {base_hit:.1%}"
            )
    text = "\n".join(lines)
    print(text)
    (DATA_DIR / "backtest_goals.txt").write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
