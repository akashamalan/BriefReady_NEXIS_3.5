from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator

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


Hex = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]


class LookDesign(BaseModel):
    """A website look the AI designed for this client: drawn on the client's page as a small site picture."""
    bg: Hex
    ink: Hex
    accent: Hex
    font: Literal["sans", "serif", "display", "rounded", "mono"] = "sans"
    corners: Literal["sharp", "soft", "round"] = "soft"
    hero: Literal["photo", "split", "centered", "text"] = "photo"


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
    # Used to rate the question and to rank it next time. Empty for questions the freelancer adds.
    key: str = ""
    # "example" when the question comes from a website the client pointed at, named in example.
    source: str = ""
    example: str = ""
    # One design per option of the style question ("Not sure" has none).
    designs: list[LookDesign | None] = Field(default_factory=list)

    _check_gap = field_validator("gap")(known_decision)


class Insight(BaseModel):
    what_it_is: str
    known_for: list[str] = Field(default_factory=list)
    customers_love: list[str] = Field(default_factory=list)
    complaints: list[str] = Field(default_factory=list)
    website: str = ""
    idea: str = ""


class ExampleTrait(BaseModel):
    kind: str
    text: str


class ExampleSite(BaseModel):
    """A website the client linked as an example: what was read from it, or why it could not be."""
    url: str
    domain: str
    read: bool
    reason: str = ""
    traits: list[ExampleTrait] = Field(default_factory=list)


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
    # The trade the AI found, and the profile it was matched to ("" when none fitted and the client is asked).
    trade: str = ""
    profile: str = ""
    examples: list[ExampleSite] = Field(default_factory=list)
    # True when the AI was down and the review was made from the checklist and profiles alone.
    basic: bool = False

    _check_business_type = field_validator("business_type")(known_business_type)


Choice = Annotated[str, StringConstraints(max_length=80)]
Short = Annotated[str, StringConstraints(max_length=20)]


class AnswerItem(BaseModel):
    question: str = Field(..., max_length=300)
    answer: str = Field("", max_length=2000)
    # What the client saw and tapped, so the freelancer can be shown the same cards.
    # All optional: answers sent before these existed still load.
    gap: str = Field("", max_length=40)
    options: list[Choice] = Field(default_factory=list, max_length=10)
    picked: list[Choice] = Field(default_factory=list, max_length=10)
    note: str = Field("", max_length=500)
    multi: bool = False
    looks: list[Short] = Field(default_factory=list, max_length=10)
    sketches: list[Annotated[list[Short], Field(max_length=6)]] = Field(default_factory=list, max_length=10)
    suggested: int = -1
    source: str = Field("", max_length=20)  # "example" when asked about a site the client linked
    example: str = Field("", max_length=120)
    designs: list[LookDesign | None] = Field(default_factory=list, max_length=10)


class AnswersRequest(BaseModel):
    inbox: str = Field(..., max_length=64)
    business: str = Field("", max_length=120)
    answers: list[AnswerItem] = Field(..., min_length=1, max_length=20)


class InboxEntry(BaseModel):
    id: str
    business: str
    answers: list[AnswerItem]
    created: float
    notes: list[str] = Field(default_factory=list)  # the designer's own, one per question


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


class LinkData(BaseModel):
    data: str = Field(..., max_length=30000)


class RatingRequest(BaseModel):
    key: str = Field(..., max_length=80)
    label: str = Field(..., max_length=60)
    text: str = Field("", max_length=300)
    vote: int = Field(..., ge=-1, le=1)
    previous: int = Field(0, ge=-1, le=1)


class MockupRequest(BaseModel):
    business: str = Field("", max_length=120)
    answers: list[AnswerItem] = Field(..., min_length=1, max_length=20)


class MockupSection(BaseModel):
    type: str
    title: str = ""
    items: list[str] = Field(default_factory=list)
    wants: str = ""  # what the client asked for, shown with an arrow
    note: str = ""  # how to build it, for the designer


class MockupPage(BaseModel):
    name: str
    sections: list[MockupSection]


class MockupCheck(BaseModel):
    question: str
    answer: str = ""
    place: str = ""  # such as "Home · 2", "To-do list", or "" when the mockup does not show it
    page: str = ""
    state: str  # shown, todo, missing, open or skipped


class MockupPlan(BaseModel):
    brand: str = ""
    pages: list[MockupPage]
    build: list[str] = Field(default_factory=list)
    ask: list[str] = Field(default_factory=list)
    source: str = "ai"
    checks: list[MockupCheck] = Field(default_factory=list)


class LinkCode(BaseModel):
    code: str


class NotesRequest(BaseModel):
    notes: list[Annotated[str, StringConstraints(max_length=500)]] = Field(..., max_length=20)
