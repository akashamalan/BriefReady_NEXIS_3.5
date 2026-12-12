import json

from app.services import mockup

ANSWERS = [
    {"question": "Which pages do you need?", "gap": "pages", "picked": ["About", "Gallery", "Something else"], "note": ""},
    {"question": "What should visitors do?", "gap": "features", "picked": ["Book a time"], "note": ""},
    {"question": "Which look?", "gap": "style", "picked": [], "note": ""},
]


def test_basic_plan_uses_the_pages_the_client_picked():
    plan = mockup.basic_plan("Cafe", ANSWERS)
    assert [page["name"] for page in plan["pages"]] == ["Home", "About", "Gallery"]
    assert plan["source"] == "basic"
    assert "What should visitors do? Book a time" in plan["build"]
    assert plan["ask"] == ["Which look?"]
    assert plan["pages"][1]["sections"][0]["wants"] == "The About page (they picked it)"
    assert plan["pages"][0]["sections"][0]["wants"] == ""


def test_the_ai_plan_keeps_only_what_fits():
    reply = json.dumps({
        "pages": [
            {"name": "Home", "sections": [{"type": "hero", "title": "Hi", "items": ["a"] * 9, "wants": "Order online", "note": "x" * 400}, {"type": "evil", "title": "no"}]},
            {"name": "Home", "sections": [{"type": "text"}]},
            {"name": "Empty", "sections": []},
        ],
        "build": ["Booking form"], "ask": [],
    })
    plan = mockup.read_plan(reply)
    assert [page["name"] for page in plan["pages"]] == ["Home"]
    section = plan["pages"][0]["sections"]
    assert len(section) == 1 and len(section[0]["items"]) == 6 and len(section[0]["note"]) == 140
    assert section[0]["wants"] == "Order online"
    assert plan["source"] == "ai"


def test_an_unusable_ai_reply_is_refused():
    for reply in ("not json", "{}", json.dumps({"pages": [{"name": "A", "sections": []}]})):
        try:
            mockup.read_plan(reply)
        except mockup.BadReply:
            continue
        raise AssertionError("expected a refusal")


def test_the_route_falls_back_when_the_ai_is_busy(client, monkeypatch):
    def busy(client_, **kw):
        raise mockup.AIUnavailable("busy")

    monkeypatch.setattr(mockup, "use_keys", lambda call: busy(None))
    body = {"business": "Cafe", "answers": [{"question": "Which pages?", "gap": "pages", "picked": ["About"]}]}
    result = client.post("/mockup", json=body).json()
    assert result["source"] == "basic" and result["pages"][1]["name"] == "About"
    assert client.post("/mockup", json={"answers": []}).status_code == 422


def test_every_answer_is_checked_against_the_mockup():
    plan = {
        "pages": [
            {"name": "Home", "sections": [
                {"type": "hero", "title": "Nexis", "items": ["Order now"], "wants": "Online ordering", "note": ""},
                {"type": "list", "title": "Our place", "items": ["Free Wi-Fi", "Parking"], "wants": "", "note": ""},
            ]},
        ],
        "build": ["Buy the domain nexis.com"],
        "ask": [],
    }
    answers = [
        {"question": "What should visitors do?", "picked": ["Order online"], "note": ""},
        {"question": "Anything else?", "picked": [], "note": "We have free wifi and parking"},
        {"question": "Do you have a web address?", "picked": ["No, please help me get one"], "note": "want nexis domain"},
        {"question": "Show customer reviews?", "picked": ["Yes"], "note": ""},
        {"question": "Which look?", "picked": [], "note": ""},
        {"question": "Anything to add?", "picked": ["Not sure"], "note": ""},
    ]
    checks = mockup.check_answers(plan, answers)
    assert [check["state"] for check in checks] == ["shown", "shown", "todo", "missing", "skipped", "open"]
    assert checks[0]["place"] == "Home · 1" and checks[1]["place"] == "Home · 2"
    assert checks[0]["page"] == "Home"
    # Free Wi-Fi came from the client, so its section now says so.
    assert plan["pages"][0]["sections"][1]["wants"].startswith("We have free wifi")


def test_picked_pages_point_to_the_page_tabs():
    plan = {"pages": [{"name": "Home", "sections": []}, {"name": "Menu", "sections": []}], "build": [], "ask": []}
    checks = mockup.check_answers(plan, [{"question": "Which pages?", "gap": "pages", "picked": ["Home", "Menu"], "note": ""}])
    assert checks[0]["place"] == "Site menu" and checks[0]["state"] == "shown"


def test_project_answers_match_the_to_do_list_by_topic():
    plan = {"pages": [{"name": "Home", "sections": []}], "build": ["Register the domain"], "ask": []}
    answer = {"question": "Do you have a web address?", "gap": "web_address", "picked": ["No, please help me get one"], "note": ""}
    assert mockup.check_answers(plan, [answer])[0]["state"] == "todo"


def test_the_business_name_wins_over_the_ai(client, monkeypatch):
    reply = json.dumps({"brand": "Other", "pages": [{"name": "Home", "sections": [{"type": "hero", "title": "Hi"}]}]})
    monkeypatch.setattr(mockup, "use_keys", lambda call: reply)
    body = {"business": "Nexis", "answers": [{"question": "Which pages?", "gap": "pages", "picked": ["Home"]}]}
    result = client.post("/mockup", json=body).json()
    assert result["brand"] == "Nexis" and result["checks"][0]["state"] in {"shown", "missing"}


def test_gaps_become_questions_for_the_client():
    from app.services.mockup import client_questions

    plan = {"brand": "", "ask": ["Which photos can we use"]}
    answers = [
        {"question": "What should visitors do on the site?", "picked": [], "note": ""},
        {"question": "Do you want online ordering?", "picked": ["No"], "note": ""},
        {"question": "Which look do you like?", "picked": ["Not sure"], "note": ""},
        {"question": "Which pages do you want?", "picked": ["Home"], "note": ""},
    ]
    asks = client_questions(plan, "", answers)
    assert asks[0].startswith("What is the name of your business")
    assert "Which photos can we use?" in asks
    assert "What should visitors do on the site?" in asks
    assert "Which look do you like?" in asks
    assert not any("ordering" in ask for ask in asks)
    assert all(ask.endswith("?") for ask in asks)
