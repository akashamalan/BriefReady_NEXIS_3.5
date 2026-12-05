from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import config
from app.routes.review import router
from app.services.limits import TooManyRequests

app = FastAPI(title="BriefReady API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
def bad_request(request, error):
    fields = {part for problem in error.errors() for part in problem.get("loc", ())}
    if "business_type" in fields:
        message = f"Unknown business type. Use one of: {', '.join(config.BUSINESS_TYPES)}."
    elif request.url.path == "/read-image":
        message = 'Send JSON with an image field holding a data URL, for example {"image": "data:image/png;base64,..."}.'
    else:
        message = 'Send JSON with a text field, for example {"text": "I need a website"}.'
    return JSONResponse(status_code=422, content={"error": message})


@app.exception_handler(TooManyRequests)
def too_many(request, error):
    return JSONResponse(status_code=429, content={"error": str(error)})


app.include_router(router)
