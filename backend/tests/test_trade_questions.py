from app.services.ai import read_trade_questions
from app.services.pipeline import MAX_QUESTIONS, add_trade_questions

GOOD = {"text": "Which tattoo styles do you do?", "options": ["Fine line", "Realism"], "multi": True, "from": 0}


def test_bad_extra_questions_are_dropped():
    raw = [GOOD, GOOD, {"text": "Hm?"}, "text", {"text": "Do you take walk-ins?", "options": ["Yes"]}]
    assert read_trade_questions(raw) == [GOOD]
    assert read_trade_questions(None) == []


def test_trade_questions_go_first_with_no_drawings():
    stock = [{"text": "By what date?", "gap": "deadline"}]
    result = add_trade_questions(stock, [GOOD], "tattoo studio")
    assert [q["text"] for q in result] == [GOOD["text"], "By what date?"]
    assert result[0]["gap"] == "pages" and result[0]["sketches"] == [[], []]
    assert result[0]["reason"] == "Asked because of your trade: tattoo studio."


def test_never_more_than_a_link_can_carry():
    stock = [{"text": f"Q{i}", "gap": "pages"} for i in range(MAX_QUESTIONS - 1)]
    extra = [{**GOOD, "text": f"Trade question {i}?"} for i in range(5)]
    assert len(add_trade_questions(stock, extra, "")) == MAX_QUESTIONS
