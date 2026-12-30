"""Render every post and note with the site's own builder, into fragments the desk opens. Run: python3 archived/personal-site-v12/build_pages.py"""
import re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent.parent; sys.path.insert(0, str(ROOT))
import build as site
v9 = site.v9; loose = []
def fix(html, kind, name):
    def link(m):
        href = m[1]; page = re.fullmatch(r"(?:\./|(?:\.\./)*personal-wiki/pages/)?([\w-]+)\.html(#.*)?", href)
        if page and kind == "wiki": return f'href="#wiki/{page[1].lower()}"'
        own = re.fullmatch(r"https://gabrielongzm\.com/(blog/posts|personal-wiki/pages)/([\w-]+)\.html", href)
        if own: return f'href="#{"writing" if own[1][0] == "b" else "wiki"}/{own[2]}"'
        if not re.match(r"[a-z]+:|#|//", href): loose.append((name, href))
        return m[0]
    html = re.sub(r'(?<![\w-])href="([^"]*)"', link, html); html = re.sub(r'<a (?=[^>]*href="http)', '<a target="_blank" rel="noopener" ', html)
    for src in re.findall(r'<img[^>]*src="([^"]*)"', html):
        if not src.startswith("http"): loose.append((name, src))
    html = re.sub(r'<span class="arithmatex">\\\((.*?)\\\)</span>', maths, html)
    return re.sub(r"<img ", '<img loading="lazy" ', html)
def maths(m):
    t = re.sub(r"\\(log|ln|sin|cos)", r"\1", m[1]); t = re.sub(r"\^\{?(\w+)\}?", r"<sup>\1</sup>", t); assert "\\" not in t, t; return f"<i>{t}</i>"   # only big-O sums so far; anything harder stops the build
def write(kind, slug, html):
    out = HERE / "pages" / kind / f"{slug}.html"; out.parent.mkdir(parents=True, exist_ok=True); out.write_text(fix(html, kind, slug), encoding="utf-8")
posts = sorted((ROOT / "blog/posts").glob("*.md")); notes_dir = ROOT / "personal-wiki/notes"; notes = sorted(notes_dir.glob("*.md"))
for p in posts: write("writing", p.stem, site.render_markdown(v9.parse_frontmatter(p.read_text(encoding="utf-8"))[1], p))
for p in notes:
    title, body = v9.split_md_title(v9.parse_frontmatter(p.read_text(encoding="utf-8"))[1])
    write("wiki", p.stem.lower(), site.rewrite_wiki_markdown_links(site.render_markdown(v9.process_wikilinks(site.strip_duplicate_wiki_title(body, title), notes_dir), p), notes_dir))
css = (ROOT / "content.css").read_text(encoding="utf-8"); light, night = [" ".join(re.findall(r"--syntax-[\w-]+:[^;]+;", b)) for b in re.findall(r":root[^{]*\{([^}]*)\}", css)[:2]]
rules = "\n".join(m[0] for m in re.finditer(r"(?:\.codehilite \.\w+,?\s*)+\{[^}]*\}", css))
(HERE / "pages/code.css").write_text(f":root{{{light}}}\nhtml[data-palette=dark]{{{night}}}\n{rules}\n", encoding="utf-8")
print(len(posts), "posts", len(notes), "notes; unresolved:", loose[:12], len(loose))
