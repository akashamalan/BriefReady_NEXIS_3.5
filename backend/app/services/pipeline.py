from app import config
from app.schemas import ReviewResponse
from app.services import brief, checklist, vague_words
from app.services.ai import analyse
from app.services.quote_check import check_quotes


class InvalidInput(ValueError):
    pass


def clean_text(text):
    text = " ".join(text.split())
    if not text:
        raise InvalidInput("Paste the client's message first.")
    if len(text) > config.MAX_TEXT_LENGTH:
        raise InvalidInput(f"The message is too long. Keep it under {config.MAX_TEXT_LENGTH} characters.")
    return text


def run_review(raw_text):
    text = clean_text(raw_text)
    analysis = analyse(text)

    decisions = checklist.load_decisions()
    items, dropped_count = check_quotes(analysis["items"], text, checklist.decision_ids())

    missing = checklist.find_missing(items, decisions)
    open_ids = checklist.open_decision_ids(items, decisions)
    confirmed_count = len(decisions) - len(open_ids)

    result = {
        "business_type": analysis["business_type"],
        "items": items,
        "dropped_count": dropped_count,
        "missing": [decision.label for decision in missing],
        "vague_words": vague_words.find_vague_words(text),
        "readiness": checklist.readiness_text(confirmed_count, len(decisions)),
        "brief": brief.build_brief(items, decisions),
        "deliverables": brief.list_deliverables(items),
        "questions": checklist.pick_questions(open_ids, analysis["business_type"]),
    }
    return ReviewResponse.model_validate(result)
