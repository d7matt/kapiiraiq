from datetime import date, timedelta
import pytest

from pipeline.history import MatchRecord
from pipeline.model import DixonColesModel


def _make_synthetic_league() -> list[MatchRecord]:
    """Create a small synthetic 4-team league where Alpha is strong and Delta is weak."""
    start = date(2025, 1, 1)
    fixtures = [
        ("Alpha", "Beta", 3, 1),
        ("Gamma", "Delta", 2, 0),
        ("Beta", "Gamma", 1, 1),
        ("Delta", "Alpha", 0, 3),
        ("Alpha", "Gamma", 2, 0),
        ("Delta", "Beta", 0, 2),
        ("Beta", "Alpha", 0, 2),
        ("Delta", "Gamma", 1, 2),
        ("Gamma", "Beta", 1, 1),
        ("Alpha", "Delta", 4, 0),
        ("Gamma", "Alpha", 0, 2),
        ("Beta", "Delta", 3, 0),
    ]
    records: list[MatchRecord] = []
    for idx, (home, away, hg, ag) in enumerate(fixtures):
        records.append(
            MatchRecord(
                date=start + timedelta(days=idx * 3),
                home_team=home,
                away_team=away,
                home_goals=hg,
                away_goals=ag,
                season="2425",
            )
        )
    return records


def test_probabilities_sum_to_one() -> None:
    matches = _make_synthetic_league()
    pred_date = date(2025, 3, 1)
    model = DixonColesModel.fit(matches, reference_date=pred_date)
    pred = model.predict("Alpha", "Beta")

    total = pred.p_home + pred.p_draw + pred.p_away
    assert total == pytest.approx(1.0, abs=1e-9)
    assert 0.0 <= pred.p_home <= 1.0
    assert 0.0 <= pred.p_draw <= 1.0
    assert 0.0 <= pred.p_away <= 1.0
    assert 0.0 <= pred.p_over_2_5 <= 1.0
    assert 0.0 <= pred.p_btts <= 1.0
    assert pred.home_expected_goals > 0.0
    assert pred.away_expected_goals > 0.0


def test_stronger_team_gets_higher_win_probability() -> None:
    matches = _make_synthetic_league()
    pred_date = date(2025, 3, 1)
    model = DixonColesModel.fit(matches, reference_date=pred_date)

    # Alpha (strongest) vs Delta (weakest)
    pred_alpha_home = model.predict("Alpha", "Delta")
    assert pred_alpha_home.p_home > pred_alpha_home.p_away

    # Even away from home, Alpha should have a higher win probability than Delta at home
    pred_alpha_away = model.predict("Delta", "Alpha")
    assert pred_alpha_away.p_away > pred_alpha_away.p_home

    # Stronger team vs neutral Beta should have higher win prob than weaker Delta vs Beta
    alpha_vs_beta = model.predict("Alpha", "Beta")
    delta_vs_beta = model.predict("Delta", "Beta")
    assert alpha_vs_beta.p_home > delta_vs_beta.p_home


def test_same_day_and_future_results_do_not_change_prediction() -> None:
    base_matches = _make_synthetic_league()
    pred_date = date(2025, 3, 1)

    model_base = DixonColesModel.fit(base_matches, reference_date=pred_date)
    pred_base = model_base.predict("Alpha", "Beta")

    # Add/change matches on the exact prediction date AND after the prediction date
    with_same_day_and_future = list(base_matches) + [
        MatchRecord(
            date=pred_date,  # same day as prediction
            home_team="Alpha",
            away_team="Beta",
            home_goals=0,
            away_goals=9,
            season="2425",
        ),
        MatchRecord(
            date=pred_date + timedelta(days=7),  # future date
            home_team="Delta",
            away_team="Alpha",
            home_goals=8,
            away_goals=0,
            season="2425",
        ),
    ]

    model_with_future = DixonColesModel.fit(with_same_day_and_future, reference_date=pred_date)
    pred_with_future = model_with_future.predict("Alpha", "Beta")

    assert pred_with_future == pred_base


def test_low_data_flag_threshold() -> None:
    start = date(2025, 1, 1)
    # Give TeamA and TeamB 10 matches each, TeamC only 2 matches
    matches: list[MatchRecord] = []
    for i in range(10):
        matches.append(
            MatchRecord(
                date=start + timedelta(days=i),
                home_team="TeamA" if i % 2 == 0 else "TeamB",
                away_team="TeamB" if i % 2 == 0 else "TeamA",
                home_goals=1,
                away_goals=1,
                season="2425",
            )
        )
    matches.append(
        MatchRecord(
            date=start + timedelta(days=11),
            home_team="TeamC",
            away_team="TeamA",
            home_goals=0,
            away_goals=2,
            season="2425",
        )
    )

    model = DixonColesModel.fit(matches, reference_date=start + timedelta(days=20))
    assert model.predict("TeamA", "TeamB").low_data is False
    assert model.predict("TeamA", "TeamC").low_data is True
    assert model.predict("TeamC", "TeamB").low_data is True
    assert model.predict("TeamA", "UnseenTeam").low_data is True
