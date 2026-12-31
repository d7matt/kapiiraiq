"""Post predictions to Telegram. Run directly to send a test message."""
import html
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

KAMPALA = timezone(timedelta(hours=3))


def goal_calls(row):
    over, both = row["p_over_2_5"], row["p_btts"]
    goals = f"Over 2.5 goals ({over:.0%})" if over >= 0.5 else f"Under 2.5 goals ({1 - over:.0%})"
    score = f"yes ({both:.0%})" if both >= 0.5 else f"no ({1 - both:.0%})"
    return f"{goals}\nBoth teams score: {score}"


def format_message(fixtures, rows):
    parts = ["<b>KapiiraIQ predictions</b>"]
    for fixture, row in zip(fixtures, rows):
        kickoff = datetime.fromisoformat(fixture["kickoff_utc"]).astimezone(KAMPALA)
        parts.append(
            f"<b>{html.escape(fixture['home_team'])} v {html.escape(fixture['away_team'])}</b>\n"
            f"{kickoff:%a %d %b, %H:%M} (Kampala)\n"
            f"Home {row['p_home']:.0%} | Draw {row['p_draw']:.0%} | Away {row['p_away']:.0%}\n"
            + goal_calls(row)
            + ("\nLimited data for this match" if row["low_data"] else "")
        )
    parts.append("18+. Statistical estimates, not betting advice.")
    return "\n\n".join(parts)


def send(text):
    token, chat_id = os.getenv("TELEGRAM_BOT_TOKEN"), os.getenv("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        sys.exit("Telegram error: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set.")
    # Request errors contain the URL, which holds the token, so never print them.
    try:
        response = requests.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            timeout=30,
        )
    except requests.exceptions.RequestException as err:
        sys.exit(f"Telegram error: could not connect ({type(err).__name__}).")
    if not response.ok:
        sys.exit(f"Telegram error: HTTP {response.status_code}: {response.json().get('description')}")
    print("Posted to Telegram.")


if __name__ == "__main__":
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    send("KapiiraIQ test message. Daily predictions will appear here.")
