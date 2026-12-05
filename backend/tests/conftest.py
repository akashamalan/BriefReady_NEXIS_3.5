import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture(autouse=True)
def local_storage_and_fresh_limits(monkeypatch):
    """Tests never touch a real database, and each starts with no request counts."""
    from app import config
    from app.services import limits

    monkeypatch.setattr(config, "MONGODB_URI", "")
    limits._memory.clear()


@pytest.fixture(autouse=True)
def no_network_extras(monkeypatch):
    """Keep tests off the network: no website fetches and no question rewrite."""
    from app.services import pipeline

    monkeypatch.setattr(pipeline, "read_website", lambda url: "")
    monkeypatch.setattr(pipeline, "write_questions", lambda text, context, questions: None)
    monkeypatch.setattr(pipeline, "research_trade", lambda trade: "")
