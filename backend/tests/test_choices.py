from app.services.ai import read_choice, read_choices
from app.services.pipeline import apply_choices

QUESTIONS = [
    {"gap": "features", "text": "What should visitors do?", "options": ["Call you", "Book a time", "Something else"]},
    {"gap": "deadline", "text": "When?", "options": ["Within 1 week", "No fixed date"]},
    {"gap": "style", "text": "Which look?", "options": ["Warm", "Clean"]},
]


def test_good_choice_keeps_options_sketches_and_pick():
    choice = read_choice({
        "options": ["Show my tattoo work", "Book a session", "Something else"],
        "sketches": [["nav", "gallery"], ["hero", "booking", "bogus"], []],
        "suggested": 1,
        "why": "Most new clients book after seeing work.",
    })
    assert choice["options"][0] == "Show my tattoo work"
    assert choice["sketches"] == [["nav", "gallery"], ["hero", "booking"], []]
    assert choice["suggested"] == 1 and choice["why"]


def test_bad_pick_and_sketches_fall_back_safely():
    choice = read_choice({"options": ["A", "B"], "sketches": [["nav"]], "suggested": 9, "why": "x"})
    assert choice == {"options": ["A", "B"], "sketches": [], "suggested": -1, "why": ""}
    assert read_choice({"options": ["Same", "same"]}) is None
    assert read_choice({"options": "nope"}) is None
    assert read_choice({"options": ["A", "B"], "suggested": True})["suggested"] == -1


def test_wrong_count_gives_nothing():
    assert read_choices([{}], 3) == [None, None, None]
    assert read_choices("nope", 2) == [None, None]


def test_choices_skip_style_and_missing_items():
    new = {"options": ["Book a class", "See prices"], "sketches": [], "suggested": 0, "why": "Gyms sell classes."}
    result = apply_choices(QUESTIONS, [new, None, new])
    assert result[0]["options"] == ["Book a class", "See prices"] and result[0]["suggested"] == 0
    assert result[1] == QUESTIONS[1]
    assert result[2] == QUESTIONS[2]
    assert apply_choices(QUESTIONS, []) == QUESTIONS
