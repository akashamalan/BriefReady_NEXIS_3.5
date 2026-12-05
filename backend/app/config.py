import os
from pathlib import Path

from dotenv import load_dotenv

APP_DIR = Path(__file__).resolve().parent
DATA_DIR = APP_DIR / "data"
load_dotenv(APP_DIR.parent / ".env")

# Client answers go to MongoDB when this is set (needed online), else to a local file.
MONGODB_URI = os.getenv("MONGODB_URI", "").strip()
MONGODB_DB = os.getenv("MONGODB_DB", "briefready")
INBOX_DB = Path(os.getenv("INBOX_DB", str(APP_DIR.parent / "storage" / "inbox.db")))

AI_MODEL = os.getenv("AI_MODEL", "openai/gpt-oss-120b")
AI_TIMEOUT_SECONDS = 30
SEARCH_MODEL = os.getenv("SEARCH_MODEL", "openai/gpt-oss-20b")
AI_ATTEMPTS = 2
VISION_MODEL = os.getenv("VISION_MODEL", "qwen/qwen3.8-27b")

MAX_TEXT_LENGTH = 3000
MAX_REVIEW_LENGTH = 12000
# Vercel refuses requests over 4.5 MB, and a file grows by a third when sent as text.
MAX_IMAGE_BYTES = 3_000_000
IMAGE_TYPES = ("png", "jpeg", "webp", "gif")
BUSINESS_TYPES = (
    "cafe", "clinic", "salon", "store", "gym", "school", "hotel", "realestate", "company", "ngo",
    "individual", "other",
)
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
