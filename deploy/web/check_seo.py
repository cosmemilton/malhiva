
"""Validate the indexable web artifact, independently of browser JavaScript."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import json
import sys

ORIGIN = "https://malhiva.com.br"
ROUTES = ("/", "/recursos/", "/tutoriais/", "/comandos/", "/downloads/", "/editor/")


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title = ""
        self.in_title = False
        self.meta = {}
        self.canonical = []
        self.lang = None
        self.in_ld = False
        self.ld = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            key = a.get("name") or a.get("property")
            if key:
                self.meta.setdefault(key, []).append(a.get("content", ""))
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical.append(a.get("href"))
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_ld = True

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_ld:
            self.ld.append(data)

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script":
            self.in_ld = False


def validate(root):
    titles, descs = set(), set()
    for route in ROUTES:
        doc = Head()
        doc.feed((root / route.strip("/") / "index.html").read_text(encoding="utf-8"))
        url = ORIGIN + route
        desc = doc.meta.get("description", [])
        assert doc.lang == "pt-BR" and doc.canonical == [url], route
        assert 15 <= len(doc.title) <= 75 and doc.title not in titles, route
        assert len(desc) == 1 and 60 <= len(desc[0]) <= 180 and desc[0] not in descs, route
        assert doc.meta.get("og:url") == [url] and doc.meta.get("og:title") == [doc.title], route
        assert doc.meta.get("og:description") == desc, route
        assert doc.meta.get("twitter:card") == ["summary_large_image"], route
        assert "noindex" not in ",".join(doc.meta.get("robots", [])).lower(), route
        image = urlsplit(doc.meta["og:image"][0])
        assert image.scheme == "https" and image.netloc == "malhiva.com.br", route
        assert (root / image.path.lstrip("/")).is_file(), route
        if route == "/":
            assert doc.meta.get("msvalidate.01"), "Bing ownership verification missing"
            graph = json.loads("".join(doc.ld))["@graph"]
            assert {"WebSite", "SoftwareApplication"} <= {node["@type"] for node in graph}
        titles.add(doc.title)
        descs.add(desc[0])
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [n.text for n in ET.parse(root / "sitemap.xml").findall("s:url/s:loc", ns)]
    assert urls == [ORIGIN + route for route in ROUTES], "Sitemap must match canonical pages"
    robots = (root / "robots.txt").read_text(encoding="utf-8")
    assert "Sitemap: " + ORIGIN + "/sitemap.xml" in robots
    assert "Disallow:" not in robots
    files = list(root.glob("google*.html"))
    assert any(f.read_text(encoding="utf-8").strip() == "google-site-verification: " + f.name for f in files)
    print(f"SEO validated: {len(urls)} canonical pages, unique metadata, social previews, sitemap, robots, ownership proofs.")


if __name__ == "__main__":
    validate(Path(sys.argv[1]))
