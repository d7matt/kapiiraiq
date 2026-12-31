"""Post predictions to Telegram. Run directly to send a test message."""
import html
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

KAMPALA = timezone(timedelta(hours=3))


def format_message(fixtures, rows, league="Premier League"):
    parts = [f"<b>KapiiraIQ: {league}</b>"]
    for fixture, row in zip(fixtures, rows):
        kickoff = datetime.fromisoformat(fixture["kickoff_utc"]).astimezone(KAMPALA)
        parts.append(
            f"<b>{html.escape(fixture['home_team'])} v {html.escape(fixture['away_team'])}</b>\n"
            f"{kickoff:%a %d %b, %H:%M} (Kampala)\n"
            f"Home {row['p_home']:.0%} | Draw {row['p_draw']:.0%} | Away {row['p_away']:.0%}"
            + ("\nLimited data for this match" if row["low_data"] else "")
            + (f"\nOver 3.5 goals (new): {row['p_over_3_5']:.0%}" if row.get("p_over_3_5") is not None else "")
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

