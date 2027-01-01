"""Publish locked predictions for Cranes matches, 2 days before kickoff.

Fixtures are typed into cranes_fixtures.csv with the kickoff time in Kampala (HH:MM).
"""
import csv
import os
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

from pipeline.backtest_intl import fit, load, probabilities

FIXTURES = Path(__file__).with_name("cranes_fixtures.csv")
RESULTS_URL = "https://raw.githubusercontent.com/martj42/international_results/master/results.csv"
SETTINGS = (0.0005, 2.0, 0.5)  # xi, ridge, friendly weight, chosen in the back-test
KAMPALA = timezone(timedelta(hours=3))
AHEAD = timedelta(days=2)


def kickoff(row):
    moment = datetime.fromisoformat(f"{row['date']}T{row['time_kampala']}").replace(tzinfo=KAMPALA)
    return moment.astimezone(timezone.utc)


def due(rows, now):
    """Fixtures with a kickoff time that starts within the next 2 days."""
    return [r for r in rows if r["time_kampala"] and now < kickoff(r) <= now + AHEAD]


def missing_time(rows, today):
    return [r for r in rows if not r["time_kampala"] and 0 <= (date.fromisoformat(r["date"]) - today).days <= 7]


def finished(rows):
    """Fixtures with both scores typed in."""
    return [r for r in rows if r["home_goals"].strip().isdigit() and r["away_goals"].strip().isdigit()]


def client():
    from supabase import create_client
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Error: SUPABASE_URL or SUPABASE_SECRET_KEY is missing")
    return create_client(url, key)


def save_results(db, rows):
    """Save scores, only for matches that had a locked prediction."""
    published = {(r["match_date"], r["home_team"], r["away_team"])
                 for r in db.table("cranes_predictions").select("match_date,home_team,away_team").execute().data}
    for r in finished(rows):
        if (r["date"], r["home"], r["away"]) in published:
            db.table("cranes_results").upsert({
                "match_date": r["date"], "home_team": r["home"], "away_team": r["away"],
                "home_goals": int(r["home_goals"]), "away_goals": int(r["away_goals"]),
            }).execute()


def main():
    load_dotenv()
    now = datetime.now(timezone.utc)
    with FIXTURES.open(encoding="utf-8-sig") as file:
        rows = list(csv.DictReader(file))
    for r in missing_time(rows, now.date()):
        print(f"::warning::Add the kickoff time for {r['home']} v {r['away']} in cranes_fixtures.csv")
    if finished(rows):
        save_results(client(), rows)
    upcoming = due(rows, now)
    if not upcoming:
        print("No Cranes match to publish.")
        return

    table = client().table("cranes_predictions")
    done = {(r["match_date"], r["home_team"], r["away_team"])
            for r in table.select("match_date,home_team,away_team").execute().data}
    upcoming = [r for r in upcoming if (r["date"], r["home"], r["away"]) not in done]
    if not upcoming:
        print("Already published.")
        return

    response = requests.get(RESULTS_URL, timeout=60)
    response.raise_for_status()
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder, "results.csv")
        path.write_bytes(response.content)
        matches = load(path)
    known = {m["home"] for m in matches}
    model = fit(matches, now.date(), *SETTINGS)
    for r in upcoming:
        if r["home"] not in known or r["away"] not in known:
            sys.exit(f"Error: unknown team name in {r['home']} v {r['away']}")
        p = probabilities(model, {"home": r["home"], "away": r["away"], "neutral": r["neutral"] == "yes"})
        table.insert({
            "match_date": r["date"], "home_team": r["home"], "away_team": r["away"],
            "kickoff_utc": kickoff(r).isoformat(), "model_version": "intl-dc-1",
            "p_home": float(p[0]), "p_draw": float(p[1]), "p_away": float(p[2]),
        }).execute()
        print(f"Published {r['home']} v {r['away']}")


if __name__ == "__main__":
    main()
