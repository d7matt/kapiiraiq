from collections import Counter
from dataclasses import dataclass
from datetime import date
import numpy as np
from scipy.optimize import minimize
from scipy.stats import poisson

from pipeline.history import MatchRecord

DEFAULT_RIDGE = 0.05
DEFAULT_XI = 0.002
MAX_GOALS = 10
LOW_DATA_MATCH_THRESHOLD = 10


@dataclass(frozen=True)
class Prediction:
    home_expected_goals: float
    away_expected_goals: float
    p_home: float
    p_draw: float
    p_away: float
    p_over_2_5: float
    p_btts: float
    low_data: bool


class DixonColesModel:
    def __init__(
        self,
        attack: dict[str, float],
        defence: dict[str, float],
        home_adv: float,
        base_rate: float,
        rho: float,
        team_match_counts: dict[str, int],
        xi: float,
        ridge: float,
    ) -> None:
        self.attack = attack
        self.defence = defence
        self.home_adv = home_adv
        self.base_rate = base_rate
        self.rho = rho
        self.team_match_counts = team_match_counts
        self.xi = xi
        self.ridge = ridge

    @classmethod
    def fit(
        cls,
        matches: list[MatchRecord],
        reference_date: date,
        xi: float = DEFAULT_XI,
        ridge: float = DEFAULT_RIDGE,
    ) -> "DixonColesModel":
        train_matches = [m for m in matches if m.date < reference_date]
        if not train_matches:
            raise ValueError(f"No training matches available before {reference_date}.")

        teams = sorted({m.home_team for m in train_matches} | {m.away_team for m in train_matches})
        team_to_idx = {team: idx for idx, team in enumerate(teams)}
        n_teams = len(teams)

        team_counts: Counter[str] = Counter()
        home_idx = np.empty(len(train_matches), dtype=np.int64)
        away_idx = np.empty(len(train_matches), dtype=np.int64)
        home_goals = np.empty(len(train_matches), dtype=np.float64)
        away_goals = np.empty(len(train_matches), dtype=np.float64)
        weights = np.empty(len(train_matches), dtype=np.float64)

        for i, m in enumerate(train_matches):
            team_counts[m.home_team] += 1
            team_counts[m.away_team] += 1
            home_idx[i] = team_to_idx[m.home_team]
            away_idx[i] = team_to_idx[m.away_team]
            home_goals[i] = m.home_goals
            away_goals[i] = m.away_goals
            days_ago = (reference_date - m.date).days
            weights[i] = np.exp(-xi * days_ago)

        is_00 = (home_goals == 0) & (away_goals == 0)
        is_10 = (home_goals == 1) & (away_goals == 0)
        is_01 = (home_goals == 0) & (away_goals == 1)
        is_11 = (home_goals == 1) & (away_goals == 1)

        avg_away = max(float(np.average(away_goals, weights=weights)), 0.1)
        avg_home = max(float(np.average(home_goals, weights=weights)), 0.1)
        init_base = float(np.log(avg_away))
        init_home_adv = float(np.log(avg_home / avg_away))

        # theta = [attack (N), defence (N), home_adv, base_rate, rho]
        x0 = np.zeros(2 * n_teams + 3, dtype=np.float64)
        x0[2 * n_teams] = init_home_adv
        x0[2 * n_teams + 1] = init_base
        x0[2 * n_teams + 2] = 0.0

        bounds = (
            [(-3.0, 3.0)] * (2 * n_teams)
            + [(-2.0, 2.0), (-2.0, 2.0), (-0.35, 0.35)]
        )

        def neg_log_likelihood(theta: np.ndarray) -> float:
            att = theta[:n_teams]
            defn = theta[n_teams : 2 * n_teams]
            h_adv = theta[2 * n_teams]
            b_rate = theta[2 * n_teams + 1]
            rho = theta[2 * n_teams + 2]

            log_lam = np.clip(b_rate + att[home_idx] + defn[away_idx] + h_adv, -5.0, 5.0)
            log_mu = np.clip(b_rate + att[away_idx] + defn[home_idx], -5.0, 5.0)
            lam = np.exp(log_lam)
            mu = np.exp(log_mu)

            tau = np.ones_like(lam)
            tau[is_00] = 1.0 - lam[is_00] * mu[is_00] * rho
            tau[is_10] = 1.0 + mu[is_10] * rho
            tau[is_01] = 1.0 + lam[is_01] * rho
            tau[is_11] = 1.0 - rho

            if np.any(tau <= 1e-12):
                invalid = np.maximum(1e-12 - tau, 0.0)
                return 1e9 + float(np.sum(invalid)) * 1e6

            log_pois = home_goals * log_lam - lam + away_goals * log_mu - mu
            ll = np.sum(weights * (log_pois + np.log(tau)))
            penalty = ridge * float(np.sum(att ** 2) + np.sum(defn ** 2))
            return -float(ll) + penalty

        result = minimize(
            neg_log_likelihood,
            x0,
            method="L-BFGS-B",
            bounds=bounds,
            options={"maxiter": 500, "ftol": 1e-9},
        )
        theta_opt = result.x

        attack_map = {team: float(theta_opt[idx]) for team, idx in team_to_idx.items()}
        defence_map = {team: float(theta_opt[n_teams + idx]) for team, idx in team_to_idx.items()}
        home_adv_opt = float(theta_opt[2 * n_teams])
        base_rate_opt = float(theta_opt[2 * n_teams + 1])
        rho_opt = float(theta_opt[2 * n_teams + 2])

        return cls(
            attack=attack_map,
            defence=defence_map,
            home_adv=home_adv_opt,
            base_rate=base_rate_opt,
            rho=rho_opt,
            team_match_counts=dict(team_counts),
            xi=xi,
            ridge=ridge,
        )

    def predict(self, home_team: str, away_team: str) -> Prediction:
        att_h = self.attack.get(home_team, 0.0)
        def_h = self.defence.get(home_team, 0.0)
        att_a = self.attack.get(away_team, 0.0)
        def_a = self.defence.get(away_team, 0.0)

        home_eg = float(np.exp(np.clip(self.base_rate + att_h + def_a + self.home_adv, -5.0, 5.0)))
        away_eg = float(np.exp(np.clip(self.base_rate + att_a + def_h, -5.0, 5.0)))

        goals = np.arange(0, MAX_GOALS + 1)
        p_h = poisson.pmf(goals, home_eg)
        p_a = poisson.pmf(goals, away_eg)
        grid = np.outer(p_h, p_a)

        grid[0, 0] *= max(0.0, 1.0 - home_eg * away_eg * self.rho)
        grid[1, 0] *= max(0.0, 1.0 + away_eg * self.rho)
        grid[0, 1] *= max(0.0, 1.0 + home_eg * self.rho)
        grid[1, 1] *= max(0.0, 1.0 - self.rho)

        total = float(grid.sum())
        if total <= 0.0:
            grid = np.outer(p_h, p_a)
            total = float(grid.sum())
        grid /= total

        p_home = float(np.sum(np.tril(grid, k=-1)))
        p_draw = float(np.trace(grid))
        p_away = float(np.sum(np.triu(grid, k=1)))

        goal_totals = goals[:, None] + goals[None, :]
        p_over_2_5 = float(np.sum(grid[goal_totals > 2]))
        p_btts = float(np.sum(grid[1:, 1:]))

        low_data = (
            self.team_match_counts.get(home_team, 0) < LOW_DATA_MATCH_THRESHOLD
            or self.team_match_counts.get(away_team, 0) < LOW_DATA_MATCH_THRESHOLD
        )

        return Prediction(
            home_expected_goals=home_eg,
            away_expected_goals=away_eg,
            p_home=p_home,
            p_draw=p_draw,
            p_away=p_away,
            p_over_2_5=p_over_2_5,
            p_btts=p_btts,
            low_data=low_data,
        )
