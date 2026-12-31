"""Predict upcoming fixtures. Prints only, unless run with --save."""
import math
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path


from dotenv import load_dotenv
from supabase import create_client

from pipeline.history import MatchRecord
from pipeline.leagues import LEAGUES, TEAM_NAMES, load_history
from pipeline.model import DixonColesModel
from pipeline.telegram import format_message, send
from pipeline.goals import over35_probabilities
from pipeline.cl import run_cl

XI = 0.005
MODEL_VERSION = "dc-1"
DAYS_AHEAD = 2

def extras(model, p):
    """Over 1.5 and the three most likely scores, from the Dixon-Coles grid."""
    h, a, rho = p.home_expected_goals, p.away_expected_goals, model.rho
    fix = {(0, 0): 1 - h * a * rho, (1, 0): 1 + a * rho, (0, 1): 1 + h * rho, (1, 1): 1 - rho}
    grid = {
        (i, j): math.exp(-h - a) * h**i * a**j / math.factorial(i) / math.factorial(j)
        * fix.get((i, j), 1)
        for i in range(11) for j in range(11)
    }
    total = sum(grid.values())
    top = sorted(grid, key=grid.get, reverse=True)[:3]
    return {
        "p_over_1_5": sum(v for (i, j), v in grid.items() if i + j > 1) / total,
        "top_scores": [{"score": f"{i}-{j}", "p": grid[(i, j)] / total} for i, j in top],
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
        **extras(model, p),
        "match_id": fixture["id"],
        "kickoff_utc": fixture["kickoff_utc"],
        "model_version": MODEL_VERSION,
        "xi": model.xi,
        "home_expected_goals": p.home_expected_goals,
        "away_expected_goals": p.away_expected_goals,
        "p_home": p.p_home,
        "p_draw": p.p_draw,
        "p_away": p.p_away,
        "p_over_2_5": p.p_over_2_5,
        "p_btts": p.p_btts,
        "low_data": p.low_data,
    }


def run_league(db, code, save, now):
    name, _, xi = LEAGUES[code]
    fixtures = (
        db.table("matches").select("*").eq("competition", code)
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
    print(f"{name}: upcoming {len(fixtures)}, new {len(new)}")
    if not new:
        return

    history = load_history(code, Path(__file__).resolve().parent.parent / "data")
    have = {(m.home_team, m.away_team) for m in history if m.season == "2627"}
    finished = (db.table("matches").select("*").eq("competition", code)
                .eq("status", "FINISHED").execute().data)
    for r in finished:
        home, away = TEAM_NAMES[r["home_team_id"]], TEAM_NAMES[r["away_team_id"]]
        if (home, away) not in have and r["home_goals"] is not None:
            day = datetime.fromisoformat(r["kickoff_utc"]).date()
            history.append(MatchRecord(day, home, away, r["home_goals"], r["away_goals"], "2627"))

    model = DixonColesModel.fit(history, reference_date=now.date(), xi=xi)
    rows = [build_row(f, model) for f in new]
    if code == "PL":
        pairs = [(TEAM_NAMES[f["home_team_id"]], TEAM_NAMES[f["away_team_id"]]) for f in new]
        over35 = over35_probabilities(history, now.date(), pairs)
    else:
        over35 = []
        for row in rows:
            mean = row["home_expected_goals"] + row["away_expected_goals"]
            over35.append(1 - math.exp(-mean) * (1 + mean + mean**2 / 2 + mean**3 / 6))
    for fixture, row, value in zip(new, rows, over35):
        row["p_over_3_5"] = value
        print(f"  {fixture['home_team']} v {fixture['away_team']}: "
              f"{row['p_home']:.0%} / {row['p_draw']:.0%} / {row['p_away']:.0%}, "
              f"likely score {row['top_scores'][0]['score']}")
    if save:
        db.table("predictions").insert(rows).execute()
        send(format_message(new, rows, name))


def main():
    save = "--save" in sys.argv[1:]
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Error: SUPABASE_URL or SUPABASE_SECRET_KEY is missing from .env")
    db = create_client(url, key)
    now = datetime.now(timezone.utc)
    failed = []
    for code in LEAGUES:
        # One league's bad data must not block the others.
        try:
            run_league(db, code, save, now)
        except (Exception, SystemExit) as err:
            print(f"ERROR in {code}: {err}")
            failed.append(code)
    try:
        run_cl(db, save, now, DAYS_AHEAD)
    except (Exception, SystemExit) as err:
        print(f"ERROR in CL: {err}")
        failed.append("CL")
    if not save:
        print("\nDry run: nothing saved.")
    if failed:
        sys.exit(f"Failed leagues: {', '.join(failed)}")


if __name__ == "__main__":
    main()
