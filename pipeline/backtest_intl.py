"""Back-test of a national-team model on Africa Cup of Nations finals. Publishes nothing.

Data: results.csv from github.com/martj42/international_results (CC0).
Run: python -m pipeline.backtest_intl path/to/results.csv
Scores in the data include extra time.
"""
import csv
import sys
from datetime import date, timedelta

import numpy as np
from scipy.optimize import minimize
from scipy.stats import poisson

FINALS = "African Cup of Nations"
QUALIFIERS = "African Cup of Nations qualification"
EDITIONS = {  # name: (first day, last day)
    "2019": (date(2019, 6, 1), date(2019, 7, 31)),
    "2021": (date(2022, 1, 1), date(2022, 2, 28)),
    "2023": (date(2024, 1, 1), date(2024, 2, 28)),
    "2025": (date(2025, 12, 1), date(2026, 1, 31)),
}
WINDOW_DAYS = 8 * 365


def load(path):
    with open(path, encoding="utf-8") as file:
        return [
            {
                "date": date.fromisoformat(r["date"]),
                "home": r["home_team"], "away": r["away_team"],
                "hg": int(r["home_score"]), "ag": int(r["away_score"]),
                "tournament": r["tournament"], "neutral": r["neutral"] == "TRUE",
            }
            for r in csv.DictReader(file)
            if r["home_score"].isdigit() and r["away_score"].isdigit()
        ]


def objective(theta, h, a, hg, ag, at_home, w, n, ridge):
    """Negative weighted Dixon-Coles log likelihood and its gradient."""
    att, dfn = theta[:n], theta[n:2 * n]
    adv, base, rho = theta[2 * n:]
    lam = np.exp(np.clip(base + att[h] + dfn[a] + adv * at_home, -5, 3))
    mu = np.exp(np.clip(base + att[a] + dfn[h], -5, 3))
    tau, dl, dm, dr = (np.ones_like(lam), np.zeros_like(lam), np.zeros_like(lam), np.zeros_like(lam))
    for mask, value, d_lam, d_mu, d_rho in (
        ((hg == 0) & (ag == 0), 1 - lam * mu * rho, -mu * rho, -lam * rho, -lam * mu),
        ((hg == 1) & (ag == 0), 1 + mu * rho, 0 * lam, rho + 0 * mu, mu),
        ((hg == 0) & (ag == 1), 1 + lam * rho, rho + 0 * lam, 0 * mu, lam),
        ((hg == 1) & (ag == 1), 1 - rho + 0 * lam, 0 * lam, 0 * mu, -1 + 0 * lam),
    ):
        tau[mask], dl[mask], dm[mask], dr[mask] = value[mask], d_lam[mask], d_mu[mask], d_rho[mask]
    tau = np.maximum(tau, 1e-10)
    ll = np.sum(w * (hg * np.log(lam) - lam + ag * np.log(mu) - mu + np.log(tau)))
    # Derivatives with respect to log lambda and log mu.
    gl = w * (hg - lam + lam * dl / tau)
    gm = w * (ag - mu + mu * dm / tau)
    grad = np.concatenate([
        np.bincount(h, gl, n) + np.bincount(a, gm, n),
        np.bincount(a, gl, n) + np.bincount(h, gm, n),
        [np.sum(gl * at_home), np.sum(gl + gm), np.sum(w * dr / tau)],
    ])
    grad[:2 * n] -= 2 * ridge * theta[:2 * n]
    return -ll + ridge * np.sum(theta[:2 * n] ** 2), -grad


def fit(matches, reference, xi, ridge, friendly):
    train = [m for m in matches if reference - timedelta(WINDOW_DAYS) <= m["date"] < reference]
    teams = sorted({m["home"] for m in train} | {m["away"] for m in train})
    index = {t: i for i, t in enumerate(teams)}
    n = len(teams)
    column = lambda key: np.array([m[key] for m in train])
    h = np.array([index[m["home"]] for m in train])
    a = np.array([index[m["away"]] for m in train])
    age = np.array([(reference - m["date"]).days for m in train])
    w = np.exp(-xi * age) * np.where(column("tournament") == "Friendly", friendly, 1.0)
    args = (h, a, column("hg").astype(float), column("ag").astype(float),
            (~column("neutral")).astype(float), w, n, ridge)
    start = np.zeros(2 * n + 3)
    bounds = [(-3, 3)] * (2 * n) + [(-1, 1), (-2, 2), (-0.15, 0.15)]
    theta = minimize(objective, start, args=args, jac=True, method="L-BFGS-B",
                     bounds=bounds, options={"maxiter": 1000}).x
    return index, theta


def score_grid(model, match):
    """Chance of each score (home goals down, away goals across) and expected goals."""
    index, theta = model
    n = len(index)
    adv, base, rho = theta[2 * n:]
    att = lambda t: theta[index[t]] if t in index else 0.0
    dfn = lambda t: theta[n + index[t]] if t in index else 0.0
    lam = np.exp(base + att(match["home"]) + dfn(match["away"]) + adv * (not match["neutral"]))
    mu = np.exp(base + att(match["away"]) + dfn(match["home"]))
    goals = np.arange(11)
    grid = np.outer(poisson.pmf(goals, lam), poisson.pmf(goals, mu))
    grid[0, 0] *= 1 - lam * mu * rho
    grid[1, 0] *= 1 + mu * rho
    grid[0, 1] *= 1 + lam * rho
    grid[1, 1] *= 1 - rho
    grid /= grid.sum()
    return grid, float(lam), float(mu)


def probabilities(model, match):
    grid = score_grid(model, match)[0]
    return np.array([np.tril(grid, -1).sum(), np.trace(grid), np.triu(grid, 1).sum()])


def outcome(m):
    return 0 if m["hg"] > m["ag"] else 1 if m["hg"] == m["ag"] else 2


def average(history, match):
    """Simple average from earlier finals since 2000. Neutral matches have no real home side."""
    past = [m for m in history if m["neutral"] == match["neutral"]]
    counts = np.bincount([outcome(m) for m in past], minlength=3) + 1.0
    p = counts / counts.sum()
    if match["neutral"]:
        p = np.array([(p[0] + p[2]) / 2, p[1], (p[0] + p[2]) / 2])
    return p


def predict_all(matches, targets, params, gap_days):
    model, fitted, out = None, None, []
    for m in targets:
        if fitted is None or (m["date"] - fitted).days >= gap_days:
            fitted = m["date"]
            model = fit(matches, fitted, *params)
        out.append(probabilities(model, m))
    return np.array(out)


def log_losses(p, targets):
    return np.array([-np.log(max(p[i, outcome(m)], 1e-12)) for i, m in enumerate(targets)])


def brier(p, targets):
    return np.mean([np.sum((p[i] - np.eye(3)[outcome(m)]) ** 2) for i, m in enumerate(targets)])


def main(path):
    matches = sorted(load(path), key=lambda m: m["date"])

    # Settings are chosen on qualifiers played before the first tested tournament.
    tuning = [m for m in matches
              if m["tournament"] == QUALIFIERS and date(2015, 1, 1) <= m["date"] < date(2019, 6, 1)]
    grid = [(xi, ridge, friendly) for xi in (0.0005, 0.001, 0.002)
            for ridge in (0.5, 1.0, 2.0, 4.0) for friendly in (0.5, 1.0)]
    scores = [log_losses(predict_all(matches, tuning, p, 90), tuning).mean() for p in grid]
    best = grid[int(np.argmin(scores))]
    print(f"Tuned on {len(tuning)} qualifiers: xi={best[0]} ridge={best[1]} friendly weight={best[2]}")

    finals = [m for m in matches if m["tournament"] == FINALS and m["date"] >= date(2000, 1, 1)]
    model_p, base_p, tested = [], [], []
    print(f"\n{'AFCON':8}{'games':>6}{'model':>9}{'average':>9}")
    for name, (first, last) in EDITIONS.items():
        games = [m for m in finals if first <= m["date"] <= last]
        history = [m for m in finals if m["date"] < first]
        p = predict_all(matches, games, best, 1)
        b = np.array([average(history, m) for m in games])
        print(f"{name:8}{len(games):6}{log_losses(p, games).mean():9.4f}{log_losses(b, games).mean():9.4f}")
        model_p.extend(p)
        base_p.extend(b)
        tested.extend(games)

    model_p, base_p = np.array(model_p), np.array(base_p)
    ml, bl = log_losses(model_p, tested), log_losses(base_p, tested)
    rng = np.random.default_rng(1)
    gaps = [(bl - ml)[rng.integers(0, len(ml), len(ml))].mean() for _ in range(10000)]
    low, high = np.percentile(gaps, [2.5, 97.5])
    top = np.mean([np.argmax(p) == outcome(m) for p, m in zip(model_p, tested)])
    print(f"\nAll {len(tested)} games. Log loss: model {ml.mean():.4f}, average {bl.mean():.4f}")
    print(f"Brier: model {brier(model_p, tested):.4f}, average {brier(base_p, tested):.4f}")
    print(f"Top pick right: {top:.0%}")
    print(f"Model's log loss advantage: {(bl - ml).mean():.4f} (95% range {low:.4f} to {high:.4f})")


if __name__ == "__main__":
    main(sys.argv[1])
