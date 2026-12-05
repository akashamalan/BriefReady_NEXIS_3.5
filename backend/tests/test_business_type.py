from app.services import pipeline


def fake_analyse(monkeypatch, business_type):
    monkeypatch.setattr(pipeline, "analyse", lambda text, context="": {"business_type": business_type, "items": []})


def question_texts(body):
    return [question["text"] for question in body["questions"]]


def test_chosen_business_type_wins_over_the_ai_guess(client, monkeypatch):
    fake_analyse(monkeypatch, "other")
    body = client.post("/review", json={"text": "I need a website", "business_type": "cafe"}).json()
    assert body["business_type"] == "cafe"


def test_chosen_type_brings_its_own_questions(client, monkeypatch):
    fake_analyse(monkeypatch, "other")
    plain = client.post("/review", json={"text": "I need a website"}).json()
    cafe = client.post("/review", json={"text": "I need a website", "business_type": "cafe"}).json()
    assert len(question_texts(cafe)) > len(question_texts(plain))


def test_without_a_choice_the_ai_guess_is_used(client, monkeypatch):
    fake_analyse(monkeypatch, "salon")
    body = client.post("/review", json={"text": "I need a website"}).json()
    assert body["business_type"] == "salon"


def test_unknown_business_type_is_refused(client):
    response = client.post("/review", json={"text": "I need a website", "business_type": "spaceship"})
    assert response.status_code == 422
    assert "error" in response.json()
