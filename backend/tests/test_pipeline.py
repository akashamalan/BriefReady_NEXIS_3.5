import pytest

from app.services import pipeline
from app.services.ai import AIUnavailable

MESSAGE = "I need a website for my cafe, make it modern and quickly"
AI_ANSWER = {
    "business_type": "cafe",
    "items": [
        {"point": "Needs a website", "status": "confirmed", "decision": "deliverable", "quote": "I need a website"},
        {"point": "Style is unclear", "status": "unclear", "decision": "style", "quote": "modern"},
        {"point": "Deadline is unclear", "status": "unclear", "decision": "deadline", "quote": "quickly"},
        {"point": "Wants five pages", "status": "confirmed", "decision": "pages", "quote": "five pages"},
    ],
}


@pytest.fixture
def fake_ai(monkeypatch):
    seen = []

    def analyse(text, context=""):
        seen.append(text)
        return AI_ANSWER

    monkeypatch.setattr(pipeline, "analyse", analyse)
    return seen


@pytest.mark.parametrize("text", ["", "   ", "\n\t "])
def test_empty_message_is_rejected(text):
    with pytest.raises(pipeline.InvalidInput):
        pipeline.run_review(text)


def test_very_long_message_is_rejected():
    with pytest.raises(pipeline.InvalidInput, match="3000"):
        pipeline.run_review("word " * 1000)


def test_whitespace_is_collapsed_before_the_ai_sees_it(fake_ai):
    pipeline.run_review("  I need   a\nwebsite  ")
    assert fake_ai == ["I need a website"]


def test_made_up_quote_is_dropped_and_counted(fake_ai):
    result = pipeline.run_review(MESSAGE)
    assert result.dropped_count == 1
    assert [item.decision for item in result.items] == ["deliverable", "style", "deadline"]


def test_missing_and_readiness_come_from_the_checklist(fake_ai):
    result = pipeline.run_review(MESSAGE)
    assert result.readiness == "1 of 10 decisions confirmed"
    assert "Pages" in result.missing
    assert "Style" not in result.missing
    assert len(result.missing) == 7


def test_brief_vague_words_and_questions_are_filled(fake_ai):
    result = pipeline.run_review(MESSAGE)
    assert result.business_type == "cafe"
    assert result.brief.confirmed == ["Deliverable: Needs a website"]
    assert [entry.word for entry in result.vague_words] == ["modern", "quickly"]
    assert {question.gap for question in result.questions} >= {"style", "deadline", "pages"}
    assert "deliverable" not in {question.gap for question in result.questions}
    assert result.deliverables == ["Needs a website"]


def test_ai_failure_gives_a_basic_review(monkeypatch):
    def broken(text, context=""):
        raise AIUnavailable("The AI is busy, try the example.")

    monkeypatch.setattr(pipeline, "analyse", broken)
    result = pipeline.run_review(MESSAGE)
    assert result.basic is True
    assert result.items == []
    assert result.questions
