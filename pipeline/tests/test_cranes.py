from datetime import date, datetime, timezone

from pipeline.cranes import due, kickoff, missing_time


def row(day, time):
    return {"date": day, "time_kampala": time}


def test_kampala_time_is_stored_as_utc():
    assert kickoff(row("2027-03-24", "16:00")) == datetime(2027, 3, 24, 13, tzinfo=timezone.utc)


def test_only_matches_within_two_days_and_before_kickoff_are_due():
    now = datetime(2027, 3, 23, tzinfo=timezone.utc)
    soon = row("2027-03-24", "16:00")
    rows = [soon, row("2027-03-28", "16:00"), row("2027-03-22", "16:00"), row("2027-03-24", "")]
    assert due(rows, now) == [soon]
    assert missing_time(rows, date(2027, 3, 23)) == [rows[3]]
