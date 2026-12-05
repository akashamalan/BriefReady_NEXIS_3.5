"""Several AI keys, used in turn.

Groq keys come first and take turns so no single one runs out first. Keys for the backup
services are used only when no Groq key is free. A key that is nearly out of its limit, or
that was refused, rests until it resets, and the next key takes over.
"""

import re
import threading
import time

from app.services.providers import tier_of

# Rest a key when fewer than this many tokens or requests are left in its window.
# One review's larger call needs about 5,000 tokens.
LOW_TOKENS = 5500
LOW_REQUESTS = 3
REFUSED_REST = 60
BAD_KEY_REST = 3600
SERVER_ERROR_REST = 10
LONGEST_REST = 24 * 3600

_DURATION = re.compile(r"(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$")


def seconds(value, default):
    """Groq writes reset times like '7.66s', '2m59.56s' or '1h2m'; retry-after is plain seconds."""
    text = str(value or "").strip()
    if not text:
        return default
    try:
        return min(float(text), LONGEST_REST)
    except ValueError:
        pass
    match = _DURATION.match(text)
    if not match or not any(match.groups()):
        return default
    hours, minutes, secs, millis = (float(part or 0) for part in match.groups())
    return min(hours * 3600 + minutes * 60 + secs + millis / 1000, LONGEST_REST)


def _number(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


class KeyPool:
    def __init__(self, keys=(), clock=time.monotonic):
        self._lock = threading.Lock()
        self._clock = clock
        self._keys = []
        self._resting = {}
        self._next = 0
        self.set_keys(keys)

    def set_keys(self, keys):
        with self._lock:
            if list(keys) != self._keys:
                self._keys = list(keys)
                self._resting = {}
                self._next = 0

    def order(self):
        """Keys to try for one call: free keys, Groq first and in turn, then resting keys, soonest first."""
        with self._lock:
            if not self._keys:
                return []
            now = self._clock()
            turn = []
            for tier in sorted({tier_of(key) for key in self._keys}):
                group = [key for key in self._keys if tier_of(key) == tier]
                start = self._next % len(group)
                turn += group[start:] + group[:start]
            self._next += 1
            free = [key for key in turn if self._resting.get(key, 0) <= now]
            resting = sorted((key for key in turn if self._resting.get(key, 0) > now), key=lambda key: self._resting[key])
            return free + resting

    def rest(self, key, for_seconds):
        with self._lock:
            until = self._clock() + max(for_seconds, 1)
            self._resting[key] = max(self._resting.get(key, 0), until)

    def is_resting(self, key):
        with self._lock:
            return self._resting.get(key, 0) > self._clock()

    def note(self, key, headers):
        """Read Groq's rate-limit headers after a call and rest the key if it is nearly out."""
        if headers is None:
            return
        tokens = _number(headers.get("x-ratelimit-remaining-tokens"))
        requests = _number(headers.get("x-ratelimit-remaining-requests"))
        if tokens is not None and tokens < LOW_TOKENS:
            self.rest(key, seconds(headers.get("x-ratelimit-reset-tokens"), REFUSED_REST))
        if requests is not None and requests < LOW_REQUESTS:
            self.rest(key, seconds(headers.get("x-ratelimit-reset-requests"), BAD_KEY_REST))


pool = KeyPool()
