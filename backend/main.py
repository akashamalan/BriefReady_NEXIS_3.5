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
