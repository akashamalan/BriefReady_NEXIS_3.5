"""Measures the business-aware questions on test messages from many trades, using the real AI.

Run from the backend folder:  .venv/Scripts/python.exe scripts/measure.py
It prints, for each message, which trade profile the AI chose (or that the client is asked instead), and then
the share of freelancer ratings that said "useful" so far, from the same database the app uses.
It spends AI quota, one review per message.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import ratings  # noqa: E402
from app.services.pipeline import ASK_KEY, run_review  # noqa: E402

MESSAGES = [
    ("bakery", "I run a bakery in Coimbatore and need a website where people order cakes."),
    ("tailoring shop", "We have a tailoring shop in Erode. Need a site to show our designs."),
    ("tattoo studio", "Our tattoo studio in Chennai wants a website with bookings."),
    ("photography studio", "I am a wedding photographer. I need a portfolio website."),
    ("diagnostic lab", "Our diagnostic lab in Salem needs a site for booking tests."),
    ("law firm", "We are a small law firm in Madurai. We need a professional website."),
    ("driving school", "My driving school wants a site where learners can join courses."),
    ("function hall", "We rent a function hall for weddings in Tiruppur. Need a website."),
    ("pet shop", "I sell aquarium fish and pet food. I want an online shop."),
    ("yoga centre", "I teach yoga in a small centre. I need a site for class timings."),
    ("drone spraying (not in the list)", "We do crop spraying with drones for farmers around Pollachi. Need a site."),
    ("beekeeper (not in the list)", "I keep bees and sell honey and bee boxes. I want a simple website."),
    ("vague message", "Need a modern website quickly for my business."),
]


def main():
    matched = asked = 0
    print(f"{'Test message':36} {'AI chose':26} {'Client asked?':14} {'Trade questions':16} Seconds")
    for label, text in MESSAGES:
        start = time.time()
        try:
            result = run_review(text)
        except Exception as error:  # the AI can be busy; report it and go on
            print(f"{label:36} FAILED ({type(error).__name__})")
            continue
        fallback = any(question.key == ASK_KEY for question in result.questions)
        trade_questions = sum(1 for question in result.questions if question.key.startswith(("p:", "t:")))
        matched += bool(result.profile)
        asked += fallback
        print(f"{label:36} {result.profile or '(none)':26} {'yes' if fallback else 'no':14} {trade_questions:<16} {time.time() - start:.0f}")
    print(f"\nMatched a profile: {matched} of {len(MESSAGES)}. Client asked what they do: {asked} of {len(MESSAGES)}.")
    results = ratings.stats()
    if results["ratings"]:
        print(f"Freelancer ratings so far: {results['ratings']}, {round(results['share_useful'] * 100)}% useful, "
              f"from {results['trades_rated']} trades.")
    else:
        print("No freelancer ratings yet. Rate questions in the app, then run this again.")


if __name__ == "__main__":
    main()
