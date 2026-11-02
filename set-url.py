#!/usr/bin/env python3
"""Point every absolute URL at your real address.

Run this once, from the folder that contains index.html:

    python3 set-url.py https://yourname.github.io/irminsul-forge
    python3 set-url.py https://irminsulforge.gg

It rewrites canonical links, og:url, JSON-LD urls, sitemap.xml and robots.txt.
Nothing else depends on the domain — the site works either way.
"""
import os, sys

OLD = "https://irminsul-forge.github.io"


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    new = sys.argv[1].rstrip("/")
    if not new.startswith("http"):
        print("Give the full address, including https://")
        sys.exit(1)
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
            if OLD not in s:
                continue
            open(p, "w", encoding="utf-8").write(s.replace(OLD, new))
            n += 1
    print("Updated %d files to %s" % (n, new))
    print("Now commit + push (or re-upload the changed files) and GitHub Pages will pick it up.")


if __name__ == "__main__":
    main()
