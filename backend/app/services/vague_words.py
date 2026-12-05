import json
import re
from dataclasses import dataclass
from functools import lru_cache

from app.config import DATA_DIR


@dataclass(frozen=True)
class VagueWord:
    word: str
    question: str

    @property
    def pattern(self) -> re.Pattern[str]:
        return re.compile(rf"(?<!\w){re.escape(self.word)}(?!\w)", re.IGNORECASE)


@dataclass(frozen=True)
class Match:
    start: int
    end: int
    entry: VagueWord

    def overlaps(self, other: "Match") -> bool:
        return self.start < other.end and other.start < self.end


@lru_cache
def load_vague_words() -> tuple[VagueWord, ...]:
    raw = json.loads((DATA_DIR / "vague_words.json").read_text(encoding="utf-8"))
    return tuple(VagueWord(**entry) for entry in raw)


def all_matches(text: str) -> list[Match]:
    matches = [
        Match(found.start(), found.end(), entry)
        for entry in load_vague_words()
        for found in entry.pattern.finditer(text)
    ]
    return sorted(matches, key=lambda match: (match.start, -match.end))


def find_vague_words(text: str) -> list[dict[str, str]]:
    taken: list[Match] = []
    seen: set[str] = set()
    for match in all_matches(text):
        if match.entry.word in seen or any(match.overlaps(other) for other in taken):
            continue
        taken.append(match)
        seen.add(match.entry.word)
    return [{"word": match.entry.word, "question": match.entry.question} for match in taken]
