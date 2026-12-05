import json

import pytest
from fastapi.testclient import TestClient

from app import config
from app.services import links
from main import app

DATA = json.dumps({"v": 1, "q": [{"t": "Which pages?"}]})


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "INBOX_DB", tmp_path / "inbox.db")
    return TestClient(app)


def test_a_short_code_gives_the_questions_back(client):
    code = client.post("/links", json={"data": DATA}).json()["code"]
    assert len(code) == 8
    assert client.get(f"/links/{code}").json() == {"data": DATA}


def test_unknown_and_old_codes_are_gone(client, monkeypatch):
    assert client.get("/links/nothing1").status_code == 404
    code = client.post("/links", json={"data": DATA}).json()["code"]
    monkeypatch.setattr(links, "KEEP_SECONDS", -1)
    assert client.get(f"/links/{code}").status_code == 404


@pytest.mark.parametrize("data", ["not json", "[]", '{"q": []}', "x" * 30001])
def test_only_question_sets_are_stored(client, data):
    assert client.post("/links", json={"data": data}).status_code == 422
