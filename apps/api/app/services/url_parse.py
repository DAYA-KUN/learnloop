"""Parse educational video URLs into platform + platform_video_id."""

from __future__ import annotations

from urllib.parse import parse_qs, urlparse


def parse_video_url(url: str) -> dict:
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").lower()
    path = parsed.path or ""

    if "youtu.be" in host:
        vid = path.strip("/").split("/")[0]
        if not vid:
            raise ValueError("Invalid YouTube short URL")
        return {
            "platform": "youtube",
            "platform_video_id": vid,
            "url": f"https://www.youtube.com/watch?v={vid}",
        }

    if "youtube.com" in host:
        qs = parse_qs(parsed.query)
        if path.startswith("/watch") and qs.get("v"):
            vid = qs["v"][0]
        elif path.startswith("/shorts/") or path.startswith("/embed/"):
            vid = path.strip("/").split("/")[1]
        else:
            raise ValueError("Could not find YouTube video id in URL")
        return {
            "platform": "youtube",
            "platform_video_id": vid,
            "url": f"https://www.youtube.com/watch?v={vid}",
        }

    if "udemy.com" in host:
        import re

        m = re.search(r"/lecture/(\d+)", path)
        if not m:
            raise ValueError("Udemy URL must include /lecture/<id>")
        lid = m.group(1)
        return {
            "platform": "udemy",
            "platform_video_id": f"udemy-{lid}",
            "url": url,
        }

    if "coursera.org" in host:
        import re

        m = re.search(r"/item/([^/]+)", path) or re.search(r"/lecture/([^/]+)", path)
        pid = m.group(1) if m else path.strip("/").replace("/", "-")[-80:]
        return {
            "platform": "coursera",
            "platform_video_id": f"coursera-{pid}",
            "url": url,
        }

    raise ValueError("Supported URLs: YouTube, Udemy lecture, Coursera lecture")
