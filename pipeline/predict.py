"""Predict upcoming fixtures. Prints only, unless run with --save."""
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path


from dotenv import load_dotenv
from supabase import create_client

from pipeline.history import MatchRecord, load_all_seasons
from pipeline.model import DixonColesModel
from pipeline.telegram import format_message, send
from pipeline.goals import over35_probabilities

XI = 0.005
MODEL_VERSION = "dc-1"
DAYS_AHEAD = 2

# football-data.org team id -> football-data.co.uk team name
TEAM_NAMES = {
    57: "Arsenal", 58: "Aston Villa", 61: "Chelsea", 62: "Everton", 63: "Fulham",
    64: "Liverpool", 65: "Man City", 66: "Man United", 67: "Newcastle",
    71: "Sunderland", 73: "Tottenham", 322: "Hull", 341: "Leeds", 349: "Ipswich",
    351: "Nott'm Forest", 354: "Crystal Palace", 397: "Brighton", 402: "Brentford",
    1044: "Bournemouth", 1076: "Coventry",
}


def team_name(team_id, full_name, model):
    name = TEAM_NAMES.get(team_id)
    if name is None:
        raise ValueError(f"No name mapping for team {team_id} ({full_name}). Add it to TEAM_NAMES.")
    if name not in model.attack:
        raise ValueError(f"'{name}' has no matches in the training data.")
    return name


def build_row(fixture, model):
    home = team_name(fixture["home_team_id"], fixture["home_team"], model)
    away = team_name(fixture["away_team_id"], fixture["away_team"], model)
    p = model.predict(home, away)
    return {
        "match_id": fixture["id"],
        "kickoff_utc": fixture["kickoff_utc"],
        "model_version": MODEL_VERSION,
        "xi": XI,
        "home_expected_goals": p.home_expected_goals,
        "away_expected_goals": p.away_expected_goals,
        "p_home": p.p_home,
        "p_draw": p.p_draw,
        "p_away": p.p_away,
        "p_over_2_5": p.p_over_2_5,
        "p_btts": p.p_btts,
        "low_data": p.low_data,
    }


def main():
    save = "--save" in sys.argv[1:]
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Error: SUPABASE_URL or SUPABASE_SECRET_KEY is missing from .env")
    db = create_client(url, key)

    now = datetime.now(timezone.utc)
    fixtures = (
        db.table("matches").select("*")
        .in_("status", ["SCHEDULED", "TIMED"])
        .gt("kickoff_utc", now.isoformat())
        .lte("kickoff_utc", (now + timedelta(days=DAYS_AHEAD)).isoformat())
        .order("kickoff_utc").execute().data
    )
    ids = [f["id"] for f in fixtures]
    done = set()
    if ids:
        found = db.table("predictions").select("match_id").in_("match_id", ids).execute().data
        done = {r["match_id"] for r in found}
    new = [f for f in fixtures if f["id"] not in done]
    print(f"Upcoming: {len(fixtures)}, already predicted: {len(done)}, new: {len(new)}")
    if not new:
        return

    history = load_all_seasons(download=True)
    # The CSV lags by a few days, so add finished matches it does not have yet.
    have = {(m.home_team, m.away_team) for m in history if m.season == "2627"}
    finished = db.table("matches").select("*").eq("status", "FINISHED").execute().data
    added = 0
    for r in finished:
        home, away = TEAM_NAMES[r["home_team_id"]], TEAM_NAMES[r["away_team_id"]]
        if (home, away) in have:
            continue
        if r["home_goals"] is None or r["away_goals"] is None:
            sys.exit(f"Error: finished match {r['id']} has no score.")
        day = datetime.fromisoformat(r["kickoff_utc"]).date()
        history.append(MatchRecord(day, home, away, r["home_goals"], r["away_goals"], "2627"))
        added += 1
    print(f"Added {added} recent results from the matches table.")

    model = DixonColesModel.fit(history, reference_date=now.date(), xi=XI)
    rows = [build_row(f, model) for f in new]
    pairs = [(TEAM_NAMES[f["home_team_id"]], TEAM_NAMES[f["away_team_id"]]) for f in new]
    for row, over35 in zip(rows, over35_probabilities(history, now.date(), pairs)):
        row["p_over_3_5"] = over35

    print("\nKickoff (Kampala)   Home  Draw  Away  Fixture")
    for fixture, row in zip(new, rows):
        kickoff = datetime.fromisoformat(fixture["kickoff_utc"]).astimezone(timezone(timedelta(hours=3)))
        flag = "  [low data]" if row["low_data"] else ""
        print(
            f"{kickoff:%a %d %b %H:%M}    {row['p_home']:4.0%}  {row['p_draw']:4.0%}  "
            f"{row['p_away']:4.0%}  {fixture['home_team']} v {fixture['away_team']}{flag}"
        )

    if not save:
        print("\nDry run: nothing saved. Run again with --save to publish.")
        return
    db.table("predictions").insert(rows).execute()
    print(f"\nSaved {len(rows)} predictions.")
    send(format_message(new, rows))


if __name__ == "__main__":
    main()

