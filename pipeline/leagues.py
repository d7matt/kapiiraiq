"""Team names and settings for each league."""
import requests

from pipeline.history import SEASONS, load_all_seasons, parse_season_csv

# code: (name, football-data.co.uk division, xi chosen on season 2425)
LEAGUES = {
    "PL": ("Premier League", "E0", 0.005),
    "PD": ("La Liga", "SP1", 0.002),
    "SA": ("Serie A", "I1", 0.002),
    "BL1": ("Bundesliga", "D1", 0.002),
    "FL1": ("Ligue 1", "F1", 0.005),
}

# football-data.org team id -> football-data.co.uk team name
TEAM_NAMES = {
    57: "Arsenal", 58: "Aston Villa", 61: "Chelsea", 62: "Everton", 63: "Fulham",
    64: "Liverpool", 65: "Man City", 66: "Man United", 67: "Newcastle",
    71: "Sunderland", 73: "Tottenham", 322: "Hull", 341: "Leeds", 349: "Ipswich",
    351: "Nott'm Forest", 354: "Crystal Palace", 397: "Brighton", 402: "Brentford",
    1044: "Bournemouth", 1076: "Coventry",
    77: "Ath Bilbao", 78: "Ath Madrid", 79: "Osasuna", 80: "Espanol", 81: "Barcelona",
    82: "Getafe", 84: "Malaga", 86: "Real Madrid", 87: "Vallecano", 88: "Levante",
    90: "Betis", 92: "Sociedad", 94: "Villarreal", 95: "Valencia", 263: "Alaves",
    285: "Elche", 558: "Celta", 559: "Sevilla", 560: "La Coruna", 5335: "Santander",
    98: "Milan", 99: "Fiorentina", 100: "Roma", 102: "Atalanta", 103: "Bologna",
    104: "Cagliari", 107: "Genoa", 108: "Inter", 109: "Juventus", 110: "Lazio",
    112: "Parma", 113: "Napoli", 115: "Udinese", 454: "Venezia", 470: "Frosinone",
    471: "Sassuolo", 586: "Torino", 5890: "Lecce", 5911: "Monza", 7397: "Como",
    1: "FC Koln", 2: "Hoffenheim", 3: "Leverkusen", 4: "Dortmund", 5: "Bayern Munich",
    6: "Schalke 04", 7: "Hamburg", 10: "Stuttgart", 12: "Werder Bremen", 15: "Mainz",
    16: "Augsburg", 17: "Freiburg", 18: "M'gladbach", 19: "Ein Frankfurt",
    28: "Union Berlin", 29: "Paderborn", 719: "Elversberg", 721: "RB Leipzig",
    511: "Toulouse", 512: "Brest", 516: "Marseille", 519: "Auxerre", 521: "Lille",
    522: "Nice", 523: "Lyon", 524: "Paris SG", 525: "Lorient", 529: "Rennes",
    531: "Troyes", 532: "Angers", 533: "Le Havre", 535: "Le Mans", 546: "Lens",
    548: "Monaco", 576: "Strasbourg", 1045: "Paris FC",
}


def load_history(code, data_dir):
    division = LEAGUES[code][1]
    if division == "E0":
        return load_all_seasons(download=True)
    data_dir.mkdir(exist_ok=True)
    matches = []
    for season in SEASONS:
        path = data_dir / f"{division}_{season}.csv"
        if season == SEASONS[-1] or not path.exists():
            url = f"https://www.football-data.co.uk/mmz4281/{season}/{division}.csv"
            response = requests.get(url, timeout=30)
            response.raise_for_status()
            path.write_bytes(response.content)
        matches += parse_season_csv(path, season)
    return sorted(matches, key=lambda m: m.date)
