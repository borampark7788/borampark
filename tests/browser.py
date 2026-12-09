#!/usr/bin/env python3
"""Exercise the public UI in Chromium; no live visitor counts or external writes.

python tests/browser.py
python tests/browser.py capture --site ../baseline --output ../browser-baseline
python tests/browser.py compare --reference ../browser-baseline --output ../browser-current

Requires Python Playwright and Chromium. Set CHROMIUM_EXECUTABLE if needed.

Visual comparisons normalize only the text and datetime attribute of the one
`.home-updated time` element to the captured baseline date. A content update may
change that date intentionally; all surrounding text, layout and pixels remain
subject to exact comparison. This affects test DOMs only, never site files.

The approved PDF-only changes are a first-page SNU logo, blue divider rules and
2.5pt section gaps. PDF text/order and typography remain invariant; first-page
image placement, actual blue rules and page-bounded text replace old pixel equality.
The legacy Short CV baseline additionally removes only its Selected Research
Support section, as approved; both Full modes retain all research grants.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import functools
import http.server
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
from urllib.parse import parse_qs, urlencode, urlparse

from playwright.sync_api import sync_playwright, expect


PAGES = {
    "home": "/",
    "publications": "/publications.html",
    "profile": "/profile.html",
    "education": "/education.html",
    "cv": "/cv.html",
}
VIEWPORTS = {"desktop": {"width": 1280, "height": 900}, "mobile": {"width": 390, "height": 844}}
CV_BUTTONS = ["full-cv", "full-cv-without-talks", "short-cv"]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def serve(directory):
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(directory))
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def dataset(site):
    html = (site / "index.html").read_text()
    embedded = re.search(r'<script\b(?=[^>]*\bid="site-data")(?=[^>]*\btype="application/json")[^>]*>(.*?)</script>', html, re.S)
    if embedded:
        return json.loads(embedded[1])
    for name in ("data/site.json", "data/site-data.json", "src/data.json", "src/site-data.json"):
        source = site / name
        if source.exists():
            return json.loads(source.read_text())
    raise AssertionError("No site dataset found")


def configure(context):
    # Keep every test local. Known external images/services have deterministic
    # fixtures so provider outages cannot change screenshots or visitor counts.
    context.route("**/*", lambda route: route.continue_()
                  if urlparse(route.request.url).hostname in ("127.0.0.1", "localhost")
                  else route.abort())
    context.route("https://www.swarmchestrate.eu/wp-content/uploads/2024/08/SNU_logo_1024_768.png", lambda route: route.fulfill(
        status=200, content_type="image/png", body=logo_fixture()
    ))
    context.route("https://hitscounter.dev/api/hit?*", lambda route: route.fulfill(
        status=200, content_type="image/svg+xml",
        body='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="20"><rect width="120" height="20" fill="#003876"/></svg>'
    ))
    context.route("https://hitscounter.dev/api/history?*", lambda route: route.fulfill(
        status=200, content_type="application/json", body=json.dumps({
            "total_hits": 12,
            "history": [{"hit_date": "2026-12-01", "hit_count": 5}, {"hit_date": "2026-11-30", "hit_count": 7}],
        })
    ))
    context.add_init_script("""window.__printed=[]; window.print=()=>{
      window.__printed.push({short:document.getElementById('cv').classList.contains('short-cv'),
        html:document.getElementById('cv-print-content').innerHTML,
        text:document.getElementById('cv-print-content').innerText});
    };""")


@functools.lru_cache(maxsize=1)
def logo_fixture():
    # Rasterize once: browser SVG raster-cache timing produced different edge
    # coverage despite identical source, geometry and all surrounding pixels.
    from PIL import Image, ImageDraw
    image = Image.new("RGBA", (1024, 768), (255, 255, 255, 0))
    ImageDraw.Draw(image).ellipse((196, 68, 828, 700), outline="#003876", width=32)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def prepare_capture(page, viewport):
    page.mouse.move(viewport["width"] - 1, 1)
    page.evaluate("""async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,image=>image.decode().catch(()=>{})));
      window.scrollTo({top:0,behavior:'instant'});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    }""")


def screen_geometry(page):
    return page.evaluate("""()=>Array.from(document.body.querySelectorAll('*'))
      .filter(el=>{const r=el.getBoundingClientRect();return el.namespaceURI==='http://www.w3.org/1999/xhtml'&&el.checkVisibility({checkVisibilityCSS:true})&&r.width>0&&r.height>0})
      .map(el=>{const r=el.getBoundingClientRect();return {
        tag:el.tagName,id:['student-institution','alumni-institution','alumni-section'].includes(el.id)?'':el.id,
        classes:el.getAttribute('class'),rect:[r.x+scrollX,r.y+scrollY,r.width,r.height].map(n=>Math.round(n*64)/64)
      }})""")


def geometry_differences(before, after):
    """Compare full-document positions on the 1/64 CSS-pixel layout grid.

    A full-page screenshot can restore different scroll offsets after capture;
    document coordinates preserve exact layout without treating scrolling as drift.
    SVG stays pixel-tested.
    Three new student-region IDs are metadata only; their text, tags, classes,
    geometry and pixels are still compared against the unchanged baseline.
    """
    differences = []
    if len(before) != len(after):
        differences.append({"before_elements":len(before),"after_elements":len(after)})
    for index in range(max(len(before),len(after))):
        old=before[index] if index<len(before) else None
        new=after[index] if index<len(after) else None
        if old != new:
            differences.append({"index":index,"before":old,"after":new})
            if len(differences)>=10:
                break
    return differences


def raster_noise(before, after, diff):
    """Only measured, tiny antialias noise at existing edges may pass.

    At most 64 changed pixels, at most 2/255 per channel, and each pixel must
    neighbor a contrast of at least 16/255. Flat-area changes always fail.
    Text and every visible element rectangle remain exact gates.
    """
    bounds = diff.getbbox()
    if bounds is None:
        return {"accepted": False, "changed_pixels": 0, "max_channel_delta": 0}
    changed = [(x, y, max(diff.getpixel((x, y))))
               for y in range(bounds[1], bounds[3]) for x in range(bounds[0], bounds[2])
               if max(diff.getpixel((x, y)))]
    max_delta = max(delta for _, _, delta in changed)
    accepted = len(changed) <= 64 and max_delta <= 2
    if accepted:
        def at_edge(image, x, y):
            center = image.getpixel((x, y))
            return any(max(abs(a-b) for a,b in zip(center,image.getpixel((nx,ny)))) >= 16
                       for ny in range(max(0,y-1),min(image.height,y+2))
                       for nx in range(max(0,x-1),min(image.width,x+2)))
        accepted = all(at_edge(before,x,y) and at_edge(after,x,y) for x,y,_ in changed)
    return {"accepted": accepted, "changed_pixels": len(changed), "max_channel_delta": max_delta}


def visit(page, base, path):
    page.goto(base + path, wait_until="networkidle")
    expect(page.locator(".page:visible")).to_have_count(1)


def keys(page):
    return page.locator("#paper-list [data-bib]").evaluate_all("els=>els.map(e=>e.dataset.bib)")


def assert_papers(page, records):
    actual = keys(page)
    expected = [p["key"] for p in records]
    assert len(actual) == len(expected), f"paper count: {len(actual)} != {len(expected)}; {page.url}"
    assert len(actual) == len(set(actual)), "duplicate publications"
    assert set(actual) == set(expected), f"publication selection differs: {set(actual)^set(expected)}"


def assert_year(page, data, year):
    expect(page.locator("#publications")).to_be_visible()
    expect(page.locator("#paper-list .year-filter-note")).to_contain_text(f"Year: {year}")
    assert_papers(page, [p for p in data["papers"] if p["id"] is not None and p["year"] == year])
    assert page.locator('#status [data-status="Published / accepted"]').get_attribute("aria-pressed") == "true"


def assert_unfiltered_status(page,data,status):
    """A status tab starts its complete list; selections are never inherited."""
    expect(page.locator("#search")).to_have_value("")
    expect(page.locator('#topics [data-topic="All"]')).to_have_attribute("aria-pressed","true")
    expect(page.locator(f'#status [data-status="{status}"]')).to_have_attribute("aria-pressed","true")
    assert page.locator("#paper-list .year-filter-note").count()==0
    codes={"Published / accepted":"published","Preprints / manuscripts":"preprints","List of coauthors":"coauthors"}
    assert parse_qs(urlparse(page.url).query)==({"status":[codes[status]]} if status!="All" else {})
    if status=="List of coauthors":
        counts={}
        for paper in data["papers"]:
            if paper["id"] is not None:
                for author in set(paper["authors"])-{"Boram Park"}:
                    counts[author]=counts.get(author,0)+1
        actual=page.locator(".coauthor-count").evaluate_all("els=>Object.fromEntries(els.map(e=>[e.dataset.author,Number(e.textContent.replace(/[()]/g,''))]))")
        assert actual==counts
    else:
        records=data["papers"] if status=="All" else [paper for paper in data["papers"] if (paper["id"] is not None)==(status=="Published / accepted")]
        assert_papers(page,records)


def assert_cv_buttons(page):
    assert page.locator(".cv-print-actions button").evaluate_all("els=>els.map(el=>el.id)") == CV_BUTTONS
    for button in CV_BUTTONS:
        expect(page.locator(f"#{button}")).to_be_visible()
        expect(page.locator(f"#{button}")).to_be_enabled()


def without_talks_snapshot(page):
    return page.locator("#cv-print-content").evaluate("""el=>{
      const clone=el.cloneNode(true);clone.querySelectorAll('.cv-talks').forEach(section=>section.remove());
      return {html:clone.innerHTML,text:clone.textContent};
    }""")


def normalize_legacy_short_support(page):
    """Apply only the approved Short CV support-section removal to the old DOM."""
    page.evaluate("""()=>{
      const headings=Array.from(document.querySelectorAll('#cv-print-content h2'))
        .filter(el=>el.textContent.trim()==='Selected Research Support');
      if(headings.length!==1)throw Error('Expected exactly one legacy Short CV Selected Research Support section');
      headings[0].closest('.section').remove();
      const content=document.getElementById('cv-print-content');
      Object.assign(window.__printed.at(-1),{html:content.innerHTML,text:content.innerText});
    }""")


def print_metrics(page):
    """Capture actual print CSS; only logo, blue rules and section gaps may change."""
    page.emulate_media(media="print")
    try:
        return page.evaluate("""()=>{
          const logo=document.querySelector('.cv-print-logo');
          const typography=Array.from(document.querySelectorAll('.cvheader h1,.cvheader p,#cv-print-content h2,#cv-print-content h3,#cv-print-content p,#cv-print-content li,#cv-print-content .date'))
            .filter(el=>el.checkVisibility({checkVisibilityCSS:true})).map(el=>{const s=getComputedStyle(el);return {
              text:el.textContent,tag:el.tagName,id:el.id,in_talks:Boolean(el.closest('.cv-talks')),
              font:[s.fontFamily,s.fontSize,s.fontWeight,s.fontStyle,s.lineHeight,s.letterSpacing,s.color]
            }});
          const dividers=Array.from(document.querySelectorAll('.cvheader,#cv-print-content h2')).map(el=>{
            const s=getComputedStyle(el);return {color:s.borderBottomColor,width:parseFloat(s.borderBottomWidth),style:s.borderBottomStyle};
          });
          return {typography,dividers,logo:logo?{src:logo.getAttribute('src'),loaded:logo.complete&&logo.naturalWidth>0,
            width:logo.getBoundingClientRect().width,height:logo.getBoundingClientRect().height}:null,
            sectionGaps:Array.from(document.querySelectorAll('#cv-print-content > .section + .section')).map(el=>parseFloat(getComputedStyle(el).marginTop))};
        }""")
    finally:
        # Python's None omits this parameter; the literal "null" sends no-override.
        page.emulate_media(media="null")
        assert not page.evaluate("matchMedia('print').matches"), "Print media override was not cleared"


def pdf_summary(path):
    import fitz
    running_header = "Curriculum Vitae | Boram Park | Seoul National University"
    with fitz.open(path) as document:
        text = re.sub(r"\s+", " ", " ".join(page.get_text().replace(running_header, "") for page in document)).strip()
        images, outside, rules = [], [], []
        for number, page in enumerate(document):
            images.append([list(item["bbox"]) for item in page.get_image_info()])
            for word in page.get_text("words"):
                if word[0] < -0.5 or word[1] < -0.5 or word[2] > page.rect.width + 0.5 or word[3] > page.rect.height + 0.5:
                    outside.append({"page": number+1, "word": word[4], "box": list(word[:4])})
            for drawing in page.get_drawings():
                box=drawing["rect"]
                if box.width > 100 and box.height <= 2:
                    color=drawing.get("fill") or drawing.get("color")
                    if color is not None:
                        rules.append({"page":number+1,"color":list(color),"box":list(box)})
        return {"text":text,"pages":len(document),"sizes":[list(page.rect) for page in document],
                "images":images,"outside_text":outside,"rules":rules}


def capture(browser, site, base, output, baseline=False, comparison_date=None):
    output.mkdir(parents=True, exist_ok=True)
    result = {}
    for viewport_name, viewport in VIEWPORTS.items():
        context = browser.new_context(viewport=viewport, device_scale_factor=1, reduced_motion="reduce")
        configure(context)
        page = context.new_page()
        for name, path in PAGES.items():
            # The historical publications.html is broken; use the working home
            # document's existing hash route to record its intended visual design.
            visit(page, base, ("/#" + name if name != "home" else "/") if baseline else path)
            expect(page.locator(f"#{name}")).to_be_visible()
            if name == "home":
                updated = page.locator(".home-updated time")
                expect(updated).to_have_count(1)
                if comparison_date is not None:
                    updated.evaluate("(el,date)=>{el.textContent=date.text;el.setAttribute('datetime',date.datetime)}", comparison_date)
                if viewport_name == "desktop":
                    date = updated.evaluate("el=>({text:el.textContent,datetime:el.getAttribute('datetime')})")
                    (output / "comparison-metadata.json").write_text(json.dumps({
                        "home_updated_date": date,
                        "normalization": "Only .home-updated time text and datetime use the baseline date; surrounding content and all other pixels are compared exactly.",
                        "approved_short_cv_change": "Remove only the legacy Selected Research Support section from Short CV; both Full modes preserve grants.",
                    }, ensure_ascii=False, indent=2))
            prepare_capture(page, viewport)
            page.screenshot(path=str(output / f"{viewport_name}-{name}.png"), full_page=True, animations="disabled")
            result[f"{viewport_name}-{name}"] = page.locator(f"#{name}").evaluate("e=>({text:e.innerText,html:e.innerHTML})")
            result[f"{viewport_name}-{name}"]["screen_text"] = page.locator("body").inner_text()
            result[f"{viewport_name}-{name}"]["layout"] = screen_geometry(page)
            if name == "cv":
                page.locator("#short-cv").click()
                if baseline:
                    normalize_legacy_short_support(page)
                result[f"{viewport_name}-cv-short-print"] = page.evaluate("window.__printed.at(-1)")
                result[f"{viewport_name}-cv-short-print"]["metrics"] = print_metrics(page)
                if viewport_name == "desktop":
                    page.pdf(path=str(output / "cv-short.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
                page.locator("#full-cv").click()
                result[f"{viewport_name}-cv-full-print"] = page.evaluate("window.__printed.at(-1)")
                result[f"{viewport_name}-cv-full-print"]["without_talks"] = without_talks_snapshot(page)
                result[f"{viewport_name}-cv-full-print"]["metrics"] = print_metrics(page)
                if viewport_name == "desktop":
                    page.pdf(path=str(output / "cv-full.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
                if not baseline:
                    page.locator("#full-cv-without-talks").click()
                    result[f"{viewport_name}-cv-full-without-talks-print"] = page.evaluate("window.__printed.at(-1)")
                    result[f"{viewport_name}-cv-full-without-talks-print"]["metrics"] = print_metrics(page)
                    if viewport_name == "desktop":
                        page.pdf(path=str(output / "cv-full-without-talks.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
        context.close()
    (output / "content.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
    return result


def compare_capture(current, reference, output):
    from PIL import Image, ImageChops
    baseline = json.loads((reference / "content.json").read_text())
    comparisons, failures = [], []
    for name, value in current.items():
        if name.endswith("-cv-full-without-talks-print"):
            original=copy.deepcopy(baseline[name.replace("-full-without-talks-print","-full-print")])
            original["text"]=original["without_talks"]["text"]
            original["metrics"]["typography"]=[entry for entry in original["metrics"]["typography"] if not entry["in_talks"]]
            for entry in original["metrics"]["typography"]:
                if entry["id"]=="cv-print-kind": entry["text"]="Curriculum Vitae (without Talks)"
        else:
            original = baseline[name]
        # DOM may change structurally, but text and print content remain invariant.
        if value["text"] != original["text"]:
            failures.append(f"Visible content changed: {name}")
        picture = output / f"{name}.png"
        if not picture.exists():
            metrics=value["metrics"]
            if metrics["typography"] != original["metrics"]["typography"]:
                failures.append(f"Unapproved CV text typography changed: {name}")
            logo=metrics["logo"]
            if not (logo and logo["src"]=="/snu-logo.png" and logo["loaded"] and 60<logo["width"]<75 and 60<logo["height"]<75):
                failures.append(f"CV local first-page logo not ready: {name}")
            if not all(d["color"]=="rgb(26, 45, 86)" and d["width"]>0 and d["style"]=="solid" for d in metrics["dividers"]):
                failures.append(f"CV divider blue missing: {name}")
            if not metrics["sectionGaps"] or not all(abs(gap-10/3)<0.05 for gap in metrics["sectionGaps"]):
                failures.append(f"CV approved 2.5pt inter-section gap missing: {name}")
            continue
        if value["screen_text"] != original["screen_text"]:
            failures.append(f"Visible screen text changed: {name}")
        same_layout = value["layout"] == original["layout"]
        layout_diff=geometry_differences(original["layout"],value["layout"])
        if not same_layout:
            failures.append(f"Visible element geometry changed: {name}: {json.dumps(layout_diff[:2],ensure_ascii=False)}")
        before = Image.open(reference / picture.name).convert("RGB")
        after = Image.open(picture).convert("RGB")
        if before.size != after.size:
            failures.append(f"Layout dimensions changed: {name}: {before.size} -> {after.size}")
            comparisons.append({"page": name, "before_size": before.size, "after_size": after.size, "identical_pixels": False})
            continue
        diff = ImageChops.difference(before, after)
        bounds = diff.getbbox()
        noise = raster_noise(before, after, diff)
        if bounds:
            diff.save(output / f"{name}-diff.png")
            if not noise["accepted"]:
                failures.append(f"Visible pixels changed: {name}: {bounds}")
        comparisons.append({"page": name, "size": after.size, "identical_pixels": bounds is None,
                            "identical_layout": same_layout, "geometry_differences":layout_diff,
                            "difference_bounds": bounds, "edge_raster_noise": noise})
    for kind in ("full", "short", "full-without-talks"):
        before = pdf_summary(reference / ("cv-full.pdf" if kind=="full-without-talks" else f"cv-{kind}.pdf"))
        if kind=="full-without-talks":
            assert before["text"].count("Presentations")==1, "Baseline Presentations heading is ambiguous"
            before["text"]=before["text"].split("Presentations",1)[0].strip().replace("Curriculum Vitae","Curriculum Vitae (without Talks)",1)
        after = pdf_summary(output / f"cv-{kind}.pdf")
        same = before["text"] == after["text"]
        one_logo = len(after["images"][0])==1 and all(not images for images in after["images"][1:])
        if one_logo:
            x0,y0,x1,y1=after["images"][0][0]
            one_logo=0<=x0<x1<=200 and 0<=y0<y1<=160
        blue=(26/255,45/255,86/255)
        blue_rules=bool(after["rules"]) and all(len(rule["color"])==3 and all(abs(a-b)<0.005 for a,b in zip(rule["color"],blue)) for rule in after["rules"])
        if not same: failures.append(f"{kind.title()} CV PDF lost or reordered text")
        if not one_logo: failures.append(f"{kind.title()} CV PDF logo is not first-page-only at top-left")
        if not blue_rules: failures.append(f"{kind.title()} CV PDF divider rules are not blue")
        if after["outside_text"]: failures.append(f"{kind.title()} CV PDF text exceeds page bounds")
        comparisons.append({"print":kind,"before_pages":before["pages"],"after_pages":after["pages"],
          "identical_document_text_and_order":same,"first_page_only_logo":one_logo,"blue_dividers":blue_rules,
          "outside_text":after["outside_text"],"image_boxes":after["images"],
          "approved_design_changes":"First-page logo, blue rules, 2.5pt section gaps; original typography and content preserved."})
    (output / "comparison.json").write_text(json.dumps(comparisons, indent=2))
    assert not failures, "; ".join(failures)
    return comparisons


def regression(browser, site, base, output):
    data = dataset(site)
    output.mkdir(parents=True, exist_ok=True)
    papers = data["papers"]
    published = [p for p in papers if p["id"] is not None]
    preprints = [p for p in papers if p["id"] is None]
    errors, results = [], []
    context = browser.new_context(viewport=VIEWPORTS["desktop"], reduced_motion="reduce", permissions=["clipboard-read", "clipboard-write"])
    configure(context)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(f"HTTP {response.status}: {response.url}") if response.status >= 400 and response.url.startswith(base) else None)

    for name, path in PAGES.items():
        visit(page, base, path)
        expect(page.locator(f"#{name}")).to_be_visible()
        assert page.locator(".page:visible").count() == 1
        expect(page.locator(f'nav a[href="{path}"]')).to_have_attribute("aria-current", "page")
        assert page.locator(".page:visible").inner_text().strip()
        if name == "home":
            expect(page.locator("#research-profiles a")).to_have_count(len(data["links"]))
        if name == "cv": assert_cv_buttons(page)
        footer_home=page.locator(".foot .footer-home")
        expect(footer_home).to_have_text("Boram Park · SNU")
        expect(footer_home).to_have_attribute("href", "/")
        footer_home.click()
        expect(page.locator("#home")).to_be_visible()
        assert urlparse(page.url).path == "/"
    results.append("Five independent page URLs load without page errors and with correct navigation")
    results.append("All five desktop footers show Boram Park · SNU and clicking the complete phrase opens Home")

    years = sorted({p["year"] for p in published})
    for year in years:
        visit(page, base, "/")
        timeline = page.locator(f'#publication-timeline [data-year="{year}"]')
        expect(timeline.locator(".bar-count")).to_have_text(str(sum(p["year"] == year for p in published)))
        timeline.click()
        assert urlparse(page.url).path == "/publications.html"
        assert_year(page, data, year)
        page.reload(wait_until="networkidle")
        assert_year(page, data, year)
        visit(page, base, f"/publications.html?year={year}")
        assert_year(page, data, year)
    results.append(f"All {len(years)} populated timeline years: real click, reload, direct URL, exact paper identity")

    visit(page, base, "/")
    zero_years = sorted(set(range(min(years), max(years) + 1)) - set(years))
    for year in zero_years:
        expect(page.locator(f'#publication-timeline [data-year="{year}"]')).to_be_disabled()
        visit(page, base, f"/publications.html?year={year}")
        assert_year(page, data, year)
        expect(page.locator("#paper-list")).to_contain_text("No matching publications")
        page.reload(wait_until="networkidle")
        assert_year(page, data, year)
        visit(page, base, "/")
    focus_year = 2012 if 2012 in years else years[0]
    page.locator(f'#publication-timeline [data-year="{focus_year}"]').click()
    assert_year(page, data, focus_year)
    page.go_back(wait_until="networkidle")
    expect(page.locator("#home")).to_be_visible()
    page.go_forward(wait_until="networkidle")
    assert_year(page, data, focus_year)
    results.append(f"Empty years {zero_years}: disabled timeline, direct URL and reload give zero results; back/forward restore screen/filter")

    status_tabs=("Published / accepted","Preprints / manuscripts","List of coauthors","All")
    for year in range(min(years),max(years)+1):
        for status in status_tabs:
            # Inline scripts finish before load; no extra network-idle delay is needed.
            page.goto(base+f"/publications.html?year={year}",wait_until="load")
            assert_year(page,data,year)
            page.locator(f'#status [data-status="{status}"]').click()
            assert_unfiltered_status(page,data,status)
    results.append(f"Every year {min(years)}–{max(years)} switches to each complete status list, including clicking already-active Published")

    regression_year=2013
    visit(page,base,"/")
    page.locator(f'#publication-timeline [data-year="{regression_year}"]').click()
    assert_year(page,data,regression_year)
    page.locator('#status [data-status="Preprints / manuscripts"]').click()
    assert_unfiltered_status(page,data,"Preprints / manuscripts")
    page.reload(wait_until="networkidle")
    assert_unfiltered_status(page,data,"Preprints / manuscripts")
    page.go_back(wait_until="networkidle")
    expect(page.locator("#home")).to_be_visible()
    page.go_forward(wait_until="networkidle")
    assert_unfiltered_status(page,data,"Preprints / manuscripts")
    results.append("Home 2013 → Preprints shows all preprints and stays unfiltered through reload and Back/Forward")

    selected=next(p for p in published if p["year"]==regression_year)
    selected_author=next(a for p in published for a in p["authors"] if a!="Boram Park")
    selection_contexts=[{"year":regression_year},{"author":selected_author},{"paper":selected["key"]},
                        {"year":regression_year,"author":selected_author,"paper":selected["key"]}]
    for selection in selection_contexts:
        initial={**selection,"topic":selected["tags"][0],"q":"previous selection query"}
        for status in status_tabs:
            page.goto(base+"/publications.html?"+urlencode(initial),wait_until="load")
            expect(page.locator("#search")).to_have_value("previous selection query")
            page.locator(f'#status [data-status="{status}"]').click()
            assert_unfiltered_status(page,data,status)
    results.append("Year/author/paper plus topic/search selections are fully cleared by every status tab")

    visit(page,base,f"/publications.html?year={regression_year}")
    selected_topic=selected["tags"][0]
    page.locator(f'#topics [data-topic="{selected_topic}"]').click()
    within_year=[p for p in published if p["year"]==regression_year and selected_topic in p["tags"]]
    assert_papers(page,within_year)
    assert parse_qs(urlparse(page.url).query).get("year")==[str(regression_year)]
    page.locator("#search").fill(selected["title"])
    assert_papers(page,[p for p in within_year if selected["title"].lower() in p["title"].lower()])
    assert parse_qs(urlparse(page.url).query).get("year")==[str(regression_year)]
    expect(page.locator(".year-filter-note")).to_contain_text(f"Year: {regression_year}")
    results.append("Specific topic and search refine the selected year without clearing it")

    for selector in ('#topics [data-topic="All"]', '#status [data-status="All"]', '#reset-publications'):
        visit(page, base, f"/publications.html?year={focus_year}")
        page.locator("#search").fill("competition")
        page.locator(selector).click()
        assert_papers(page, papers)
        expect(page.locator("#search")).to_have_value("")
        assert not urlparse(page.url).query
        assert page.locator("#paper-list .year-filter-note").count() == 0
        page.reload(wait_until="networkidle")
        assert_papers(page, papers)
        expect(page.locator("#search")).to_have_value("")
    visit(page, base, f"/publications.html?year={focus_year}")
    page.locator("#clear-selection").click()
    assert_papers(page, published)
    remaining = parse_qs(urlparse(page.url).query)
    assert not ({"year", "paper", "author"} & set(remaining))
    assert remaining.get("status") == ["published"]
    page.reload(wait_until="networkidle")
    assert_papers(page, published)
    results.append("Both All buttons and Reset clear every filter, including after refresh; Clear selection preserves publication status")

    visit(page, base, "/publications.html")
    for status, expected in (("Published / accepted", published), ("Preprints / manuscripts", preprints)):
        page.locator(f'#status [data-status="{status}"]').click()
        assert_papers(page, expected)
    page.locator("#reset-publications").click()
    for topic in dict.fromkeys(t for p in papers for t in p["tags"]):
        chip = page.locator(f'#topics [data-topic="{topic}"]')
        chip.click()
        assert_papers(page, [p for p in papers if topic in p["tags"]])
        expect(chip).to_be_focused()
    page.locator("#reset-publications").click()
    search = page.locator("#search")
    search.focus()
    search.dispatch_event("compositionstart", {"data": ""})
    search.evaluate("""el=>{el.value='박보람';el.dispatchEvent(new InputEvent('input',
        {bubbles:true,data:'박보람',inputType:'insertCompositionText',isComposing:true}));}""")
    expect(search).to_have_value("박보람")
    expect(search).to_be_focused()
    search.dispatch_event("compositionend", {"data": "박보람"})
    expect(search).to_be_focused()
    samples = [papers[0]["title"], str(focus_year), "Boram Park", "competition", next(p["doi"] for p in papers if p.get("doi")), next(p["arxiv"] for p in papers if p.get("arxiv"))]
    for query in samples:
        page.locator("#search").fill(query)
        expected = [p for p in papers if query.lower() in " ".join(str(value) for value in [p["title"], *p["authors"], p.get("venue", ""), p.get("detail", ""), p["year"], p.get("arxiv", ""), p.get("doi", ""), *p["tags"]]).lower()]
        assert_papers(page, expected)
        expect(page.locator("#search")).to_be_focused()
    page.locator("#search").fill("this title cannot exist 82d83109")
    expect(page.locator("#paper-list")).to_contain_text("No matching publications")
    page.locator("#reset-publications").click()
    results.append("Statuses, all topics, title/author/year/DOI/arXiv search, empty results, stable chip focus and composition-event input focus")

    page.locator('#status [data-status="List of coauthors"]').click()
    counts = {}
    for paper in published:
        for author in set(paper["authors"]) - {"Boram Park"}:
            counts[author] = counts.get(author, 0) + 1
    assert page.locator(".coauthor-count").count() == len(counts)
    displayed_counts = page.locator(".coauthor-count").evaluate_all("els=>Object.fromEntries(els.map(e=>[e.dataset.author,Number(e.textContent.replace(/[()]/g,''))]))")
    assert displayed_counts == counts
    author = max(counts, key=counts.get)
    page.locator("#search").fill(author)
    assert page.locator(".coauthor-count").count() == sum(author.lower() in a.lower() for a in counts)
    page.locator(f'.coauthor-count[data-author="{author}"]').click()
    assert_papers(page, [p for p in published if author in p["authors"]])
    expect(page.locator(".year-filter-note")).to_contain_text(author)
    visit(page, base, "/")
    page.locator(f'#publication-timeline [data-year="{focus_year}"]').click()
    assert_year(page, data, focus_year)
    page.locator('#status [data-status="List of coauthors"]').click()
    expect(page.locator("#search")).to_have_value("")
    page.locator(f'.coauthor-count[data-author="{author}"]').click()
    assert_papers(page, [p for p in published if author in p["authors"]])
    assert "Year:" not in page.locator(".year-filter-note").inner_text()
    results.append("Coauthor counts exclude preprints/self; author search and year/coauthor switching clear stale selections")

    visit(page, base, "/publications.html")
    first_key = keys(page)[0]
    page.locator(f'#paper-list [data-bib="{first_key}"]').click()
    expect(page.locator(f'#paper-list [data-bib="{first_key}"]')).to_have_text("Copied!")
    copied = page.evaluate("navigator.clipboard.readText()")
    assert f"{{{first_key}," in copied
    assert next(p["title"] for p in papers if p["key"] == first_key) in copied
    assert page.locator("#paper-list a").filter(has_text="Permalink").count() == 0
    visit(page, base, "/publications.html?paper=" + first_key)
    assert_papers(page, [p for p in papers if p["key"] == first_key])
    page.reload(wait_until="networkidle")
    assert_papers(page, [p for p in papers if p["key"] == first_key])
    results.append("Copy BibTeX writes actual clipboard content; hidden Permalink control is absent; direct URL and refresh retain one exact paper")

    for path in (f"/publications.html?jump={focus_year}", f"/publications.html#published-{focus_year}"):
        visit(page, base, path)
        assert_year(page, data, focus_year)
    visit(page, base, f"/publications.html?paper={first_key}&year={focus_year}")
    assert_papers(page, [p for p in papers if p["key"] == first_key])
    results.append("Existing jump/hash links and paper-link precedence remain compatible")

    visit(page, base, "/profile.html")
    profile_headings = ["Academic Appointments", "Education", "Awards and Honors", "Academic and Professional Service", "Conferences, Workshops and Seminars Organized"]
    assert page.locator("#academic-profile-sections h2").all_text_contents() == profile_headings
    groups = [data["positions"], data["degrees"], data["awards"], data["editorial"] + data["service"], data["seminarSeries"] + data["conferences"] + data["miniWorkshops"]]
    expected_dates = {}
    for heading, records in zip(profile_headings, groups):
        section = page.locator("#academic-profile-sections .section").filter(has=page.get_by_role("heading", name=heading, exact=True))
        dates = section.locator(".record-list > li > .date").all_text_contents()
        assert sorted(dates) == sorted(r["date"] for r in records)
        sorted_dates = dates
        if heading == profile_headings[-1]:
            pinned = next(r for r in records if r["key"] == "seminar-series-001")
            expect(section.locator(".record-list > li").first).to_contain_text(pinned["description"])
            assert dates[0] == pinned["date"]
            sorted_dates = dates[1:]
        assert page.evaluate("(dates) => dates.every((d,i) => i===0 || profileDateKey(dates[i-1]) >= profileDateKey(d))", sorted_dates)
        for record in records:
            expect(section).to_contain_text(record["description"])
        expected_dates[heading] = page.evaluate("(records) => oldestCVRecords(records).map(r=>r.date)", records)
    visit(page, base, "/cv.html")
    canonical_modes={}
    full_without_talks=None
    for kind in ("full", "full-without-talks", "short", "full-without-talks", "full", "short", "full"):
        button="full-cv-without-talks" if kind=="full-without-talks" else f"{kind}-cv"
        page.locator(f"#{button}").click()
        printed = page.evaluate("window.__printed.at(-1)")
        assert printed["short"] == (kind == "short")
        if kind in canonical_modes:
            assert printed["html"]==canonical_modes[kind], f"CV mode contaminated by previous selection: {kind}"
        else:
            canonical_modes[kind]=printed["html"]
            # Keep PDFs from current data as well as the immutable design baseline.
            page.pdf(path=str(output / f"cv-{kind}.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
        if kind=="full": full_without_talks=without_talks_snapshot(page)["html"]
        if kind=="full-without-talks":
            assert printed["html"]==full_without_talks, "Without Talks changed content beyond the Presentations section"
            expect(page.locator("#cv-print-kind")).to_have_text("Curriculum Vitae (without Talks)")
        else:
            expect(page.locator("#cv-print-kind")).to_have_text("Curriculum Vitae")
        for heading in profile_headings:
            section = page.locator("#cv-print-content > .section").filter(has=page.get_by_role("heading", name=heading, exact=True, include_hidden=True))
            if kind == "short" and heading == profile_headings[-1]:
                assert section.count() == 0
            else:
                assert section.count() == 1, f"{kind}: expected exactly one print section {heading}"
                actual_dates = section.locator(".record-list > li > .date").all_text_contents()
                assert actual_dates == expected_dates[heading], f"{kind}: {heading}: {actual_dates!r} != {expected_dates[heading]!r}"
                assert page.evaluate("(dates) => dates.every((d,i) => i===0 || profileDateKey(dates[i-1]) <= profileDateKey(d))", actual_dates)
        expected = [p for p in papers if p["id"] in data["shortPublicationIds"]] if kind == "short" else papers
        for paper in expected:
            assert paper["title"] in printed["text"], f"missing {kind} CV paper: {paper['key']}"
        assert "Publications in Mathematics Education" in printed["text"]
        education_activities = page.locator("#cv-print-content > .section").filter(has=page.get_by_role("heading", name="Activities in Mathematics Education", exact=True, include_hidden=True))
        assert education_activities.count() == 1
        for record in data["educationActivities"]:
            assert record["description"] in printed["text"]
        ed_dates = education_activities.locator(".record-list > li > .date").all_text_contents()
        assert sorted(ed_dates) == sorted(r["date"] for r in data["educationActivities"])
        assert page.evaluate("(dates) => dates.every((d,i) => i===0 || profileDateKey(dates[i-1]) <= profileDateKey(d))", ed_dates)
        if kind in ("short", "full-without-talks"):
            assert page.locator("#cv-print-content .cv-talks").count()==0
        else:
            assert page.locator("#cv-print-content .cv-talks").count()==1
            for talk in data["talks"]:
                assert talk["title"] in printed["text"]
        if kind=="short":
            headings=page.locator("#cv-print-content h2").all_text_contents()
            assert "Selected Research Support" not in headings and "Research Grants and Fellowships" not in headings
            for grant in data["grants"]:
                assert grant["description"] not in printed["text"], "Grant remains in Short CV"
        else:
            for grant in data["grants"]:
                assert grant["description"] in printed["text"], f"Grant missing from {kind} CV"
    page.emulate_media(media="print")
    expect(page.locator("#cv-print-content")).to_be_visible()
    assert page.locator("#home").is_hidden()
    assert page.locator("nav").is_hidden()
    page.emulate_media(media="null")
    assert not page.evaluate("matchMedia('print').matches"), "Print media override was not cleared"
    results.append("Three CV modes preserve contents and repeated switches; two Full modes retain every grant, Short contains no research-support section")

    page.locator("#visitor-stats-open").click()
    expect(page.locator("#visitor-stats-dialog")).to_be_visible()
    expect(page.locator("#visitor-stats-content")).to_contain_text("Monthly views")
    expect(page.locator("#visitor-stats-content")).to_contain_text("2026-12")
    page.locator("#visitor-stats-close").click()
    expect(page.locator("#visitor-stats-dialog")).not_to_be_visible()
    context.route("https://hitscounter.dev/api/history?*", lambda route: route.fulfill(status=503, body="unavailable"))
    page.locator("#visitor-stats-open").click()
    expect(page.locator("#visitor-stats-content")).to_contain_text("Statistics could not be loaded")
    page.keyboard.press("Escape")
    expect(page.locator("#visitor-stats-dialog")).not_to_be_visible()
    results.append("Visitor statistics success, upstream failure and close/Escape preserve site usability")
    visit(page, base, "/")
    page.pdf(path=str(output / "cv-from-home.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
    expect(page.locator("#home")).to_be_visible()
    print_text = page.locator("#cv-print-content").text_content()
    for paper in papers:
        assert paper["title"] in print_text
    results.append("Printing from Home prepares the complete Full CV without changing the visible screen")
    context.close()

    mobile = browser.new_context(viewport=VIEWPORTS["mobile"], is_mobile=True, has_touch=True, reduced_motion="reduce")
    configure(mobile)
    page = mobile.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    for name, path in PAGES.items():
        visit(page, base, path)
        expect(page.locator(f"#{name}")).to_be_visible()
        if name == "cv":
            assert_cv_buttons(page)
            for button in CV_BUTTONS:
                previous=page.evaluate("window.__printed.length")
                page.locator(f"#{button}").tap()
                assert page.evaluate("window.__printed.length")==previous+1
        overflow = page.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
        assert not overflow, f"Mobile document overflows: {name}"
        footer_home=page.locator(".foot .footer-home")
        expect(footer_home).to_have_text("Boram Park · SNU")
        footer_home.tap()
        expect(page.locator("#home")).to_be_visible()
        assert urlparse(page.url).path == "/"
    visit(page, base, "/")
    page.locator(f'#publication-timeline [data-year="{focus_year}"]').tap()
    assert_year(page, data, focus_year)
    page.locator('#status [data-status="All"]').tap()
    assert_papers(page, papers)
    visit(page,base,"/")
    page.locator('#publication-timeline [data-year="2013"]').tap()
    page.locator('#status [data-status="Preprints / manuscripts"]').tap()
    assert_unfiltered_status(page,data,"Preprints / manuscripts")
    page.reload(wait_until="networkidle")
    assert_unfiltered_status(page,data,"Preprints / manuscripts")
    mobile.close()
    results.append("All mobile layouts and footer links work; 2013 → Preprints clears the year and survives reload")
    assert not errors, "Browser errors: " + json.dumps(errors)
    result = {"passed": results, "browser_errors": errors, "published": len(published), "preprints": len(preprints), "years": list(range(min(years), max(years) + 1)), "populated_years": years}
    (output / "browser-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
    return result


def future_content_regression(browser, site):
    """Build isolated future data; never mutate the real publication dataset."""
    data = copy.deepcopy(dataset(site))
    next_id = max(p["id"] or 0 for p in data["papers"]) + 1
    next_year = max(p["year"] for p in data["papers"]) + 1
    paper = {
        "id": next_id, "key": f"regression-paper-{next_id}",
        "year": next_year, "month": 1, "authors": ["Boram Park", "Regression Coauthor"],
        "title": "Regression fixture: new mathematics publication",
        "venue": "Regression Test Journal", "detail": "1, 1-2",
        "tags": ["Graph Coloring"], "arxiv": "", "doi": "",
        "publishedDate": f"{next_year}-01-01",
    }
    data["papers"].append(paper)
    activity = {"key":"regression-future-talk","date":f"Jan 2, {next_year}","event":"Regression fixture conference","title":"Regression fixture research talk","role":"speaker"}
    data["talks"].append(activity)
    education_activity = {"key":"regression-future-education-activity","date":f"Jan {next_year}","description":"Regression fixture education activity"}
    data["educationActivities"].append(education_activity)
    service = {"key":"regression-future-service","date":str(next_year),"description":"Regression fixture research service"}
    data["service"].append(service)
    grant = {"key":"regression-future-grant","date":f"{next_year}–{next_year+2}","description":"Regression fixture research funding"}
    data["grants"].append(grant)
    with tempfile.TemporaryDirectory(prefix="boram-site-future-") as tmp:
        temp = Path(tmp)
        source = temp / "site.json"
        output = temp / "site"
        source.write_text(json.dumps(data, ensure_ascii=False))
        def build():
            subprocess.run(["node", "scripts/build.mjs", "--data", str(source), "--out-dir", str(output)], cwd=site, check=True, capture_output=True, text=True)
            for name in ("favicon.png", "portrait.webp", "snu-logo.png"):
                shutil.copyfile(site / name, output / name)
        build()
        with serve(output) as base:
            context = browser.new_context(viewport=VIEWPORTS["desktop"], reduced_motion="reduce")
            configure(context)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            visit(page, base, "/")
            expect(page.locator(f'#publication-timeline [data-year="{next_year}"] .bar-count')).to_have_text("1")
            page.locator(f'#publication-timeline [data-year="{next_year}"]').click()
            assert_year(page, data, next_year)
            visit(page, base, "/publications.html")
            page.locator("#search").fill(paper["title"])
            assert_papers(page, [paper])
            page.locator("#reset-publications").click()
            page.locator('#status [data-status="List of coauthors"]').click()
            expect(page.locator('[data-author="Regression Coauthor"]')).to_have_text("(1)")
            visit(page, base, "/profile.html")
            expect(page.locator("#academic-profile-sections")).to_contain_text(service["description"])
            visit(page, base, "/education.html")
            expect(page.locator("#education-activities .record-list > li").first).to_contain_text(education_activity["description"])
            visit(page, base, "/cv.html")
            page.locator("#full-cv").click()
            full = page.evaluate("window.__printed.at(-1).text")
            for text in (paper["title"], activity["title"], service["description"], grant["description"], education_activity["description"]):
                assert text in full, f"Future Full CV did not receive {text}"
            expected_without_talks=without_talks_snapshot(page)["html"]
            page.locator("#full-cv-without-talks").click()
            without_talks=page.evaluate("window.__printed.at(-1)")
            assert without_talks["html"]==expected_without_talks
            assert paper["title"] in without_talks["text"] and service["description"] in without_talks["text"]
            assert grant["description"] in without_talks["text"]
            assert activity["title"] not in without_talks["text"]
            assert education_activity["description"] in without_talks["text"]
            page.locator("#short-cv").click()
            short = page.evaluate("window.__printed.at(-1).text")
            assert paper["title"] not in short, "Short CV unexpectedly changed curated paper selection"
            assert service["description"] in short
            assert grant["description"] not in short
            assert education_activity["description"] in short

            # An explicit future Short CV selection must propagate from the same record.
            data["shortPublicationIds"].append(next_id)
            source.write_text(json.dumps(data, ensure_ascii=False))
            build()
            visit(page, base, "/cv.html")
            page.locator("#short-cv").click()
            assert paper["title"] in page.evaluate("window.__printed.at(-1).text")
            assert not errors, errors
            context.close()
    return "Future papers, activities and grants reach both Full modes; talks stay excluded in Without Talks and grants stay excluded in Short"


def student_lifecycle_regression(browser, site):
    """Use one synthetic person only; keep real student/alumni histories intact."""
    data=copy.deepcopy(dataset(site))
    institution=data["studentInstitutionKey"]
    assert institution=="snu", "This fixture covers SNU separately from legacy Ajou graduates"
    person={"key":"regression-student-person","name":"Regression Student Fixture"}
    enrollment={"key":"regression-student-enrollment","personKey":person["key"],"institutionKey":institution,
                "degree":"masters","status":"current","startDate":"2027-03","endDate":None,
                "thesisTitle":None}
    membership={"key":"regression-student-project","personKey":person["key"],"institutionKey":institution,
                "status":"active","startDate":"2027-03","endDate":None}
    graduates={}
    for record in data["enrollments"]:
        if record["status"]=="graduated":
            graduates.setdefault(record["institutionKey"],set()).add(record["key"])
    assert "ajou" in graduates, "Expected legacy Ajou alumni for institution separation test"
    data["people"].append(person)
    data["enrollments"].append(enrollment)
    data["projectMemberships"].append(membership)

    with tempfile.TemporaryDirectory(prefix="boram-site-student-") as tmp:
        temp=Path(tmp)
        source=temp/"site.json"
        output=temp/"site"
        def build():
            source.write_text(json.dumps(data,ensure_ascii=False))
            subprocess.run(["node","scripts/build.mjs","--data",str(source),"--out-dir",str(output)],
                           cwd=site,check=True,capture_output=True,text=True)
        build()
        with serve(output) as base:
            context=browser.new_context(viewport=VIEWPORTS["desktop"],reduced_motion="reduce")
            configure(context)
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))

            def check_no_student_cv():
                visit(page,base,"/cv.html")
                for button in CV_BUTTONS:
                    page.locator(f"#{button}").click()
                    assert person["name"] not in page.evaluate("window.__printed.at(-1).text")
                    headings=page.locator("#cv-print-content h2").all_text_contents()
                    assert not ({"Students","Current Students","Alumni","Project Members"}&set(headings))

            def check_existing_alumni():
                for key, expected in graduates.items():
                    actual=page.locator(f'#alumni ul[data-institution="{key}"] [data-enrollment]').evaluate_all("els=>els.map(el=>el.dataset.enrollment)")
                    expected_keys=expected|({enrollment["key"]} if key==institution and enrollment["status"]=="graduated" else set())
                    assert set(actual)==expected_keys, f"Existing {key} alumni changed"

            visit(page,base,"/education.html")
            expect(page.locator(f'#masters [data-enrollment="{enrollment["key"]}"]')).to_contain_text(person["name"])
            expect(page.locator(f'#project-members [data-membership="{membership["key"]}"]')).to_contain_text(person["name"])
            assert page.locator(f'#alumni [data-person="{person["key"]}"]').count()==0
            check_existing_alumni()
            check_no_student_cv()

            enrollment.update({"status":"graduated","endDate":"2029-02","thesisTitle":"Regression fixture thesis"})
            build()
            visit(page,base,"/education.html")
            assert page.locator(f'#masters [data-person="{person["key"]}"]').count()==0
            expect(page.locator(f'#alumni ul[data-institution="snu"] [data-enrollment="{enrollment["key"]}"]')).to_contain_text("Regression fixture thesis")
            assert page.locator(f'#alumni ul[data-institution="ajou"] [data-person="{person["key"]}"]').count()==0
            expect(page.locator(f'#project-members [data-membership="{membership["key"]}"]')).to_be_visible()
            check_existing_alumni()

            membership.update({"status":"past","endDate":"2029-03"})
            build()
            visit(page,base,"/education.html")
            assert page.locator(f'#project-members [data-person="{person["key"]}"]').count()==0
            expect(page.locator(f'#alumni ul[data-institution="snu"] [data-enrollment="{enrollment["key"]}"]')).to_contain_text(person["name"])
            assert enrollment["status"]=="graduated" and enrollment["thesisTitle"]=="Regression fixture thesis"
            check_existing_alumni()
            check_no_student_cv()

            # A verified URL can exist before a title is known; keep a usable link.
            enrollment.update({"thesisTitle":None,"thesisUrl":"https://example.org/verified-thesis"})
            build()
            visit(page,base,"/education.html")
            alumnus=page.locator(f'#alumni ul[data-institution="snu"] [data-enrollment="{enrollment["key"]}"]')
            thesis_link=alumnus.get_by_role("link",name="Thesis",exact=True)
            expect(thesis_link).to_be_visible()
            expect(thesis_link).to_have_attribute("href","https://example.org/verified-thesis")
            check_existing_alumni()
            assert not errors,errors
            context.close()
    return "Synthetic student: independent enrollment/project lifecycle, separated SNU/Ajou alumni, usable Thesis link without a known title, and no student sections in all three CV modes"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=("test", "capture", "compare"), default="test")
    parser.add_argument("--site", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[2] / "browser-results")
    parser.add_argument("--reference", type=Path)
    args = parser.parse_args()
    executable = os.environ.get("CHROMIUM_EXECUTABLE")
    with serve(args.site.resolve()) as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=executable, headless=True, args=["--no-sandbox"])
        try:
            if args.action == "test":
                result = regression(browser, args.site.resolve(), base, args.output)
                result["passed"].append(future_content_regression(browser, args.site.resolve()))
                result["passed"].append(student_lifecycle_regression(browser,args.site.resolve()))
                (args.output / "browser-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
            else:
                if args.action == "compare":
                    if not args.reference:
                        parser.error("compare requires --reference")
                    comparison_date = json.loads((args.reference / "comparison-metadata.json").read_text())["home_updated_date"]
                else:
                    comparison_date = None
                result = capture(browser, args.site.resolve(), base, args.output,
                                 baseline=args.action == "capture", comparison_date=comparison_date)
                if args.action == "compare":
                    result = compare_capture(result, args.reference, args.output)
                else:
                    result = {"captured": len(result), "directory": str(args.output)}
            print(json.dumps(result, ensure_ascii=False, indent=2))
        finally:
            browser.close()


if __name__ == "__main__":
    main()
