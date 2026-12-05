"""Answers from clients, kept per inbox.

There are no accounts. Each freelancer's browser makes a long random secret. Answer links carry
only a drop id, the SHA-256 of that secret, so a client can add answers but never read them.
Reading needs the secret itself, which stays in the freelancer's browser. Answers are kept for 30 days.
They are stored in MongoDB when MONGODB_URI is set, otherwise in a local SQLite file.
"""
import hashlib
import json
import re
import sqlite3
import time
import uuid
from datetime import datetime, timezone

from app import config
from app.services.database import get_database

INBOX_PATTERN = re.compile(r"^[A-Za-z0-9_-]{20,64}$")
KEEP_SECONDS = 30 * 24 * 3600
MAX_PER_INBOX = 200


class InvalidInbox(ValueError):
    pass


def connect():
    config.INBOX_DB.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(config.INBOX_DB)
    db.execute(
        "create table if not exists answers ("
        " id text primary key, inbox text not null, business text, answers text not null, created real not null)"
    )
    db.execute("create index if not exists answers_inbox on answers (inbox, created)")
    db.execute("create table if not exists answer_notes (entry text primary key, notes text not null)")
    return db


def check_inbox(inbox):
    if not isinstance(inbox, str) or not INBOX_PATTERN.match(inbox):
        raise InvalidInbox("This link has no valid inbox.")


def drop_id(secret):
    """The id a link carries for this secret. The browser works it out the same way."""
    return hashlib.sha256(secret.encode()).hexdigest()[:40]


def save_answers(inbox, business, answers):
    """inbox is the drop id from the link."""
    check_inbox(inbox)
    now = time.time()
    entry = {"id": uuid.uuid4().hex, "business": business, "answers": answers, "created": now}
    database = get_database()
    if database is not None:
        save_to_mongo(database.answers, inbox, entry)
        return entry
    with connect() as db:
        db.execute("delete from answers where created < ?", (now - KEEP_SECONDS,))
        count = db.execute("select count(*) from answers where inbox = ?", (inbox,)).fetchone()[0]
        if count >= MAX_PER_INBOX:
            db.execute(
                "delete from answers where id in (select id from answers where inbox = ? order by created limit ?)",
                (inbox, count - MAX_PER_INBOX + 1),
            )
        db.execute(
            "insert into answers values (?, ?, ?, ?, ?)",
            (entry["id"], inbox, business, json.dumps(answers), now),
        )
    return entry


def read_inbox(secret, since=0.0):
    """Only the secret can read; the drop id in a link cannot."""
    check_inbox(secret)
    inbox = drop_id(secret)
    database = get_database()
    if database is not None:
        return read_from_mongo(database.answers, inbox, since)
    with connect() as db:
        rows = db.execute(
            "select id, business, answers, created, notes from answers left join answer_notes on entry = id"
            " where inbox = ? and created > ? order by created desc",
            (inbox, since),
        ).fetchall()
    return [
        {"id": r[0], "business": r[1] or "", "answers": json.loads(r[2]), "created": r[3], "notes": json.loads(r[4] or "[]")}
        for r in rows
    ]


def save_notes(secret, entry_id, notes):
    """The designer's notes beside a client's answers. The answers themselves never change."""
    check_inbox(secret)
    inbox = drop_id(secret)
    database = get_database()
    if database is not None:
        return database.answers.update_one({"_id": entry_id, "inbox": inbox}, {"$set": {"notes": notes}}).matched_count > 0
    with connect() as db:
        if not db.execute("select 1 from answers where id = ? and inbox = ?", (entry_id, inbox)).fetchone():
            return False
        db.execute("insert or replace into answer_notes values (?, ?)", (entry_id, json.dumps(notes)))
    return True


def save_to_mongo(collection, inbox, entry):
    expires = datetime.fromtimestamp(entry["created"] + KEEP_SECONDS, timezone.utc)
    collection.insert_one({
        "_id": entry["id"], "inbox": inbox, "business": entry["business"],
        "answers": entry["answers"], "created": entry["created"], "expires": expires,
    })
    extra = list(collection.find({"inbox": inbox}, {"_id": 1}).sort("created", -1).skip(MAX_PER_INBOX))
    if extra:
        collection.delete_many({"_id": {"$in": [row["_id"] for row in extra]}})


def read_from_mongo(collection, inbox, since):
    # MongoDB clears old entries on its own, but not at once, so filter by age too.
    newer_than = max(since, time.time() - KEEP_SECONDS)
    rows = collection.find({"inbox": inbox, "created": {"$gt": newer_than}}).sort("created", -1)
    return [{"id": r["_id"], "business": r.get("business") or "", "answers": r["answers"], "created": r["created"], "notes": r.get("notes") or []} for r in rows]
