"""Trade profiles: what a website for each kind of business needs, with questions written for it.

The AI matches a business to one of these profiles by its id and writes the questions from it.
When the AI is busy, the questions in the profile itself are used.
"""
import json
import re
from functools import lru_cache

from app.config import DATA_DIR


@lru_cache
def load_trades():
    return json.loads((DATA_DIR / "trades.json").read_text(encoding="utf-8"))


def get_profile(profile_id):
    """The profile with this id, or None."""
    if not isinstance(profile_id, str):
        return None
    return next((entry for entry in load_trades() if entry["id"] == profile_id.strip().lower()), None)


def profile_list():
    """The profile ids and names, as one line each, for the AI to choose from."""
    return "; ".join(f"{entry['id']} ({entry['trade']})" for entry in load_trades())


def find_profile(text):
    """The profile whose words appear most in the text, or None."""
    text = text.lower()
    best, hits = None, 0
    for entry in load_trades():
        count = sum(len(re.findall(rf"\b{re.escape(word)}s?\b", text)) for word in entry["words"])
        if count > hits:
            best, hits = entry, count
    return best


def find_trade(text):
    """The trade whose words appear most in the text, as (name, questions)."""
    best = find_profile(text)
    return (best["trade"], best["questions"]) if best else ("", [])


STOP = {"the", "a", "an", "do", "you", "your", "we", "to", "of", "and", "or", "for", "on", "in", "is", "are", "will", "what", "which",
        "how", "should", "can", "customers", "customer", "site", "website", "have", "any", "show", "want", "yes", "no", "not"}


def words_of(question):
    text = f"{question['text']} {' '.join(question.get('options', []))}".lower()
    return {word for word in re.findall(r"[a-z]+", text) if word not in STOP and len(word) > 3}


def shared_words(first, second):
    """How many words of the first also start the same way (four letters) in the second."""
    return sum(1 for word in first if any(word[:4] == other[:4] for other in second))


def match_profile_questions(extra, profile):
    """Number each question that the AI based on a profile question but did not number.

    The AI is asked to list the reworded profile questions first, in order. An unnumbered question in that
    position gets the number of the profile question there, but only if the two share two words, so a new
    question is never mistaken for a profile one. Ratings then stay with the same topic across reviews.
    """
    count = len(profile["questions"])
    taken = {item["from"] for item in extra if item.get("from")}
    result = []
    for position, item in enumerate(extra):
        number = position + 1
        if not item.get("from") and number <= count and number not in taken:
            if shared_words(words_of(item), words_of(profile["questions"][position])) >= 2:
                item = {**item, "from": number}
                taken.add(number)
        result.append(item)
    return result
