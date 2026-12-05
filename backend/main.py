import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq, GroqError
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).with_name(".env"))

MODEL = os.getenv("AI_MODEL", "openai/gpt-oss-120b")

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AskRequest(BaseModel):
    text: str = Field(min_length=1, max_length=8000)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/ask")
def ask(request: AskRequest):
    key = os.getenv("AI_API_KEY")
    if not key:
        raise HTTPException(500, "AI_API_KEY is not set")
    try:
        completion = Groq(api_key=key).chat.completions.create(
            model=MODEL,
            messages=[{"role": "user", "content": request.text}],
        )
    except GroqError as error:
        raise HTTPException(502, f"AI call failed: {type(error).__name__}")
    return {"answer": completion.choices[0].message.content}


class ReviewRequest(BaseModel):
    text: str


@app.post("/review")
def review(req: ReviewRequest):
    return {
        "items": [
            {"point": "Needs a website", "status": "confirmed", "quote": "I need a website"},
            {"point": "Style is unclear", "status": "unclear", "quote": "modern"},
            {"point": "Deadline is unclear", "status": "unclear", "quote": "quickly"},
        ],
        "dropped_count": 0,
        "missing": ["Pages", "Features", "Content provider", "Definition of done", "Web address"],
        "vague_words": [
            {"word": "modern", "question": "Which websites do you think look modern?"},
            {"word": "quickly", "question": "What date do you need it by?"},
        ],
        "readiness": "1 of 10 decisions confirmed",
        "brief": {
            "confirmed": ["Deliverable: a website"],
            "to_be_confirmed": ["Pages", "Features", "Content", "Deadline"],
        },
        "deliverables": ["Website"],
        "questions": [
            {"text": "How many pages do you need?", "tag": "Blocker", "reason": "Cannot price it without this", "gap": "pages"},
            {"text": "What date do you need it by?", "tag": "Blocker", "reason": "Quickly is not a date", "gap": "deadline"},
        ],
    }
