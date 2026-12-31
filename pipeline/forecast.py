"""Simulate the rest of each league season."""
import math
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from supabase import create_client

from pipeline.history import MatchRecord
from pipeline.leagues import LEAGUES, TEAM_NAMES, load_history
from pipeline.model import DixonColesModel

RUNS = 10_000
RELEGATED = {"PL": 3, "PD": 3, "SA": 3, "BL1": 2, "FL1": 2}  # automatic places only
ROOT = Path(__file__).resolve().parent.parent


def score_grid(model, home, away):
    p = model.predict(home, away)
    h, a, rho = p.home_expected_goals, p.away_expected_goals, model.rho
    goals = np.arange(11)
    fact = np.array([math.factorial(i) for i in goals], dtype=float)
    grid = np.outer(math.exp(-h) * h**goals / fact, math.exp(-a) * a**goals / fact)
    grid[0, 0] *= 1 - h * a * rho
    grid[1, 0] *= 1 + a * rho
    grid[0, 1] *= 1 + h * rho
    grid[1, 1] *= 1 - rho
    grid = np.clip(grid, 0, None)
    return (grid / grid.sum()).ravel()


def simulate(code, matches, model, rng):
    names = {}
    for m in matches:
        names[m["home_team_id"]] = m["home_team"]
        names[m["away_team_id"]] = m["away_team"]
    index = {team: i for i, team in enumerate(names)}
    points, diff, scored = (np.zeros((RUNS, len(index))) for _ in range(3))
    for m in matches:
        h, a = index[m["home_team_id"]], index[m["away_team_id"]]
        if m["status"] == "FINISHED":
            x = np.full(RUNS, m["home_goals"])
            y = np.full(RUNS, m["away_goals"])
        else:
            grid = score_grid(model, TEAM_NAMES[m["home_team_id"]], TEAM_NAMES[m["away_team_id"]])
            x, y = divmod(rng.choice(121, size=RUNS, p=grid), 11)
        points[:, h] += np.where(x > y, 3, np.where(x == y, 1, 0))
        points[:, a] += np.where(y > x, 3, np.where(x == y, 1, 0))
        diff[:, h] += x - y
        diff[:, a] += y - x
        scored[:, h] += x
        scored[:, a] += y
    key = points * 1e6 + diff * 1e3 + scored + rng.random(points.shape)
    place = (-key).argsort(axis=1).argsort(axis=1)
    return [
        {
            "competition": code,
            "team_id": team,
            "team": names[team],
            "expected_points": float(points[:, i].mean()),
            "title": float((place[:, i] == 0).mean()),
            "top4": float((place[:, i] < 4).mean()),
            "relegation": float((place[:, i] >= len(index) - RELEGATED[code]).mean()),
        }
        for team, i in index.items()
    ]


def run_league(db, code):
    matches = db.table("matches").select("*").eq("competition", code).execute().data
    finished = [m for m in matches if m["status"] == "FINISHED"]
    old = db.table("season_forecasts").select("played").eq("competition", code).limit(1).execute().data
    if old and old[0]["played"] == len(finished):
        print(f"{code}: no new results")
        return
    history = load_history(code, ROOT / "data")
    have = {(m.home_team, m.away_team) for m in history if m.season == "2627"}
    for m in finished:
        home, away = TEAM_NAMES[m["home_team_id"]], TEAM_NAMES[m["away_team_id"]]
        if (home, away) not in have:
            day = datetime.fromisoformat(m["kickoff_utc"]).date()
            history.append(MatchRecord(day, home, away, m["home_goals"], m["away_goals"], "2627"))
    now = datetime.now(timezone.utc)
    model = DixonColesModel.fit(history, reference_date=now.date(), xi=LEAGUES[code][2])
    rows = simulate(code, matches, model, np.random.default_rng(len(finished)))
    for row in rows:
        row["played"] = len(finished)
        row["updated_at"] = now.isoformat()
    db.table("season_forecasts").upsert(rows, on_conflict="competition,team_id").execute()
    best = max(rows, key=lambda r: r["title"])
    print(f"{code}: saved. Title favourite {best['team']} {best['title']:.0%}")


def main():
    load_dotenv(ROOT / ".env")
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    failed = []
    for code in LEAGUES:
        try:
            run_league(db, code)
        except Exception as err:
            print(f"ERROR in {code}: {err}")
            failed.append(code)
    if failed:
        sys.exit(f"Failed leagues: {', '.join(failed)}")


if __name__ == "__main__":
    main()
