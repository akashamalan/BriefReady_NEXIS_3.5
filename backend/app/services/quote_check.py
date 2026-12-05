VALID_STATUSES = ("confirmed", "unclear")
QUOTE_MARKS = " \"'“”‘’`"
STRAIGHTEN = {"‘": "'", "’": "'", "“": '"', "”": '"'}


def normalise(text):
    for curly, straight in STRAIGHTEN.items():
        text = text.replace(curly, straight)
    return " ".join(text.lower().split())


def tidy_quote(quote):
    return " ".join(quote.split()).strip(QUOTE_MARKS)


def is_trustworthy(item, source, decision_ids):
    if not isinstance(item, dict):
        return False
    point = item.get("point")
    quote = item.get("quote")
    if not isinstance(point, str) or not point.strip():
        return False
    if not isinstance(quote, str) or not tidy_quote(quote):
        return False
    if item.get("status") not in VALID_STATUSES:
        return False
    if item.get("decision") not in decision_ids:
        return False
    return normalise(tidy_quote(quote)) in source


def check_quotes(items, text, decision_ids):
    source = normalise(text)
    kept = []
    for item in items:
        if is_trustworthy(item, source, decision_ids):
            kept.append({
                "point": item["point"].strip(),
                "status": item["status"],
                "decision": item["decision"],
                "quote": tidy_quote(item["quote"]),
            })
    dropped = len(items) - len(kept)
    return kept, dropped
