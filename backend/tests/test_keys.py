import json

import httpx
import pytest
from groq import AuthenticationError, RateLimitError

from app import config
from app.services import ai, keys

REQUEST = httpx.Request("POST", "https://api.groq.com/test")
GOOD_REPLY = json.dumps({"business_type": "cafe", "items": []})


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def limited(retry_after="30"):
    response = httpx.Response(429, request=REQUEST, headers={"retry-after": retry_after})
    return RateLimitError("rate limited", response=response, body=None)


def refused():
    return AuthenticationError("bad key", response=httpx.Response(401, request=REQUEST), body=None)


@pytest.fixture
def five_keys(monkeypatch):
    names = [f"key-{n}" for n in range(1, 6)]
    monkeypatch.setattr(config, "AI_KEYS", names)
    clock = Clock()
    monkeypatch.setattr(keys, "pool", keys.KeyPool(clock=clock))
    return names, clock


def fake_model(monkeypatch, replies_by_key):
    used = []

    def answer(client, text, context=""):
        used.append(client.api_key)
        reply = replies_by_key.get(client.api_key, GOOD_REPLY)
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setattr(ai, "ask_model", answer)
    return used


def test_reset_times_are_read():
    assert keys.seconds("7.66s", 0) == pytest.approx(7.66)
    assert keys.seconds("2m59.56s", 0) == pytest.approx(179.56)
    assert keys.seconds("1h2m", 0) == 3720
    assert keys.seconds("250ms", 0) == pytest.approx(0.25)
    assert keys.seconds("30", 0) == 30
    assert keys.seconds("", 9) == 9
    assert keys.seconds("soon", 9) == 9


def test_calls_take_turns_across_the_keys(monkeypatch, five_keys):
    names, _ = five_keys
    used = fake_model(monkeypatch, {})
    for _ in range(5):
        ai.analyse("hi")
    assert used == names


def test_a_limited_key_hands_over_to_the_next(monkeypatch, five_keys):
    names, clock = five_keys
    used = fake_model(monkeypatch, {"key-1": limited("30")})
    assert ai.analyse("hi")["business_type"] == "cafe"
    assert used == ["key-1", "key-2"]
    assert keys.pool.is_resting("key-1")
    clock.now += 31
    assert not keys.pool.is_resting("key-1")


def test_a_refused_key_is_skipped(monkeypatch, five_keys):
    used = fake_model(monkeypatch, {"key-1": refused()})
    ai.analyse("hi")
    ai.analyse("hi")
    assert used[:2] == ["key-1", "key-2"]
    assert "key-1" not in used[2:]


def test_all_keys_limited_means_busy(monkeypatch, five_keys):
    names, _ = five_keys
    used = fake_model(monkeypatch, {name: limited() for name in names})
    with pytest.raises(ai.AIUnavailable, match="busy"):
        ai.analyse("hi")
    assert sorted(used[:5]) == names


def test_a_nearly_used_key_rests_until_it_resets(five_keys):
    _, clock = five_keys
    keys.pool.set_keys(config.AI_KEYS)
    keys.pool.note("key-1", {"x-ratelimit-remaining-tokens": "1200", "x-ratelimit-reset-tokens": "7.5s"})
    assert keys.pool.is_resting("key-1")
    assert keys.pool.order()[-1] == "key-1"
    clock.now += 8
    assert not keys.pool.is_resting("key-1")


def test_a_key_low_on_daily_requests_rests(five_keys):
    keys.pool.set_keys(config.AI_KEYS)
    keys.pool.note("key-2", {"x-ratelimit-remaining-requests": "1", "x-ratelimit-reset-requests": "2m"})
    assert keys.pool.is_resting("key-2")
    keys.pool.note("key-3", {"x-ratelimit-remaining-tokens": "90000", "x-ratelimit-remaining-requests": "900"})
    assert not keys.pool.is_resting("key-3")


def test_resting_keys_are_still_tried_last(monkeypatch, five_keys):
    names, _ = five_keys
    keys.pool.set_keys(names)
    for name in names[1:]:
        keys.pool.rest(name, 60)
    used = fake_model(monkeypatch, {"key-1": limited()})
    ai.analyse("hi")
    assert used[0] == "key-1"
    assert len(used) == 2
