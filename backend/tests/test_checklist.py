from app.services.checklist import (
    find_missing,
    load_decisions,
    open_decision_ids,
    pick_questions,
    readiness_text,
)

ONLY_DELIVERABLE = [
    {"point": "Needs a website", "status": "confirmed", "decision": "deliverable", "quote": "website"}
]
WITH_UNCLEAR = ONLY_DELIVERABLE + [
    {"point": "Style is unclear", "status": "unclear", "decision": "style", "quote": "modern"}
]
TAG_RANK = {"Blocker": 0, "Important": 1, "Can wait": 2}


def test_missing_lists_everything_but_the_deliverable():
    missing = [decision.id for decision in find_missing(ONLY_DELIVERABLE, load_decisions())]
    assert missing == [
        "style", "pages", "features", "content_provider", "deadline",
        "definition_of_done", "web_address", "audience", "services_wanted",
    ]


def test_unclear_decision_is_not_missing_but_still_open():
    decisions = load_decisions()
    assert "style" not in [decision.id for decision in find_missing(WITH_UNCLEAR, decisions)]
    assert "style" in open_decision_ids(WITH_UNCLEAR, decisions)
    assert "deliverable" not in open_decision_ids(WITH_UNCLEAR, decisions)


def test_empty_message_leaves_all_ten_missing():
    assert len(find_missing([], load_decisions())) == 10


def test_readiness_is_a_plain_count():
    assert readiness_text(1, 10) == "1 of 10 decisions confirmed"


def test_other_business_falls_back_to_base_questions():
    other = pick_questions(["features"], "other")
    unknown = pick_questions(["features"], "bakery")
    assert [question["text"] for question in other] == ["What should visitors be able to do on the site?"]
    assert unknown == other


def test_cafe_adds_its_own_questions():
    texts = [question["text"] for question in pick_questions(["features"], "cafe")]
    assert "Should people be able to order or book a table online?" in texts
    assert "What should visitors be able to do on the site?" in texts


def test_questions_only_cover_open_decisions():
    gaps = {question["gap"] for question in pick_questions(["deadline", "pages"], "store")}
    assert gaps == {"deadline", "pages"}


def test_questions_are_sorted_blocker_first():
    questions = pick_questions([decision.id for decision in load_decisions()], "cafe")
    ranks = [TAG_RANK[question["tag"]] for question in questions]
    assert ranks == sorted(ranks)
    assert set(questions[0]) == {"text", "tag", "reason", "gap", "options"}


def test_question_without_a_tag_takes_the_decision_tag():
    assert pick_questions(["web_address"], "other")[0]["tag"] == "Can wait"


def test_picked_questions_carry_their_answer_choices():
    from app.services.checklist import pick_questions

    questions = pick_questions(["style"], "other")
    assert questions and questions[0]["options"]


def test_every_business_type_has_its_own_questions_within_the_limit():
    from app.config import BUSINESS_TYPES
    from app.services.checklist import decision_ids, load_question_file

    every_gap = list(decision_ids())
    base = {question["text"] for question in load_question_file("base")}
    for business_type in BUSINESS_TYPES:
        picked = pick_questions(every_gap, business_type)
        assert len(picked) <= 20, business_type
        assert any("approves the work" in question["text"] for question in picked), business_type
        if business_type != "other":
            assert {question["text"] for question in picked} - base, business_type
