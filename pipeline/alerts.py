"""Send phone alerts for favourite teams."""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv
from pywebpush import WebPushException, webpush
from supabase import create_client

SITE = "https://kapiiraiq.vercel.app"
PUSH_HOSTS = ("fcm.googleapis.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com")


def message_for(match, prediction, now):
    title = f"{match['home_team']} v {match['away_team']}"
    kickoff = datetime.fromisoformat(match["kickoff_utc"])
    if match["status"] == "FINISHED" and now - kickoff < timedelta(hours=24):
        return "result", title, f"Full time: {match['home_goals']} - {match['away_goals']}"
    if prediction and kickoff > now:
        p = prediction
        return ("prediction", title,
                f"Home {p['p_home']:.0%}, Draw {p['p_draw']:.0%}, Away {p['p_away']:.0%}")
    return None


def main():
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    private_key = os.environ["VAPID_PRIVATE_KEY"]
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
    subs = db.table("push_subscriptions").select("*").execute().data
    now = datetime.now(timezone.utc)
    sent = 0
    for sub in subs:
        host = urlparse(sub["endpoint"]).hostname or ""
        if not any(host == h or (h.startswith(".") and host.endswith(h)) for h in PUSH_HOSTS):
            continue
        user = sub["user_id"]
        teams = [str(f["team_id"]) for f in
                 db.table("favourites").select("team_id").eq("user_id", user).execute().data]
        if not teams:
            continue
        ids = ",".join(teams)
        matches = (db.table("matches").select("*")
                   .or_(f"home_team_id.in.({ids}),away_team_id.in.({ids})")
                   .gt("kickoff_utc", (now - timedelta(hours=24)).isoformat())
                   .lt("kickoff_utc", (now + timedelta(days=3)).isoformat()).execute().data)
        for match in matches:
            found = db.table("predictions").select("*").eq("match_id", match["id"]).execute().data
            alert = message_for(match, found[0] if found else None, now)
            if not alert:
                continue
            kind, title, body = alert
            key = {"user_id": user, "match_id": match["id"], "kind": f"{kind}:{sub['endpoint'][-24:]}"}
            if db.table("alerts_sent").select("kind").match(key).execute().data:
                continue
            try:
                webpush(
                    subscription_info={"endpoint": sub["endpoint"],
                                       "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
                    data=json.dumps({"title": title, "body": body, "url": f"{SITE}/match/{match['id']}"}),
                    vapid_private_key=private_key,
                    vapid_claims={"sub": SITE},
                    timeout=15,
                )
            except WebPushException as err:
                code = getattr(err.response, "status_code", None)
                if code in (404, 410):
                    db.table("push_subscriptions").delete().eq("endpoint", sub["endpoint"]).execute()
                    break
                print(f"Alert failed with HTTP {code}")
                continue
            db.table("alerts_sent").insert(key).execute()
            sent += 1
    print(f"Alerts sent: {sent}")


if __name__ == "__main__":
    main()
