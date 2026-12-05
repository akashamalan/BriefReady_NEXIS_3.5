"""A built-in list of trades with their own questions, used when the AI gives none."""
import json
import re
from functools import lru_cache

from app.config import DATA_DIR


@lru_cache
def load_trades():
    return json.loads((DATA_DIR / "trades.json").read_text(encoding="utf-8"))


def find_trade(text):
    """The trade whose words appear most in the text, as (name, questions)."""
    text = text.lower()
    best, hits = None, 0
    for entry in load_trades():
        count = sum(len(re.findall(rf"\b{re.escape(word)}s?\b", text)) for word in entry["words"])
        if count > hits:
            best, hits = entry, count
    return (best["trade"], best["questions"]) if best else ("", [])
