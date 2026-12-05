import base64
import io

from pypdf import PdfWriter

from app.schemas import Attachment
from app.services.files import InvalidFile, read_pdf
from app.services.pipeline import InvalidInput, clean_text

import pytest


def pdf_url(raw):
    return "data:application/pdf;base64," + base64.b64encode(raw).decode()


def blank_pdf():
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def test_pdf_without_text_is_explained():
    with pytest.raises(InvalidFile, match="no text"):
        read_pdf(pdf_url(blank_pdf()))


def test_not_a_pdf_is_refused():
    with pytest.raises(InvalidFile):
        read_pdf("data:image/png;base64,AAAA")
    with pytest.raises(InvalidFile):
        read_pdf(pdf_url(b"not really a pdf"))


def test_attachments_join_the_message():
    text = clean_text("Need a site", [Attachment(name="Screenshot 1", text="Client: make it   green")])
    assert text == "Need a site [From Screenshot 1] Client: make it green"


def test_attachments_alone_are_enough():
    assert clean_text("", [Attachment(name="brief.pdf", text="Pages: home")]).startswith("[From brief.pdf]")
    with pytest.raises(InvalidInput):
        clean_text("  ", [])
