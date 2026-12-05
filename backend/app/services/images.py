import base64
import binascii
import re

from app import config
from app.services import ai

DATA_URL = re.compile(r"^data:image/([a-z]+);base64,(.+)$", re.DOTALL)
THINKING = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
NO_TEXT = "NO_TEXT"


class InvalidImage(ValueError):
    pass


def decoded_size(data_url):
    match = DATA_URL.match(data_url or "")
    if not match or match.group(1) not in config.IMAGE_TYPES:
        raise InvalidImage("Add a PNG, JPG, WebP or GIF image.")
    try:
        return len(base64.b64decode(match.group(2), validate=True))
    except (binascii.Error, ValueError):
        raise InvalidImage("That image could not be opened. Try saving it again.")


def tidy_text(reply):
    text = THINKING.sub("", reply).strip()
    if text == NO_TEXT:
        return ""
    return text


def read_image(data_url):
    size = decoded_size(data_url)
    if size > config.MAX_IMAGE_BYTES:
        raise InvalidImage("That image is too large. Keep it under 3 MB.")
    return tidy_text(ai.transcribe(data_url))
