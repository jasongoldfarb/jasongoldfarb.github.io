#!/usr/bin/env python3
"""Validate data/portfolio.json, completion gate rules, URLs, and prose style.

Zero third-party dependencies (Python 3 stdlib only).
Run:
    python3 scripts/validate_portfolio.py
    python3 scripts/validate_portfolio.py --self-test
"""

from __future__ import annotations

import argparse
import copy
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
PORTFOLIO_PATH = ROOT / "data" / "portfolio.json"
INDEX_PATH = ROOT / "index.html"
APP_JS_PATH = ROOT / "assets" / "app.js"

VALID_SERIES_STATUSES = {"published", "in_progress", "staged"}
VALID_STANDALONE_STATUSES = {"published", "staged"}
VALID_POST_STATUSES = {"live", "upcoming"}
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
EM_DASH = "\u2014"


def _iter_strings(obj: Any, path: str = "") -> list[tuple[str, str]]:
    found: list[tuple[str, str]] = []
    if isinstance(obj, str):
        found.append((path, obj))
    elif isinstance(obj, dict):
        for k, v in obj.items():
            sub = f"{path}.{k}" if path else str(k)
            found.extend(_iter_strings(v, sub))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            sub = f"{path}[{i}]"
            found.extend(_iter_strings(v, sub))
    return found


def _is_https_url(value: Any) -> bool:
    return isinstance(value, str) and value.startswith("https://") and len(value) > 10


def validate_portfolio_data(data: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    # 1. Zero em dashes anywhere in JSON copy
    for field_path, text in _iter_strings(data):
        if EM_DASH in text:
            errors.append(f"Em dash found in data/portfolio.json at {field_path!r}: {text!r}")

    # 2. Profile checks
    profile = data.get("profile")
    if not isinstance(profile, dict):
        errors.append("Missing top-level 'profile' object.")
    else:
        for req in ("name", "eyebrow", "tagline", "aboutHeading", "aboutText", "githubUrl", "linkedinUrl"):
            if not isinstance(profile.get(req), str) or not profile[req].strip():
                errors.append(f"profile.{req} must be a non-empty string.")
        for url_field in ("githubUrl", "linkedinUrl"):
            if not _is_https_url(profile.get(url_field)):
                errors.append(f"profile.{url_field} must be an https:// URL.")

    # 2b. Optional settings checks
    settings = data.get("settings")
    if settings is not None:
        if not isinstance(settings, dict):
            errors.append("Top-level 'settings' must be an object when present.")
        elif "featuredSeriesLimit" in settings:
            limit = settings["featuredSeriesLimit"]
            if not isinstance(limit, int) or isinstance(limit, bool) or limit < 1:
                errors.append("settings.featuredSeriesLimit must be a positive integer.")

    seen_ids: set[str] = set()

    def _check_unique_id(item: dict[str, Any], label: str) -> None:
        item_id = item.get("id")
        if not isinstance(item_id, str) or not re.match(r"^[a-z0-9-]+$", item_id):
            errors.append(f"{label}.id must be a lowercase kebab-case slug; got {item_id!r}.")
            return
        if item_id in seen_ids:
            errors.append(f"Duplicate id {item_id!r} across portfolio sections.")
        seen_ids.add(item_id)

    # 3. Multi-part LinkedIn Series checks (with strict completion gate)
    series_list = data.get("series")
    if not isinstance(series_list, list):
        errors.append("Top-level 'series' must be a list.")
        series_list = []

    for idx, item in enumerate(series_list):
        prefix = f"series[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{prefix} must be an object.")
            continue
        _check_unique_id(item, prefix)
        status = item.get("status")
        if status not in VALID_SERIES_STATUSES:
            errors.append(f"{prefix}.status must be one of {sorted(VALID_SERIES_STATUSES)}; got {status!r}.")
        for req in ("seriesLabel", "category", "displayDate", "completedDate", "title", "subtitle"):
            if not isinstance(item.get(req), str) or not item[req].strip():
                errors.append(f"{prefix}.{req} must be a non-empty string.")
        if isinstance(item.get("completedDate"), str) and not ISO_DATE_RE.match(item["completedDate"]):
            errors.append(f"{prefix}.completedDate must match YYYY-MM-DD; got {item['completedDate']!r}.")
        if not _is_https_url(item.get("repoUrl")):
            errors.append(f"{prefix}.repoUrl must be an https:// URL.")

        posts = item.get("posts")
        if not isinstance(posts, list) or len(posts) == 0:
            errors.append(f"{prefix}.posts must be a non-empty list.")
            continue

        live_count = 0
        upcoming_count = 0
        for p_idx, post in enumerate(posts):
            p_prefix = f"{prefix}.posts[{p_idx}]"
            if not isinstance(post, dict):
                errors.append(f"{p_prefix} must be an object.")
                continue
            p_status = post.get("status")
            if p_status not in VALID_POST_STATUSES:
                errors.append(f"{p_prefix}.status must be one of {sorted(VALID_POST_STATUSES)}; got {p_status!r}.")
            for req in ("title", "summary", "publishedDate"):
                if not isinstance(post.get(req), str) or not post[req].strip():
                    errors.append(f"{p_prefix}.{req} must be a non-empty string.")
            if isinstance(post.get("publishedDate"), str) and not ISO_DATE_RE.match(post["publishedDate"]):
                errors.append(f"{p_prefix}.publishedDate must match YYYY-MM-DD; got {post['publishedDate']!r}.")
            if post.get("repoAssetUrl") and not _is_https_url(post.get("repoAssetUrl")):
                errors.append(f"{p_prefix}.repoAssetUrl must be an https:// URL when provided.")
            if p_status == "live":
                live_count += 1
                if not _is_https_url(post.get("linkedinUrl")):
                    errors.append(f"{p_prefix} is marked 'live' but is missing a valid https:// linkedinUrl.")
            elif p_status == "upcoming":
                upcoming_count += 1

            # Strict completion gate: a published series cannot contain any non-live post
            if status == "published":
                if p_status != "live":
                    errors.append(
                        f"Completion gate failed: {prefix} ({item.get('id')}) is 'published' "
                        f"but {p_prefix} (Part {post.get('part')}) has status={p_status!r}."
                    )
                if not _is_https_url(post.get("linkedinUrl")):
                    errors.append(
                        f"Completion gate failed: {prefix} ({item.get('id')}) is 'published' "
                        f"but {p_prefix} (Part {post.get('part')}) is missing an https:// linkedinUrl."
                    )

        if status == "in_progress":
            if live_count == 0:
                errors.append(
                    f"In-progress gate failed: {prefix} ({item.get('id')}) is 'in_progress' "
                    f"but has 0 live posts (keep it 'staged' until Part 1 is live)."
                )
            if upcoming_count == 0:
                errors.append(
                    f"In-progress gate failed: {prefix} ({item.get('id')}) has all posts live "
                    f"(flip its status from 'in_progress' to 'published')."
                )

    # 4. Standalone projects checks
    standalone_list = data.get("standalone")
    if not isinstance(standalone_list, list):
        errors.append("Top-level 'standalone' must be a list.")
        standalone_list = []

    for idx, item in enumerate(standalone_list):
        prefix = f"standalone[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{prefix} must be an object.")
            continue
        _check_unique_id(item, prefix)
        if item.get("status") not in VALID_STANDALONE_STATUSES:
            errors.append(f"{prefix}.status must be one of {sorted(VALID_STANDALONE_STATUSES)}.")
        for req in ("eyebrowLabel", "category", "displayDate", "title", "subtitle"):
            if not isinstance(item.get(req), str) or not item[req].strip():
                errors.append(f"{prefix}.{req} must be a non-empty string.")
        if not _is_https_url(item.get("repoUrl")):
            errors.append(f"{prefix}.repoUrl must be an https:// URL.")
        if item.get("linkedinUrl") and not _is_https_url(item.get("linkedinUrl")):
            errors.append(f"{prefix}.linkedinUrl must be an https:// URL when provided.")

    # 5. Talks and Selected Writing checks
    writing_list = data.get("writing", [])
    if not isinstance(writing_list, list):
        errors.append("Top-level 'writing' must be a list.")
        writing_list = []

    for idx, item in enumerate(writing_list):
        prefix = f"writing[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{prefix} must be an object.")
            continue
        _check_unique_id(item, prefix)
        for req in ("badge", "category", "title", "summary"):
            if not isinstance(item.get(req), str) or not item[req].strip():
                errors.append(f"{prefix}.{req} must be a non-empty string.")
        if item.get("linkedinUrl") and not _is_https_url(item.get("linkedinUrl")):
            errors.append(f"{prefix}.linkedinUrl must be an https:// URL when provided.")
        if item.get("externalUrl") and not _is_https_url(item.get("externalUrl")):
            errors.append(f"{prefix}.externalUrl must be an https:// URL when provided.")
        if not item.get("linkedinUrl") and not item.get("externalUrl"):
            errors.append(f"{prefix} must define linkedinUrl and/or externalUrl.")

    # 6. Archive checks
    archive_list = data.get("archive")
    if not isinstance(archive_list, list):
        errors.append("Top-level 'archive' must be a list.")
        archive_list = []

    for idx, item in enumerate(archive_list):
        prefix = f"archive[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{prefix} must be an object.")
            continue
        _check_unique_id(item, prefix)
        for req in ("badge", "displayDate", "title", "summary"):
            if not isinstance(item.get(req), str) or not item[req].strip():
                errors.append(f"{prefix}.{req} must be a non-empty string.")
        if not _is_https_url(item.get("repoUrl")):
            errors.append(f"{prefix}.repoUrl must be an https:// URL.")

    return errors


def check_repo_text_files(data: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    contents: dict[Path, str] = {}
    for path in (INDEX_PATH, APP_JS_PATH):
        if not path.exists():
            errors.append(f"Missing expected file: {path.relative_to(ROOT)}")
            continue
        content = path.read_text(encoding="utf-8")
        contents[path] = content
        if EM_DASH in content:
            errors.append(f"Em dash found in {path.relative_to(ROOT)}; please remove it.")

    index_html = contents.get(INDEX_PATH, "")
    app_js = contents.get(APP_JS_PATH, "")
    if index_html and app_js:
        errors.extend(validate_sync_consistency(data, index_html, app_js))
    return errors


def validate_sync_consistency(
    data: dict[str, Any], index_html: str, app_js: str
) -> list[str]:
    """Verify cache-busting ?v= parity and static profile fallback alignment."""
    errors: list[str] = []

    # 1. Cache-busting ?v= tags across index.html (CSS, JS, favicons, OG/Twitter images) and app.js
    expected_assets = [
        ("favicon.svg", r"assets/favicon\.svg\?v=([0-9A-Za-z._-]+)"),
        ("favicon-32x32.png", r"assets/favicon-32x32\.png\?v=([0-9A-Za-z._-]+)"),
        ("og:image", r'property="og:image"\s+content="[^"]+\?v=([0-9A-Za-z._-]+)"'),
        ("twitter:image", r'name="twitter:image"\s+content="[^"]+\?v=([0-9A-Za-z._-]+)"'),
        ("styles.css", r"assets/styles\.css\?v=([0-9A-Za-z._-]+)"),
        ("app.js", r"assets/app\.js\?v=([0-9A-Za-z._-]+)"),
    ]
    versions: dict[str, str] = {}
    for label, pattern in expected_assets:
        match = re.search(pattern, index_html)
        if not match:
            errors.append(f"Missing ?v= cache-busting token for {label} in index.html.")
        else:
            versions[f"index.html:{label}"] = match.group(1)

    js_match = re.search(r"data/portfolio\.json\?v=([0-9A-Za-z._-]+)", app_js)
    if not js_match:
        errors.append("Missing ?v= cache-busting token for data/portfolio.json in assets/app.js.")
    else:
        versions["assets/app.js:portfolio.json"] = js_match.group(1)

    unique_versions = set(versions.values())
    if len(unique_versions) > 1:
        summary = ", ".join(f"{k}={v}" for k, v in versions.items())
        errors.append(f"Mismatched ?v= cache-busting tokens across files: {summary}")

    # 2. Static fallback profile fields in index.html must stay aligned with data/portfolio.json
    profile = data.get("profile", {})
    fallback_checks = [
        ("profile-eyebrow", "eyebrow", True),
        ("profile-label", "headerLabel", True),
        ("profile-tagline", "tagline", False),
        ("about-text", "aboutText", False),
    ]
    for elem_id, json_key, ignore_case in fallback_checks:
        expected = profile.get(json_key)
        if not isinstance(expected, str) or not expected.strip():
            continue
        m = re.search(rf'id="{elem_id}"[^>]*>([^<]+)<', index_html)
        if not m:
            errors.append(f"Could not locate static fallback element #{elem_id} in index.html.")
            continue
        actual = m.group(1).strip()
        lhs = actual.lower() if ignore_case else actual
        rhs = expected.strip().lower() if ignore_case else expected.strip()
        if lhs != rhs:
            errors.append(
                f"Static fallback #{elem_id} in index.html is out of sync with profile.{json_key} in data/portfolio.json."
            )

    return errors


def run_self_test(base_data: dict[str, Any]) -> None:
    # Test 1: Publishing an incomplete series (upcoming post) must fail
    broken_upcoming = copy.deepcopy(base_data)
    broken_upcoming["series"][0]["status"] = "published"
    broken_upcoming["series"][0]["posts"][-1]["status"] = "upcoming"
    broken_upcoming["series"][0]["posts"][-1]["linkedinUrl"] = ""
    errs_upcoming = validate_portfolio_data(broken_upcoming)
    assert any("Completion gate failed" in e for e in errs_upcoming), (
        f"Expected completion gate error for upcoming post; got {errs_upcoming}"
    )

    # Test 2: Publishing a series where all posts are marked live but URL is missing must fail
    broken_url = copy.deepcopy(base_data)
    broken_url["series"][0]["status"] = "published"
    for p in broken_url["series"][0]["posts"]:
        p["status"] = "live"
    broken_url["series"][0]["posts"][-1]["linkedinUrl"] = ""
    errs_url = validate_portfolio_data(broken_url)
    assert any("linkedinUrl" in e for e in errs_url), (
        f"Expected linkedinUrl error; got {errs_url}"
    )

    # Test 3: Em dash in copy must fail
    broken_dash = copy.deepcopy(base_data)
    broken_dash["profile"]["tagline"] = "Audit \u2014 test"
    errs_dash = validate_portfolio_data(broken_dash)
    assert any("Em dash" in e for e in errs_dash), (
        f"Expected em-dash error; got {errs_dash}"
    )

    # Test 4: Fully completed series passes cleanly
    valid_complete = copy.deepcopy(base_data)
    valid_complete["series"][0]["status"] = "published"
    for p in valid_complete["series"][0]["posts"]:
        p["status"] = "live"
        if not p["linkedinUrl"]:
            p["linkedinUrl"] = "https://lnkd.in/p/example123"
    errs_ok = validate_portfolio_data(valid_complete)
    assert errs_ok == [], f"Expected valid completed series to pass; got {errs_ok}"

    # Test 5: Invalid featuredSeriesLimit must fail
    broken_limit = copy.deepcopy(base_data)
    broken_limit["settings"] = {"featuredSeriesLimit": 0}
    errs_limit = validate_portfolio_data(broken_limit)
    assert any("featuredSeriesLimit" in e for e in errs_limit), (
        f"Expected featuredSeriesLimit error; got {errs_limit}"
    )

    # Test 6: An in_progress series with 0 live posts must fail
    broken_in_prog = copy.deepcopy(base_data)
    broken_in_prog["series"][0]["status"] = "in_progress"
    for p in broken_in_prog["series"][0]["posts"]:
        p["status"] = "upcoming"
        p["linkedinUrl"] = ""
    errs_in_prog = validate_portfolio_data(broken_in_prog)
    assert any("In-progress gate failed" in e for e in errs_in_prog), (
        f"Expected in-progress gate error; got {errs_in_prog}"
    )

    # Test 7: Mismatched ?v= cache-busting tag between index.html and app.js must fail
    index_html = INDEX_PATH.read_text(encoding="utf-8")
    app_js = APP_JS_PATH.read_text(encoding="utf-8")
    mismatched_js = re.sub(r"portfolio\.json\?v=[0-9A-Za-z._-]+", "portfolio.json?v=19990101-0", app_js)
    errs_ver = validate_sync_consistency(base_data, index_html, mismatched_js)
    assert any("Mismatched ?v=" in e for e in errs_ver), (
        f"Expected cache-busting mismatch error; got {errs_ver}"
    )

    # Test 8: Out-of-sync static profile fallback in index.html must fail
    drifted_data = copy.deepcopy(base_data)
    drifted_data["profile"]["headerLabel"] = "99+ Yrs · 99 U.S. Patents"
    errs_sync = validate_sync_consistency(drifted_data, index_html, app_js)
    assert any("out of sync" in e for e in errs_sync), (
        f"Expected profile fallback sync error; got {errs_sync}"
    )

    print("Self-test passed (8/8 assertions).")


def print_summary(data: dict[str, Any]) -> None:
    print("\nPortfolio Status Summary")
    print("-" * 58)
    pub_series = [s for s in data.get("series", []) if s.get("status") == "published"]
    inprog_series = [s for s in data.get("series", []) if s.get("status") == "in_progress"]
    staged_series = [s for s in data.get("series", []) if s.get("status") == "staged"]
    pub_standalone = [s for s in data.get("standalone", []) if s.get("status") == "published"]
    archive_items = data.get("archive", [])

    print(
        f"LinkedIn Series    : {len(pub_series)} LIVE, "
        f"{len(inprog_series)} IN PROGRESS, {len(staged_series)} STAGED"
    )
    for s in data.get("series", []):
        live_posts = sum(1 for p in s.get("posts", []) if p.get("status") == "live")
        total_posts = len(s.get("posts", []))
        st = s.get("status")
        tag = "LIVE  " if st == "published" else ("INPRG " if st == "in_progress" else "STAGED")
        print(f"  [{tag}] {s['id']} ({live_posts}/{total_posts} posts live)")

    print(f"Standalone Projects: {len(pub_standalone)} LIVE")
    for s in pub_standalone:
        has_li = "LinkedIn + Repo" if s.get("linkedinUrl") else "Repo only"
        print(f"  [LIVE  ] {s['id']} ({has_li})")

    writing_items = data.get("writing", [])
    print(f"Talks & Writing    : {len(writing_items)} LIVE")
    for w in writing_items:
        print(f"  [LIVE  ] {w['id']} ({w['badge']})")

    print(f"Teaching Archive   : {len(archive_items)} LIVE")
    for a in archive_items:
        print(f"  [LIVE  ] {a['id']} ({a['badge']})")
    print("-" * 58)


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate jasongoldfarb.github.io portfolio data.")
    parser.add_argument("--self-test", action="store_true", help="Run built-in negative gate tests.")
    args = parser.parse_args()

    try:
        data = json.loads(PORTFOLIO_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: Could not parse {PORTFOLIO_PATH}: {exc}", file=sys.stderr)
        return 1

    errors = validate_portfolio_data(data) + check_repo_text_files(data)
    if errors:
        print("Validation FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print("Validation PASSED: data/portfolio.json, index.html, and assets/app.js are valid.")
    print_summary(data)

    if args.self_test:
        run_self_test(data)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
