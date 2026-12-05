import json
from dataclasses import dataclass
from functools import lru_cache

from app.config import BUSINESS_TYPES, DATA_DIR

QUESTION_DIR = DATA_DIR / "questions"
TAG_ORDER = {"Blocker": 0, "Important": 1, "Can wait": 2}


@dataclass(frozen=True)
class Decision:
    id: str
    label: str
    tag: str
    meaning: str


@lru_cache
def load_decisions() -> tuple[Decision, ...]:
    raw = json.loads((DATA_DIR / "decisions.json").read_text(encoding="utf-8"))
    return tuple(Decision(**entry) for entry in raw)


def decision_ids() -> set[str]:
    return {decision.id for decision in load_decisions()}


def find_missing(items: list[dict], decisions: tuple[Decision, ...]) -> list[Decision]:
    mentioned = {item["decision"] for item in items}
    return [decision for decision in decisions if decision.id not in mentioned]


def open_decision_ids(items: list[dict], decisions: tuple[Decision, ...]) -> list[str]:
    confirmed = {item["decision"] for item in items if item["status"] == "confirmed"}
    return [decision.id for decision in decisions if decision.id not in confirmed]


def readiness_text(confirmed: int, total: int) -> str:
    return f"{confirmed} of {total} decisions confirmed"


@lru_cache
def load_question_file(name: str) -> tuple[dict, ...]:
    path = QUESTION_DIR / f"{name}.json"
    if not path.exists():
        return ()
    return tuple(json.loads(path.read_text(encoding="utf-8")))


def question_bank(business_type: str) -> tuple[dict, ...]:
    if business_type not in BUSINESS_TYPES or business_type == "other":
        return load_question_file("base")
    return load_question_file("base") + load_question_file(business_type)


def pick_questions(open_ids: list[str], business_type: str) -> list[dict]:
    decisions = {decision.id: decision for decision in load_decisions()}
    position = {decision_id: index for index, decision_id in enumerate(decisions)}
    picked: list[dict[str, str]] = []
    for question in question_bank(business_type):
        gap = question["gap"]
        if gap not in open_ids or any(q["text"] == question["text"] for q in picked):
            continue
        picked.append({
            "text": question["text"],
            "tag": question.get("tag", decisions[gap].tag),
            "reason": question["reason"],
            "gap": gap,
            "options": list(question.get("options", [])),
        })
    return sorted(picked, key=lambda q: (TAG_ORDER[q["tag"]], position[q["gap"]]))
