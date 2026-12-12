from app import config
from app.schemas import ReviewResponse
from app.services import brief, checklist, vague_words
from app.services.ai import AIUnavailable, analyse, write_questions
from app.services.context import describe_context
from app.services.examples import example_questions
from app.services.quote_check import check_quotes
from app.services.research import research_trade
from app.services import ratings
from app.services.trades import find_profile, get_profile, match_profile_questions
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


STYLE_WORDS = {"modern", "clean", "simple", "premium", "nice", "attractive", "professional", "stylish", "elegant", "classy", "luxury", "minimal", "minimalist", "bold", "fresh", "cool", "sleek", "beautiful", "good-looking"}


def looks_question(vague):
    """The looks question for a client who described a style but did not choose one."""
    words = [item["word"] for item in vague if item["word"].lower() in STYLE_WORDS][:2]
    said = " and ".join(f'"{word}"' for word in words)
    text = f"You said {said}. Which of these looks is closest to what you mean?" if words else "Which of these looks suits your business best?"
    return {
        "text": text,
        "tag": "Important",
        "reason": "Style words mean different things to different people. Pictures let the client point at what they mean.",
        "gap": "style",
        "options": [],
        "key": "b:looks",
    }


def apply_looks(questions, looks, vague=()):
    """Swap the stock style choices for the looks the AI designed for this business.
    When the client described a style but no style question was asked, the looks get a question of their own."""
    if len(looks) < 2:
        return questions
    if not any(question["gap"] == "style" for question in questions):
        questions = questions + [looks_question(vague)]
    options = [look["label"] for look in looks] + [NOT_SURE]
    ids = [look["id"] for look in looks] + ["mix"]
    designs = [look.get("design") for look in looks] + [None]
    style = {"options": options, "looks": ids, "designs": designs, "sketches": [], "suggested": 0, "why": looks[0].get("why", "")}
    return [
        {**question, **style} if question["gap"] == "style" else question
        for question in questions
    ]


MAX_QUESTIONS = 20  # what a client link and the inbox accept


def is_style(question):
    return question["gap"] == "style" and (bool(question.get("designs")) or question.get("key", "").startswith("s:"))


def fit_questions(questions):
    """Keep the list within MAX_QUESTIONS. The questions from the client's example sites and the looks
    questions are never cut; the last of the others go first. With an example site, the looks come
    right after its questions, since the first look is drawn from it."""
    style = [question for question in questions if is_style(question)]
    example = [question for question in questions if question.get("source") == "example"]
    rest = [question for question in questions if question not in style and question not in example]
    if example:
        ordered = example + style + rest
    else:
        ordered = questions
    keep = set(map(id, style + example))
    while len(ordered) > MAX_QUESTIONS:
        last = next(i for i in range(len(ordered) - 1, -1, -1) if id(ordered[i]) not in keep)
        ordered = ordered[:last] + ordered[last + 1:]
    return ordered


def add_style_questions(questions, extra):
    """Put the AI's this-or-that and "anything to avoid" questions right after the looks question."""
    asked = {question["text"].lower() for question in questions}
    added = [
        {
            "text": item["text"],
            "tag": "Important",
            "reason": "Pins down the look in the client's own terms, so you are not guessing what their style words mean.",
            "gap": "style",
            "options": item["options"],
            "sketches": [[] for _ in item["options"]],
            "key": f"s:{ratings.short_hash(item['text'])}",
        }
        for item in extra
        if item["text"].lower() not in asked
    ]
    if not added:
        return questions
    at = next((i + 1 for i, question in enumerate(questions) if question["gap"] == "style"), len(questions))
    return questions[:at] + added + questions[at:]


ASK_KEY = "ask:what-we-do"
ASK_QUESTION = {
    "text": "In a sentence or two, what does your business do and what do you sell?",
    "tag": "Blocker",
    "reason": "We could not match this business to a trade we know, so we ask the client directly.",
    "gap": "services_wanted",
    "options": [],
    "key": ASK_KEY,
}


def trade_key(profile, item, trade):
    """A stable name for a trade question, so its ratings add up across reviews."""
    if profile and item.get("from"):
        return f"p:{profile['id']}:{item['from']}"
    return f"t:{ratings.slug(trade or 'general')}:{ratings.short_hash(item['text'])}"


def add_trade_questions(questions, extra, trade, searched=False, profile=None, scores=None):
    """Put the questions about this kind of business first, so the client sees them first."""
    scores = scores or {}
    asked = {question["text"].lower() for question in questions}
    reason = f"Asked because of your trade: {trade}." if trade else "Helps us understand the business."
    if profile:
        reason = f"{reason} From our {profile['trade']} profile."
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
            "key": trade_key(profile, item, trade),
        }
        for item in extra
        if item["text"].lower() not in asked
    ]
    # Questions people found useful come first. Unrated ones count as one half and keep their order.
    added.sort(key=lambda question: -scores.get(question["key"], 0.5))
    return added[: max(0, MAX_QUESTIONS - len(questions))] + questions


def rank_by_ratings(questions, scores):
    """Within each tag, questions that were rated useful come before the rest."""
    return sorted(questions, key=lambda question: (checklist.TAG_ORDER[question["tag"]], -scores.get(question.get("key", ""), 0.5)))


def choose_profile(analysis, known):
    """The AI's pick of profile. If it did not say, fall back to matching words."""
    if "profile" in analysis:
        return get_profile(analysis["profile"])
    return find_profile(known)


def run_review(raw_text, business_type=None, client_type=None, presence=None, business=None, attachments=()):
    text = clean_text(raw_text, attachments)
    website_text = read_website(business.website) if business and business.website else ""
    context = describe_context(client_type, presence, business, website_text)
    try:
        analysis = analyse(text, context)
        basic = False
    except AIUnavailable:
        # Every AI is busy or down. Still give a review from the parts that need no AI: the
        # checklist (everything counts as not yet confirmed), vague words, trade profiles and
        # the standard questions. The page says it is a basic review.
        analysis = {"business_type": "other", "items": [], "trade": ""}
        basic = True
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
    known = " ".join([text, trade, f"{business.name} {business.category}" if business else ""])
    profile = choose_profile(analysis, known)
    for question in result["questions"]:
        question["key"] = f"b:{business_type}:{ratings.short_hash(question['text'])}"
    notes = research_trade(trade)
    options = {**({"notes": notes} if notes else {}), **({"profile": profile} if profile else {})}
    # Websites the client pointed at are read first, so the looks can be designed after them.
    examples, asked, example_notes = example_questions(text, business.website if business else "")
    if example_notes:
        options["examples"] = example_notes
    written = write_questions(text, context, result["questions"], **options)
    result["questions"] = apply_wording(result["questions"], written)
    result["about"] = written["about"] if written else ""
    result["insight"] = written.get("insight") if written else None
    result["business_name"] = (business.name if business else "") or (written.get("name", "") if written else "")
    result["questions"] = apply_choices(result["questions"], written.get("choices", []) if written else [])
    result["questions"] = apply_looks(result["questions"], written.get("looks", []) if written else [], result["vague_words"])
    result["questions"] = add_style_questions(result["questions"], written.get("style_questions", []) if written else [])
    extra = written.get("trade_questions", []) if written else []
    name = profile["trade"] if profile else (written.get("trade", "") if written else "")
    searched = bool(notes and extra)
    if not extra and profile:
        # The AI gave none, for example because it is busy: use the questions written in the profile.
        extra = [{**question, "from": number} for number, question in enumerate(profile["questions"], 1)]
    if profile:
        extra = match_profile_questions(extra, profile)
    scores = ratings.scores([question["key"] for question in result["questions"]] + [trade_key(profile, item, name or trade) for item in extra])
    result["questions"] = rank_by_ratings(result["questions"], scores)
    result["questions"] = add_trade_questions(result["questions"], extra, name or trade, searched, profile, scores)
    if not profile and not extra:
        # No profile fits and no questions for this trade were written: ask the client what they do.
        result["questions"] = [dict(ASK_QUESTION)] + result["questions"]
    # Questions about the websites the client pointed at come first, as the client named them.
    result["questions"] = fit_questions(asked[:8] + result["questions"])
    result["examples"] = examples
    result["trade"] = name or trade
    result["profile"] = profile["id"] if profile else ""
    result["basic"] = basic
    return ReviewResponse.model_validate(result)
