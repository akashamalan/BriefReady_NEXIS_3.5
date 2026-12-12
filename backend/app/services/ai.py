import json
import re
import logging

from groq import (
    APIConnectionError,
    APIStatusError,
    AuthenticationError,
    BadRequestError,
    Groq,
    GroqError,
    PermissionDeniedError,
    RateLimitError,
)

from app import config
from app.services import keys, providers
from app.services.trades import get_profile
from app.services.prompts import SKETCH_BLOCKS, build_image_messages, build_messages, build_question_messages

log = logging.getLogger(__name__)


class AIUnavailable(Exception):
    pass


class BadReply(Exception):
    pass


_clients = {}


def make_client(key):
    if key not in _clients:
        if providers.provider_of(key) != providers.GROQ:
            _clients[key] = providers.BackupClient(key)
        else:
            # No retries inside the SDK: when a key is limited we move to the next key at once.
            _clients[key] = Groq(api_key=key, timeout=config.AI_TIMEOUT_SECONDS, max_retries=0)
    return _clients[key]


def use_keys(call):
    """Run call(client) with the next key in turn. A limited, refused or failing key rests
    and the next key is tried, so one key running out never stops the app."""
    keys.pool.set_keys(config.AI_KEYS)
    order = keys.pool.order()
    if not order:
        raise AIUnavailable(config.BUSY_MESSAGE)
    last_error = None
    for key in order:
        try:
            return call(make_client(key))
        except RateLimitError as error:
            keys.pool.rest(key, keys.seconds(error.response.headers.get("retry-after"), keys.REFUSED_REST))
            log.warning("AI key %s is rate limited, trying the next key", keys_label(key))
            last_error = error
        except (AuthenticationError, PermissionDeniedError) as error:
            keys.pool.rest(key, keys.BAD_KEY_REST)
            log.warning("AI key %s was refused, trying the next key", keys_label(key))
            last_error = error
        except BadRequestError:
            # The model produced bad JSON; the caller decides whether to ask again.
            raise
        except (APIStatusError, APIConnectionError) as error:
            keys.pool.rest(key, keys.SERVER_ERROR_REST)
            log.warning("AI key %s failed: %s", keys_label(key), type(error).__name__)
            last_error = error
        except providers.ProviderError as error:
            if error.status == 429:
                keys.pool.rest(key, keys.seconds(error.retry_after, keys.REFUSED_REST))
            elif error.status in (400, 401, 403):
                keys.pool.rest(key, keys.BAD_KEY_REST)
            else:
                keys.pool.rest(key, keys.SERVER_ERROR_REST)
            log.warning("AI key %s failed, trying the next key", keys_label(key))
            last_error = error
    raise AIUnavailable(config.BUSY_MESSAGE) from last_error


def keys_label(key):
    return f"#{config.AI_KEYS.index(key) + 1}" if key in config.AI_KEYS else "?"


def create(client, **request):
    """One chat call. Reads the rate-limit headers so a nearly-used key rests in time."""
    if isinstance(client, providers.BackupClient):
        return client.complete(vision=request.get("model") == config.VISION_MODEL, **request)
    raw = client.chat.completions.with_raw_response.create(**request)
    keys.pool.note(client.api_key, raw.headers)
    return raw.parse()


def ask_model(client, text, context=""):
    reply = create(
        client,
        model=config.AI_MODEL,
        messages=build_messages(text, context),
        response_format={"type": "json_object"},
        temperature=0,
    )
    return reply.choices[0].message.content


def ask_vision_model(client, image_url):
    reply = create(
        client,
        model=config.VISION_MODEL,
        messages=build_image_messages(image_url),
        temperature=0,
    )
    return reply.choices[0].message.content or ""


def read_reply(content):
    try:
        data = json.loads(content or "")
    except json.JSONDecodeError:
        raise BadReply("the reply was not JSON")
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise BadReply("the reply had no list of items")
    business_type = data.get("business_type")
    if business_type not in config.BUSINESS_TYPES:
        business_type = "other"
    result = {"business_type": business_type, "items": data["items"]}
    trade = data.get("trade")
    if isinstance(trade, str) and trade.strip():
        result["trade"] = trade.strip()[:60]
    if "profile" in data:
        # "" means the AI found no profile that fits; a missing field means it did not say.
        profile = get_profile(data.get("profile")) if isinstance(data.get("profile"), str) else None
        result["profile"] = profile["id"] if profile else ""
    return result


def analyse(text, context=""):
    for attempt in range(1, config.AI_ATTEMPTS + 1):
        try:
            return read_reply(use_keys(lambda client: ask_model(client, text, context)))
        except (BadReply, BadRequestError) as error:
            log.warning("AI reply was unusable on attempt %s: %s", attempt, type(error).__name__)
        except GroqError as error:
            log.warning("AI call failed: %s", type(error).__name__)
            raise AIUnavailable(config.BUSY_MESSAGE) from error
    raise AIUnavailable(config.BUSY_MESSAGE)


def transcribe(image_url):
    try:
        return use_keys(lambda client: ask_vision_model(client, image_url))
    except GroqError as error:
        log.warning("Image reading failed: %s", type(error).__name__)
        raise AIUnavailable(config.BUSY_MESSAGE) from error


MAX_ABOUT_CHARS = 700
MAX_QUESTION_CHARS = 220


def read_question_reply(content, count):
    try:
        data = json.loads(content or "")
    except json.JSONDecodeError:
        raise BadReply("the reply was not JSON")
    if not isinstance(data, dict):
        raise BadReply("the reply was not an object")
    about = data.get("about")
    about = about.strip()[:MAX_ABOUT_CHARS] if isinstance(about, str) else ""
    questions = data.get("questions")
    usable = (
        isinstance(questions, list)
        and len(questions) == count
        and all(isinstance(q, str) and 3 <= len(q.strip()) <= MAX_QUESTION_CHARS for q in questions)
    )
    return {
        "about": about,
        "questions": [q.strip() for q in questions] if usable else None,
        "insight": read_insight(data.get("insight")),
        "looks": read_looks(data.get("looks")),
        "style_questions": read_style_questions(data.get("style_questions")),
        "choices": read_choices(data.get("choices"), count),
        "name": short_text(data.get("name"), 80),
        "trade": short_text(data.get("trade"), 60),
        "trade_questions": read_trade_questions(data.get("trade_questions")),
    }


def read_sketch(raw):
    if not isinstance(raw, list):
        return []
    blocks = [block for block in raw if isinstance(block, str) and block in SKETCH_BLOCKS]
    return blocks[:6] if len(blocks) >= 2 else []


def read_choice(raw):
    if not isinstance(raw, dict):
        return None
    options = raw.get("options")
    if not isinstance(options, list) or not 2 <= len(options) <= 7:
        return None
    options = [short_text(option, 60) for option in options]
    if not all(options) or len({option.lower() for option in options}) != len(options):
        return None
    sketches = raw.get("sketches")
    sketches = [read_sketch(item) for item in sketches] if isinstance(sketches, list) and len(sketches) == len(options) else []
    if not any(sketches):
        sketches = []
    suggested = raw.get("suggested")
    valid = isinstance(suggested, int) and not isinstance(suggested, bool) and 0 <= suggested < len(options)
    suggested = suggested if valid else -1
    return {
        "options": options,
        "sketches": sketches,
        "suggested": suggested,
        "why": short_text(raw.get("why"), 120) if valid else "",
    }


def read_choices(raw, count):
    if not isinstance(raw, list) or len(raw) != count:
        return [None] * count
    return [read_choice(item) for item in raw]


MAX_TRADE_QUESTIONS = 5


def read_trade_questions(raw):
    """The AI's extra questions for this kind of business. Bad ones are dropped, one by one."""
    if not isinstance(raw, list):
        return []
    result, seen = [], set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        text = short_text(item.get("text"), MAX_QUESTION_CHARS)
        options = item.get("options")
        options = short_list(options, 6, 60) if isinstance(options, list) else []
        options = list(dict.fromkeys(options))
        if len(text) < 8 or len(options) < 2 or text.lower() in seen:
            continue
        seen.add(text.lower())
        source = item.get("from")
        source = source if isinstance(source, int) and not isinstance(source, bool) and source > 0 else 0
        result.append({"text": text, "options": options, "multi": item.get("multi") is True, "from": source})
    return result[:MAX_TRADE_QUESTIONS]


LOOK_IDS = ("warm", "clean", "bold", "elegant", "playful", "calm", "heritage")


def short_text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else ""


def short_list(value, count, limit=120):
    if not isinstance(value, list):
        return []
    return [text for text in (short_text(item, limit) for item in value) if text][:count]


def read_insight(raw):
    if not isinstance(raw, dict):
        return None
    insight = {
        "what_it_is": short_text(raw.get("what_it_is"), 240),
        "known_for": short_list(raw.get("known_for"), 3),
        "customers_love": short_list(raw.get("customers_love"), 3),
        "complaints": short_list(raw.get("complaints"), 2),
        "website": short_text(raw.get("website"), 240),
        "idea": short_text(raw.get("idea"), 240),
    }
    return insight if insight["what_it_is"] else None


def read_looks(raw):
    if not isinstance(raw, list):
        return []
    looks, seen = [], set()
    for item in raw:
        if not isinstance(item, dict) or item.get("id") not in LOOK_IDS or item["id"] in seen:
            continue
        label = short_text(item.get("label"), 40)
        if not label:
            continue
        label = label[0].upper() + label[1:]
        seen.add(item["id"])
        looks.append({"id": item["id"], "label": label, "why": short_text(item.get("why"), 120), "design": read_design(item.get("design"))})
    return looks[:4]


HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
DESIGN_CHOICES = {
    "font": ("sans", "serif", "display", "rounded", "mono"),
    "corners": ("sharp", "soft", "round"),
    "hero": ("photo", "split", "centered", "text"),
}


def brightness(code):
    """Relative luminance of a #rrggbb colour, as used for contrast checks."""
    def channel(value):
        value /= 255
        return value / 12.92 if value <= 0.03928 else ((value + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(int(code[i:i + 2], 16)) for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(first, second):
    high, low = sorted((brightness(first), brightness(second)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def read_design(raw):
    """A look the AI designed, checked so its text stays readable. None when it is unusable."""
    if not isinstance(raw, dict) or not all(isinstance(raw.get(key), str) and HEX.match(raw[key]) for key in ("bg", "ink", "accent")):
        return None
    design = {key: raw[key].lower() for key in ("bg", "ink", "accent")}
    if contrast(design["ink"], design["bg"]) < 4.5:
        design["ink"] = max(("#111111", "#ffffff"), key=lambda ink: contrast(ink, design["bg"]))
    if contrast(design["accent"], design["bg"]) < 1.8:
        design["accent"] = design["ink"]
    for key, allowed in DESIGN_CHOICES.items():
        design[key] = raw.get(key) if raw.get(key) in allowed else allowed[0] if key != "corners" else "soft"
    return design


def read_style_questions(raw):
    if not isinstance(raw, list):
        return []
    questions = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        text = short_text(item.get("text"), 160)
        options = [short_text(option, 40) for option in item.get("options", []) if isinstance(option, str) and option.strip()]
        if text and 2 <= len(options) <= 4:
            questions.append({"text": text, "options": options[:4]})
    return questions[:2]


def ask_question_writer(client, text, context, questions, notes="", profile=None, examples=""):
    reply = create(
        client,
        model=config.AI_MODEL,
        messages=build_question_messages(text, context, questions, notes, profile, examples),
        response_format={"type": "json_object"},
        temperature=0.2,
    )
    return reply.choices[0].message.content


def write_questions(text, context, questions, notes="", profile=None, examples=""):
    """Plain, personal wording for the questions, plus a short note on the business.

    Returns None when the AI cannot help; the review then keeps the stock questions.
    """
    if not questions and not context:
        return None
    try:
        reply = use_keys(lambda client: ask_question_writer(client, text, context, questions, notes, profile, examples))
        return read_question_reply(reply, len(questions))
    except (AIUnavailable, BadReply, GroqError) as error:
        log.warning("Question rewrite skipped: %s", type(error).__name__)
        return None
