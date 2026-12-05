from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.config import BUSINESS_TYPES
from app.services.checklist import decision_ids

Status = Literal["confirmed", "unclear"]
Tag = Literal["Blocker", "Important", "Can wait"]


def known_decision(value: str) -> str:
    if value not in decision_ids():
        raise ValueError(f"unknown decision: {value}")
    return value


class ReviewRequest(BaseModel):
    text: str


class Item(BaseModel):
    point: str
    status: Status
    decision: str
    quote: str

    _check_decision = field_validator("decision")(known_decision)


class VagueWord(BaseModel):
    word: str
    question: str


class Brief(BaseModel):
    confirmed: list[str]
    to_be_confirmed: list[str]


class Question(BaseModel):
    text: str
    tag: Tag
    reason: str
    gap: str

    _check_gap = field_validator("gap")(known_decision)


class ReviewResponse(BaseModel):
    business_type: str
    items: list[Item]
    dropped_count: int = Field(ge=0)
    missing: list[str]
    vague_words: list[VagueWord]
    readiness: str
    brief: Brief
    deliverables: list[str]
    questions: list[Question]

    @field_validator("business_type")
    @classmethod
    def known_business_type(cls, value: str) -> str:
        if value not in BUSINESS_TYPES:
            raise ValueError(f"unknown business type: {value}")
        return value
