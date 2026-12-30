import csv
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
import requests

SEASONS = ["2223", "2324", "2425", "2526", "2627"]
BASE_URL = "https://www.football-data.co.uk/mmz4281/{season}/E0.csv"
REQUIRED_COLUMNS = {"Date", "HomeTeam", "AwayTeam", "FTHG", "FTAG"}


@dataclass(frozen=True)
class MatchRecord:
    date: date
    home_team: str
    away_team: str
    home_goals: int
    away_goals: int
    season: str


def _parse_date_day_first(raw_date: str) -> date:
    text = raw_date.strip()
    for fmt in ("%d/%m/%Y", "%d/%m/%y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Invalid day-first date format: {raw_date!r}")


def download_season(season: str, data_dir: Path, timeout: int = 30) -> Path:
    data_dir.mkdir(parents=True, exist_ok=True)
    url = BASE_URL.format(season=season)
    dest_path = data_dir / f"{season}.csv"

    try:
        response = requests.get(url, timeout=timeout)
        response.raise_for_status()
    except requests.exceptions.RequestException as err:
        raise RuntimeError(f"Failed to download season {season} from {url}: {err}") from err

    if not response.content.strip():
        raise RuntimeError(f"Downloaded CSV for season {season} from {url} is empty.")

    dest_path.write_bytes(response.content)
    return dest_path


def parse_season_csv(csv_path: Path, season: str) -> list[MatchRecord]:
    if not csv_path.exists():
        raise FileNotFoundError(f"Season CSV not found: {csv_path}")

    raw_bytes = csv_path.read_bytes()
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")

    lines = text.splitlines()
    reader = csv.DictReader(lines)
    if not reader.fieldnames or not REQUIRED_COLUMNS.issubset(set(reader.fieldnames)):
        raise ValueError(
            f"Season {season} CSV ({csv_path}) missing required columns. "
            f"Expected {sorted(REQUIRED_COLUMNS)}, got {reader.fieldnames}"
        )

    matches: list[MatchRecord] = []
    for line_num, row in enumerate(reader, start=2):
        # Skip completely blank rows
        if not any((v or "").strip() for v in row.values() if v is not None):
            continue

        raw_date = (row.get("Date") or "").strip()
        home_team = (row.get("HomeTeam") or "").strip()
        away_team = (row.get("AwayTeam") or "").strip()
        raw_fthg = (row.get("FTHG") or "").strip()
        raw_ftag = (row.get("FTAG") or "").strip()

        if not (raw_date and home_team and away_team and raw_fthg and raw_ftag):
            raise ValueError(
                f"Incomplete match row in season {season} at line {line_num}: "
                f"Date={raw_date!r}, HomeTeam={home_team!r}, AwayTeam={away_team!r}, "
                f"FTHG={raw_fthg!r}, FTAG={raw_ftag!r}"
            )

        try:
            match_date = _parse_date_day_first(raw_date)
            home_goals = int(raw_fthg)
            away_goals = int(raw_ftag)
        except ValueError as err:
            raise ValueError(f"Failed to parse row in season {season} at line {line_num}: {err}") from err

        if home_goals < 0 or away_goals < 0:
            raise ValueError(
                f"Negative goal count in season {season} at line {line_num}: "
                f"{home_goals}-{away_goals}"
            )

        matches.append(
            MatchRecord(
                date=match_date,
                home_team=home_team,
                away_team=away_team,
                home_goals=home_goals,
                away_goals=away_goals,
                season=season,
            )
        )

    if not matches:
        raise ValueError(f"Season {season} CSV ({csv_path}) contained 0 valid matches.")

    return matches


def load_all_seasons(
    seasons: list[str] | None = None,
    data_dir: Path | None = None,
    download: bool = True,
) -> list[MatchRecord]:
    if seasons is None:
        seasons = SEASONS
    if data_dir is None:
        repo_root = Path(__file__).resolve().parent.parent
        data_dir = repo_root / "data"

    all_matches: list[MatchRecord] = []
    for season in seasons:
        csv_path = data_dir / f"{season}.csv"
        if download:
            csv_path = download_season(season, data_dir)
        season_matches = parse_season_csv(csv_path, season)
        print(f"Season {season}: loaded {len(season_matches)} matches")
        all_matches.extend(season_matches)

    all_matches.sort(key=lambda m: (m.date, m.season, m.home_team, m.away_team))
    return all_matches


if __name__ == "__main__":
    loaded = load_all_seasons(download=True)
    print(f"Total matches loaded: {len(loaded)}")
