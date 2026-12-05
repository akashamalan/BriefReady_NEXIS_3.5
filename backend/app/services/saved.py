"""Reviews a freelancer can open again, from any device that has their private inbox link.

They are filed under the same drop id as client answers, but only the secret can write, read or
delete them. Kept for 30 days, in MongoDB when MONGODB_URI is set, otherwise in the SQLite file.
"""
import json
import time
from datetime import datetime, timezone

from app.services.database import get_database
from app.services.inbox import KEEP_SECONDS, check_inbox, connect, drop_id

MAX_PER_INBOX = 50


def table():
    db = connect()
    db.execute(
        "create table if not exists reviews ("
        " key text primary key, inbox text not null, entry text not null, updated real not null)"
    )
    return db


def save_review(secret, review_id, business, message, brief, questions):
    """Saving the same review again replaces it, so edits do not pile up."""
    check_inbox(secret)
    inbox = drop_id(secret)
    now = time.time()
    entry = {"id": review_id, "business": business, "message": message, "brief": brief, "questions": questions, "updated": now}
    key = f"{inbox}:{review_id}"
    database = get_database()
    if database is not None:
        row = {"_id": key, "inbox": inbox, **entry, "expires": datetime.fromtimestamp(now + KEEP_SECONDS, timezone.utc)}
        database.reviews.replace_one({"_id": key}, row, upsert=True)
        for old in list(database.reviews.find({"inbox": inbox}).sort("updated", -1).skip(MAX_PER_INBOX)):
            database.reviews.delete_one({"_id": old["_id"]})
        return entry
    with table() as db:
        db.execute("delete from reviews where updated < ?", (now - KEEP_SECONDS,))
        db.execute("insert or replace into reviews values (?, ?, ?, ?)", (key, inbox, json.dumps(entry), now))
        db.execute(
            "delete from reviews where inbox = ? and key not in"
            " (select key from reviews where inbox = ? order by updated desc limit ?)",
            (inbox, inbox, MAX_PER_INBOX),
        )
    return entry


def read_reviews(secret):
    check_inbox(secret)
    inbox = drop_id(secret)
    oldest = time.time() - KEEP_SECONDS
    database = get_database()
    if database is not None:
        rows = database.reviews.find({"inbox": inbox}).sort("updated", -1)
        fields = ("id", "business", "message", "brief", "questions", "updated")
        return [{name: row[name] for name in fields} for row in rows if row["updated"] > oldest]
    with table() as db:
        rows = db.execute(
            "select entry from reviews where inbox = ? and updated > ? order by updated desc", (inbox, oldest)
        ).fetchall()
    return [json.loads(row[0]) for row in rows]


def delete_review(secret, review_id):
    check_inbox(secret)
    key = f"{drop_id(secret)}:{review_id}"
    database = get_database()
    if database is not None:
        database.reviews.delete_one({"_id": key})
        return
    with table() as db:
        db.execute("delete from reviews where key = ?", (key,))
