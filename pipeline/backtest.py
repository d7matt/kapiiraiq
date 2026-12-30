"""Walk-forward backtest of the Dixon-Coles model against a frequency baseline."""
import math
from pathlib import Path

import numpy as np

import pipeline.model as model_module
from pipeline.history import SEASONS, load_all_seasons
from pipeline.model import DixonColesModel

XI_GRID = [0.0, 0.0005, 0.001, 0.0015, 0.002, 0.003, 0.004, 0.005, 0.0065, 0.008, 0.01]
TUNE_SEASON = "2425"
TEST_SEASONS = ["2526", "2627"]
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

# Count optimiser runs that stop without converging, without changing model.py.
FITS = {"total": 0, "failed": 0}
_minimize = model_module.minimize


def _tracked_minimize(*args, **kwargs):
    result = _minimize(*args, **kwargs)
    FITS["total"] += 1
    FITS["failed"] += int(not result.success)
    return result


model_module.minimize = _tracked_minimize


def outcome(match) -> int:
    """0 = home win, 1 = draw, 2 = away win."""
    if match.home_goals > match.away_goals:
        return 0
    return 1 if match.home_goals == match.away_goals else 2


def walk_forward(matches, season, xi):
    """Predict every match in a season using only matches played before its date."""
    rows = []
    season_matches = [m for m in matches if m.season == season]
    dates = sorted({m.date for m in season_matches})
    for number, day in enumerate(dates, start=1):
        past = [m for m in matches if m.date < day]
        model = DixonColesModel.fit(past, reference_date=day, xi=xi)
        counts = np.bincount([outcome(m) for m in past], minlength=3)
        baseline = counts / counts.sum()
        for match in (m for m in season_matches if m.date == day):
            pred = model.predict(match.home_team, match.away_team)
            rows.append({
                "model": np.array([pred.p_home, pred.p_draw, pred.p_away]),
                "baseline": baseline,
                "actual": outcome(match),
                "low_data": pred.low_data,
            })
        if number % 20 == 0 or number == len(dates):
            print(f"  season {season}, xi={xi}: {number}/{len(dates)} dates", flush=True)
    return rows


def log_losses(rows, key):
    return np.array([-math.log(max(r[key][r["actual"]], 1e-15)) for r in rows])


def metrics(rows, key):
    probs = np.array([r[key] for r in rows])
    actual = np.eye(3)[[r["actual"] for r in rows]]
    brier = np.mean(np.sum((probs - actual) ** 2, axis=1))
    cumulative = np.cumsum(probs - actual, axis=1)[:, :2]
    rps = np.mean(np.sum(cumulative ** 2, axis=1) / 2)
    return log_losses(rows, key).mean(), brier, rps


def calibration(rows, key):
    """Pool home, draw and away probabilities into 10 bins."""
    probs = np.array([r[key] for r in rows]).ravel()
    hits = np.eye(3)[[r["actual"] for r in rows]].ravel()
    bins = np.minimum((probs * 10).astype(int), 9)
    lines = ["  bin          n   predicted  observed"]
    for b in range(10):
        mask = bins == b
        if mask.any():
            lines.append(
                f"  {b / 10:.1f}-{(b + 1) / 10:.1f}  {int(mask.sum()):5d}"
                f"   {probs[mask].mean():9.3f}  {hits[mask].mean():8.3f}"
            )
    return lines


def report(title, rows):
    lines = [
        f"\n=== {title}: {len(rows)} matches, "
        f"{sum(r['low_data'] for r in rows)} flagged low_data ===",
        "            log loss   Brier     RPS",
    ]
    for key in ("model", "baseline"):
        ll, brier, rps = metrics(rows, key)
        lines.append(f"  {key:9s} {ll:8.4f}  {brier:.4f}  {rps:.4f}")
    diff = log_losses(rows, "model") - log_losses(rows, "baseline")
    error = diff.std(ddof=1) / math.sqrt(len(diff))
    lines.append(
        f"  model minus baseline log loss: {diff.mean():+.4f} "
        f"(standard error {error:.4f}; negative favours the model)"
    )
    for key in ("model", "baseline"):
        lines.append(f"\n  Calibration ({key})")
        lines.extend(calibration(rows, key))
    return lines


def main():
    have_files = all((DATA_DIR / f"{s}.csv").exists() for s in SEASONS)
    matches = load_all_seasons(data_dir=DATA_DIR, download=not have_files)

    print(f"\nChoosing xi on season {TUNE_SEASON} only (this is the slow part)...")
    scores = {
        xi: log_losses(walk_forward(matches, TUNE_SEASON, xi), "model").mean()
        for xi in XI_GRID
    }
    best_xi = min(scores, key=scores.get)

    lines = [f"Matches loaded: {len(matches)}, latest: {matches[-1].date}",
             f"\nxi selection on {TUNE_SEASON} (log loss):"]
    lines += [f"  xi={xi:<7} {score:.4f}" for xi, score in scores.items()]
    lines.append(f"Chosen xi: {best_xi}")
    if best_xi in (XI_GRID[0], XI_GRID[-1]):
        lines.append("WARNING: chosen xi is at the edge of the grid.")

    print(f"\nTesting with xi={best_xi}...")
    combined = []
    for season in TEST_SEASONS:
        rows = walk_forward(matches, season, best_xi)
        combined += rows
        lines += report(f"Season {season}", rows)
    lines += report("Test seasons combined", combined)
    lines.append(f"\nFits that did not converge: {FITS['failed']} of {FITS['total']}")

    text = "\n".join(lines)
    print("\n" + text)
    (DATA_DIR / "backtest_results.txt").write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()

