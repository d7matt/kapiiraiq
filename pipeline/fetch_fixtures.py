import os
import sys
from datetime import datetime, timezone
from pathlib import Path
import requests
from dotenv import load_dotenv
from supabase import create_client, Client

FOOTBALL_DATA_URL = "https://api.football-data.org/v4/competitions/PL/matches"


def main(FOOTBALL_DATA_URL=FOOTBALL_DATA_URL):
    # Load .env explicitly from the repository root
    repo_root = Path(__file__).resolve().parent.parent
    env_path = repo_root / ".env"
    load_dotenv(dotenv_path=env_path)

    api_key = os.getenv("FOOTBALL_DATA_API_KEY")
    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_SECRET_KEY")

    missing = []
    if not api_key:
        missing.append("FOOTBALL_DATA_API_KEY")
    if not supabase_url:
        missing.append("SUPABASE_URL")
    if not supabase_key:
        missing.append("SUPABASE_SECRET_KEY")

    if missing:
        print(f"Error: Missing required environment variable(s): {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    # 1. Fetch fixtures from football-data.org
    headers = {"X-Auth-Token": api_key}
    try:
        response = requests.get(FOOTBALL_DATA_URL, headers=headers, timeout=30)
        response.raise_for_status()
    except requests.exceptions.HTTPError as err:
        status_code = response.status_code if response is not None else "Unknown"
        print(f"Error: Football Data API request failed with HTTP status {status_code}: {err}", file=sys.stderr)
        sys.exit(1)
    except requests.exceptions.Timeout:
        print("Error: Football Data API request timed out (30s timeout exceeded).", file=sys.stderr)
        sys.exit(1)
    except requests.exceptions.RequestException as err:
        print(f"Error: Failed to connect to Football Data API: {err}", file=sys.stderr)
        sys.exit(1)

    try:
        data = response.json()
    except ValueError as err:
        print(f"Error: Invalid JSON response from Football Data API: {err}", file=sys.stderr)
        sys.exit(1)

    raw_matches = data.get("matches", [])
    competition_code = data.get("competition", {}).get("code", "PL")

    # 2. Parse and transform match records
    now_utc = datetime.now(timezone.utc).isoformat()
    records = []
    for match in raw_matches:
        home_team = match.get("homeTeam", {})
        away_team = match.get("awayTeam", {})
        if not home_team.get("id") or not away_team.get("id"):
            continue  # knockout places not yet decided
        score = match.get("score", {})
        key = "fullTime" if score.get("duration", "REGULAR") == "REGULAR" else "regularTime"
        score_fulltime = score.get(key) or {}

        record = {
            "id": match["id"],
            "competition": match.get("competition", {}).get("code", competition_code),
            "kickoff_utc": match.get("utcDate"),
            "status": match.get("status"),
            "matchday": match.get("matchday"),
            "home_team_id": home_team.get("id"),
            "home_team": home_team.get("name"),
            "away_team_id": away_team.get("id"),
            "away_team": away_team.get("name"),
            "home_goals": score_fulltime.get("home"),
            "away_goals": score_fulltime.get("away"),
            "updated_at": now_utc,
        }
        records.append(record)

    if not records:
        print("No matches retrieved from Football Data API.")
        return

    # 3. Upsert into Supabase
    try:
        supabase_client: Client = create_client(supabase_url, supabase_key)
        res = supabase_client.table("matches").upsert(records, on_conflict="id").execute()
    except Exception as err:
        print(f"Error: Failed to upsert matches into Supabase: {err}", file=sys.stderr)
        sys.exit(1)

    saved_count = len(res.data) if hasattr(res, "data") and res.data is not None else len(records)
    print(f"Successfully saved {saved_count} matches to Supabase matches table.")

if __name__ == "__main__":
    for code in ["PL", "PD", "SA", "BL1", "FL1", "CL"]:
        main(f"https://api.football-data.org/v4/competitions/{code}/matches")
