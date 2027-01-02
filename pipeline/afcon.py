"""AFCON 2027 as a competition in the ordinary matches and predictions tables.

Fixtures are typed into afcon_fixtures.csv. Use team names as spelled in the results data.
Goals are the score after 90 minutes, without extra time or penalties.
neutral is "no" only for a host playing in its own country, listed as the home team.
"""
import csv
import os
import sys
import tempfile
import zlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import requests
from dotenv import load_dotenv

from pipeline.backtest_intl import fit, load, score_grid
from pipeline.cranes import RESULTS_URL, SETTINGS, kickoff

FIXTURES = Path(__file__).with_name("afcon_fixtures.csv")
FIRST_ID = 2_027_000_000  # far above the ids of the club data feed


def team_id(name):
    return 900_000_000 + zlib.crc32(name.encode()) % 1_000_000


def match_row(r):
    done = r["home_goals"].strip().isdigit() and r["away_goals"].strip().isdigit()
    return {
        "id": FIRST_ID + int(r["number"]), "competition": "AFCON",
        "kickoff_utc": kickoff(r).isoformat(),
        "matchday": ord(r["group"].strip().upper()) - 64 if r["group"].strip() else None, "status": "FINISHED" if done else "TIMED",
        "home_team_id": team_id(r["home"]), "home_team": r["home"],
        "away_team_id": team_id(r["away"]), "away_team": r["away"],
        "home_goals": int(r["home_goals"]) if done else None,
        "away_goals": int(r["away_goals"]) if done else None,
    }


def prediction_row(match, model, neutral):
    grid, home_goals, away_goals = score_grid(
        model, {"home": match["home_team"], "away": match["away_team"], "neutral": neutral})
    total = np.add.outer(np.arange(len(grid)), np.arange(len(grid)))
    return {
        "match_id": match["id"], "model_version": "intl-dc-1", "xi": SETTINGS[0],
        "home_expected_goals": home_goals, "away_expected_goals": away_goals,
        "p_home": float(np.tril(grid, -1).sum()), "p_draw": float(np.trace(grid)),
        "p_away": float(np.triu(grid, 1).sum()),
        "p_over_1_5": float(grid[total > 1].sum()), "p_over_2_5": float(grid[total > 2].sum()),
        "p_btts": float(grid[1:, 1:].sum()), "low_data": False,
    }


def main():
    load_dotenv()
    with FIXTURES.open(encoding="utf-8-sig") as file:
        rows = [r for r in csv.DictReader(file) if r["home"] and r["away"] and r["time_kampala"]]
    if not rows:
        print("No AFCON fixtures yet.")
        return

    from supabase import create_client

    from pipeline.telegram import format_message, send
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Error: SUPABASE_URL or SUPABASE_SECRET_KEY is missing")
    db = create_client(url, key)

    matches = [match_row(r) for r in rows]
    neutral = {m["id"]: r["neutral"] != "no" for m, r in zip(matches, rows)}
    saved = {m["id"]: m for m in db.table("matches").select("id,home_team,away_team")
             .eq("competition", "AFCON").execute().data}
    for m in matches:
        old = saved.get(m["id"])
        # A number must keep its teams, or a locked prediction would point at another match.
        if old and (old["home_team"], old["away_team"]) != (m["home_team"], m["away_team"]):
            sys.exit(f"Error: match number {m['id'] - FIRST_ID} changed teams")
    db.table("matches").upsert(matches).execute()

    now = datetime.now(timezone.utc)
    done = {p["match_id"] for p in db.table("predictions").select("match_id")
            .in_("match_id", [m["id"] for m in matches]).execute().data}
    due = [m for m in matches if m["id"] not in done and m["status"] == "TIMED"
           and now < datetime.fromisoformat(m["kickoff_utc"]) <= now + timedelta(days=2)]
    if not due:
        print("No AFCON prediction due.")
        return

    response = requests.get(RESULTS_URL, timeout=60)
    response.raise_for_status()
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder, "results.csv")
        path.write_bytes(response.content)
        history = load(path)
    known = {h["home"] for h in history}
    unknown = [n for m in due for n in (m["home_team"], m["away_team"]) if n not in known]
    if unknown:
        sys.exit(f"Error: unknown team names: {', '.join(unknown)}")
    model = fit(history, now.date(), *SETTINGS)
    predictions = [prediction_row(m, model, neutral[m["id"]]) for m in due]
    db.table("predictions").insert(predictions).execute()
    send(format_message(due, predictions, "AFCON 2027"))


if __name__ == "__main__":
    main()
