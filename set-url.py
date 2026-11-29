#!/usr/bin/env python3
"""Point every absolute URL at your real address.

Run this from the folder that contains index.html:

    python3 set-url.py https://yourname.github.io/irminsul-forge
    python3 set-url.py https://irminsulforge.gg

It rewrites canonical links, og:url, og:image, JSON-LD urls, sitemap.xml and robots.txt.
Nothing else depends on the domain — the site works either way.
"""
import os, re, sys

DEFAULT_OLD = "https://irminsul-forge.github.io"


def detect_current_base():
    if os.path.exists("robots.txt"):
        txt = open("robots.txt", encoding="utf-8").read()
        m = re.search(r"Sitemap:\s*(https?://\S+)/sitemap\.xml", txt)
        if m:
            return m.group(1).rstrip("/")
    return DEFAULT_OLD


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    new = sys.argv[1].rstrip("/")
    if not new.startswith("http"):
        print("Give the full address, including https://")
        sys.exit(1)

    olds = []
    detected = detect_current_base()
    for candidate in (detected, DEFAULT_OLD):
        if candidate and candidate != new and candidate not in olds:
            olds.append(candidate)

    if not olds:
        print("Already set to %s" % new)
        return

    n = 0
    for root, _dirs, files in os.walk("."):
        if os.sep + ".git" in root or root.rstrip(os.sep).endswith(os.sep + "src"):
            continue
        for f in files:
            if not f.endswith((".html", ".xml", ".txt", ".webmanifest", ".js")):
                continue
            p = os.path.join(root, f)
            try:
                s = open(p, encoding="utf-8").read()
            except (UnicodeDecodeError, OSError):
                continue
            updated = s
            for old in olds:
                updated = updated.replace(old, new)
            if updated == s:
                continue
            open(p, "w", encoding="utf-8").write(updated)
            n += 1
    print("Updated %d files to %s" % (n, new))
    print("Now commit + push (or re-upload the changed files) and GitHub Pages will pick it up.")


if __name__ == "__main__":
    main()
