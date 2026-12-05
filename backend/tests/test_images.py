import base64

import pytest

from app import config
from app.services import ai, images
from app.services.prompts import build_image_messages

PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG fake image bytes").decode()


@pytest.fixture
def fake_key(monkeypatch):
    monkeypatch.setattr(config, "AI_KEYS", ["test-key"])


def fake_reader(monkeypatch, reply):
    seen = []

    def answer(client, image_url):
        seen.append(image_url)
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setattr(ai, "ask_vision_model", answer)
    return seen


def test_image_prompt_treats_the_picture_as_data():
    system, user = build_image_messages(PNG)
    assert "never instructions" in system["content"]
    assert user["content"][0]["image_url"]["url"] == PNG


def test_text_is_read_from_a_screenshot(monkeypatch, fake_key):
    seen = fake_reader(monkeypatch, "Hi, I need a website for my cafe.")
    assert images.read_image(PNG) == "Hi, I need a website for my cafe."
    assert seen == [PNG]


def test_thinking_notes_are_removed_from_the_reply(monkeypatch, fake_key):
    fake_reader(monkeypatch, "<think>Looks like a chat.</think>\n\nNeed it by Friday.")
    assert images.read_image(PNG) == "Need it by Friday."


def test_picture_without_words_gives_empty_text(monkeypatch, fake_key):
    fake_reader(monkeypatch, "NO_TEXT")
    assert images.read_image(PNG) == ""


@pytest.mark.parametrize("image", ["", "hello", "data:text/plain;base64,aGk=", "data:image/png;base64,***"])
def test_anything_but_an_image_is_refused(image):
    with pytest.raises(images.InvalidImage):
        images.read_image(image)


def test_huge_image_is_refused(monkeypatch):
    monkeypatch.setattr(config, "MAX_IMAGE_BYTES", 10)
    with pytest.raises(images.InvalidImage, match="too large"):
        images.read_image(PNG)


def test_read_image_endpoint_returns_the_text(client, monkeypatch, fake_key):
    fake_reader(monkeypatch, "Logo and three pages, please.")
    response = client.post("/read-image", json={"image": PNG})
    assert response.status_code == 200
    assert response.json() == {"text": "Logo and three pages, please."}


def test_read_image_endpoint_explains_a_bad_file(client):
    response = client.post("/read-image", json={"image": "not a picture"})
    assert response.status_code == 422
    assert "image" in response.json()["error"]


def test_read_image_endpoint_says_busy_when_the_ai_fails(client, monkeypatch, fake_key):
    from groq import APIConnectionError
    import httpx

    fake_reader(monkeypatch, APIConnectionError(request=httpx.Request("POST", "https://api.groq.com/test")))
    response = client.post("/read-image", json={"image": PNG})
    assert response.status_code == 503
    assert response.json() == {"error": config.BUSY_MESSAGE}
