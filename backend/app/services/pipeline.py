from app import config
from app.schemas import ReviewResponse
from app.services import brief, checklist, vague_words
from app.services.ai import analyse, write_questions
from app.services.context import describe_context
from app.services.quote_check import check_quotes
from app.services.research import research_trade
from app.services.trades import find_trade
from app.services.website import read_website


class InvalidInput(ValueError):
    pass


def clean_text(text, attachments=()):
    text = " ".join(text.split())
    if len(text) > config.MAX_TEXT_LENGTH:
        raise InvalidInput(f"The message is too long. Keep it under {config.MAX_TEXT_LENGTH} characters.")
    parts = [text] if text else []
    for attachment in attachments:
        body = " ".join(attachment.text.split())
        if body:
            parts.append(f"[From {attachment.name or 'an attached file'}] {body}")
    joined = " ".join(parts)
    if not joined:
        raise InvalidInput("Paste the client's message first.")
    return joined[: config.MAX_REVIEW_LENGTH]


NOT_SURE = "Not sure, show me examples"


def apply_wording(questions, written):
    if not written or not written["questions"]:
        return questions
    return [{**question, "text": text} for question, text in zip(questions, written["questions"])]


def apply_choices(questions, choices):
    """Use the AI's choices for this business: options, a sketch per option and the one it suggests."""
    if len(choices) != len(questions):
        return questions
    result = []
    for question, choice in zip(questions, choices):
        if not choice or not question.get("options") or question["gap"] == "style":
            result.append(question)
            continue
        result.append({**question, **choice})
    return result


def apply_looks(questions, looks):
    """Swap the stock style choices for the looks the AI picked for this business."""
    if len(looks) < 2:
        return questions
    options = [look["label"] for look in looks] + [NOT_SURE]
    ids = [look["id"] for look in looks] + ["mix"]
    style = {"options": options, "looks": ids, "sketches": [], "suggested": 0, "why": looks[0].get("why", "")}
    return [
        {**question, **style} if question["gap"] == "style" else question
        for question in questions
    ]


MAX_QUESTIONS = 20  # what a client link and the inbox accept


def add_trade_questions(questions, extra, trade, searched=False):
    """Put the questions about this kind of business first, so the client sees them first."""
    asked = {question["text"].lower() for question in questions}
    reason = f"Asked because of your trade: {trade}." if trade else "Helps us understand the business."
    if searched:
        reason = f"{reason} Looked up online."
    added = [
        {
            "text": item["text"],
            "tag": "Important",
            "reason": reason,
            # The client page lets several be picked for "pages", one otherwise.
            "gap": "pages" if item["multi"] else "services_wanted",
            "options": item["options"],
            # One empty sketch per option: these are plain choices, with no drawings.
            "sketches": [[] for _ in item["options"]],
        }
        for item in extra
        if item["text"].lower() not in asked
    ]
    return added[: max(0, MAX_QUESTIONS - len(questions))] + questions


def run_review(raw_text, business_type=None, client_type=None, presence=None, business=None, attachments=()):
    text = clean_text(raw_text, attachments)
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
    # Only the kind of business is searched. Never the message or the business name.
    trade = analysis.get("trade", "")
    if business and business.name and business.name.lower() in trade.lower():
        trade = business.category
    trade = trade or (business.category if business else "")
    notes = research_trade(trade)
    written = write_questions(text, context, result["questions"], **({"notes": notes} if notes else {}))
    result["questions"] = apply_wording(result["questions"], written)
    result["about"] = written["about"] if written else ""
    result["insight"] = written.get("insight") if written else None
    result["business_name"] = (business.name if business else "") or (written.get("name", "") if written else "")
    result["questions"] = apply_choices(result["questions"], written.get("choices", []) if written else [])
    result["questions"] = apply_looks(result["questions"], written.get("looks", []) if written else [])
    extra = written.get("trade_questions", []) if written else []
    name = written.get("trade", "") if written else ""
    searched = bool(notes and extra)
    if not extra:
        # The AI gave none, for example because it is busy: use the built-in list.
        known = " ".join([text, trade, f"{business.name} {business.category}" if business else ""])
        name, extra = find_trade(known)
    result["questions"] = add_trade_questions(result["questions"], extra, name or trade, searched)
    return ReviewResponse.model_validate(result)
