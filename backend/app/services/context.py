import re

CONTEXT_TAGS = re.compile(r"</?(business_context|client_message|draft_questions|web_notes)>", re.IGNORECASE)


def safe(text):
    return " ".join(CONTEXT_TAGS.sub("", str(text or "")).split())


def maps_lines(business):
    lines = [f"Google Maps listing: {safe(business.name)}"]
    if business.category:
        lines.append(f"Category: {safe(business.category)}")
    if business.address:
        lines.append(f"Address: {safe(business.address)}")
    lines.append(f"Website: {safe(business.website)}" if business.website else "Website: none listed on Maps")
    if business.rating is not None:
        count = f" from {business.rating_count} reviews" if business.rating_count else ""
        lines.append(f"Rating: {business.rating:.1f} out of 5{count}")
    if business.price_level:
        lines.append(f"Price level: {safe(business.price_level).replace('_', ' ').lower()}")
    if business.summary:
        lines.append(f"Google's summary: {safe(business.summary)}")
    if business.hours:
        lines.append("Opening hours: " + "; ".join(safe(day) for day in business.hours))
    if business.reviews:
        lines.append("Recent Google reviews:")
        for review in business.reviews:
            stars = f"{review.rating:g} stars: " if review.rating is not None else ""
            lines.append(f"- {stars}{safe(review.text)}")
    return lines


def describe_context(client_type=None, presence=None, business=None, website_text=""):
    """Plain text about the business, for the AI to understand who the client is."""
    lines = []
    if client_type:
        lines.append(f"Type of client, chosen by the freelancer: {safe(client_type)}")
    if presence:
        lines.append(f"Where they sell now, chosen by the freelancer: {safe(presence)}")
    if business and business.name:
        lines.extend(maps_lines(business))
    if website_text:
        lines.append("What their current website shows:")
        lines.append(safe(website_text))
    return "\n".join(lines)
