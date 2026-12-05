import pytest

from app import config
from app.services import files, inbox, limits

SECRET = "a" * 24
INBOX = inbox.drop_id(SECRET)


class Rows(list):
    def sort(self, key, direction):
        return Rows(sorted(self, key=lambda row: row[key], reverse=direction < 0))

    def skip(self, count):
        return Rows(self[count:])


class FakeCollection:
    """Just enough of a MongoDB collection for the calls the inbox makes."""

    def __init__(self):
        self.rows = []

    def insert_one(self, row):
        self.rows.append(row)

    def find(self, query, fields=None):
        def matches(row):
            if row["inbox"] != query["inbox"]:
                return False
            return "created" not in query or row["created"] > query["created"]["$gt"]

        return Rows(row for row in self.rows if matches(row))

    def delete_many(self, query):
        gone = set(query["_id"]["$in"])
        self.rows = [row for row in self.rows if row["_id"] not in gone]


@pytest.fixture
def mongo(monkeypatch):
    class Database:
        answers = FakeCollection()

    monkeypatch.setattr(inbox, "get_database", lambda: Database)
    return Database.answers


def test_answers_are_stored_in_mongodb(mongo):
    saved = inbox.save_answers(INBOX, "Gym", [{"question": "Q", "answer": "A"}])
    entries = inbox.read_inbox(SECRET)
    assert [entry["id"] for entry in entries] == [saved["id"]]
    assert entries[0]["business"] == "Gym"
    assert mongo.rows[0]["expires"].timestamp() == pytest.approx(saved["created"] + inbox.KEEP_SECONDS)
    assert inbox.read_inbox(INBOX) == []
    assert inbox.read_inbox(SECRET, since=saved["created"]) == []


def test_a_full_inbox_drops_the_oldest(mongo, monkeypatch):
    monkeypatch.setattr(inbox, "MAX_PER_INBOX", 2)
    for name in ("one", "two", "three"):
        inbox.save_answers(INBOX, name, [])
    assert len(mongo.rows) == 2


def test_too_many_reviews_are_refused(client, monkeypatch):
    monkeypatch.setitem(limits.LIMITS, "review", (2, 100))
    codes = [client.post("/review", json={"text": ""}).status_code for _ in range(3)]
    assert codes == [422, 422, 429]


def test_each_person_has_their_own_limit(monkeypatch):
    monkeypatch.setitem(limits.LIMITS, "answers", (1, 100))
    limits.check("answers", "1.1.1.1")
    limits.check("answers", "2.2.2.2")
    with pytest.raises(limits.TooManyRequests):
        limits.check("answers", "1.1.1.1")


def test_a_forged_address_header_is_ignored_off_vercel(monkeypatch):
    class Request:
        headers = {"x-real-ip": "9.9.9.9"}
        client = type("Client", (), {"host": "127.0.0.1"})

    monkeypatch.delenv("VERCEL", raising=False)
    assert limits.client_address(Request) == "127.0.0.1"
    monkeypatch.setenv("VERCEL", "1")
    assert limits.client_address(Request) == "9.9.9.9"


def test_a_large_pdf_is_refused():
    assert files.MAX_PDF_BYTES * 4 / 3 < 4_500_000
    assert config.MAX_IMAGE_BYTES * 4 / 3 < 4_500_000
