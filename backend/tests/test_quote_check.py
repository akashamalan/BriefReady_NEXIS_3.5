from app.services.quote_check import check_quotes

TEXT = "I need a website for my cafe, make it   Modern and quickly. It’s for my customers."
IDS = {"deliverable", "style", "deadline", "audience"}


def item(quote, status="confirmed", decision="deliverable", point="Needs a website"):
    return {"point": point, "status": status, "decision": decision, "quote": quote}


def test_keeps_a_real_quote():
    kept, dropped = check_quotes([item("I need a website")], TEXT, IDS)
    assert kept == [item("I need a website")]
    assert dropped == 0


def test_drops_a_made_up_quote():
    kept, dropped = check_quotes([item("with five pages")], TEXT, IDS)
    assert kept == []
    assert dropped == 1


def test_ignores_case_and_extra_spaces():
    kept, _ = check_quotes([item("make it modern   and QUICKLY", "unclear", "style")], TEXT, IDS)
    assert len(kept) == 1


def test_matches_curly_and_straight_apostrophes():
    kept, _ = check_quotes([item("It's for my customers", decision="audience")], TEXT, IDS)
    assert len(kept) == 1


def test_strips_quote_marks_the_model_added():
    kept, _ = check_quotes([item('"modern"', "unclear", "style")], TEXT, IDS)
    assert kept[0]["quote"] == "modern"


def test_rejects_unknown_decision_id():
    kept, dropped = check_quotes([item("I need a website", decision="budget")], TEXT, IDS)
    assert kept == []
    assert dropped == 1


def test_rejects_unknown_status():
    kept, dropped = check_quotes([item("I need a website", status="maybe")], TEXT, IDS)
    assert (kept, dropped) == ([], 1)


def test_rejects_empty_quote_and_empty_point():
    items = [item("   "), item("I need a website", point="")]
    assert check_quotes(items, TEXT, IDS) == ([], 2)


def test_rejects_items_that_are_not_objects():
    assert check_quotes(["I need a website", None, 5], TEXT, IDS) == ([], 3)


def test_counts_only_the_bad_items():
    items = [item("I need a website"), item("a logo too"), item("quickly", "unclear", "deadline")]
    kept, dropped = check_quotes(items, TEXT, IDS)
    assert [entry["quote"] for entry in kept] == ["I need a website", "quickly"]
    assert dropped == 1
