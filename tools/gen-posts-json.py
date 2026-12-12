#!/usr/bin/env python3
"""Build posts.json from the AsciiDoc document headers in content/posts/.

Each post needs a header like:

    = Sysadmin 1 Lab 3: Building an Active Directory Domain
    :date: 2026-10-04
    :summary: Standing up a domain with a client, shares, and Group Policy
    :series: Sysadmin 1
    :tags: windows, active-directory

:series: and :tags: are optional. Posts that share a :series: are grouped on
the blog page and linked to each other with previous/next links, in date
order. When two posts in a series have the same date, they are ordered by
filename, unless one sets :series-order: (default 0; higher comes later).

Everything else (slug, url, series_part) is derived from the filename.
"""

import json
import pathlib
import re
import sys


def read_header(path):
    """Pull the doctitle and attributes out of an AsciiDoc document header."""
    title = None
    attrs = {}

    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")

            # the header ends at the first blank line after the title
            if title is not None and not line.strip():
                break

            if title is None and line.startswith("= "):
                title = line[2:].strip()
            elif line.startswith(":") and ":" in line[1:]:
                name, _, value = line[1:].partition(":")
                attrs[name.strip()] = value.strip()

    return title, attrs


def natural_key(text):
    """Sort lab-2 before lab-10."""
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", text)]


def number_series(posts):
    """Give every post in a series its 1-based position in reading order."""
    series = {}
    for post in posts:
        if post["series"]:
            series.setdefault(post["series"], []).append(post)

    for members in series.values():
        members.sort(key=lambda p: (p["date"], p.pop("_order"), natural_key(p["slug"])))
        for index, post in enumerate(members, start=1):
            post["series_part"] = index
            post["series_total"] = len(members)

    for post in posts:
        post.pop("_order", None)


def main():
    src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "content/posts")
    # where the posts are served; the writeups site uses /post/
    url_prefix = sys.argv[2] if len(sys.argv) > 2 else "/blog/post/"
    posts = []

    for path in sorted(src.glob("*.adoc")):
        title, attrs = read_header(path)

        if title is None:
            print(f"{path}: missing '= Title' header", file=sys.stderr)
            return 1

        if "date" not in attrs:
            print(f"{path}: missing ':date:' attribute", file=sys.stderr)
            return 1

        slug = path.stem
        posts.append(
            {
                "title": title,
                "date": attrs["date"],
                "summary": attrs.get("summary", ""),
                "slug": slug,
                "url": f"{url_prefix}{slug}/",
                "series": attrs.get("series", ""),
                "tags": [t.strip().lower() for t in attrs.get("tags", "").split(",") if t.strip()],
                "_order": int(attrs.get("series-order", "0") or 0),
            }
        )

    number_series(posts)
    posts.sort(key=lambda p: (p["date"], natural_key(p["slug"])), reverse=True)
    json.dump(posts, sys.stdout, indent=4)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
