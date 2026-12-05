import pytest
from fastapi.testclient import TestClient

from app import config
from app.services.inbox import drop_id
from main import app

SECRET = "a" * 24
INBOX = drop_id(SECRET)


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "INBOX_DB", tmp_path / "inbox.db")
    return TestClient(app)


def test_answers_land_in_the_inbox(api):
    sent = api.post("/answers", json={"inbox": INBOX, "business": "Iron Pulse Gym", "answers": [{"question": "Pages?", "answer": "Classes"}]})
    assert sent.status_code == 200
    entries = api.get(f"/inbox/{SECRET}").json()["entries"]
    assert len(entries) == 1
    assert entries[0]["business"] == "Iron Pulse Gym"
    assert [(a["question"], a["answer"]) for a in entries[0]["answers"]] == [("Pages?", "Classes")]
    later = api.get(f"/inbox/{SECRET}", params={"since": entries[0]["created"]}).json()["entries"]
    assert later == []


def test_inboxes_are_kept_apart(api):
    api.post("/answers", json={"inbox": INBOX, "answers": [{"question": "Q", "answer": "A"}]})
    assert api.get(f"/inbox/{'b' * 24}").json()["entries"] == []


def test_bad_inbox_is_refused(api):
    assert api.post("/answers", json={"inbox": "short", "answers": [{"question": "Q", "answer": "A"}]}).status_code == 422
    assert api.get("/inbox/bad!id").status_code in (404, 422)
    assert api.post("/answers", json={"inbox": INBOX, "answers": []}).status_code == 422


def test_the_link_id_cannot_read_the_inbox(api):
    api.post("/answers", json={"inbox": INBOX, "answers": [{"question": "Q", "answer": "A"}]})
    assert api.get(f"/inbox/{INBOX}").json()["entries"] == []
    assert len(api.get(f"/inbox/{SECRET}").json()["entries"]) == 1


def test_server_gives_the_same_drop_id(api):
    assert api.get(f"/drop/{SECRET}").json() == {"drop": INBOX}
    assert api.get("/drop/short").status_code == 422
