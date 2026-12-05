import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.schemas import ImageRequest, ImageText, ReviewRequest, ReviewResponse
from app.services.ai import AIUnavailable
from app.services.images import InvalidImage, read_image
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
        return run_review(
            request.text,
            request.business_type,
            client_type=request.client_type,
            presence=request.presence,
            business=request.business,
        )
    except InvalidInput as error:
        return error_reply(422, str(error))
    except AIUnavailable as error:
        return error_reply(503, str(error))
    except Exception:
        log.exception("Review failed")
        return error_reply(500, UNEXPECTED_ERROR)


@router.post("/read-image", response_model=ImageText)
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
