"""Over 3.5 goals probability, using the settings chosen on season 2425."""
import math
from datetime import date

import numpy as np

from pipeline.history import load_all_seasons
from pipeline.model import DixonColesModel
from pipeline.tune_goals import happened, load_shots, mix_shots

RIDGE, XI, SHOT_SHARE, MODEL_WEIGHT = 3.0, 0.002, 1.0, 0.5


def over35_probabilities(history, today, pairs):
    """One probability for each (home, away) pair."""
    past = [m for m in history if m.date < today]
    shots = load_shots(sorted({m.season for m in past}))
    if not shots:
        raise ValueError("No shots on target data, so Over 3.5 cannot be calculated.")
    average = float(np.mean([happened(m)[1] for m in past]))
    model = DixonColesModel.fit(mix_shots(past, shots, SHOT_SHARE), today, xi=XI, ridge=RIDGE)
    results = []
    for home, away in pairs:
        p = model.predict(home, away)
        mean = p.home_expected_goals + p.away_expected_goals
        over35 = 1 - math.exp(-mean) * (1 + mean + mean**2 / 2 + mean**3 / 6)
        results.append(MODEL_WEIGHT * over35 + (1 - MODEL_WEIGHT) * average)
    return results


if __name__ == "__main__":
    pairs = [("Arsenal", "Ipswich"), ("Leeds", "Everton")]
    for pair, p in zip(pairs, over35_probabilities(load_all_seasons(download=True), date.today(), pairs)):
        print(f"{pair[0]} v {pair[1]}: over 3.5 goals {p:.0%}")
