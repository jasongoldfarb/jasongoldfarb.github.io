# jasongoldfarb.github.io

Static, zero-build GitHub Pages portfolio hub for Jason Goldfarb's applied data science projects, standalone sandboxes, and LinkedIn series.

## Design System

Matches the warm-editorial LinkedIn carousel aesthetic using a strict 8-color palette and `DejaVu Sans` typography:

- Canvas: `#F7F5F0`
- Cards / panels: `#FFFFFF`
- Primary slate blue: `#2F5D7E`
- Eyebrow / focal terracotta: `#C76F52`
- Neutral connector gray: `#B8C1C6`
- Primary ink: `#263238`
- Secondary ink: `#59656B`
- Hairlines and borders: `#E5E1DA`

## 30-Second Publishing Workflow (As a LinkedIn Series Launches and Wraps)

Multi-part LinkedIn series follow a clean 3-state lifecycle:
- `"staged"`: Unstarted future series (hidden publicly; visible via `?preview=all`).
- `"in_progress"`: Shown publicly as soon as Part 1 is live, with a dateless `In Progress · X of Y` badge and `Up next` labels on remaining parts (holding unposted notebook links until each part publishes).
- `"published"`: Shown cleanly with no badge once **all parts** are `"live"` with valid LinkedIn URLs.

1. Open `data/portfolio.json`.
2. When Part 1 goes live, paste its LinkedIn URL into `"linkedinUrl"`, set that post's `"status"` to `"live"`, and flip the series `"status"` from `"staged"` to `"in_progress"`.
3. As subsequent parts go live, paste each LinkedIn URL and set `"status": "live"`. Once the final part is live, flip the series `"status"` to `"published"`.
4. Bump the `?v=` query parameter in `index.html` and `assets/app.js` if you want browsers to refresh immediately.
5. Validate before committing:
   ```bash
   python3 scripts/validate_portfolio.py --self-test
   ```
6. Commit and push to `main`. GitHub Pages deploys directly from the repository root (`/`).

### Navigation & Automatic Archiving

The hub is organized into three low-scroll tabs: **Projects** (compact expandable project dossiers), **Posts & Talks** (reverse-chronological LinkedIn posts, essays, and conference talks), and **Teaching** (historical course and student mentoring archives).

`settings.featuredSeriesLimit` in `data/portfolio.json` (default: `3`) caps the total number of full expandable cards across LinkedIn Series and Standalone Projects combined. Older completed series automatically roll into a compact **Earlier Series** ledger, and standalone projects step down into the same compact ledger view once 3 LinkedIn Series fill the featured slots (all items expand back to full cards when filtering by topic, and every post stays indexed under **Posts & Talks**).

## Previewing Staged Series Locally

Start a local static server from the repository root:

```bash
python3 -m http.server 8000
```

- Public view (completed series only): `http://127.0.0.1:8000/`
- Author preview view (shows staged series and upcoming post slots): `http://127.0.0.1:8000/?preview=all`

## Rebuilding the LinkedIn Social Preview Card (`assets/og-card.png`)

If you update your name, eyebrow, tagline, or About copy in `data/portfolio.json`, regenerate the `1200x630` OpenGraph PNG reproducibly via Matplotlib:

```bash
python3 scripts/build_og_card.py
```

## Adding Series 04 (Forecasting Lab) or Future Series

Append a new object to `"series"` in `data/portfolio.json`:

```json
{
  "id": "forecasting-lab",
  "seriesLabel": "Series 04",
  "category": "Time Series",
  "status": "staged",
  "displayDate": "Feb 2027",
  "completedDate": "2027-02-23",
  "title": "Applied Time-Series Forecasting Lab",
  "subtitle": "Concise plain-English scope summary.",
  "repoUrl": "https://github.com/jasongoldfarb/your-forecasting-repo",
  "secondaryLinks": [],
  "takeawayHeading": "Key findings",
  "highlights": [
    "Highlight 1 with raw counts alongside percentages where helpful.",
    "Highlight 2 in plain English (avoid em dashes)."
  ],
  "stack": ["Python", "Time Series"],
  "scopeNote": "Dataset provenance and evaluation scope.",
  "posts": [
    {
      "part": 1,
      "title": "Part 1 Title",
      "summary": "One-sentence plain-English takeaway.",
      "publishedDate": "2027-02-16",
      "status": "upcoming",
      "linkedinUrl": "",
      "repoAssetLabel": "Part 1 Notebook",
      "repoAssetUrl": "https://github.com/jasongoldfarb/your-forecasting-repo"
    }
  ]
}
```
