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


def known_business_type(value: str | None) -> str | None:
    if value is not None and value not in BUSINESS_TYPES:
        raise ValueError(f"unknown business type: {value}")
    return value


class MapsReview(BaseModel):
    rating: float | None = None
    text: str = Field("", max_length=1000)


class BusinessInfo(BaseModel):
    name: str = Field("", max_length=200)
    category: str = Field("", max_length=120)
    address: str = Field("", max_length=300)
    website: str = Field("", max_length=500)
    rating: float | None = None
    rating_count: int | None = None
    summary: str = Field("", max_length=1000)
    price_level: str = Field("", max_length=60)
    hours: list[str] = Field(default_factory=list, max_length=7)
    reviews: list[MapsReview] = Field(default_factory=list, max_length=5)


class Attachment(BaseModel):
    name: str = Field("", max_length=120)
    text: str = Field(..., max_length=6000)


class ReviewRequest(BaseModel):
    text: str = ""
    attachments: list[Attachment] = Field(default_factory=list, max_length=10)
    business_type: str | None = None
    client_type: str | None = Field(None, max_length=60)
    presence: str | None = Field(None, max_length=60)
    business: BusinessInfo | None = None

    _check_business_type = field_validator("business_type")(known_business_type)


class ImageRequest(BaseModel):
    image: str


class FileRequest(BaseModel):
    file: str


class ImageText(BaseModel):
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
    options: list[str] = Field(default_factory=list)
    looks: list[str] = Field(default_factory=list)
    sketches: list[list[str]] = Field(default_factory=list)
    suggested: int = -1
    why: str = ""

    _check_gap = field_validator("gap")(known_decision)


class Insight(BaseModel):
    what_it_is: str
    known_for: list[str] = Field(default_factory=list)
    customers_love: list[str] = Field(default_factory=list)
    complaints: list[str] = Field(default_factory=list)
    website: str = ""
    idea: str = ""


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
    about: str = ""
    insight: Insight | None = None
    business_name: str = ""

    _check_business_type = field_validator("business_type")(known_business_type)


class AnswerItem(BaseModel):
    question: str = Field(..., max_length=300)
    answer: str = Field("", max_length=1200)


class AnswersRequest(BaseModel):
    inbox: str = Field(..., max_length=64)
    business: str = Field("", max_length=120)
    answers: list[AnswerItem] = Field(..., min_length=1, max_length=20)


class InboxEntry(BaseModel):
    id: str
    business: str
    answers: list[AnswerItem]
    created: float


class InboxResponse(BaseModel):
    entries: list[InboxEntry]


class SaveReviewRequest(BaseModel):
    inbox: str = Field(..., max_length=64)
    id: str = Field(..., pattern=r"^[A-Za-z0-9_-]{6,40}$")
    business: str = Field("", max_length=120)
    message: str = Field("", max_length=12000)
    brief: str = Field("", max_length=20000)
    questions: list[str] = Field(default_factory=list, max_length=20)


class SavedReview(BaseModel):
    id: str
    business: str
    message: str
    brief: str
    questions: list[str]
    updated: float


class SavedResponse(BaseModel):
    reviews: list[SavedReview]
