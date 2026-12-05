import pytest
from fastapi.testclient import TestClient

from app import config
from app.services import pipeline, research
from app.services.inbox import drop_id
from app.services.trades import find_trade, load_trades
from main import app

SECRET = "n" * 24


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "INBOX_DB", tmp_path / "inbox.db")
    return TestClient(app)


def test_notes_sit_beside_the_answers_without_changing_them(api):
    entry = api.post("/answers", json={"inbox": drop_id(SECRET), "answers": [{"question": "Pages?", "answer": "Menu"}]}).json()
    assert api.put(f"/inbox/{SECRET}/{entry['id']}/notes", json={"notes": ["Only 3 pages"]}).status_code == 200
    saved = api.get(f"/inbox/{SECRET}").json()["entries"][0]
    assert saved["notes"] == ["Only 3 pages"] and saved["answers"][0]["answer"] == "Menu"


def test_only_the_owner_can_add_notes(api):
    entry = api.post("/answers", json={"inbox": drop_id(SECRET), "answers": [{"question": "Q", "answer": "A"}]}).json()
    assert api.put(f"/inbox/{'z' * 24}/{entry['id']}/notes", json={"notes": ["x"]}).status_code == 404


def test_the_library_covers_many_trades():
    assert len(load_trades()) >= 45
    assert find_trade("I need a site for my tailoring shop")[0] == "tailoring shop"
    assert find_trade("We are packers and movers")[0] == "packers and movers"
    assert find_trade("I need a website") == ("", [])


def test_library_questions_appear_when_the_ai_cannot_write(monkeypatch):
    monkeypatch.setattr(pipeline, "analyse", lambda text, context="": {"business_type": "other", "items": []})
    result = pipeline.run_review("I need a website for my car wash")
    assert result.questions[0].text == "Which services do you offer?"


def test_search_failures_are_ignored(monkeypatch):
    def broken(key, trade):
        raise TimeoutError

    monkeypatch.setattr(config, "AI_KEYS", ["gsk_test"])
    monkeypatch.setattr(research, "search", broken)
    assert research.research_trade("rare trade") == ""
    assert research.research_trade("") == ""
