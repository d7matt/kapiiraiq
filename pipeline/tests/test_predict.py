from types import SimpleNamespace

import pytest

from pipeline.predict import TEAM_NAMES, team_name

MODEL = SimpleNamespace(attack={name: 0.0 for name in TEAM_NAMES.values()})


def test_team_names_are_unique() -> None:
    assert len(set(TEAM_NAMES.values())) == len(TEAM_NAMES) == 96


def test_known_team_is_mapped() -> None:
    assert team_name(66, "Manchester United FC", MODEL) == "Man United"


def test_unknown_team_fails_loudly() -> None:
    with pytest.raises(ValueError):
        team_name(999999, "New FC", MODEL)


def test_team_without_history_fails_loudly() -> None:
    with pytest.raises(ValueError):
        team_name(57, "Arsenal FC", SimpleNamespace(attack={}))

