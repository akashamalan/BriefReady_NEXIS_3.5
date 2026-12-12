"""A limit on how often one person can call the costly parts, so nobody can use up the AI quota.

Counts are kept in MongoDB when it is set, so they hold across server copies. Otherwise they are
kept in memory. Only a hash of the address is stored, and it expires.
"""
import hashlib
import logging
import os
import time
from datetime import datetime, timezone

from fastapi import Request

from app.services.database import get_database

log = logging.getLogger(__name__)

MINUTE, DAY = 60, 24 * 3600
# Calls allowed per person: (per minute, per day).
LIMITS = {"review": (10, 100), "read": (30, 200), "answers": (10, 100), "save": (40, 600), "link": (20, 200), "rate": (60, 600), "mockup": (8, 80)}
BUSY = "Too many requests. Wait a minute and try again."

_memory = {}


class TooManyRequests(Exception):
    pass


def client_address(request):
    # Vercel sets this header itself. Elsewhere a caller could forge it, so it is ignored.
    if os.getenv("VERCEL"):
        forwarded = request.headers.get("x-real-ip")
        if forwarded:
            return forwarded
    return request.client.host if request.client else "unknown"


def count_in_memory(key, expires):
    now = time.time()
    if len(_memory) > 10_000:
        for old in [k for k, (_, until) in _memory.items() if until <= now]:
            del _memory[old]
    count = _memory.get(key, (0, expires))[0] + 1
    _memory[key] = (count, expires)
    return count


def count(key, expires):
    """Add one to the count for this key and return the new total."""
    try:
        database = get_database()
        if database is not None:
            from pymongo import ReturnDocument

            row = database.limits.find_one_and_update(
                {"_id": key},
                {"$inc": {"count": 1}, "$setOnInsert": {"expires": datetime.fromtimestamp(expires, timezone.utc)}},
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            return row["count"]
    except Exception:
        log.exception("Counting in the database failed; counting in memory")
    return count_in_memory(key, expires)


def check(bucket, address):
    person = hashlib.sha256(address.encode()).hexdigest()[:24]
    now = time.time()
    for window, allowed in zip((MINUTE, DAY), LIMITS[bucket]):
        slot = int(now // window)
        if count(f"{bucket}:{window}:{slot}:{person}", (slot + 1) * window) > allowed:
            raise TooManyRequests(BUSY)


def limit(bucket):
    def guard(request: Request):
        check(bucket, client_address(request))

    return guard
