import pytest
from fastapi.testclient import TestClient

from app import config
from app.services.inbox import drop_id
from main import app

SECRET = "choices-secret-abcdefghij"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "INBOX_DB", tmp_path / "inbox.db")
    return TestClient(app)


def send(client, answer):
    return client.post("/answers", json={"inbox": drop_id(SECRET), "business": "Cafe", "answers": [answer]})


def test_choices_come_back_as_sent(client):
    answer = {
        "question": "Which style?", "answer": "Warm. Like wood", "gap": "features", "options": ["Warm", "Bold"],
        "picked": ["Warm"], "note": "Like wood", "multi": True, "looks": ["warm", "bold"],
        "sketches": [["nav", "hero"], ["nav"]], "suggested": 0,
    }
    assert send(client, answer).status_code == 200
    assert client.get(f"/inbox/{SECRET}").json()["entries"][0]["answers"] == [{**answer, "source": "", "example": "", "designs": []}]


def test_text_only_answers_still_work(client):
    assert send(client, {"question": "Q", "answer": "A"}).status_code == 200
    assert client.get(f"/inbox/{SECRET}").json()["entries"][0]["answers"][0]["options"] == []


@pytest.mark.parametrize("extra", [{"options": ["x"] * 11}, {"options": ["x" * 81]}, {"sketches": [["nav"] * 7]}, {"note": "x" * 501}])
def test_oversized_choices_are_refused(client, extra):
    assert send(client, {"question": "Q", **extra}).status_code == 422
