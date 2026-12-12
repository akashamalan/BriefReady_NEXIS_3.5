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
        "readiness", "brief", "deliverables", "questions", "about", "insight", "business_name", "trade", "profile", "examples", "basic",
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


def busy_ai(monkeypatch):
    from app.services.ai import AIUnavailable

    def busy(text, context=""):
        raise AIUnavailable("The AI is busy, try the example.")

    fake_analyse(monkeypatch, busy)


def test_busy_ai_still_gives_a_basic_review(client, monkeypatch):
    busy_ai(monkeypatch)
    response = client.post("/review", json={"text": "I need a website. Make it modern."})
    assert response.status_code == 200
    body = response.json()
    assert body["basic"] is True
    assert body["items"] == []
    assert "Deadline" in body["missing"]
    assert any(word["word"] == "modern" for word in body["vague_words"])
    assert len(body["questions"]) >= 5


def test_basic_review_still_uses_the_trade_profile(client, monkeypatch):
    busy_ai(monkeypatch)
    body = client.post("/review", json={"text": "We are a bakery and want a site with our cakes and online orders."}).json()
    assert body["basic"] is True
    assert body["profile"]
    assert any(question["key"].startswith("p:") for question in body["questions"])


def test_unexpected_crash_never_shows_a_stack_trace(client, monkeypatch):
    def crash(text, context=""):
        raise RuntimeError("secret internal detail")

    fake_analyse(monkeypatch, crash)
    response = client.post("/review", json={"text": "I need a website"})
    assert response.status_code == 500
    assert "secret" not in response.text
    assert "error" in response.json()


def test_bad_input_gets_a_message_for_that_route(client):
    answer = {"question": "Which pages?", "answer": "Home", "options": ["Home"], "picked": ["Home"]}
    assert "client answers" in client.post("/mockup", json={"answers": []}).json()["error"]
    assert "do not fit in one link" in client.post("/links", json={"data": "a" * 30001}).json()["error"]
    assert "under 500 characters" in client.post("/answers", json={"inbox": "x" * 30, "answers": [{**answer, "note": "n" * 501}]}).json()["error"]
    assert "rating" in client.post("/ratings", json={"key": "x"}).json()["error"]


def test_a_long_answer_with_many_picks_and_a_full_note_is_accepted():
    from app.schemas import AnswerItem

    picks = [f"A long option the client can tap, number {n}, written out in full words" for n in range(10)]
    item = AnswerItem(question="Which?", answer=", ".join(picks) + ". " + "n" * 500, options=picks, picked=picks, note="n" * 500)
    assert len(item.answer) > 1200
