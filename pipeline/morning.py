"""One short Telegram card each morning: the next 24 hours of matches.

Prints the card. Sends it only with --send.
"""
import html
import os
import sys
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv

from pipeline.telegram import KAMPALA, send

LIMIT = 40  # keeps the message inside Telegram's size limit


def short(name):
    return name.removeprefix("AFC ").removesuffix(" AFC").removesuffix(" FC").removesuffix(" CF")


def card(rows):
    lines = ["<b>KapiiraIQ: next 24 hours</b>", "Home / Draw / Away %", ""]
    for row in rows[:LIMIT]:
        match = row["matches"]
        time = datetime.fromisoformat(row["kickoff_utc"]).astimezone(KAMPALA)
        chances = " / ".join(f"{row[key] * 100:.0f}" for key in ("p_home", "p_draw", "p_away"))
        lines.append(f"{time:%H:%M} {html.escape(short(match['home_team']))} v "
                     f"{html.escape(short(match['away_team']))}: {chances}")
    if len(rows) > LIMIT:
        lines.append(f"and {len(rows) - LIMIT} more")
    lines += ["", "kapiiraiq.vercel.app/lite", "18+. Not betting advice."]
    return "\n".join(lines)


def main():
    load_dotenv()
    from supabase import create_client
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Error: SUPABASE_URL or SUPABASE_SECRET_KEY is missing")
    now = datetime.now(timezone.utc)
    rows = (create_client(url, key).table("predictions")
            .select("kickoff_utc,p_home,p_draw,p_away,matches!inner(home_team,away_team,status)")
            .gt("kickoff_utc", now.isoformat())
            .lt("kickoff_utc", (now + timedelta(days=1)).isoformat())
            .in_("matches.status", ["SCHEDULED", "TIMED"])
            .order("kickoff_utc").execute().data)
    if not rows:
        print("No matches in the next 24 hours. Nothing sent.")
        return
    text = card(rows)
    print(text)
    if "--send" in sys.argv:
        send(text)


if __name__ == "__main__":
    main()
