import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.schemas import ReviewRequest, ReviewResponse
from app.services.ai import AIUnavailable
from app.services.pipeline import InvalidInput, run_review

router = APIRouter()
log = logging.getLogger(__name__)

UNEXPECTED_ERROR = "Something went wrong on our side. Try again in a moment."


def error_reply(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/review", response_model=ReviewResponse)
def review(request: ReviewRequest) -> ReviewResponse | JSONResponse:
    try:
        return run_review(request.text)
    except InvalidInput as error:
        return error_reply(422, str(error))
    except AIUnavailable as error:
        return error_reply(503, str(error))
    except Exception:
        log.exception("Review failed")
        return error_reply(500, UNEXPECTED_ERROR)
