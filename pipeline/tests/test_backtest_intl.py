import numpy as np
from scipy.optimize import check_grad

from pipeline.backtest_intl import objective, probabilities


def test_gradient_matches_the_likelihood():
    rng = np.random.default_rng(0)
    n, games = 4, 60
    h = rng.integers(0, n, games)
    a = (h + 1 + rng.integers(0, n - 1, games)) % n
    args = (h, a, rng.integers(0, 4, games).astype(float), rng.integers(0, 4, games).astype(float),
            rng.integers(0, 2, games).astype(float), rng.random(games), n, 1.0)
    theta = rng.normal(0, 0.1, 2 * n + 3)
    theta[-1] = 0.05
    error = check_grad(lambda t: objective(t, *args)[0], lambda t: objective(t, *args)[1], theta)
    assert error < 1e-4


def test_neutral_ground_gives_no_home_advantage():
    model = ({"A": 0, "B": 1}, np.array([0, 0, 0, 0, 0.4, 0.0, 0.0]))
    neutral = probabilities(model, {"home": "A", "away": "B", "neutral": True})
    at_home = probabilities(model, {"home": "A", "away": "B", "neutral": False})
    assert abs(neutral[0] - neutral[2]) < 1e-9
    assert at_home[0] > at_home[2]
    assert abs(neutral.sum() - 1) < 1e-9
