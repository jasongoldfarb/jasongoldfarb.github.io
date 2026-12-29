#!/usr/bin/env python3
"""Render assets/favicon-32x32.png and assets/apple-touch-icon.png from assets/favicon.svg."""

from __future__ import annotations

from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "assets" / "favicon.svg"

TARGETS = [
    (ROOT / "assets" / "favicon-32x32.png", 32, True),
    (ROOT / "assets" / "apple-touch-icon.png", 180, False),
]


def render_icons() -> None:
    svg_markup = SVG_PATH.read_text(encoding="utf-8")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for out_path, size, transparent_bg in TARGETS:
            # Apple Touch Icon expects a full-bleed square (iOS applies its own mask)
            markup = svg_markup
            if not transparent_bg:
                markup = markup.replace('rx="14"', 'rx="0"', 1)
            page = browser.new_page(viewport={"width": size, "height": size}, device_scale_factor=1)
            page.set_content(
                f"""<!DOCTYPE html>
                <html><body style="margin:0;padding:0;background:transparent;overflow:hidden;">
                <div style="width:{size}px;height:{size}px;">{markup}</div>
                </body></html>"""
            )
            page.locator("svg").evaluate(
                f"el => {{ el.setAttribute('width', '{size}'); el.setAttribute('height', '{size}'); el.style.display = 'block'; }}"
            )
            page.screenshot(path=str(out_path), omit_background=transparent_bg)
            page.close()
            print(f"Wrote {out_path.relative_to(ROOT)} ({size}x{size})")
        browser.close()


if __name__ == "__main__":
    render_icons()
