"""Backup AI services, used when no Groq key can answer.

Both speak the same chat format, so one small client covers them. The service a key belongs
to is read from how the key starts, so all keys can sit on one line in `.env`.
"""

import logging
import re
from types import SimpleNamespace

import httpx
from groq import GroqError

log = logging.getLogger(__name__)

GROQ, GOOGLE, OPENROUTER = "groq", "google", "openrouter"
# Order of use: a lower number is tried first.
TIER = {GROQ: 0, GOOGLE: 1, OPENROUTER: 2}
NAMES = {GOOGLE: "Google Gemini", OPENROUTER: "OpenRouter"}

URLS = {
    GOOGLE: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    OPENROUTER: "https://openrouter.ai/api/v1/chat/completions",
}

# Each list is tried in order; free models are sometimes busy or withdrawn.
TEXT_MODELS = {
    GOOGLE: ("gemini-3.5-flash-lite", "gemini-flash-latest"),
    OPENROUTER: ("nvidia/nemotron-3.5-super-vl:free", "nvidia/nemotron-3.5-lightning:free", "nvidia/nemotron-3-ultra-550b-a55b:free"),
}
VISION_MODELS = {
    GOOGLE: ("gemini-3.5-flash-lite", "gemini-flash-latest"),
    OPENROUTER: ("nvidia/nemotron-3.5-super-vl:free", "google/gemma-4-31b-it:free"),
}

TIMEOUT_SECONDS = 25
# Long thinking made free models take over a minute, so it is switched off where allowed.
EXTRA = {OPENROUTER: {"reasoning": {"enabled": False}}}
_FENCE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$")


class ProviderError(GroqError):
    """A backup service could not answer. Subclasses GroqError so callers handle both alike."""

    def __init__(self, message, status=None, retry_after=None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


def provider_of(key):
    if key.startswith("sk-or-"):
        return OPENROUTER
    if key.startswith(("AIza", "AQ.")):
        return GOOGLE
    return GROQ


def tier_of(key):
    return TIER[provider_of(key)]


class BackupClient:
    def __init__(self, api_key):
        self.api_key = api_key
        self.provider = provider_of(api_key)

    def complete(self, vision=False, **request):
        request.pop("model", None)
        models = (VISION_MODELS if vision else TEXT_MODELS)[self.provider]
        error = None
        for model in models:
            try:
                return self._ask(model, request)
            except ProviderError as failed:
                error = failed
                log.warning("%s model %s did not answer (%s)", NAMES[self.provider], model, failed.status or "no reply")
                if failed.status in (401, 403):
                    break
        raise error

    def _ask(self, model, request):
        try:
            response = httpx.post(
                URLS[self.provider],
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={"model": model, **request, **EXTRA.get(self.provider, {})},
                timeout=TIMEOUT_SECONDS,
            )
        except httpx.HTTPError as error:
            raise ProviderError(type(error).__name__) from error
        if response.status_code != 200:
            raise ProviderError("refused", response.status_code, response.headers.get("retry-after"))
        try:
            content = response.json()["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as error:
            # OpenRouter can report a failure inside a 200 reply.
            raise ProviderError("unreadable reply", 502) from error
        if not content:
            raise ProviderError("empty reply", 502)
        message = SimpleNamespace(content=_FENCE.sub("", content))
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])
