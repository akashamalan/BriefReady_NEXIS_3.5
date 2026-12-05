import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture(autouse=True)
def no_network_extras(monkeypatch):
    """Keep tests off the network: no website fetches and no question rewrite."""
    from app.services import pipeline

    monkeypatch.setattr(pipeline, "read_website", lambda url: "")
    monkeypatch.setattr(pipeline, "write_questions", lambda text, context, questions: None)
