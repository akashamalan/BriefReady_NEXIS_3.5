import os
from pathlib import Path

from dotenv import load_dotenv

APP_DIR = Path(__file__).resolve().parent
DATA_DIR = APP_DIR / "data"

load_dotenv(APP_DIR.parent / ".env")

AI_MODEL = os.getenv("AI_MODEL", "openai/gpt-oss-120b")
AI_TIMEOUT_SECONDS = 30
AI_ATTEMPTS = 2
VISION_MODEL = os.getenv("VISION_MODEL", "qwen/qwen3.8-27b")

MAX_TEXT_LENGTH = 3000
MAX_IMAGE_BYTES = 4_000_000
IMAGE_TYPES = ("png", "jpeg", "webp", "gif")
BUSINESS_TYPES = ("cafe", "clinic", "salon", "store", "individual", "other")
ALLOWED_ORIGINS = ["*"]

BUSY_MESSAGE = "The AI is busy, try the example."


def read_keys():
    raw = os.getenv("AI_KEYS") or os.getenv("AI_API_KEY") or ""
    keys = []
    for key in raw.split(","):
        if key.strip():
            keys.append(key.strip())
    return keys


AI_KEYS = read_keys()
