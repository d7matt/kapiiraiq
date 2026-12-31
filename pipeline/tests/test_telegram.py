from pipeline.telegram import format_message


def test_message_shows_kampala_time_probabilities_and_notice() -> None:
    fixture = {"home_team": "A & B", "away_team": "C", "kickoff_utc": "2027-01-01T20:00:00+00:00"}
    row = {"p_home": 0.5, "p_draw": 0.3, "p_away": 0.2, "low_data": False, "p_over_2_5": 0.4, "p_btts": 0.6}
    text = format_message([fixture], [row])
    assert "A &amp; B v C" in text
    assert "23:00" in text
    assert "Home 50% | Draw 30% | Away 20%" in text
    assert "18+" in text and "not betting advice" in text
