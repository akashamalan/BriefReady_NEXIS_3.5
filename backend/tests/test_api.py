def test_health_says_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_api_health_says_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_old_ask_endpoint_is_gone(client):
    assert client.post("/ask", json={"text": "hi"}).status_code == 404


def fake_analyse(monkeypatch, answer):
    from app.services import pipeline

    monkeypatch.setattr(pipeline, "analyse", answer)


def test_review_returns_the_full_shape(client, monkeypatch):
    fake_analyse(monkeypatch, lambda text, context="": {"business_type": "other", "items": []})
    body = client.post("/review", json={"text": "hello 👋🏽 🚀"}).json()
    assert set(body) == {
        "business_type", "items", "dropped_count", "missing", "vague_words",
        "readiness", "brief", "deliverables", "questions", "about", "insight", "business_name", "trade", "profile", "examples",
    }
    assert body["readiness"] == "0 of 10 decisions confirmed"


def test_empty_message_gets_a_clear_error(client):
    response = client.post("/review", json={"text": "   "})
    assert response.status_code == 422
    assert response.json() == {"error": "Paste the client's message first."}


def test_wrong_body_gets_a_clear_error(client):
    response = client.post("/review", json={"message": "hi"})
    assert response.status_code == 422
    assert "message" in response.json()["error"]


def test_busy_ai_gets_the_busy_message(client, monkeypatch):
    from app.services.ai import AIUnavailable

    def busy(text, context=""):
        raise AIUnavailable("The AI is busy, try the example.")

    fake_analyse(monkeypatch, busy)
    response = client.post("/review", json={"text": "I need a website"})
    assert response.status_code == 503
    assert response.json() == {"error": "The AI is busy, try the example."}


def test_unexpected_crash_never_shows_a_stack_trace(client, monkeypatch):
    def crash(text, context=""):
        raise RuntimeError("secret internal detail")

    fake_analyse(monkeypatch, crash)
    response = client.post("/review", json={"text": "I need a website"})
    assert response.status_code == 500
    assert "secret" not in response.text
    assert "error" in response.json()
