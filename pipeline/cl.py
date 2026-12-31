"""Champions League predictions from the combined model."""
import math
from datetime import datetime, timedelta

import numpy as np

from pipeline.backtest_cl import DATA_DIR, Combined, cl_matches
from pipeline.leagues import LEAGUES, TEAM_NAMES, load_history
from pipeline.telegram import format_message, send

XI, RIDGE = 0.002, 5.0  # chosen on season 2024/25


def row_for(model, fixture):
    names = {**TEAM_NAMES, 298: "Girona"}
    home, away = (names.get(fixture[k], f"id:{fixture[k]}") for k in ("home_team_id", "away_team_id"))
    p, n, k = model.p, model.n, model.k

    def strength(team):
        i, g = model.index.get(team), model.gindex[model.group.get(team, "other")]
        own = (p[i], p[n + i]) if i is not None else (0.0, 0.0)
        return own[0] + p[2 * n + g], own[1] + p[2 * n + k + g]

    (ha, hd), (aa, ad) = strength(home), strength(away)
    lh, la = math.exp(p[-2] + p[-1] + ha - ad), math.exp(p[-2] + aa - hd)
    goals = np.arange(11)
    fact = np.array([math.factorial(i) for i in goals], dtype=float)
    grid = np.outer(np.exp(-lh) * lh**goals / fact, np.exp(-la) * la**goals / fact)
    grid /= grid.sum()
    total = np.add.outer(goals, goals)
    top = np.argsort(grid, axis=None)[::-1][:3]
    return {
        "match_id": fixture["id"], "kickoff_utc": fixture["kickoff_utc"],
        "model_version": "cl-1", "xi": XI,
        "home_expected_goals": lh, "away_expected_goals": la,
        "p_home": float(np.tril(grid, -1).sum()), "p_draw": float(np.trace(grid)),
        "p_away": float(np.triu(grid, 1).sum()),
        "p_over_1_5": float(grid[total > 1].sum()), "p_over_2_5": float(grid[total > 2].sum()),
        "p_over_3_5": float(grid[total > 3].sum()), "p_btts": float(grid[1:, 1:].sum()),
        "top_scores": [{"score": f"{i // 11}-{i % 11}", "p": float(grid.flat[i])} for i in top],
        "low_data": home not in model.index or away not in model.index,
    }


def run_cl(db, save, now, days_ahead):
    fixtures = (db.table("matches").select("*").eq("competition", "CL")
                .in_("status", ["SCHEDULED", "TIMED"]).gt("kickoff_utc", now.isoformat())
                .lte("kickoff_utc", (now + timedelta(days=days_ahead)).isoformat())
                .order("kickoff_utc").execute().data)
    ids = [f["id"] for f in fixtures]
    done = set()
    if ids:
        found = db.table("predictions").select("match_id").in_("match_id", ids).execute().data
        done = {r["match_id"] for r in found}
    new = [f for f in fixtures if f["id"] not in done]
    print(f"Champions League: upcoming {len(fixtures)}, new {len(new)}")
    if not new:
        return

    group, matches = {}, []
    for code in LEAGUES:
        for m in load_history(code, DATA_DIR):
            group[m.home_team] = group[m.away_team] = code
            matches.append((m.date, m.home_team, m.away_team, m.home_goals, m.away_goals, 0))
    model = Combined(matches + cl_matches(), group, now.date(), XI, RIDGE)
    if not model.converged:
        raise RuntimeError("Champions League model did not converge.")
    rows = [row_for(model, f) for f in new]
    for f, r in zip(new, rows):
        print(f"  {f['home_team']} v {f['away_team']}: "
              f"{r['p_home']:.0%} / {r['p_draw']:.0%} / {r['p_away']:.0%}")
    if save:
        db.table("predictions").insert(rows).execute()
        send(format_message(new, rows, "Champions League"))
