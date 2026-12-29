"""Combine the public player with one trusted single-file deck for local use."""
from pathlib import Path
import argparse
import base64
import re
import os
import sys


def prepare(source, path):
    template = Path(__file__).with_name("projector.html").read_text(encoding="utf8")
    marker = 'id="preset"></script>'
    if template.count(marker) != 1:
        raise ValueError("Use an unmodified player as the template.")
    html = source.read_text(encoding="utf-8-sig")
    if not all(f'id="{name}"' in html for name in ["stage", "partner", "slide", "rail"]):
        raise ValueError("Incompatible stage markup.")
    # Strip media and the preview image before writing anything. The same
    # runtime adapter as the file-picker path validates the remaining script.
    html = re.sub(r"""window\.score\s*=\s*["']data:audio/[^"']*["']\s*;""",
                  'window.score="";', html)
    html = re.sub(r'window\.duetArt\s*=\s*\{[^\n]*?\}\s*;(?=\s*window\.score)',
                  'window.duetArt=null;', html)
    html = re.sub(r'<aside\b[^>]*\bid="partner"[^>]*>[\s\S]*?</aside>',
                  '<aside id="partner" hidden></aside>', html, flags=re.I)
    if re.search(r'data:audio/|<audio\b|<video\b|id="guest"|id="still"|window\.duetArt\s*=\s*\{', html, re.I):
        raise ValueError("Unsupported embedded media.")
    payload = base64.b64encode(html.encode("utf8")).decode("ascii")
    content = template.replace(marker, 'id="preset">' + payload + '</script>')
    with path.open('x', encoding="utf8") as out:
        out.write(content)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("deck", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if Path(__file__).resolve().parent in args.output.resolve().parents:
        sys.exit("Keep the local deck outside the public repository.")
    try:
        prepare(args.deck, args.output)
    except (ValueError, OSError) as error:
        sys.exit(str(error))
