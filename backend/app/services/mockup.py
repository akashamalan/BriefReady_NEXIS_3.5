"""A grey wireframe plan for the website a client described, made from their answers.

The AI plans the pages and sections. Code keeps only what fits (known section types, short text, few pages)
and, if the AI is busy, builds a basic plan from the answers alone. Nothing is stored.
"""
import json
import logging
import re

from groq import GroqError

from app import config
from app.services.ai import AIUnavailable, BadReply, create, short_list, short_text, use_keys
from app.services.prompts import SECTION_TYPES, build_mockup_messages

log = logging.getLogger(__name__)

MAX_PAGES = 6
# Picks that say nothing about the website, so they are not looked for in the mockup.
VAGUE = {"not sure", "something else", "no", "none", "neither", "other", "not sure, show me examples"}
# Words a to-do line uses for answers about the project rather than a page, such as the domain or the deadline.
GAP_WORDS = {
    "web_address": "domain web address name register",
    "deadline": "deadline date launch timeline",
    "content_provider": "text photos content copy write",
    "definition_of_done": "approve approval changes rounds finished",
    "services_wanted": "update maintain maintenance social media support",
    "style": "look style colours colors theme design",
    "deliverable": "website site shop store",
}
SMALL = {"with", "your", "their", "this", "that", "they", "from", "have", "will", "want", "only", "just", "please", "about", "what", "which", "should", "would", "there", "people", "page", "site", "website"}
DEFAULT_SECTIONS = {
    "home": [("hero", "Welcome"), ("cards", "What we offer"), ("cta", "Get in touch")],
    "about": [("text", "About us"), ("gallery", "Our place")],
    "services": [("cards", "Our services"), ("cta", "Ask us")],
    "menu": [("list", "Menu"), ("cta", "Order or visit")],
    "gallery": [("gallery", "Gallery")],
    "contact": [("form", "Send a message"), ("map", "Find us")],
}


def clean_section(raw):
    if not isinstance(raw, dict) or raw.get("type") not in SECTION_TYPES:
        return None
    return {
        "type": raw["type"],
        "title": short_text(raw.get("title"), 50),
        "items": short_list(raw.get("items"), 6, 40),
        "wants": short_text(raw.get("wants"), 90),
        "note": short_text(raw.get("note"), 140),
    }


def read_plan(content):
    try:
        data = json.loads(content or "")
    except json.JSONDecodeError:
        raise BadReply("the reply was not JSON")
    if not isinstance(data, dict) or not isinstance(data.get("pages"), list):
        raise BadReply("the reply had no pages")
    pages, seen = [], set()
    for raw in data["pages"]:
        name = short_text(raw.get("name"), 30) if isinstance(raw, dict) else ""
        sections = [clean_section(item) for item in raw.get("sections", [])[:6]] if name and isinstance(raw.get("sections"), list) else []
        sections = [section for section in sections if section]
        if name and sections and name.lower() not in seen:
            seen.add(name.lower())
            pages.append({"name": name, "sections": sections})
    if not pages:
        raise BadReply("the reply had no usable pages")
    return {
        "brand": short_text(data.get("brand"), 60),
        "pages": pages[:MAX_PAGES],
        "build": short_list(data.get("build"), 8, 140),
        "ask": short_list(data.get("ask"), 5, 140),
        "source": "ai",
    }


def words(text):
    """Words worth matching, cut to their first five letters so "order" finds "ordering"."""
    return {word[:5] for word in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(word) >= 3 and word not in SMALL}


def wanted(item):
    """What the client said in one answer, as text to look for."""
    picks = [pick for pick in item.get("picked") or [] if pick.lower() not in VAGUE]
    said = " ".join(picks + ([item["note"]] if item.get("note") else []))
    # A plain yes or no means the question itself is what they want, such as "Show opening hours?" "Yes".
    if picks and all(pick.lower() in {"yes", "yes, please"} for pick in picks):
        said = f"{item.get('question', '')} {item.get('note', '')}"
    return said, ", ".join(item.get("picked") or []) or item.get("note", "")


def check_answers(plan, answers):
    """For every answer: where the mockup shows it. A real check, so the designer sees what is missing.
    A section that shows a client's answer but has no "client wants" line gets one, so its note is right."""
    places = []
    for page in plan["pages"]:
        for number, section in enumerate(page["sections"], 1):
            text = " ".join([section["title"], section["wants"], section["note"], *section["items"]])
            places.append((f"{page['name']} · {number}", page["name"], section, words(text)))
    page_names = {page["name"].lower(): page["name"] for page in plan["pages"]}
    todo = words(" ".join(plan["build"]))
    checks = []
    for item in answers:
        said, shown = wanted(item)
        row = {"question": item["question"], "answer": shown, "place": "", "page": "", "state": "missing"}
        checks.append(row)
        if not item.get("picked") and not item.get("note"):
            row.update(answer="", state="skipped")
            continue
        # The pages they picked are the page tabs themselves.
        tabs = [page_names[pick.lower()] for pick in item.get("picked") or [] if pick.lower() in page_names]
        if item.get("gap") == "pages" and len(tabs) >= 2:
            row.update(place="Site menu", page=tabs[0], state="shown")
            continue
        looking = words(said)
        best, score = None, 0
        for label, name, section, found in places:
            hits = len(looking & found)
            if hits > score:
                best, score = (label, name, section), hits
        if len((looking | words(GAP_WORDS.get(item.get("gap"), ""))) & todo) > score:
            row.update(place="To-do list", state="todo")
        elif best:
            label, name, section = best
            row.update(place=label, page=name, state="shown")
            if not section["wants"]:
                section["wants"] = short_text(f"{shown} (their answer)", 90)
        elif not looking:
            row["state"] = "open"
    return checks


def picked_pages(answers):
    names = []
    for item in answers:
        options = [option.lower() for option in item.get("options") or []]
        # Trade questions can share the "pages" topic, such as "What do you serve?". Only a page list has Home or Contact.
        if item.get("gap") == "pages" and (not options or "home" in options or "contact" in options):
            names += [option for option in item.get("picked", []) if option.lower() != "something else" and not re.match(r"(yes|no)\b", option.lower())]
    return names


def basic_plan(business, answers):
    """Used when the AI cannot answer: pages from what the client picked, and their answers as the to-do list."""
    names = picked_pages(answers) or ["Home", "About", "Contact"]
    if "home" not in [name.lower() for name in names]:
        names = ["Home"] + names
    pages = []
    chosen = [name.lower() for name in picked_pages(answers)]
    for name in names[:MAX_PAGES]:
        sections = DEFAULT_SECTIONS.get(name.lower(), [("text", name), ("cta", "Get in touch")])
        wants = f"The {name} page (they picked it)" if name.lower() in chosen else ""
        pages.append({"name": name, "sections": [
            {"type": kind, "title": title, "items": [], "wants": wants if i == 0 else "", "note": "A common layout for this page."}
            for i, (kind, title) in enumerate(sections)
        ]})
    build = [f"{item['question']} {', '.join(item['picked'])}" for item in answers if item.get("picked")][:8]
    ask = [item["question"] for item in answers if not item.get("picked") and not item.get("note")][:5]
    return {"brand": "", "pages": pages, "build": build, "ask": ask, "source": "basic"}


def make_plan(business, answers):
    """A plan for the answers (a list of dicts). Always returns one."""
    try:
        reply = use_keys(lambda client: create(
            client,
            model=config.AI_MODEL,
            messages=build_mockup_messages(business, answers),
            response_format={"type": "json_object"},
            temperature=0.3,
        ).choices[0].message.content)
        plan = read_plan(reply)
    except (AIUnavailable, BadReply, GroqError) as error:
        log.warning("Mock-up by AI skipped: %s", type(error).__name__)
        plan = basic_plan(business, answers)
    if business:
        plan["brand"] = business
    plan["checks"] = check_answers(plan, answers)
    plan["ask"] = client_questions(plan, business, answers)
    return plan


def client_questions(plan, business, answers):
    """The questions to send the client: the AI's, then any gap it left out, as a real question."""
    asks = [ask if ask.endswith("?") else f"{ask.rstrip('.')}?" for ask in plan.get("ask", [])]
    mentioned = " ".join(asks).lower()
    extra = []
    if not (business or plan.get("brand")) and "name" not in mentioned:
        extra.append("What is the name of your business, as it should appear on the website?")
    for item in answers:
        # Skipped or "not sure" answers. A plain "No" is an answer, not a gap.
        vague = all(pick.lower().strip() in VAGUE - {"no", "none", "neither"} for pick in item.get("picked") or [])
        if (item.get("note") or "").strip() or not vague:
            continue
        question = item.get("question", "").strip()
        shared = (words(question) & words(mentioned)) - {"websi", "site", "your", "busin", "would", "like"}
        if question and len(shared) < 2:
            extra.append(question if question.endswith("?") else f"{question}?")
    return (extra[:1] + asks + extra[1:])[:6]
