from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import config
from app.routes.review import router

app = FastAPI(title="BriefReady API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
def bad_request(request, error):
    message = 'Send JSON with a text field, for example {"text": "I need a website"}.'
    return JSONResponse(status_code=422, content={"error": message})


app.include_router(router)
