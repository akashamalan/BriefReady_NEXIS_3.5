from app.services import ai, pipeline, ratings
from app.services.trades import find_profile, get_profile, load_trades, profile_list


def analysis(**extra):
    return lambda text, context="": {"business_type": "other", "items": [], **extra}


def test_every_profile_has_what_the_ai_and_the_client_need():
    ids = [entry["id"] for entry in load_trades()]
    assert len(ids) == len(set(ids)) >= 45
    for entry in load_trades():
        assert entry["summary"] and entry["words"] and len(entry["questions"]) >= 3
        assert entry["id"] in profile_list()


def test_profile_lookup_by_id_and_words():
    assert get_profile("tattoo-studio")["trade"] == "tattoo studio"
    assert get_profile("nonsense") is None and get_profile(None) is None
    assert find_profile("we are a tailoring shop")["id"] == "tailoring-shop"
    assert find_profile("I need a website") is None


def test_the_ai_reply_can_name_a_profile_and_a_wrong_one_counts_as_none():
    base = '{"business_type": "other", "items": [], "profile": "%s"}'
    assert ai.read_reply(base % "bakery")["profile"] == "bakery"
    assert ai.read_reply(base % "made-up-trade")["profile"] == ""
    assert "profile" not in ai.read_reply('{"business_type": "other", "items": []}')


def test_a_matched_profile_gives_its_questions_and_no_client_question(monkeypatch):
    monkeypatch.setattr(pipeline, "analyse", analysis(profile="bakery", trade="cake shop"))
    result = pipeline.run_review("I need a website for my shop")
    assert result.profile == "bakery"
    assert result.trade == "bakery"
    assert result.questions[0].text == get_profile("bakery")["questions"][0]["text"]
    assert result.questions[0].key == "p:bakery:1"
    assert "From our bakery profile" in result.questions[0].reason
    assert all(question.key != pipeline.ASK_KEY for question in result.questions)


def test_when_nothing_matches_the_client_is_asked_what_they_do(monkeypatch):
    monkeypatch.setattr(pipeline, "analyse", analysis(profile="", trade="drone spraying"))
    result = pipeline.run_review("I need a website for my business")
    first = result.questions[0]
    assert result.profile == ""
    assert first.key == pipeline.ASK_KEY
    assert first.options == []
    assert "directly" in first.reason


def test_the_ai_questions_keep_their_profile_number(monkeypatch):
    monkeypatch.setattr(pipeline, "analyse", analysis(profile="bakery"))
    written = {"about": "", "questions": None, "trade_questions": [
        {"text": "Which cakes do you bake every day?", "options": ["Plain", "Fancy"], "multi": True, "from": 1},
        {"text": "Do you sell eggless cakes?", "options": ["Yes", "No"], "multi": False, "from": 0},
    ]}
    monkeypatch.setattr(pipeline, "write_questions", lambda text, context, questions, **kw: written)
    keys = [question.key for question in pipeline.run_review("I run a bakery").questions]
    assert keys[0] == "p:bakery:1"
    assert keys[1].startswith("t:bakery:")


def test_votes_are_counted_and_can_be_changed(monkeypatch):
    ratings.apply_vote("p:bakery:1", "bakery", "What do you bake?", 1, 0)
    ratings.apply_vote("p:bakery:1", "bakery", "What do you bake?", 1, 0)
    ratings.apply_vote("p:bakery:1", "bakery", "What do you bake?", -1, 1)
    assert ratings.stats()["useful"] == 1 and ratings.stats()["ratings"] == 2
    ratings.apply_vote("p:bakery:1", "bakery", "What do you bake?", 0, -1)
    assert ratings.stats()["ratings"] == 1


def test_bad_votes_are_refused():
    for key, vote, previous in (("BAD KEY!", 1, 0), ("p:bakery:1", 5, 0), ("p:bakery:1", 1, 7)):
        try:
            ratings.apply_vote(key, "bakery", "x", vote, previous)
        except ratings.InvalidRating:
            continue
        raise AssertionError("expected a refusal")


def test_useful_questions_rank_higher_next_time(monkeypatch):
    monkeypatch.setattr(pipeline, "analyse", analysis(profile="bakery"))
    first = pipeline.run_review("I run a bakery").questions
    assert first[0].key == "p:bakery:1"
    for _ in range(3):
        ratings.apply_vote("p:bakery:2", "bakery", first[1].text, 1, 0)
        ratings.apply_vote("p:bakery:1", "bakery", first[0].text, -1, 0)
    again = pipeline.run_review("I run a bakery").questions
    assert [question.key for question in again[:3]][0] == "p:bakery:2"
    assert again[-1].key != "p:bakery:2"


def test_the_results_show_the_share_useful_per_trade():
    for vote in (1, 1, -1):
        ratings.apply_vote("p:bakery:1", "bakery", "Q?", vote, 0)
    ratings.apply_vote("p:tattoo-studio:1", "tattoo studio", "Q?", 1, 0)
    result = ratings.stats()
    assert result["ratings"] == 4 and result["trades_rated"] == 2
    assert result["share_useful"] == 0.75
    assert result["per_trade"][0] == {"trade": "bakery", "ratings": 3, "useful": 2, "share_useful": 0.67}


def test_rating_routes(client):
    body = {"key": "p:bakery:1", "label": "bakery", "text": "What do you bake?", "vote": 1, "previous": 0}
    assert client.post("/ratings", json=body).json() == {"saved": True}
    assert client.get("/ratings/stats").json()["ratings"] == 1
    assert client.post("/ratings", json={**body, "key": "no way!"}).status_code == 422
    assert client.post("/ratings", json={**body, "vote": 9}).status_code == 422
