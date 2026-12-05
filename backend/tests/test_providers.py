import json

import httpx
import pytest
from groq import APIConnectionError, RateLimitError

from app import config
from app.services import ai, keys, providers

REQUEST = httpx.Request("POST", "https://api.groq.com/test")
GOOD_REPLY = json.dumps({"business_type": "cafe", "items": []})
GROQ_KEY, GOOGLE_KEY, ROUTER_KEY = "gsk_test", "AQ.test", "sk-or-test"


@pytest.fixture
def three_keys(monkeypatch):
    monkeypatch.setattr(config, "AI_KEYS", [ROUTER_KEY, GOOGLE_KEY, GROQ_KEY])
    monkeypatch.setattr(keys, "pool", keys.KeyPool())
    monkeypatch.setattr(ai, "_clients", {})


def fake_groq(monkeypatch, result):
    """Replace the model call for Groq only; backup clients still go through ai.create."""
    real = ai.ask_model

    def answer(client, text, context=""):
        if isinstance(client, providers.BackupClient):
            return real(client, text, context)
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(ai, "ask_model", answer)


def fake_web(monkeypatch, answers):
    """answers: model name -> (status, content)."""
    asked = []

    def post(url, headers, json, timeout):
        asked.append((url, json["model"]))
        status, content = answers.get(json["model"], (200, GOOD_REPLY))
        body = {"choices": [{"message": {"content": content}}]}
        return httpx.Response(status, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(providers.httpx, "post", post)
    return asked


def limited():
    return RateLimitError("limit", response=httpx.Response(429, request=REQUEST), body=None)


def test_keys_are_told_apart_by_how_they_start():
    assert providers.provider_of("gsk_a") == providers.GROQ
    assert providers.provider_of("AQ.a") == providers.GOOGLE
    assert providers.provider_of("AIzaA") == providers.GOOGLE
    assert providers.provider_of("sk-or-v1-a") == providers.OPENROUTER


def test_groq_is_used_first(monkeypatch, three_keys):
    fake_groq(monkeypatch, GOOD_REPLY)
    asked = fake_web(monkeypatch, {})
    ai.analyse("hi")
    assert asked == []


@pytest.mark.parametrize("failure", [limited(), APIConnectionError(request=REQUEST)])
def test_google_takes_over_when_groq_cannot_answer(monkeypatch, three_keys, failure):
    fake_groq(monkeypatch, failure)
    asked = fake_web(monkeypatch, {})
    assert ai.analyse("hi")["business_type"] == "cafe"
    assert [url for url, _ in asked] == [providers.URLS[providers.GOOGLE]]


def test_openrouter_is_the_last_backup(monkeypatch, three_keys):
    fake_groq(monkeypatch, limited())
    asked = fake_web(monkeypatch, {model: (429, "") for model in providers.TEXT_MODELS[providers.GOOGLE]})
    assert ai.analyse("hi")["business_type"] == "cafe"
    assert asked[-1][0] == providers.URLS[providers.OPENROUTER]


def test_a_busy_model_hands_over_to_the_next_model(monkeypatch, three_keys):
    fake_groq(monkeypatch, limited())
    first, second = providers.TEXT_MODELS[providers.GOOGLE]
    asked = fake_web(monkeypatch, {first: (404, "")})
    ai.analyse("hi")
    assert [model for _, model in asked] == [first, second]


def test_code_fences_are_removed(monkeypatch, three_keys):
    fake_groq(monkeypatch, limited())
    fake_web(monkeypatch, {providers.TEXT_MODELS[providers.GOOGLE][0]: (200, f"```json\n{GOOD_REPLY}\n```")})
    assert ai.analyse("hi")["business_type"] == "cafe"


def test_images_go_to_a_vision_model(monkeypatch, three_keys):
    monkeypatch.setattr(config, "AI_KEYS", [GOOGLE_KEY])
    asked = fake_web(monkeypatch, {providers.VISION_MODELS[providers.GOOGLE][0]: (200, "Hello")})
    assert ai.transcribe("data:image/png;base64,AAAA") == "Hello"
    assert asked[0][1] == providers.VISION_MODELS[providers.GOOGLE][0]


def test_everything_failing_means_busy(monkeypatch, three_keys):
    fake_groq(monkeypatch, limited())
    every = providers.TEXT_MODELS[providers.GOOGLE] + providers.TEXT_MODELS[providers.OPENROUTER]
    fake_web(monkeypatch, {model: (429, "") for model in every})
    with pytest.raises(ai.AIUnavailable, match="busy"):
        ai.analyse("hi")
