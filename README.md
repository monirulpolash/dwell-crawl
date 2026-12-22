# dwell-crawl

Turn hours of manual property developer website vetting into minutes — audit any developer site with Firecrawl and generate `dwell3d`-ready data plus a redesign brief.

## What It Does

1. **Map & scrape** — Uses Firecrawl's `map` endpoint to discover pages on a property developer's website, prioritizes key sections (homepage, projects, developments, residences, about, contact, amenities), and scrapes them to clean Markdown.
2. **Extract structured data** — Runs Firecrawl's `extract` capability with a real-estate JSON schema (brand, tagline, contact details, projects, amenities) and automatically falls back to a heuristic Markdown parser if extraction fails or returns empty.
3. **Generate audit & template data** — Outputs `site-data.json` shaped for `dwell3d`, `redesign-brief.md` with section coverage, content gaps, and redesign recommendations, and `raw/` Markdown snapshots of every scraped page.

## Quick Start

### 1. Try demo mode (no API key required)

Run the full offline pipeline against bundled fixture pages for the fictional **Varela Developments** site:

```bash
npx dwell-crawl --demo
```

Or from a local checkout:

```bash
npm install
npm run build
npm run demo
```

### 2. Run against a live developer site

Get an API key at [firecrawl.dev](https://firecrawl.dev), set `FIRECRAWL_API_KEY`, and pass a URL:

```bash
export FIRECRAWL_API_KEY=fc-your-api-key
npx dwell-crawl https://example-developer.com --out ./audit --max-pages 12
```

(See `.env.example` for the expected variable name.)

## Example Output

```text
> Running dwell-crawl in --demo mode (offline fixtures)
  [1/4] Loaded 6 fixture pages (Varela Developments)
  [2/4] Parsed structured data heuristically (4 projects, 20 amenities)
  [3/4] Writing outputs to /path/to/dwell-crawl-output
  [4/4] Done.

Summary
-------
  Source URL:       https://vareladevelopments.example
  Pages mapped:     6
  Pages scraped:    6
  Projects found:   4
  Amenities found:  20
  Extraction mode:  heuristic-demo

Outputs
-------
  site-data.json:     /path/to/dwell-crawl-output/site-data.json
  redesign-brief.md:  /path/to/dwell-crawl-output/redesign-brief.md
  raw markdown dir:   /path/to/dwell-crawl-output/raw
```

Generated folder structure:

```text
dwell-crawl-output/
  site-data.json      # Structured data shaped for dwell3d (brand, nav, hero, projects, amenities, stats, contact)
  redesign-brief.md   # Audit overview, section coverage, projects table, content gaps, recommendations
  raw/                # Scraped Markdown per page, named by URL slug
```

## Pairing with dwell3d

`dwell-crawl` is the companion CLI to [dwell3d](https://github.com/monirulpolash/dwell3d), an open source real-estate developer website template.

1. Run `dwell-crawl` against an existing developer website (or test with `--demo`).
2. Review `site-data.json` and replace any fields marked `[PLACEHOLDER]` (such as missing imagery paths or unstated metrics).
3. Copy `brand`, `nav`, `hero`, `projects`, `amenities`, `stats`, and `contact` from `site-data.json` into `src/data/site.ts` inside your `dwell3d` project (omit `_meta`).
4. Use `redesign-brief.md` to guide content collection, missing floor plans/brochures, and conversion improvements.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `<url>` | — | Target property developer website URL (required unless `--demo` is set) |
| `--out <dir>` | `./dwell-crawl-output` | Directory where `site-data.json`, `redesign-brief.md`, and `raw/` are written |
| `--max-pages <n>` | `12` | Maximum number of pages to scrape in live mode (always includes the homepage) |
| `--demo` | `false` | Run offline against the bundled Varela Developments fixture pages using the heuristic parser |
| `-h, --help` | `false` | Display usage help and exit |

## Disclosure

Built by a Firecrawl Ambassador. Firecrawl provides ambassador credits; this tool is independent and MIT licensed.

## License

MIT License — see [LICENSE](LICENSE).

Created by Monirul Polash — Shade Studio
