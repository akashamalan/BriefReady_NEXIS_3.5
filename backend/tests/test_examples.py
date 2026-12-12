from app.services import examples
from app.services.examples import PageUnreadable, find_links, read_facts

PAGE = """<html><head><title>Bean There Cafe</title>
<meta name="theme-color" content="#1f6f5c">
<style>body { background: #101418; } .btn { background:#d4a24c } h1 { font-family: 'Playfair Display', serif }</style>
</head><body>
<header><nav><a href="/">Home</a><a href="/menu">Menu +</a><a href="/book">Book a table</a><a href="/gallery">Gallery</a></nav></header>
<svg><title>icon-close</title></svg>
<h1>Coffee worth the walk</h1><h2>Our beans</h2><h2>What people say</h2>
<a class="btn" href="/book">Reserve now</a>
<form><input type="date" name="day"><input type="email" name="newsletter"></form>
<iframe src="https://www.google.com/maps/embed?pb=1"></iframe>
<a href="https://instagram.com/x">Instagram</a><a href="tel:123">Call</a>
<p>""" + "word " * 60 + """</p></body></html>"""


def test_finds_links_but_not_emails():
    text = "I like www.example-cafe.com and https://other.in/page. Mail hi@mine.com or see example-cafe.com again"
    assert find_links(text) == ["https://www.example-cafe.com", "https://other.in/page"]


def test_reads_structure_and_look():
    facts = read_facts(PAGE, "https://beanthere.com")
    assert facts["title"] == "Bean There Cafe"
    assert facts["menu"] == ["Home", "Menu", "Book a table", "Gallery"]
    assert "Coffee worth the walk" in facts["headings"]
    assert "Reserve now" in facts["buttons"]
    assert {"booking form", "embedded map", "social media links", "phone link"} <= set(facts["features"])
    assert "dark background" in facts["mood"]
    assert facts["fonts"][0] == "Playfair Display"
    assert facts["colours"] and "black" not in facts["colours"]


def test_unreadable_page_asks_for_a_screenshot(monkeypatch):
    def refuse(url):
        raise PageUnreadable("the site blocks automatic visits")

    monkeypatch.setattr(examples, "fetch_page", refuse)
    found, questions, _ = examples.example_questions("I love the design of nicesite.com")
    assert found[0]["read"] is False and "blocks" in found[0]["reason"]
    assert questions[0]["options"] == ["My own website", "A website I like"]
    assert "screenshot" in questions[1]["text"]
    assert all(question["source"] == "example" and question["example"] == "nicesite.com" for question in questions)


def test_read_page_becomes_yes_no_questions(monkeypatch):
    monkeypatch.setattr(examples, "fetch_page", lambda url: (PAGE, url))

    def busy(*args, **kwargs):
        raise examples.AIUnavailable("busy")

    monkeypatch.setattr(examples, "use_keys", busy)
    found, questions, notes = examples.example_questions("Make it like beanthere.com please", own_website="")
    assert found[0]["read"] and found[0]["traits"]
    yes_no = [question for question in questions if question["options"] == ["Yes", "No", "Not sure"]]
    assert yes_no and "Menu" in yes_no[0]["text"]
    assert all("only if they say yes" in question["reason"] for question in yes_no)
    assert "beanthere.com" in notes and "background #101418" in notes and "Playfair Display" in notes


def test_own_site_is_not_asked_about(monkeypatch):
    monkeypatch.setattr(examples, "fetch_page", lambda url: (PAGE, url))
    monkeypatch.setattr(examples, "use_keys", lambda call: (_ for _ in ()).throw(examples.AIUnavailable("busy")))
    _, questions, notes = examples.example_questions("our site is beanthere.com", own_website="https://www.beanthere.com")
    assert not any("own website" in question["text"] for question in questions)
    assert "client's own site" in notes


def test_retries_a_slow_site_then_gives_a_reason(monkeypatch):
    import httpx

    calls = []

    def slow(client, url, limit, want_html=True):
        calls.append(url)
        raise httpx.ReadTimeout("slow")

    monkeypatch.setattr(examples, "_get", slow)
    monkeypatch.setattr(examples.time, "sleep", lambda seconds: None)
    try:
        examples.fetch_page("https://slow.com")
        raise AssertionError("should not read")
    except PageUnreadable as error:
        assert "too long" in str(error)
    assert len(calls) == 4  # two tries each, with and without www


def test_designed_looks_stay_readable():
    from app.services.ai import read_design, read_looks

    design = read_design({"bg": "#101418", "ink": "#222222", "accent": "#d4a24c", "font": "serif", "corners": "weird", "hero": "split"})
    assert design == {"bg": "#101418", "ink": "#ffffff", "accent": "#d4a24c", "font": "serif", "corners": "soft", "hero": "split"}
    assert read_design({"bg": "red", "ink": "#000000", "accent": "#000000"}) is None
    looks = read_looks([{"id": "bold", "label": "like beanthere", "why": "x", "design": {"bg": "#ffffff", "ink": "#111111", "accent": "#fefefe"}}])
    assert looks[0]["label"] == "Like beanthere" and looks[0]["design"]["accent"] == "#111111"


def test_trade_profile_and_examples_reach_the_question_writer():
    from app.services.prompts import build_question_messages

    profile = {"trade": "cafe", "summary": "Menu and table booking.", "questions": [{"text": "What do you serve?", "options": ["Coffee", "Food"]}]}
    _, user = build_question_messages("hi", "", [{"text": "A?"}], profile=profile, examples="beanthere.com: background #101418")
    assert "<trade_profile>" in user["content"] and "1. What do you serve? Answers: Coffee | Food" in user["content"]
    assert "<example_sites>" in user["content"] and "#101418" in user["content"]


def test_style_questions_follow_the_looks_question():
    from app.services.pipeline import add_style_questions

    questions = [{"text": "Pages?", "gap": "pages"}, {"text": "Which look?", "gap": "style"}, {"text": "When?", "gap": "deadline"}]
    result = add_style_questions(questions, [{"text": "Friendly or formal?", "options": ["Friendly", "Formal", "In between"]}])
    assert [question["text"] for question in result] == ["Pages?", "Which look?", "Friendly or formal?", "When?"]
    assert result[2]["gap"] == "style" and result[2]["key"].startswith("s:")


def test_example_and_looks_questions_survive_the_limit():
    from app.services.pipeline import MAX_QUESTIONS, fit_questions

    example = [{"text": f"Example {n}?", "gap": "style", "source": "example"} for n in range(5)]
    others = [{"text": f"Other {n}?", "gap": "pages"} for n in range(20)]
    looks = {"text": "Which look?", "gap": "style", "designs": [{"bg": "#ffffff"}]}
    pair = {"text": "Friendly or formal?", "gap": "style", "key": "s:1"}
    result = fit_questions(example + others + [looks, pair])
    assert len(result) == MAX_QUESTIONS
    assert result[:7] == example + [looks, pair]
    assert result[-1]["text"] == "Other 12?"


def test_looks_get_a_question_when_the_client_only_described_a_style():
    from app.services.pipeline import apply_looks

    design = {"bg": "#ffffff", "ink": "#111111", "accent": "#0b5d5e", "font": "serif", "corners": "soft", "hero": "split"}
    looks = [{"id": "clean", "label": "Like thirdwave", "why": "x", "design": design}, {"id": "warm", "label": "Warm", "why": "", "design": None}]
    result = apply_looks([{"text": "When?", "gap": "deadline"}], looks, [{"word": "modern", "question": ""}])
    question = result[-1]
    assert question["text"] == 'You said "modern". Which of these looks is closest to what you mean?'
    assert question["options"] == ["Like thirdwave", "Warm", "Not sure, show me examples"]
    assert question["designs"] == [design, None, None]
