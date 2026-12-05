import pytest
from pydantic import ValidationError

from app.schemas import ReviewResponse


def make_response(**changes):
    data = {
        "business_type": "cafe",
        "items": [
            {
                "point": "Needs a website",
                "status": "confirmed",
                "decision": "deliverable",
                "quote": "I need a website",
            }
        ],
        "dropped_count": 0,
        "missing": ["Pages"],
        "vague_words": [{"word": "modern", "question": "Which websites look modern to you?"}],
        "readiness": "1 of 10 decisions confirmed",
        "brief": {"confirmed": ["Deliverable: Needs a website"], "to_be_confirmed": ["Pages"]},
        "deliverables": ["Needs a website"],
        "questions": [
            {"text": "Which pages do you need?", "tag": "Blocker", "reason": "Sets the size.", "gap": "pages"}
        ],
    }
    data.update(changes)
    return data


def make_item(**changes):
    item = make_response()["items"][0]
    item.update(changes)
    return item


def test_valid_response_passes():
    assert ReviewResponse.model_validate(make_response()).business_type == "cafe"


def test_unknown_business_type_is_rejected():
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(make_response(business_type="bakery"))


def test_unknown_status_is_rejected():
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(make_response(items=[make_item(status="maybe")]))


def test_unknown_decision_is_rejected():
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(make_response(items=[make_item(decision="budget")]))


def test_unknown_question_tag_is_rejected():
    question = {"text": "Which pages?", "tag": "Urgent", "reason": "Size.", "gap": "pages"}
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(make_response(questions=[question]))


def test_negative_dropped_count_is_rejected():
    with pytest.raises(ValidationError):
        ReviewResponse.model_validate(make_response(dropped_count=-1))
