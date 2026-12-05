"""Short client links. The questions are stored under a random code, so the link is one line.

Anyone who has the code can read the questions; they hold nothing else. Kept for 30 days,
in MongoDB when MONGODB_URI is set, otherwise in the SQLite file.
"""
import json
import secrets
import time
from datetime import datetime, timezone

from app.services.database import get_database
from app.services.inbox import KEEP_SECONDS, connect


class InvalidLink(ValueError):
    pass


def table():
    db = connect()
    db.execute("create table if not exists links (code text primary key, data text not null, created real not null)")
    return db


def check_data(data):
    try:
        questions = json.loads(data)["q"]
    except (ValueError, KeyError, TypeError):
        questions = None
    if not isinstance(questions, list) or not 1 <= len(questions) <= 20:
        raise InvalidLink("There are no questions to put in the link.")


def save_link(data):
    check_data(data)
    code = secrets.token_urlsafe(6)
    now = time.time()
    database = get_database()
    if database is not None:
        expires = datetime.fromtimestamp(now + KEEP_SECONDS, timezone.utc)
        database.links.insert_one({"_id": code, "data": data, "created": now, "expires": expires})
        return code
    with table() as db:
        db.execute("delete from links where created < ?", (now - KEEP_SECONDS,))
        db.execute("insert into links values (?, ?, ?)", (code, data, now))
    return code


def read_link(code):
    """The stored questions, or None when the code is unknown or too old."""
    oldest = time.time() - KEEP_SECONDS
    database = get_database()
    if database is not None:
        row = database.links.find_one({"_id": code, "created": {"$gt": oldest}})
        return row["data"] if row else None
    with table() as db:
        row = db.execute("select data from links where code = ? and created > ?", (code, oldest)).fetchone()
    return row[0] if row else None
