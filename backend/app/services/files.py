"""Text from PDFs a freelancer attaches, such as a brief or a menu the client sent."""
import base64
import binascii
import io
import re

from pypdf import PdfReader
from pypdf.errors import PdfReadError

DATA_URL = re.compile(r"^data:application/pdf;base64,(.+)$", re.DOTALL)
MAX_PDF_BYTES = 3_000_000
MAX_PAGES = 20
MAX_CHARS = 6000


class InvalidFile(ValueError):
    pass


def read_pdf(data_url):
    match = DATA_URL.match(data_url or "")
    if not match:
        raise InvalidFile("Add a PDF file.")
    try:
        raw = base64.b64decode(match.group(1), validate=True)
    except (binascii.Error, ValueError):
        raise InvalidFile("That PDF could not be opened. Try saving it again.")
    if len(raw) > MAX_PDF_BYTES:
        raise InvalidFile("That PDF is too large. Keep it under 3 MB.")
    try:
        reader = PdfReader(io.BytesIO(raw))
        if reader.is_encrypted:
            raise InvalidFile("That PDF is locked with a password. Save an unlocked copy and add it again.")
        pages = [page.extract_text() or "" for page in reader.pages[:MAX_PAGES]]
    except InvalidFile:
        raise
    except (PdfReadError, ValueError, KeyError, TypeError):
        raise InvalidFile("That PDF could not be opened. Try saving it again.")
    text = "\n".join(line.strip() for page in pages for line in page.splitlines() if line.strip())
    if not text:
        raise InvalidFile("This PDF has no text to read. If it is a scan, add screenshots of its pages instead.")
    return text[:MAX_CHARS]
