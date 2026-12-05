import json
import logging

from groq import BadRequestError, Groq, GroqError

from app import config
from app.services.prompts import build_messages

log = logging.getLogger(__name__)


class AIUnavailable(Exception):
    pass


class BadReply(Exception):
    pass


def make_client():
    if not config.AI_KEYS:
        raise AIUnavailable(config.BUSY_MESSAGE)
    return Groq(api_key=config.AI_KEYS[0], timeout=config.AI_TIMEOUT_SECONDS, max_retries=1)


def ask_model(client, text):
    reply = client.chat.completions.create(
        model=config.AI_MODEL,
        messages=build_messages(text),
        response_format={"type": "json_object"},
        temperature=0,
    )
    return reply.choices[0].message.content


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


def analyse(text):
    client = make_client()
    for attempt in range(1, config.AI_ATTEMPTS + 1):
        try:
            return read_reply(ask_model(client, text))
        except (BadReply, BadRequestError) as error:
            log.warning("AI reply was unusable on attempt %s: %s", attempt, type(error).__name__)
        except GroqError as error:
            log.warning("AI call failed: %s", type(error).__name__)
            raise AIUnavailable(config.BUSY_MESSAGE) from error
    raise AIUnavailable(config.BUSY_MESSAGE)
