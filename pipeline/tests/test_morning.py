from pipeline.morning import card


def test_card_shows_kampala_time_and_escapes_names():
    row = {"kickoff_utc": "2027-01-02T12:30:00+00:00", "p_home": 0.5, "p_draw": 0.3, "p_away": 0.2,
           "matches": {"home_team": "A & B FC", "away_team": "AFC Town"}}
    assert "15:30 A &amp; B v Town: 50 / 30 / 20" in card([row])
