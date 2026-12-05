from app.services.brief import build_brief, list_deliverables
from app.services.checklist import load_decisions

ITEMS = [
    {"point": "Needs a website", "status": "confirmed", "decision": "deliverable", "quote": "website"},
    {"point": "Style is unclear", "status": "unclear", "decision": "style", "quote": "modern"},
    {"point": "Needs a menu page", "status": "confirmed", "decision": "pages", "quote": "menu page"},
]


def test_brief_holds_only_confirmed_facts():
    brief = build_brief(ITEMS, load_decisions())
    assert brief["confirmed"] == ["Deliverable: Needs a website", "Pages: Needs a menu page"]


def test_everything_else_is_to_be_confirmed():
    brief = build_brief(ITEMS, load_decisions())
    assert "Style" in brief["to_be_confirmed"]
    assert "Deliverable" not in brief["to_be_confirmed"]
    assert len(brief["to_be_confirmed"]) == 8


def test_empty_message_gives_an_empty_brief():
    brief = build_brief([], load_decisions())
    assert brief["confirmed"] == []
    assert len(brief["to_be_confirmed"]) == 10


def test_deliverables_come_from_confirmed_items_only():
    assert list_deliverables(ITEMS) == ["Needs a website", "Needs a menu page"]
