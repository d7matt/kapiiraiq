"""Test the model on other leagues and list team names. Read-only for the site and database."""
import math
import os
from datetime import timedelta
from pathlib import Path

import numpy as np
import requests
from dotenv import load_dotenv

from pipeline.history import SEASONS, parse_season_csv
from pipeline.model import DixonColesModel

LEAGUES = {"La Liga": ("SP1", "PD"), "Serie A": ("I1", "SA"),
           "Bundesliga": ("D1", "BL1"), "Ligue 1": ("F1", "FL1")}
XIS, TUNE, TEST, DAYS_AHEAD = [0.002, 0.005], ["2425"], ["2526", "2627"], 2
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MARKETS = ["Over 1.5", "Over 2.5", "Over 3.5", "Both score"]


def load(division):
    matches = []
    for season in SEASONS:
        path = DATA_DIR / f"{division}_{season}.csv"
        if not path.exists():
            url = f"https://www.football-data.co.uk/mmz4281/{season}/{division}.csv"
            response = requests.get(url, timeout=30)
            response.raise_for_status()
            path.write_bytes(response.content)
        matches += parse_season_csv(path, season)
    return sorted(matches, key=lambda m: m.date)


def goals_happened(m):
    total = m.home_goals + m.away_goals
    return [total > 1, total > 2, total > 3, m.home_goals > 0 and m.away_goals > 0]


def forecasts(matches, seasons, xi):
    """Rows of (model probabilities, average probabilities, actual) for 1X2 and goals."""
    tests = [m for m in matches if m.season in seasons]
    result, goals = [], []
    for day in sorted({m.date for m in tests}):
        cutoff = day - timedelta(days=DAYS_AHEAD)
        past = [m for m in matches if m.date < cutoff]
        model = DixonColesModel.fit(past, cutoff, xi=xi)
        outcomes = np.array([[m.home_goals > m.away_goals, m.home_goals == m.away_goals,
                              m.home_goals < m.away_goals] for m in past]).mean(axis=0)
        average = np.mean([goals_happened(m) for m in past], axis=0)
        for m in (m for m in tests if m.date == day):
            p = model.predict(m.home_team, m.away_team)
            mean = p.home_expected_goals + p.away_expected_goals
            over35 = 1 - math.exp(-mean) * (1 + mean + mean**2 / 2 + mean**3 / 6)
            # Over 1.5 is approximate here: it ignores the low-score correction.
            over15 = 1 - math.exp(-mean) * (1 + mean)
            actual = 0 if m.home_goals > m.away_goals else 1 if m.home_goals == m.away_goals else 2
            result.append(([p.p_home, p.p_draw, p.p_away], outcomes, actual))
            goals.append(([over15, p.p_over_2_5, over35, p.p_btts], average, goals_happened(m)))
    return result, goals


def result_losses(rows, index):
    return np.array([-math.log(max(row[index][row[2]], 1e-15)) for row in rows])


def binary_losses(p, y):
    p = np.clip(p, 1e-15, 1 - 1e-15)
    return -np.where(y, np.log(p), np.log(1 - p))


def compare(name, model, base):
    diff = model - base
    error = diff.std(ddof=1) / math.sqrt(len(diff))
    verdict = "PASS" if diff.mean() <= -2 * error else "experimental" if diff.mean() < 0 else "FAIL"
    return (f"  {name:14s} model {model.mean():.4f}  average {base.mean():.4f}  "
            f"diff {diff.mean():+.4f} (SE {error:.4f})  {verdict}")


def team_names(matches, code):
    print(f"\n  CSV names: {sorted({m.home_team for m in matches if m.season == '2627'})}")
    key = os.getenv("FOOTBALL_DATA_API_KEY")
    response = requests.get(f"https://api.football-data.org/v4/competitions/{code}/teams",
                            headers={"X-Auth-Token": key}, timeout=30)
    if not response.ok:
        return f"  API names: request failed, HTTP {response.status_code}"
    names = {t["id"]: t["name"] for t in response.json()["teams"]}
    return f"  API names: {names}"


def main():
    load_dotenv(ROOT / ".env")
    DATA_DIR.mkdir(exist_ok=True)
    lines = []
    for league, (division, code) in LEAGUES.items():
        print(f"\n{league}: testing (a few minutes)...", flush=True)
        matches = load(division)
        xi = min(XIS, key=lambda x: result_losses(forecasts(matches, TUNE, x)[0], 0).mean())
        result, goals = forecasts(matches, TEST, xi)
        block = [f"\n=== {league}: {len(result)} test matches, xi={xi} ===",
                 compare("Win/draw/away", result_losses(result, 0), result_losses(result, 1))]
        model_p, base_p, actual = (np.array([row[i] for row in goals]) for i in range(3))
        for i, name in enumerate(MARKETS):
            block.append(compare(name, binary_losses(model_p[:, i], actual[:, i]),
                                 binary_losses(base_p[:, i], actual[:, i])))
        block.append(team_names(matches, code))
        print("\n".join(block), flush=True)
        lines += block
    (DATA_DIR / "backtest_leagues.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
