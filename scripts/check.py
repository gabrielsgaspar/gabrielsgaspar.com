"""Definition of done for this site: every local link and asset in the HTML resolves.

Usage: python scripts/check.py [folder ...]   (default: the whole repo)
Exit code 1 if any local reference is broken. Placeholder links (href="#") are counted, not failed.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ATTR = re.compile(r'\b(?:href|src)="([^"]*)"')
SKIP = ("http://", "https://", "mailto:", "data:", "javascript:", "tel:")


def check(folders):
    broken, placeholders = [], 0
    for folder in folders:
        for page in sorted(folder.rglob("*.html")):
            if ".git" in page.parts:
                continue
            for ref in ATTR.findall(page.read_text(encoding="utf-8")):
                if ref.startswith("http://"):  # mixed content triggers browser security warnings on an https site
                    broken.append(f"{page.relative_to(ROOT)}: insecure {ref}")
                    continue
                if ref == "#":
                    placeholders += 1
                    continue
                if not ref or ref.startswith(SKIP) or ref.startswith("#"):
                    continue
                path = ref.split("#")[0].split("?")[0]
                target = ROOT / path.lstrip("/") if path.startswith("/") else page.parent / path
                if not target.exists():
                    broken.append(f"{page.relative_to(ROOT)}: {ref}")
    return broken, placeholders


if __name__ == "__main__":
    folders = [ROOT / a for a in sys.argv[1:]] or [ROOT]
    broken, placeholders = check(folders)
    for b in broken:
        print("BROKEN ", b)
    print(f"{len(broken)} broken local reference(s), {placeholders} placeholder link(s) (href=\"#\")")
    sys.exit(1 if broken else 0)
