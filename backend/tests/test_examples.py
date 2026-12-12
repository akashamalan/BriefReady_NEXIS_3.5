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
    found, questions = examples.example_questions("I love the design of nicesite.com")
    assert found[0]["read"] is False and "blocks" in found[0]["reason"]
    assert questions[0]["options"] == ["My own website", "A website I like"]
    assert "screenshot" in questions[1]["text"]
    assert all(question["source"] == "example" and question["example"] == "nicesite.com" for question in questions)


def test_read_page_becomes_yes_no_questions(monkeypatch):
    monkeypatch.setattr(examples, "fetch_page", lambda url: (PAGE, url))

    def busy(*args, **kwargs):
        raise examples.AIUnavailable("busy")

    monkeypatch.setattr(examples, "use_keys", busy)
    found, questions = examples.example_questions("Make it like beanthere.com please", own_website="")
    assert found[0]["read"] and found[0]["traits"]
    yes_no = [question for question in questions if question["options"] == ["Yes", "No", "Not sure"]]
    assert yes_no and "Menu" in yes_no[0]["text"]
    assert all("only if they say yes" in question["reason"] for question in yes_no)


def test_own_site_is_not_asked_about(monkeypatch):
    monkeypatch.setattr(examples, "fetch_page", lambda url: (PAGE, url))
    monkeypatch.setattr(examples, "use_keys", lambda call: (_ for _ in ()).throw(examples.AIUnavailable("busy")))
    _, questions = examples.example_questions("our site is beanthere.com", own_website="https://www.beanthere.com")
    assert not any("own website" in question["text"] for question in questions)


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
