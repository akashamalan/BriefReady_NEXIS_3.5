import json
import logging

from groq import BadRequestError, Groq, GroqError

from app import config
from app.services.prompts import build_image_messages, build_messages, build_question_messages

log = logging.getLogger(__name__)


class AIUnavailable(Exception):
    pass


class BadReply(Exception):
    pass


def make_client():
    if not config.AI_KEYS:
        raise AIUnavailable(config.BUSY_MESSAGE)
    return Groq(api_key=config.AI_KEYS[0], timeout=config.AI_TIMEOUT_SECONDS, max_retries=1)


def ask_model(client, text, context=""):
    reply = client.chat.completions.create(
        model=config.AI_MODEL,
        messages=build_messages(text, context),
        response_format={"type": "json_object"},
        temperature=0,
    )
    return reply.choices[0].message.content


def ask_vision_model(client, image_url):
    reply = client.chat.completions.create(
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
    return {"business_type": business_type, "items": data["items"]}


def analyse(text, context=""):
    client = make_client()
    for attempt in range(1, config.AI_ATTEMPTS + 1):
        try:
            return read_reply(ask_model(client, text, context))
        except (BadReply, BadRequestError) as error:
            log.warning("AI reply was unusable on attempt %s: %s", attempt, type(error).__name__)
        except GroqError as error:
            log.warning("AI call failed: %s", type(error).__name__)
            raise AIUnavailable(config.BUSY_MESSAGE) from error
    raise AIUnavailable(config.BUSY_MESSAGE)


def transcribe(image_url):
    client = make_client()
    try:
        return ask_vision_model(client, image_url)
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
    return {"about": about, "questions": [q.strip() for q in questions] if usable else None}


def ask_question_writer(client, text, context, questions):
    reply = client.chat.completions.create(
        model=config.AI_MODEL,
        messages=build_question_messages(text, context, questions),
        response_format={"type": "json_object"},
        temperature=0.2,
    )
    return reply.choices[0].message.content


def write_questions(text, context, questions):
    """Plain, personal wording for the questions, plus a short note on the business.

    Returns None when the AI cannot help; the review then keeps the stock questions.
    """
    if not questions and not context:
        return None
    try:
        client = make_client()
        return read_question_reply(ask_question_writer(client, text, context, questions), len(questions))
    except (AIUnavailable, BadReply, GroqError) as error:
        log.warning("Question rewrite skipped: %s", type(error).__name__)
        return None
