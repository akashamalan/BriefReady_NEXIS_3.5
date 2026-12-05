import pytest
from fastapi.testclient import TestClient

from app import config
from app.services import saved
from app.services.inbox import drop_id
from main import app

SECRET = "a" * 24
REVIEW = {"inbox": SECRET, "id": "review-1", "business": "Cafe", "message": "Hi", "brief": "Brief", "questions": ["Pages?"]}


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "INBOX_DB", tmp_path / "inbox.db")
    return TestClient(app)


def reviews(api, secret=SECRET):
    return api.get(f"/saved/{secret}").json()["reviews"]


def test_a_review_is_saved_and_edits_replace_it(api):
    assert api.post("/reviews", json=REVIEW).status_code == 200
    api.post("/reviews", json={**REVIEW, "brief": "Edited"})
    assert [(r["id"], r["brief"], r["questions"]) for r in reviews(api)] == [("review-1", "Edited", ["Pages?"])]


def test_a_client_link_id_cannot_read_or_delete(api):
    api.post("/reviews", json=REVIEW)
    assert reviews(api, drop_id(SECRET)) == []
    api.delete(f"/saved/{drop_id(SECRET)}/review-1")
    assert len(reviews(api)) == 1


def test_a_review_can_be_deleted(api):
    api.post("/reviews", json=REVIEW)
    assert api.delete(f"/saved/{SECRET}/review-1").json() == {"deleted": True}
    assert reviews(api) == []


def test_only_the_newest_reviews_are_kept(api, monkeypatch):
    monkeypatch.setattr(saved, "MAX_PER_INBOX", 2)
    for number in range(3):
        api.post("/reviews", json={**REVIEW, "id": f"review-{number}"})
    assert [r["id"] for r in reviews(api)] == ["review-2", "review-1"]


def test_bad_requests_are_refused(api):
    assert api.post("/reviews", json={**REVIEW, "inbox": "short"}).status_code == 422
    assert api.post("/reviews", json={**REVIEW, "id": "no spaces allowed"}).status_code == 422
    assert api.get("/saved/short").status_code == 422


def test_database_check_says_when_none_is_set(api):
    assert api.get("/health/database").json() == {"database": "not set"}


def test_database_check_never_shows_the_address(api, monkeypatch):
    from app.services import database

    monkeypatch.setattr(config, "MONGODB_URI", "mongodb://user:hunter2@nowhere")
    monkeypatch.setattr(database, "get_database", lambda: (_ for _ in ()).throw(ValueError("hunter2")))
    assert api.get("/health/database").json() == {"database": "ValueError"}
