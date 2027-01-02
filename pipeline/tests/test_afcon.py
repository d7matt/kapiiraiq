import numpy as np

from pipeline.afcon import FIRST_ID, match_row, prediction_row

ROW = {"group": "A", "number": "1", "date": "2027-06-19", "time_kampala": "19:00", "home": "Uganda",
       "away": "Mali", "neutral": "no", "home_goals": "", "away_goals": ""}


def test_fixture_becomes_a_match_and_a_result_finishes_it():
    match = match_row(ROW)
    assert match["id"] == FIRST_ID + 1 and match["status"] == "TIMED"
    assert match["matchday"] == 1 and match_row({**ROW, "group": ""})["matchday"] is None
    assert match["kickoff_utc"] == "2027-06-19T16:00:00+00:00"
    assert match_row({**ROW, "home_goals": "0", "away_goals": "0"})["status"] == "FINISHED"


def test_prediction_chances_add_up():
    model = ({"Uganda": 0, "Mali": 1}, np.zeros(7))
    row = prediction_row(match_row(ROW), model, neutral=False)
    assert abs(row["p_home"] + row["p_draw"] + row["p_away"] - 1) < 1e-9
    assert row["p_over_1_5"] > row["p_over_2_5"]
