from app.services.checklist import Decision

DELIVERABLE_DECISIONS = ("deliverable", "pages", "features")


def confirmed_only(items: list[dict]) -> list[dict]:
    return [item for item in items if item["status"] == "confirmed"]


def build_brief(items: list[dict], decisions: tuple[Decision, ...]) -> dict[str, list[str]]:
    confirmed = confirmed_only(items)
    settled = {item["decision"] for item in confirmed}
    facts = [
        f"{decision.label}: {item['point']}"
        for decision in decisions
        for item in confirmed
        if item["decision"] == decision.id
    ]
    open_labels = [decision.label for decision in decisions if decision.id not in settled]
    return {"confirmed": facts, "to_be_confirmed": open_labels}


def list_deliverables(items: list[dict]) -> list[str]:
    return [item["point"] for item in confirmed_only(items) if item["decision"] in DELIVERABLE_DECISIONS]
