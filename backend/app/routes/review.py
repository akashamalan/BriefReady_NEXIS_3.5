import logging

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.schemas import AnswersRequest, FileRequest, ImageRequest, ImageText, InboxEntry, InboxResponse, ReviewRequest, ReviewResponse, SavedResponse, SavedReview, SaveReviewRequest, LinkCode, LinkData, MockupPlan, MockupRequest, NotesRequest, RatingRequest
from app.services import inbox as inbox_store
from app.services import links as link_store
from app.services import ratings as rating_store
from app.services.mockup import make_plan
from app.services import saved as saved_store
from app.services.database import database_status
from app.services.files import InvalidFile, read_pdf
from app.services.ai import AIUnavailable
from app.services.images import InvalidImage, read_image
from app.services.limits import limit
from app.services.pipeline import InvalidInput, run_review

router = APIRouter()
log = logging.getLogger(__name__)

UNEXPECTED_ERROR = "Something went wrong on our side. Try again in a moment."


def error_reply(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


@router.get("/health")
@router.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/health/database")
def health_database() -> dict[str, str]:
    return {"database": database_status()}


@router.post("/review", response_model=ReviewResponse, dependencies=[Depends(limit("review"))])
def review(request: ReviewRequest) -> ReviewResponse | JSONResponse:
    try:
        return run_review(
            request.text,
            request.business_type,
            client_type=request.client_type,
            presence=request.presence,
            business=request.business,
            attachments=request.attachments,
        )
    except InvalidInput as error:
        return error_reply(422, str(error))
    except AIUnavailable as error:
        return error_reply(503, str(error))
    except Exception:
        log.exception("Review failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/read-image", response_model=ImageText, dependencies=[Depends(limit("read"))])
def read_image_text(request: ImageRequest) -> ImageText | JSONResponse:
    try:
        return ImageText(text=read_image(request.image))
    except InvalidImage as error:
        return error_reply(422, str(error))
    except AIUnavailable as error:
        return error_reply(503, str(error))
    except Exception:
        log.exception("Image reading failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/answers", response_model=InboxEntry, dependencies=[Depends(limit("answers"))])
def send_answers(request: AnswersRequest) -> InboxEntry | JSONResponse:
    try:
        entry = inbox_store.save_answers(request.inbox, request.business, [item.model_dump() for item in request.answers])
        return InboxEntry(**entry)
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Saving answers failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.get("/inbox/{inbox}", response_model=InboxResponse)
def get_inbox(inbox: str, since: float = 0.0) -> InboxResponse | JSONResponse:
    try:
        return InboxResponse(entries=inbox_store.read_inbox(inbox, since))
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Reading the inbox failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/reviews", response_model=SavedReview, dependencies=[Depends(limit("save"))])
def save_review(request: SaveReviewRequest) -> SavedReview | JSONResponse:
    try:
        entry = saved_store.save_review(request.inbox, request.id, request.business, request.message, request.brief, request.questions)
        return SavedReview(**entry)
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Saving a review failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.get("/saved/{inbox}", response_model=SavedResponse)
def get_saved(inbox: str) -> SavedResponse | JSONResponse:
    try:
        return SavedResponse(reviews=saved_store.read_reviews(inbox))
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Reading saved reviews failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.delete("/saved/{inbox}/{review_id}", response_model=None)
def delete_saved(inbox: str, review_id: str) -> dict[str, bool] | JSONResponse:
    try:
        saved_store.delete_review(inbox, review_id)
        return {"deleted": True}
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Deleting a saved review failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/read-file", response_model=ImageText, dependencies=[Depends(limit("read"))])
def read_file_text(request: FileRequest) -> ImageText | JSONResponse:
    try:
        return ImageText(text=read_pdf(request.file))
    except InvalidFile as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("File reading failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.get("/drop/{secret}", response_model=None)
def get_drop_id(secret: str) -> dict[str, str] | JSONResponse:
    """For browsers on plain http (such as a phone on Wi-Fi), which cannot hash by themselves."""
    try:
        inbox_store.check_inbox(secret)
        return {"drop": inbox_store.drop_id(secret)}
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))


@router.post("/links", response_model=LinkCode, dependencies=[Depends(limit("link"))])
def make_link(request: LinkData) -> LinkCode | JSONResponse:
    try:
        return LinkCode(code=link_store.save_link(request.data))
    except link_store.InvalidLink as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Saving a link failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.get("/links/{code}", response_model=LinkData)
def open_link(code: str) -> LinkData | JSONResponse:
    try:
        data = link_store.read_link(code)
    except Exception:
        log.exception("Reading a link failed")
        return error_reply(500, UNEXPECTED_ERROR)
    if data is None:
        return error_reply(404, "This link has expired.")
    return LinkData(data=data)


@router.put("/inbox/{inbox}/{entry_id}/notes", response_model=None, dependencies=[Depends(limit("save"))])
def put_notes(inbox: str, entry_id: str, request: NotesRequest) -> dict[str, bool] | JSONResponse:
    try:
        if not inbox_store.save_notes(inbox, entry_id, request.notes):
            return error_reply(404, "These answers are no longer saved.")
        return {"saved": True}
    except inbox_store.InvalidInbox as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Saving notes failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/ratings", response_model=None, dependencies=[Depends(limit("rate"))])
def rate_question(request: RatingRequest) -> dict[str, bool] | JSONResponse:
    try:
        rating_store.apply_vote(request.key, request.label, request.text, request.vote, request.previous)
        return {"saved": True}
    except rating_store.InvalidRating as error:
        return error_reply(422, str(error))
    except Exception:
        log.exception("Saving a rating failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.get("/ratings/stats", response_model=None)
def rating_stats() -> dict | JSONResponse:
    try:
        return rating_store.stats()
    except Exception:
        log.exception("Reading rating results failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/mockup", response_model=MockupPlan, dependencies=[Depends(limit("mockup"))])
def mockup(request: MockupRequest) -> MockupPlan | JSONResponse:
    try:
        return MockupPlan(**make_plan(request.business, [item.model_dump() for item in request.answers]))
    except Exception:
        log.exception("Making the mock-up failed")
        return error_reply(500, UNEXPECTED_ERROR)
