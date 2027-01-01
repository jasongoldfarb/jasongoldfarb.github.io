#!/usr/bin/env python3
"""Generate the 1200x630 LinkedIn OpenGraph preview card (assets/og-card.png).

Follows the exact warm-editorial carousel design system:
- Canvas: #F7F5F0 (warm off-white parchment)
- Card fill: #FFFFFF (crisp white)
- Primary slate blue: #2F5D7E
- Highlight / eyebrow terracotta: #C76F52
- Neutral connector: #B8C1C6
- Primary text: #263238
- Secondary text: #59656B
- Hairlines / borders: #E5E1DA
- Font: DejaVu Sans, pure typographic slide chrome, zero em dashes.
"""

from __future__ import annotations

import json
import textwrap
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import FancyBboxPatch

ROOT = Path(__file__).resolve().parent.parent
PORTFOLIO_PATH = ROOT / "data" / "portfolio.json"
OUTPUT_PATH = ROOT / "assets" / "og-card.png"

# Exact 8-color editorial palette
BG_CANVAS = "#F7F5F0"
BG_CARD = "#FFFFFF"
PRIMARY_BLUE = "#2F5D7E"
ACCENT_TERRA = "#C76F52"
NEUTRAL_GRAY = "#B8C1C6"
INK_DARK = "#263238"
INK_MUTED = "#59656B"
BORDER_STONE = "#E5E1DA"


def build_og_card() -> Path:
    data = json.loads(PORTFOLIO_PATH.read_text(encoding="utf-8"))
    profile = data["profile"]

    plt.rcParams.update(
        {
            "font.family": "DejaVu Sans",
        }
    )

    # 8.0 x 4.2 in at 150 DPI = 1200 x 630 px (exact LinkedIn OG ratio)
    fig = plt.figure(figsize=(8.0, 4.2), dpi=150, facecolor=BG_CANVAS)
    ax = fig.add_axes([0.0, 0.0, 1.0, 1.0], facecolor=BG_CANVAS)
    ax.set_xlim(0.0, 1.0)
    ax.set_ylim(0.0, 1.0)
    ax.axis("off")

    left = 0.075
    right = 0.925

    # Headline
    ax.text(
        left,
        0.875,
        profile["name"],
        fontsize=26,
        fontweight="bold",
        color=INK_DARK,
        ha="left",
        va="top",
    )

    # Eyebrow (left) + Credentials label (right)
    ax.text(
        left,
        0.748,
        profile["eyebrow"].upper(),
        fontsize=8.6,
        fontweight="bold",
        color=ACCENT_TERRA,
        ha="left",
        va="top",
    )
    ax.text(
        right,
        0.748,
        profile.get("headerLabel", "13+ YRS · 7 U.S. PATENTS").upper(),
        fontsize=8.6,
        fontweight="bold",
        color=INK_MUTED,
        ha="right",
        va="top",
    )

    # Plain-English subtitle (single crisp line)
    subtitle_wrapped = textwrap.fill(profile["tagline"], width=100)
    ax.text(
        left,
        0.674,
        subtitle_wrapped,
        fontsize=9.6,
        color=INK_MUTED,
        ha="left",
        va="top",
        linespacing=1.40,
    )

    # Hairline divider
    ax.add_line(
        Line2D(
            [left, right],
            [0.585, 0.585],
            color=BORDER_STONE,
            linewidth=1.1,
            solid_capstyle="butt",
        )
    )

    # Rounded white editorial callout card (inset by pad so outer edge aligns flush with left/right margins)
    pad = 0.010
    card_x = left + pad
    card_y = 0.182 + pad
    card_w = (right - left) - 2 * pad
    card_h = 0.328 - 2 * pad
    card = FancyBboxPatch(
        (card_x, card_y),
        card_w,
        card_h,
        boxstyle=f"round,pad={pad},rounding_size=0.022",
        facecolor=BG_CARD,
        edgecolor=BORDER_STONE,
        linewidth=1.1,
    )
    ax.add_patch(card)

    # Subtle slate accent bar inside the left edge of the card
    ax.add_line(
        Line2D(
            [card_x + 0.016, card_x + 0.016],
            [card_y + 0.030, card_y + card_h - 0.030],
            color=PRIMARY_BLUE,
            linewidth=2.6,
            solid_capstyle="round",
        )
    )

    card_heading = profile.get("ogCardHeading", "Reusable ML Frameworks, Statistical Rigor, and Mentorship").upper()
    ax.text(
        card_x + 0.038,
        card_y + card_h - 0.028,
        card_heading,
        fontsize=8.8,
        fontweight="bold",
        color=PRIMARY_BLUE,
        ha="left",
        va="top",
    )

    about_wrapped = textwrap.fill(profile["aboutText"], width=86)
    ax.text(
        card_x + 0.038,
        card_y + card_h - 0.078,
        about_wrapped,
        fontsize=9.6,
        color=INK_DARK,
        ha="left",
        va="top",
        linespacing=1.48,
    )

    # Footer / scope line
    ax.text(
        left,
        0.098,
        "jasongoldfarb.github.io  ·  github.com/jasongoldfarb",
        fontsize=9.3,
        fontweight="bold",
        color=PRIMARY_BLUE,
        ha="left",
        va="center",
    )
    ax.text(
        right,
        0.098,
        profile.get("ogFooterRight", "Python · AWS · Databricks · MLflow · AutoML"),
        fontsize=8.9,
        color=INK_MUTED,
        ha="right",
        va="center",
    )

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUTPUT_PATH, dpi=150, facecolor=BG_CANVAS)
    plt.close(fig)
    return OUTPUT_PATH


if __name__ == "__main__":
    out = build_og_card()
    print(f"Wrote {out}")
