"""Looks a trade up on the web, so the questions fit trades the AI knows little about.

Only the kind of business (such as "aquarium shop") is searched, never the client's message.
Uses Groq's browser search. Anything that goes wrong is ignored: the review works without it.
"""
import logging
import re

from groq import BadRequestError, Groq

from app import config
from app.services import providers

log = logging.getLogger(__name__)

MAX_NOTES = 1500
TIMEOUT_SECONDS = 12
_cache = {}


def search(key, trade):
    reply = Groq(api_key=key, timeout=TIMEOUT_SECONDS, max_retries=0).chat.completions.create(
        model=config.SEARCH_MODEL,
        messages=[{
            "role": "user",
            "content": f"Search the web. In at most 8 short bullet points: what do customers of a {trade} in India ask about "
            "or look for on its website, and which services and products are usual for this trade? No prices, no links.",
        }],
        tools=[{"type": "browser_search"}],
        tool_choice="required",
        reasoning_effort="low",
        max_completion_tokens=1500,
    )
    return reply.choices[0].message.content or ""


def research_trade(trade):
    """Short web notes about this kind of business, or an empty string."""
    trade = re.sub(r"[^\w &'-]", " ", trade or "").strip().lower()[:60]
    if not trade:
        return ""
    if trade in _cache:
        return _cache[trade]
    for key in config.AI_KEYS:
        if providers.provider_of(key) != providers.GROQ:
            continue
        try:
            try:
                found = search(key, trade)
            except BadRequestError:
                # The search model now and then makes a bad tool call; asking again usually works.
                found = search(key, trade)
            notes = re.sub(r"【[^】]*】", "", found).strip()[:MAX_NOTES]
        except Exception as error:
            log.warning("Web search skipped: %s", type(error).__name__)
            continue
        if notes:
            if len(_cache) > 200:
                _cache.clear()
            _cache[trade] = notes
        return notes
    return ""
