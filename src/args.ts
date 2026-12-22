import path from "node:path";
import type { CliOptions } from "./types.js";

export const DEFAULT_OUT_DIR = "./dwell-crawl-output";
export const DEFAULT_MAX_PAGES = 12;

export function getUsageText(): string {
  return [
    "dwell-crawl — Audit property developer websites for dwell3d",
    "",
    "Usage:",
    "  dwell-crawl <url> [--out <dir>] [--max-pages <n>] [--demo]",
    "",
    "Options:",
    "  --out <dir>        Output directory (default: ./dwell-crawl-output)",
    "  --max-pages <n>    Maximum pages to scrape in live mode (default: 12)",
    "  --demo             Run offline against bundled Varela Developments fixtures",
    "  -h, --help         Show this help message",
    "",
    "Environment:",
    "  FIRECRAWL_API_KEY  Required for live mode (get a key at https://firecrawl.dev)",
    "",
    "Examples:",
    "  dwell-crawl --demo",
    "  dwell-crawl https://example-developer.com --out ./audit --max-pages 10",
  ].join("\n");
}

export function parseArgs(argv: string[]): CliOptions {
  let url: string | undefined;
  let outDir = DEFAULT_OUT_DIR;
  let maxPages = DEFAULT_MAX_PAGES;
  let demo = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }

    if (arg === "--demo") {
      demo = true;
      continue;
    }

    if (arg === "--out" || arg.startsWith("--out=")) {
      const value = arg === "--out" ? argv[++i] : arg.slice("--out=".length);
      if (!value) {
        throw new Error("Missing value for --out <dir>.");
      }
      outDir = value;
      continue;
    }

    if (arg === "--max-pages" || arg.startsWith("--max-pages=")) {
      const value =
        arg === "--max-pages" ? argv[++i] : arg.slice("--max-pages=".length);
      if (!value) {
        throw new Error("Missing value for --max-pages <n>.");
      }
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error(`Invalid --max-pages value "${value}". Must be a positive integer.`);
      }
      maxPages = parsed;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (url !== undefined) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
    url = arg;
  }

  return {
    url,
    outDir: path.resolve(process.cwd(), outDir),
    maxPages,
    demo,
    help,
  };
}
