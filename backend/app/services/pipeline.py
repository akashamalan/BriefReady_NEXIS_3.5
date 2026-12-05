from app import config
from app.schemas import ReviewResponse
from app.services import brief, checklist, vague_words
from app.services.ai import analyse, write_questions
from app.services.context import describe_context
from app.services.quote_check import check_quotes
from app.services.website import read_website


class InvalidInput(ValueError):
    pass


def clean_text(text):
    text = " ".join(text.split())
    if not text:
        raise InvalidInput("Paste the client's message first.")
    if len(text) > config.MAX_TEXT_LENGTH:
        raise InvalidInput(f"The message is too long. Keep it under {config.MAX_TEXT_LENGTH} characters.")
    return text


def apply_wording(questions, written):
    if not written or not written["questions"]:
        return questions
    return [{**question, "text": text} for question, text in zip(questions, written["questions"])]


def run_review(raw_text, business_type=None, client_type=None, presence=None, business=None):
    text = clean_text(raw_text)
    website_text = read_website(business.website) if business and business.website else ""
    context = describe_context(client_type, presence, business, website_text)
    analysis = analyse(text, context)
    business_type = business_type or analysis["business_type"]

    decisions = checklist.load_decisions()
    items, dropped_count = check_quotes(analysis["items"], text, checklist.decision_ids())

    missing = checklist.find_missing(items, decisions)
    open_ids = checklist.open_decision_ids(items, decisions)
    confirmed_count = len(decisions) - len(open_ids)

    result = {
        "business_type": business_type,
        "items": items,
        "dropped_count": dropped_count,
        "missing": [decision.label for decision in missing],
        "vague_words": vague_words.find_vague_words(text),
        "readiness": checklist.readiness_text(confirmed_count, len(decisions)),
        "brief": brief.build_brief(items, decisions),
        "deliverables": brief.list_deliverables(items),
        "questions": checklist.pick_questions(open_ids, business_type),
    }
    written = write_questions(text, context, result["questions"])
    result["questions"] = apply_wording(result["questions"], written)
    result["about"] = written["about"] if written else ""
    return ReviewResponse.model_validate(result)
