"""Write data.js from the live works, posts, notes and profile. Run: python3 archived/personal-site-v12/build_data.py"""
import json, re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT))
import build as site  # the production builder's own loaders
from content_pipeline import parse_frontmatter, md_to_html, parse_date_to_iso
BASE = "https://gabrielongzm.com/"
LIVE = {  # taken from each repository's homepage field on GitHub
    "yuho": ("https://gabrielongzm.com/yuho/", "Open the playground"), "sea-kayak": ("https://sea-kayak.vercel.app/", "Open the app"),
    "goodman": ("https://addons.mozilla.org/en-US/firefox/addon/goodman/", "Get it for Firefox"),
    "skill-hunter": ("https://addons.mozilla.org/en-GB/firefox/addon/skill-hunter-2/", "Get it for Firefox"),
}
strip = lambda s: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(s))).strip()
works = [{"slug": w["slug"], "title": w["title"], "date": str(w["date"]), "summary": w["summary"], "href": w["href"],
          "live": LIVE.get(w["slug"], (None, None))[0], "liveLabel": LIVE.get(w["slug"], (None, None))[1], "prose": str(site.render_markdown(w["content"], w["source_path"]))} for w in site.load_works()]
posts = []
for path in (ROOT / "blog/posts").glob("*.md"):
    meta, body = parse_frontmatter(path.read_text(encoding="utf-8"))
    posts.append({"title": meta["title"], "date": str(meta["date"]), "iso": parse_date_to_iso(meta["date"]), "words": len(body.split()),
                  "url": f"{BASE}blog/posts/{path.stem}.html", "body": body, "path": path})
posts.sort(key=lambda p: p["iso"], reverse=True)
for i, p in enumerate(posts):
    body, path = p.pop("body"), p.pop("path")
    if i < 3: p["html"] = re.sub(r"<img[^>]*>", "", md_to_html(body, path))  # three newest in full, for the reader draft
notes = []
for path in sorted((ROOT / "personal-wiki/notes").glob("*.md")):
    meta, body = parse_frontmatter(path.read_text(encoding="utf-8"))
    head = re.search(r"^#\s+(.+)$", body, re.M)
    notes.append({"title": (head[1] if head else path.stem).strip("` "), "category": meta.get("category", "General"), "bytes": path.stat().st_size, "url": f"{BASE}personal-wiki/pages/{path.stem}.html"})
def profile(name):
    out = []
    for e in site.load_profile_entries(name.title()):
        link = re.search(r'href="([^"]+)"', str(e["title"]))
        out.append({"title": strip(e["title"]), "href": link[1] if link else None, "date": strip(e["date"]), "details": [strip(d).replace("&amp;", "&") for d in e["details"]]})
    return out
data = {"works": works, "posts": posts, "notes": notes, **{k: profile(k) for k in ("education", "experience", "awards")}}
(HERE / "data.js").write_text("window.SITE=" + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + ";\n", encoding="utf-8")
print({k: len(v) for k, v in data.items()}, [p["title"] for p in posts[:3]])
