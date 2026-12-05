from app.services.vague_words import find_vague_words


def words_in(text):
    return [entry["word"] for entry in find_vague_words(text)]


def test_finds_modern_and_quickly_in_order():
    assert words_in("I need a website, make it modern and quickly") == ["modern", "quickly"]


def test_each_word_comes_with_a_question():
    result = find_vague_words("quickly please")
    assert result == [{"word": "quickly", "question": "What date do you need it by?"}]


def test_ignores_case_and_repeats():
    assert words_in("MODERN, really Modern, very modern") == ["modern"]


def test_matches_whole_words_only():
    assert words_in("We serve breakfast and handsome coffee") == []


def test_prefers_the_longer_phrase():
    assert words_in("Please finish it as soon as possible") == ["as soon as possible"]


def test_handles_emoji_and_empty_text():
    assert words_in("🚀🚀 modern 🔥") == ["modern"]
    assert words_in("") == []
