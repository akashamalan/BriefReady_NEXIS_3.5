"""One MongoDB connection, shared by the parts that store things."""
from datetime import timezone

from app import config

_database = None


def get_database():
    """The MongoDB database, or None when no MONGODB_URI is set."""
    global _database
    if not config.MONGODB_URI:
        return None
    if _database is None:
        from pymongo import MongoClient

        client = MongoClient(config.MONGODB_URI, serverSelectionTimeoutMS=5000, tz_aware=True, tzinfo=timezone.utc)
        database = client[config.MONGODB_DB]
        # MongoDB removes a document once the time in `expires` has passed.
        database.answers.create_index("expires", expireAfterSeconds=0)
        database.answers.create_index([("inbox", 1), ("created", -1)])
        database.reviews.create_index("expires", expireAfterSeconds=0)
        database.reviews.create_index([("inbox", 1), ("updated", -1)])
        database.links.create_index("expires", expireAfterSeconds=0)
        database.limits.create_index("expires", expireAfterSeconds=0)
        _database = database
    return _database


def database_status():
    """For checking a deployment. Names only the kind of failure, never the address or password."""
    if not config.MONGODB_URI:
        return "not set"
    try:
        get_database().command("ping")
        return "ok"
    except Exception as error:
        code = getattr(error, "code", None)
        return f"{type(error).__name__} {code}" if code else type(error).__name__
