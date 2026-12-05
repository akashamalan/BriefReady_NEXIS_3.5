import html
import ipaddress
import logging
import re
import socket
from urllib.parse import urljoin, urlparse

import httpx

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 6
MAX_BYTES = 300_000
MAX_REDIRECTS = 3
MAX_CHARS = 1500
USER_AGENT = "Mozilla/5.0 (compatible; BriefReady/1.0)"

TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
DESCRIPTION = re.compile(r"<meta[^>]+name=[\"']description[\"'][^>]*content=[\"']([^\"']*)", re.IGNORECASE)
HIDDEN = re.compile(r"<(script|style|noscript|svg|head)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
TAG = re.compile(r"<[^>]+>")


def is_public(url):
    """Only fetch public web addresses, never the server's own network."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        addresses = socket.getaddrinfo(parsed.hostname, port)
    except (OSError, UnicodeError):
        return False
    return all(ipaddress.ip_address(info[4][0]).is_global for info in addresses)


def fetch_html(url):
    headers = {"User-Agent": USER_AGENT, "Accept": "text/html"}
    with httpx.Client(timeout=TIMEOUT_SECONDS, follow_redirects=False, headers=headers) as client:
        for _ in range(MAX_REDIRECTS + 1):
            if not is_public(url):
                return ""
            with client.stream("GET", url) as response:
                if response.is_redirect:
                    url = urljoin(url, response.headers.get("location", ""))
                    continue
                if response.status_code != 200 or "html" not in response.headers.get("content-type", ""):
                    return ""
                body = b""
                for chunk in response.iter_bytes():
                    body += chunk
                    if len(body) >= MAX_BYTES:
                        break
                return body[:MAX_BYTES].decode(response.encoding or "utf-8", errors="replace")
    return ""


def clean(text):
    return " ".join(html.unescape(text).split())


def page_text(page):
    if not page:
        return ""
    parts = []
    title = TITLE.search(page)
    if title and clean(title.group(1)):
        parts.append(f"Title: {clean(title.group(1))}")
    description = DESCRIPTION.search(page)
    if description and clean(description.group(1)):
        parts.append(f"Description: {clean(description.group(1))}")
    body = clean(TAG.sub(" ", HIDDEN.sub(" ", page)))
    if body:
        parts.append(f"Page text: {body}")
    return "\n".join(parts)[:MAX_CHARS]


def read_website(url):
    if not url:
        return ""
    try:
        return page_text(fetch_html(url))
    except (httpx.HTTPError, ValueError, UnicodeError) as error:
        log.info("Website could not be read: %s", type(error).__name__)
        return ""
