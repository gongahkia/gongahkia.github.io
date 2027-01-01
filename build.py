#!/usr/bin/env python3
"""Build version 14 of the site from the repository's root content sources."""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import shutil
from datetime import datetime
from pathlib import Path

import content_pipeline as v9
from jinja2 import Environment, FileSystemLoader, select_autoescape
from markupsafe import Markup
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound
from site_validation import verify_seo_output
from math_pipeline import render_static_math
from html_optimizations import optimize_html, optimize_site_html


ROOT = Path(__file__).resolve().parent
SOURCE_ROOT = ROOT
DEFAULT_OUTPUT = ROOT / "dist"
TEMPLATES = ROOT / "templates"
STATIC = ROOT
HOME_SOURCE = ROOT / "content" / "home.html"
DESK = ROOT / "desk"
BASE_URL = v9.BASE_URL.rstrip("/")
PERSON_ID = f"{BASE_URL}/#person"
DEFAULT_SOCIAL_IMAGE_URL = f"{BASE_URL}/asset/portrait/gong-2-og.png"
HOME_DESCRIPTION = (
    "Gabriel Ong is a Product-minded Full Stack Engineer in Singapore "
    "specialising in Production AI Agents."
)

env = Environment(
    loader=FileSystemLoader(TEMPLATES),
    autoescape=select_autoescape(["html", "xml"]),
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build version 14 of the site from the root content sources."
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_OUTPUT),
        help="Output directory (default: dist)",
    )
    return parser.parse_args()


def output_path(value: str) -> Path:
    path = Path(value)
    if not path.is_absolute():
        path = SOURCE_ROOT / path
    return path.resolve()


def clean_output(path: Path) -> None:
    if path == ROOT:
        raise ValueError("refusing to build into a source directory")
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True)


def copy_tree(source: Path, destination: Path) -> None:
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(source, destination)


def copy_static_files(output: Path) -> None:
    v9.copy_root_asset_dir(output)
    copy_tree(SOURCE_ROOT / "resume", output / "resume")
    for section in ("blog", "personal-wiki"):
        source = SOURCE_ROOT / section / "asset"
        if source.exists():
            copy_tree(source, output / section / "asset")
    for filename in ("mermaid.js", "robots.txt", "CNAME"):
        shutil.copy2(SOURCE_ROOT / filename, output / filename)
    copy_tree(STATIC / "fonts", output / "fonts")
    copy_tree(STATIC / "assets", output / "assets")
    # social crawlers need the image referenced by every page's metadata.
    portrait = output / "asset" / "portrait"
    portrait.mkdir(exist_ok=True)
    shutil.copy2(SOURCE_ROOT / "asset" / "portrait" / "gong-2-og.png", portrait / "gong-2-og.png")
    (output / "asset" / "favicon-dark.svg").unlink(missing_ok=True)
    (output / ".nojekyll").write_text("", encoding="utf-8")


def plain(value) -> str:
    return html.unescape(" ".join(re.sub(r"<[^>]+>", "", str(value)).split()))


def desk_data(works: list[dict]) -> str:
    """The facts the desk shows, as a script: works, post and note titles, and the profile."""
    posts, notes, profile = [], [], {}
    for source in (SOURCE_ROOT / "blog" / "posts").glob("*.md"):
        metadata, body = v9.parse_frontmatter(source.read_text(encoding="utf-8"))
        posts.append({"title": metadata["title"], "iso": v9.parse_date_to_iso(metadata["date"]),
                      "words": len(body.split()), "url": f"/blog/posts/{source.stem}.html"})
    posts.sort(key=lambda post: (post["iso"], post["url"]), reverse=True)
    for source in sorted((SOURCE_ROOT / "personal-wiki" / "notes").glob("*.md")):
        metadata, body = v9.parse_frontmatter(source.read_text(encoding="utf-8"))
        notes.append({"title": v9.split_md_title(body)[0].strip("` "), "category": v9.wiki_category(metadata, source).title(),
                      "url": f"/personal-wiki/pages/{source.stem.lower()}.html"})
    for key in ("education", "experience", "awards"):
        profile[key] = []
        for entry in load_profile_entries(key.title()):
            link = re.search(r'href="([^"]+)"', entry["title"])
            profile[key].append({"title": plain(entry["title"]), "href": link[1] if link else None, "date": entry["date"],
                                 "details": [plain(detail) for detail in entry["details"]]})
    data = {"works": [{"slug": work["slug"], "title": work["title"], "date": str(work["date"]), "summary": work["summary"],
                       "href": work["href"], "prose": render_markdown(work["content"], work["source_path"])} for work in works],
            "posts": posts, "notes": notes, **profile}
    return "window.SITE=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";"


def build_desk(output: Path, works: list[dict]) -> None:
    """Ship the desk as one stylesheet and one script, each linked with a hash of its content."""
    styles = "\n".join((DESK / f"{name}.css").read_text(encoding="utf-8") for name in ("base", "desk", "code"))
    site, *parts = [(DESK / f"{name}.js").read_text(encoding="utf-8") for name in ("site", "shared", "copy", "app", "desk", "bell", "hand")]
    script = "\n;\n".join([site, desk_data(works), *parts])
    for name, content in (("desk.css", styles), ("desk.js", script)):
        (output / name).write_text(content, encoding="utf-8")
        env.globals[name.replace(".", "_")] = f"/{name}?v={hashlib.sha256(content.encode()).hexdigest()[:10]}"


def simple_math(match: re.Match[str]) -> str:
    text = re.sub(r"\\(log|ln|sin|cos)", r"\1", match[1])
    text = re.sub(r"\^\{?(\w+)\}?", r"<sup>\1</sup>", text)
    if "\\" in text:
        raise ValueError(f"the desk can only set simple sums, not: {match[1]}")
    return f"<i>{text}</i>"


def desk_fragment(content: str, kind: str) -> str:
    """Point an article's links to this site at the desk, and open the rest in a new tab."""
    def link(match: re.Match[str]) -> str:
        note = re.fullmatch(r"(?:\./|(?:\.\./)*personal-wiki/pages/)?([\w-]+)\.html(?:#.*)?", match[1])
        if note and kind == "wiki":
            return f'href="#wiki/{note[1].lower()}"'
        own = re.fullmatch(re.escape(BASE_URL) + r"/(blog/posts|personal-wiki/pages)/([\w-]+)\.html", match[1])
        return f'href="#{"writing" if own[1] == "blog/posts" else "wiki"}/{own[2]}"' if own else match[0]
    content = re.sub(r'(?<![\w-])href="([^"]*)"', link, content)
    content = re.sub(r'<a (?=[^>]*href="http)', '<a target="_blank" rel="noopener" ', content)
    content = re.sub(r'<span class="arithmatex">\\\((.*?)\\\)</span>', simple_math, content)
    return content.replace("<img ", '<img loading="lazy" ')


def build_desk_pages(output: Path) -> None:
    """Write each article as a bare fragment: .txt, so the sitemap and crawlers see only real pages."""
    for kind, folder in (("writing", "blog/posts"), ("wiki", "personal-wiki/notes")):
        target = output / "pages" / kind
        target.mkdir(parents=True)
        for source in sorted((SOURCE_ROOT / folder).glob("*.md")):
            metadata, body = v9.parse_frontmatter(source.read_text(encoding="utf-8"))
            title, slug = metadata.get("title"), source.stem
            if kind == "wiki":
                title, body = v9.split_md_title(body)
                body, slug = v9.process_wikilinks(strip_duplicate_wiki_title(body, title), source.parent), slug.lower()
            content = render_markdown(body, source)
            if kind == "wiki":
                content = rewrite_wiki_markdown_links(content, source.parent)
            # Headings get the ids they have on the full page, so links within an article land.
            start = f'<body data-heading-anchors><h1 data-toc>{html.escape(str(title))}</h1><section class="prose">'
            content = optimize_html(start + content + "</section></body>", BASE_URL)
            content = content.split('<section class="prose">', 1)[1].removesuffix("</section></body>")
            (target / f"{slug}.txt").write_text(desk_fragment(content, kind), encoding="utf-8")


def load_profile_entries(section_name):
    """Reuse v10's dated profile entries and inline links."""
    source = HOME_SOURCE.read_text(encoding="utf-8")
    section = re.search(rf"<h2>\s*{re.escape(section_name)}\s*</h2>(.*?)</section>", source, re.DOTALL)
    if not section:
        raise ValueError(f"Could not locate v10's {section_name} section")
    rows = re.findall(r"<dl>\s*<dt>(.*?)</dt>\s*<dd>(.*?)</dd>\s*</dl>", section[1], re.DOTALL)
    if not rows or len(rows) != section[1].count("<dl>"):
        raise ValueError(f"Could not read every v10 {section_name} entry")
    entries = []
    for date, details in rows:
        # v10 groups certifications sharing a date with a blank line.
        for item in re.split(r"(?:<br\s*/?>\s*){2,}", details):
            parts = re.split(r"<br\s*/?>", item)
            if len(parts) < 2 or not all(part.strip() for part in [date, *parts]):
                raise ValueError(f"Incomplete v10 {section_name} entry: {date.strip()}")
            entries.append({
                "date": " ".join(html.unescape(date).split()),
                "title": Markup(" ".join(parts[0].split())),
                "details": [Markup(" ".join(part.split())) for part in parts[1:]],
            })
    return entries


def display_date(value):
    parsed = sort_date(value)
    return f"{parsed:%B} {parsed.day}, {parsed.year}" if parsed.year > 1 else str(value)


env.filters["display_date"] = display_date
env.globals["year"] = datetime.now().year
env.filters["iso_date"] = v9.parse_date_to_iso

def page_context(
    title: str,
    root_path: str,
    *,
    route: str,
    meta_description: str,
    og_title: str,
    og_type: str,
    date_published: str | None = None,
    date_modified: str | None = None,
    toc_enabled: bool = False,
    has_math: bool = False,
    has_mermaid: bool = False,
) -> dict:
    canonical_url = f"{BASE_URL}{route}"
    return {
        "page_title": title,
        "root_path": root_path,
        "canonical_url": canonical_url,
        "root_site_url": f"{BASE_URL}/",
        "meta_description": meta_description,
        "og_title": og_title,
        "og_type": og_type,
        "default_image_url": DEFAULT_SOCIAL_IMAGE_URL,
        "person_id": PERSON_ID,
        "date_published": date_published,
        "date_modified": date_modified,
        "toc_enabled": toc_enabled,
        "has_math": has_math,
        "has_mermaid": has_mermaid,
        "active_section": next((section for section in ("work", "blog", "personal-wiki")
                                if route.startswith(f"/{section}/")), "home" if route == "/" else ""),
    }


def write_template(output: Path, relative_path: str, template_name: str, **context) -> Path:
    target = output / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(env.get_template(template_name).render(**context), encoding="utf-8")
    return target


def build_sitemap(output: Path, source_paths: dict[str, Path | list[Path]]) -> None:
    """Create a sitemap for every generated HTML page with Git-derived freshness."""
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for page in sorted(output.rglob("*.html")):
        relative = page.relative_to(output).as_posix()
        if relative == "index.html":
            route = "/"
        elif relative.endswith("/index.html"):
            route = f"/{relative.removesuffix('index.html')}"
        else:
            route = f"/{relative}"
        lastmod = v9.git_lastmod(source_paths[relative])
        lines.extend(
            (
                "  <url>",
                f"    <loc>{html.escape(BASE_URL + route)}</loc>",
                f"    <lastmod>{lastmod}</lastmod>",
                "  </url>",
            )
        )
    lines.append("</urlset>")
    (output / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")


def verify_build_output(output: Path, generated_pages: dict[str, Path | list[Path]]) -> None:
    """Validate permanent files and every page produced for the current content."""
    required_files = {
        "index.html",
        "CNAME",
        "robots.txt",
        "sitemap.xml",
        *generated_pages,
    }
    missing = sorted(
        relative_path
        for relative_path in required_files
        if not (output / relative_path).is_file()
    )
    if missing:
        raise ValueError(
            "build output validation failed; missing file(s):\n"
            + "\n".join(f"  {relative_path}" for relative_path in missing)
        )

    sitemap = (output / "sitemap.xml").read_text(encoding="utf-8")
    if "<urlset" not in sitemap:
        raise ValueError("build output validation failed; sitemap.xml has no urlset")


def format_file_size(size_bytes: int) -> str:
    size_kb = size_bytes / 1024
    return f"{size_bytes}B" if size_kb < 1 else f"{size_kb:.1f}KB"


def sort_date(value: str) -> datetime:
    value = str(value)
    if " to " in value:
        value = value.split(" to ", 1)[0].strip()
    for fmt in ("%d %b %Y", "%d %B %Y", "%Y-%m-%d", "%Y"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            pass
    return datetime.min


def browser_title(title: str) -> str:
    return str(title).strip()


FENCE_START_RE = re.compile(r"^(?P<fence>`{3,}|~{3,})(?P<info>[^\r\n]*)")
MARKDOWN_H1_RE = re.compile(r"^#\s+`?([^`\n]+)`?\s*$")


def code_language_for(source: Path) -> str | None:
    """Use the source filename's language name when Pygments recognises it."""
    try:
        return get_lexer_by_name(source.stem).aliases[0]
    except ClassNotFound:
        return None


def is_closing_fence(line: str, fence: str) -> bool:
    return re.fullmatch(rf"{re.escape(fence)}[ \t]*(?:\r?\n)?", line) is not None


def prepare_markdown(content: str, source: Path) -> str:
    """Preserve Mermaid fences and label otherwise-untyped language-note code."""
    language = code_language_for(source)
    lines = content.splitlines(keepends=True)
    output: list[str] = []
    index = 0

    while index < len(lines):
        opening = lines[index]
        match = FENCE_START_RE.match(opening)
        if not match:
            output.append(opening)
            index += 1
            continue

        fence = match.group("fence")
        closing_index = index + 1
        while closing_index < len(lines) and not is_closing_fence(lines[closing_index], fence):
            closing_index += 1

        if closing_index == len(lines):
            output.append(opening)
            index += 1
            continue

        info = match.group("info").strip().lower()
        code = "".join(lines[index + 1 : closing_index]).rstrip("\r\n")
        if info == "mermaid":
            escaped_code = html.escape(code)
            escaped_attribute = html.escape(code, quote=True)
            output.append(
                f'<div class="mermaid" data-mermaid-source="{escaped_attribute}">\n'
                f"{escaped_code}\n"
                "</div>\n"
            )
        else:
            output.append(f"{fence}{language}\n" if not info and language else opening)
            output.extend(lines[index + 1 : closing_index + 1])
        index = closing_index + 1

    return "".join(output)


def render_markdown(content: str, source: Path) -> str:
    return v9.md_to_html(prepare_markdown(content, source), source)


def strip_duplicate_wiki_title(body: str, title: str) -> str:
    """Drop the source H1 that duplicates the page's semantic H1 header."""
    lines = body.splitlines()
    for index, line in enumerate(lines):
        if not line.strip():
            continue
        match = MARKDOWN_H1_RE.fullmatch(line.strip())
        if not match or match.group(1).strip().casefold() != title.strip().casefold():
            return body
        return "\n".join(lines[index + 1 :]).lstrip("\n")
    return body


def rewrite_wiki_markdown_links(html_content: str, notes_dir: Path) -> str:
    """Resolve legacy relative .md links to the generated wiki pages.

    Some notes predate the current lower-case filenames. Links without a current
    note become plain, visibly-muted references instead of shipping a dead URL.
    """
    note_targets = {
        re.sub(r"[^a-z0-9]", "", note.stem.lower()): f"{note.stem.lower()}.html"
        for note in notes_dir.glob("*.md")
    }

    def replace(match: re.Match[str]) -> str:
        href, label = match.groups()
        path, fragment = href.split("#", 1) if "#" in href else (href, "")
        if "://" in path or path.startswith("/"):
            return match.group(0)
        key = re.sub(r"[^a-z0-9]", "", Path(path).stem.lower())
        destination = note_targets.get(key)
        if destination:
            return f'<a href="{destination}{"#" + fragment if fragment else ""}">{label}</a>'
        return f'<span class="broken-reference">{label}</span>'

    return re.sub(r'<a href="([^"]+\.md(?:#[^"]*)?)">(.*?)</a>', replace, html_content)


def load_works() -> list[dict]:
    works, errors = v9.load_work_entries()
    if errors:
        raise ValueError("\n".join(errors))
    return works


def build_home(output: Path) -> dict[str, list[Path]]:
    profile = {key: load_profile_entries(title) for key, title in (
        ("education", "Education"), ("experience", "Experience"),
        ("awards", "Awards"),
    )}
    write_template(
        output, "index.html", "home.html", **profile,
        **page_context(
            "Gabriel Ong", ".", route="/", meta_description=HOME_DESCRIPTION,
            og_title="Gabriel Ong - Product-minded Full Stack Engineer", og_type="website",
        ),
    )
    return {"index.html": [HOME_SOURCE, TEMPLATES / "home.html", TEMPLATES / "base.html"]}


def build_portfolio(output: Path, works: list[dict]) -> dict[str, list[Path]]:
    portfolio = []
    for work in works:
        portfolio.append({**work, "prose": Markup(render_markdown(work["content"], work["source_path"]))})
    portfolio_content = "\n".join(str(work["prose"]) for work in portfolio)
    write_template(
        output, "work/index.html", "work-index.html", works=portfolio,
        **page_context(
            "Work", "..", route="/work/",
            meta_description="Projects and the stories behind them, by Gabriel Ong.",
            og_title="Work | Gabriel Ong", og_type="website",
            has_math=v9.html_uses_mathjax(portfolio_content),
            has_mermaid=v9.html_uses_mermaid(portfolio_content),
        ),
    )
    return {"work/index.html": [TEMPLATES / "work-index.html", TEMPLATES / "base.html",
                               *[work["source_path"] for work in works]]}


def build_blog(output: Path) -> dict[str, list[Path]]:
    post_dir = SOURCE_ROOT / "blog" / "posts"
    posts = []
    for source in sorted(post_dir.glob("*.md")):
        metadata, markdown_content = v9.parse_frontmatter(source.read_text(encoding="utf-8"))
        errors = v9.validate_frontmatter(metadata, source)
        if errors:
            raise ValueError("\n".join(errors))

        post_type = str(metadata.get("type", "blog"))
        title = str(metadata["title"])
        date = str(metadata["date"])
        filename = f"{source.stem}.html"
        html_content = render_markdown(markdown_content, source)
        posts.append(
            {
                "title": title,
                "date": date,
                "filename": filename,
                "filter_category": "project" if post_type == "tech-writeup" else "general",
                "status": str(metadata.get("status", "")),
                "date_range": str(metadata.get("date_range", "")),
            }
        )
        write_template(
            output,
            f"blog/posts/{filename}",
            "blog-post.html",
            title=title,
            date=date,
            post_type=post_type,
            metadata=metadata,
            content=Markup(html_content),
            **page_context(
                browser_title(title),
                "../..",
                route=f"/blog/posts/{filename}",
                meta_description=f"Blog Post: {title} - Gabriel Ong",
                og_title=title,
                og_type="article",
                date_published=v9.parse_date_to_iso(date),
                date_modified=v9.git_lastmod(source),
                toc_enabled=True,
                has_math=v9.html_uses_mathjax(html_content),
                has_mermaid=v9.html_uses_mermaid(html_content),
            ),
        )

    posts.sort(key=lambda post: sort_date(post["date"]), reverse=True)
    write_template(
        output,
        "blog/index.html",
        "blog-index.html",
        posts=posts,
        **page_context(
            "Writing",
            "..",
            route="/blog/",
            meta_description="Gabriel Ong's blog - thoughts, notes, and project writeups.",
            og_title="Gabriel's Blog",
            og_type="website",
        ),
    )
    return {
        "blog/index.html": [
            TEMPLATES / "blog-index.html",
            TEMPLATES / "base.html",
            *sorted(post_dir.glob("*.md")),
        ],
        **{
            f"blog/posts/{source.stem}.html": [
                source,
                TEMPLATES / "blog-post.html",
                TEMPLATES / "base.html",
            ]
            for source in post_dir.glob("*.md")
        },
    }


def build_wiki(output: Path) -> dict[str, list[Path]]:
    notes_dir = SOURCE_ROOT / "personal-wiki" / "notes"
    notes = []
    for source in sorted(notes_dir.glob("*.md")):
        metadata, markdown_content = v9.parse_frontmatter(source.read_text(encoding="utf-8"))
        title, body = v9.split_md_title(markdown_content)
        body = strip_duplicate_wiki_title(body, title)
        html_content = render_markdown(v9.process_wikilinks(body, notes_dir), source)
        html_content = rewrite_wiki_markdown_links(html_content, notes_dir)
        filename = f"{source.stem.lower()}.html"
        target = write_template(
            output,
            f"personal-wiki/pages/{filename}",
            "wiki-note.html",
            title=title,
            file_size="__FILE_SIZE__",
            loc="__LINE_COUNT__",
            content=Markup(html_content),
            **page_context(
                browser_title(title),
                "../..",
                route=f"/personal-wiki/pages/{filename}",
                meta_description=f"Wiki Note: {title} - Gabriel Ong",
                og_title=f"{title} | Gabriel Ong Wiki",
                og_type="article",
                date_published=v9.parse_date_to_iso("2 Feb 2026"),
                date_modified=v9.git_lastmod(source),
                toc_enabled=True,
                has_math=v9.html_uses_mathjax(html_content),
                has_mermaid=v9.html_uses_mermaid(html_content),
            ),
        )
        rendered = target.read_text(encoding="utf-8")
        rendered = rendered.replace("__FILE_SIZE__", format_file_size(target.stat().st_size))
        rendered = rendered.replace("__LINE_COUNT__", str(len(rendered.splitlines())))
        target.write_text(rendered, encoding="utf-8")
        notes.append(
            {
                "title": title,
                "filename": filename,
                "size": format_file_size(target.stat().st_size),
                "loc": len(rendered.splitlines()),
                "category": v9.wiki_category(metadata, source),
            }
        )

    notes.sort(key=lambda note: note["title"].lower())
    write_template(
        output,
        "personal-wiki/index.html",
        "wiki-index.html",
        notes=notes,
        **page_context(
            "Wiki",
            "..",
            route="/personal-wiki/",
            meta_description=(
                "Gabriel Ong's personal wiki - programming notes, language references, "
                "and CS topics."
            ),
            og_title="Personal Wiki | Gabriel Ong",
            og_type="website",
        ),
    )
    return {
        "personal-wiki/index.html": [
            TEMPLATES / "wiki-index.html",
            TEMPLATES / "base.html",
            *sorted(notes_dir.glob("*.md")),
        ],
        **{
            f"personal-wiki/pages/{source.stem.lower()}.html": [
                source,
                TEMPLATES / "wiki-note.html",
                TEMPLATES / "base.html",
            ]
            for source in notes_dir.glob("*.md")
        },
    }


def build_not_found_page(output: Path) -> None:
    """GitHub Pages serves 404.html at any depth, so its links are root-absolute.

    It is written after the sitemap and SEO checks, which cover indexable pages only.
    """
    write_template(
        output, "404.html", "404.html", robots="noindex",
        **page_context(
            "Page not found", "", route="/404.html",
            meta_description="This page doesn't exist on Gabriel Ong's site.",
            og_title="Page not found", og_type="website",
        ),
    )


def build_site(output: Path) -> None:
    clean_output(output)
    copy_static_files(output)
    works = load_works()
    build_desk(output, works)
    sitemap_sources = build_home(output)
    sitemap_sources.update(build_portfolio(output, works))
    sitemap_sources.update(build_blog(output))
    sitemap_sources.update(build_wiki(output))
    math_pages, equations = render_static_math(output)
    print(f"rendered {equations} equations on {math_pages} pages at build time")
    optimize_site_html(output, BASE_URL)
    build_sitemap(output, sitemap_sources)
    verify_build_output(output, sitemap_sources)
    verify_seo_output(output, BASE_URL)
    build_not_found_page(output)
    build_desk_pages(output)
    print(
        f"built v14 site: {len(works)} projects on /work/, "
        f"{len(list((SOURCE_ROOT / 'blog' / 'posts').glob('*.md')))} posts, "
        f"{len(list((SOURCE_ROOT / 'personal-wiki' / 'notes').glob('*.md')))} notes"
    )


def main() -> None:
    args = parse_args()
    build_site(output_path(args.output))


if __name__ == "__main__":
    main()
