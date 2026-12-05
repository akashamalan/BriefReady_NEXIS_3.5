import json

import pytest

from app.config import BUSINESS_TYPES, DATA_DIR
from app.services.checklist import decision_ids

QUESTION_FILES = ["base"] + [name for name in BUSINESS_TYPES if name != "other"]
TAGS = {"Blocker", "Important", "Can wait"}


def read(path):
    return json.loads((DATA_DIR / path).read_text(encoding="utf-8"))


def test_there_are_exactly_ten_decisions():
    assert len(read("decisions.json")) == 10
    assert len(decision_ids()) == 10


def test_every_decision_has_a_known_tag():
    assert all(entry["tag"] in TAGS for entry in read("decisions.json"))


@pytest.mark.parametrize("name", QUESTION_FILES)
def test_question_file_is_well_formed(name):
    questions = read(f"questions/{name}.json")
    assert questions
    for question in questions:
        assert question["gap"] in decision_ids()
        assert question["text"].strip()
        assert question["reason"].strip()
        assert len(question["options"]) >= 2
        assert question.get("tag", "Blocker") in TAGS


def test_every_decision_has_a_base_question():
    gaps = {question["gap"] for question in read("questions/base.json")}
    assert gaps == decision_ids()


def test_vague_words_each_have_a_question():
    words = read("vague_words.json")
    assert len(words) >= 10
    for entry in words:
        assert entry["word"] == entry["word"].lower().strip()
        assert entry["question"].strip()


def test_vague_words_are_not_repeated():
    words = [entry["word"] for entry in read("vague_words.json")]
    assert len(words) == len(set(words))
