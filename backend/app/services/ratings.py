"""Freelancers mark questions useful or not useful. Only counts are kept, never who voted or any message.

A question that people find useful is asked earlier next time. Stored in MongoDB when MONGODB_URI is set,
otherwise in the local SQLite file.
"""
import hashlib
import re

from app.services.database import get_database
from app.services.inbox import connect

KEY_PATTERN = re.compile(r"^[a-z0-9:_-]{3,80}$")


class InvalidRating(ValueError):
    pass


def short_hash(text):
    return hashlib.sha1(" ".join(text.lower().split()).encode()).hexdigest()[:8]


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40]


def table():
    db = connect()
    db.execute(
        "create table if not exists ratings ("
        " key text primary key, label text not null, text text not null, up integer not null, down integer not null)"
    )
    return db


def apply_vote(key, label, text, vote, previous):
    """Move one person's vote. vote and previous are 1 (useful), -1 (not useful) or 0 (none)."""
    if not KEY_PATTERN.match(key or ""):
        raise InvalidRating("This question cannot be rated.")
    if vote not in (-1, 0, 1) or previous not in (-1, 0, 1):
        raise InvalidRating("A rating is useful or not useful.")
    up = (vote == 1) - (previous == 1)
    down = (vote == -1) - (previous == -1)
    if not up and not down:
        return
    database = get_database()
    if database is not None:
        database.ratings.update_one(
            {"_id": key},
            {"$inc": {"up": up, "down": down}, "$setOnInsert": {"label": label[:60], "text": text[:300]}},
            upsert=True,
        )
        return
    with table() as db:
        db.execute("insert or ignore into ratings values (?, ?, ?, 0, 0)", (key, label[:60], text[:300]))
        db.execute("update ratings set up = max(0, up + ?), down = max(0, down + ?) where key = ?", (up, down, key))


def all_rows():
    database = get_database()
    if database is not None:
        return [(row["_id"], row["label"], row["text"], max(0, row["up"]), max(0, row["down"])) for row in database.ratings.find()]
    with table() as db:
        return db.execute("select key, label, text, up, down from ratings").fetchall()


def score(up, down):
    """Share of ratings that were useful, nudged towards one half while there are few ratings."""
    return (up + 1) / (up + down + 2)


def scores(keys):
    """A score for each key that has ratings. Unrated keys are left out; treat them as 0.5."""
    wanted = set(keys)
    try:
        return {key: score(up, down) for key, _, _, up, down in all_rows() if key in wanted}
    except Exception:
        return {}


def stats():
    """What the ratings show so far: how many, the share useful, and the same for each trade."""
    rows = all_rows()
    labels = {}
    for _, label, _, up, down in rows:
        entry = labels.setdefault(label, [0, 0])
        entry[0] += up
        entry[1] += down
    total_up = sum(entry[0] for entry in labels.values())
    total = total_up + sum(entry[1] for entry in labels.values())
    per_trade = sorted(
        ({"trade": label, "ratings": up + down, "useful": up, "share_useful": round(up / (up + down), 2)}
         for label, (up, down) in labels.items() if up + down),
        key=lambda item: -item["ratings"],
    )
    return {
        "ratings": total,
        "useful": total_up,
        "share_useful": round(total_up / total, 2) if total else None,
        "trades_rated": len(per_trade),
        "per_trade": per_trade,
    }
