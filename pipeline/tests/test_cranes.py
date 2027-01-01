from datetime import date, datetime, timezone

from pipeline.cranes import due, finished, kickoff, missing_time


def row(day, time):
    return {"date": day, "time_kampala": time}


def test_a_result_needs_both_scores():
    full = {"home_goals": "0", "away_goals": "2"}
    assert finished([full, {"home_goals": "1", "away_goals": ""}]) == [full]


def test_kampala_time_is_stored_as_utc():
    assert kickoff(row("2027-03-24", "16:00")) == datetime(2027, 3, 24, 13, tzinfo=timezone.utc)


def test_only_matches_within_two_days_and_before_kickoff_are_due():
    now = datetime(2027, 3, 23, tzinfo=timezone.utc)
    soon = row("2027-03-24", "16:00")
    rows = [soon, row("2027-03-28", "16:00"), row("2027-03-22", "16:00"), row("2027-03-24", "")]
    assert due(rows, now) == [soon]
    assert missing_time(rows, date(2027, 3, 23)) == [rows[3]]
