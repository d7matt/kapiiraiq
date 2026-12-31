"""Test a combined league + Champions League model. Read-only for site and database."""
import json
import math
import os
import time
from datetime import date
from pathlib import Path

import numpy as np
import requests
from dotenv import load_dotenv
from scipy.optimize import minimize

from pipeline.leagues import LEAGUES, TEAM_NAMES, load_history

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUTSIDE = "other"


def cl_matches():
    """(date, home, away, home goals, away goals, season) using 90-minute scores."""
    DATA_DIR.mkdir(exist_ok=True)
    names = {**TEAM_NAMES, 298: "Girona"}
    out = []
    for season in (2023, 2024, 2025, 2026):
        path = DATA_DIR / f"cl_{season}.json"
        if not path.exists() or season == 2026:
            r = requests.get("https://api.football-data.org/v4/competitions/CL/matches",
                             params={"season": season}, timeout=30,
                             headers={"X-Auth-Token": os.environ["FOOTBALL_DATA_API_KEY"]})
            if r.status_code == 429:  # rate limit: wait a minute, try once more
                time.sleep(61)
                r = requests.get(r.url, timeout=30,
                                 headers={"X-Auth-Token": os.environ["FOOTBALL_DATA_API_KEY"]})
            r.raise_for_status()
            path.write_text(r.text, encoding="utf-8")
            time.sleep(7)
        for m in json.loads(path.read_text(encoding="utf-8"))["matches"]:
            if m["status"] != "FINISHED":
                continue
            score = m["score"]
            goals = score["fullTime"] if score.get("duration", "REGULAR") == "REGULAR" else score.get("regularTime")
            if not goals:
                continue
            home, away = (names.get(m[k]["id"], f"id:{m[k]['id']}") for k in ("homeTeam", "awayTeam"))
            out.append((date.fromisoformat(m["utcDate"][:10]), home, away,
                        goals["home"], goals["away"], season))
    return sorted(out)


class Combined:
    """Poisson model: team strength = league strength + team's own difference."""

    def __init__(self, matches, group, day, xi, ridge):
        past = [m for m in matches if m[0] < day]
        teams = sorted({t for m in past for t in m[1:3]})
        self.index = {t: i for i, t in enumerate(teams)}
        groups = sorted(set(group.values()) | {OUTSIDE})
        self.gindex = {g: i for i, g in enumerate(groups)}
        self.group = group
        n, k = len(teams), len(groups)
        h = np.array([self.index[m[1]] for m in past])
        a = np.array([self.index[m[2]] for m in past])
        gh, ga = (np.array([self.gindex[group.get(m[i], OUTSIDE)] for m in past]) for i in (1, 2))
        x, y = (np.array([m[i] for m in past], dtype=float) for i in (3, 4))
        w = np.exp(-xi * np.array([(day - m[0]).days for m in past]))

        def objective(p):
            att, dfc, gatt, gdef = p[:n], p[n:2 * n], p[2 * n:2 * n + k], p[2 * n + k:2 * n + 2 * k]
            base, home = p[-2:]
            lh = np.exp(np.clip(base + home + att[h] + gatt[gh] - dfc[a] - gdef[ga], -5, 3))
            la = np.exp(np.clip(base + att[a] + gatt[ga] - dfc[h] - gdef[gh], -5, 3))
            value = np.sum(w * (lh - x * np.log(lh) + la - y * np.log(la)))
            value += ridge * np.sum(att**2 + dfc**2) + 0.1 * np.sum(gatt**2 + gdef**2)
            eh, ea = w * (lh - x), w * (la - y)
            grad = np.concatenate([
                np.bincount(h, eh, n) + np.bincount(a, ea, n) + 2 * ridge * att,
                -np.bincount(a, eh, n) - np.bincount(h, ea, n) + 2 * ridge * dfc,
                np.bincount(gh, eh, k) + np.bincount(ga, ea, k) + 0.2 * gatt,
                -np.bincount(ga, eh, k) - np.bincount(gh, ea, k) + 0.2 * gdef,
                [eh.sum() + ea.sum(), eh.sum()],
            ])
            return value, grad

        result = minimize(objective, np.zeros(2 * n + 2 * k + 2), jac=True,
                          method="L-BFGS-B", options={"maxiter": 3000})
        self.p, self.n, self.k, self.converged = result.x, n, k, result.success

    def predict(self, home, away):
        p, n, k = self.p, self.n, self.k

        def strength(team):
            i, g = self.index.get(team), self.gindex[self.group.get(team, OUTSIDE)]
            own = (p[i], p[n + i]) if i is not None else (0.0, 0.0)
            return own[0] + p[2 * n + g], own[1] + p[2 * n + k + g]

        (ha, hd), (aa, ad) = strength(home), strength(away)
        goals = np.arange(11)
        fact = np.array([math.factorial(i) for i in goals], dtype=float)
        lh, la = math.exp(p[-2] + p[-1] + ha - ad), math.exp(p[-2] + aa - hd)
        grid = np.outer(np.exp(-lh) * lh**goals / fact, np.exp(-la) * la**goals / fact)
        probs = np.array([np.tril(grid, -1).sum(), np.trace(grid), np.triu(grid, 1).sum()])
        return probs / probs.sum()


def outcome(m):
    return 0 if m[3] > m[4] else 1 if m[3] == m[4] else 2


def run(matches, cl, group, seasons, xi, ridge):
    tests = [m for m in cl if m[5] in seasons]
    rows, failed = [], 0
    for day in sorted({m[0] for m in tests}):
        model = Combined(matches, group, day, xi, ridge)
        failed += not model.converged
        counts = np.bincount([outcome(m) for m in cl if m[0] < day], minlength=3)
        for m in (m for m in tests if m[0] == day):
            known = m[1] in group and m[2] in group
            rows.append((-math.log(model.predict(m[1], m[2])[outcome(m)]),
                         -math.log(counts[outcome(m)] / counts.sum()), known))
    return np.array(rows), failed


def report(name, rows):
    diff = rows[:, 0] - rows[:, 1]
    error = diff.std(ddof=1) / math.sqrt(len(diff))
    verdict = "PASS" if diff.mean() <= -2 * error else "experimental" if diff.mean() < 0 else "FAIL"
    return (f"{name}: {len(rows)} matches, model {rows[:, 0].mean():.4f}, average "
            f"{rows[:, 1].mean():.4f}, diff {diff.mean():+.4f} (SE {error:.4f}) {verdict}")


def main():
    load_dotenv(ROOT / ".env")
    group, domestic = {}, []
    for code in LEAGUES:
        for m in load_history(code, DATA_DIR):
            group[m.home_team] = group[m.away_team] = code
            domestic.append((m.date, m.home_team, m.away_team, m.home_goals, m.away_goals, 0))
    cl = cl_matches()
    matches = domestic + cl
    scores = {}
    for xi in (0.002, 0.005):
        for ridge in (0.5, 2.0, 5.0):
            print(f"Tuning on 2024/25: xi={xi}, ridge={ridge}", flush=True)
            scores[(xi, ridge)] = run(matches, cl, group, [2024], xi, ridge)[0][:, 0].mean()
    xi, ridge = min(scores, key=scores.get)
    print("Testing 2025/26 and 2026/27...", flush=True)
    rows, failed = run(matches, cl, group, [2025, 2026], xi, ridge)
    text = "\n".join([
        f"Chosen on 2024/25: xi={xi}, ridge={ridge}. Fits not converged: {failed}",
        report("All Champions League", rows),
        report("Both teams from the top five leagues", rows[rows[:, 2] == 1]),
        report("At least one team from elsewhere", rows[rows[:, 2] == 0]),
    ])
    print(text)
    (DATA_DIR / "backtest_cl.txt").write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
