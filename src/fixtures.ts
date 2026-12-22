import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ScrapedPage } from "./types.js";
import { slugify } from "./url.js";

const FIXTURE_BASE_URL = "https://vareladevelopments.example";

const FIXTURE_URL_MAP: Record<string, string> = {
  "home.md": "/",
  "projects.md": "/projects",
  "projects-solis-residences.md": "/projects/solis-residences",
  "projects-marina-crest.md": "/projects/marina-crest",
  "about.md": "/about",
  "contact.md": "/contact",
};

function getFixturesDir(): string {
  const thisFile = fileURLToPath(import.meta.url);
  const srcOrDistDir = path.dirname(thisFile);
  return path.resolve(srcOrDistDir, "..", "fixtures");
}

function extractH1(markdown: string): string | undefined {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

export async function loadFixturePages(): Promise<ScrapedPage[]> {
  const fixturesDir = getFixturesDir();
  const entries = await readdir(fixturesDir);
  const mdFiles = entries
    .filter((file) => file.endsWith(".md"))
    .sort((a, b) => {
      if (a === "home.md") return -1;
      if (b === "home.md") return 1;
      return a.localeCompare(b);
    });

  if (mdFiles.length === 0) {
    throw new Error(`No markdown fixture files found in ${fixturesDir}`);
  }

  const pages: ScrapedPage[] = [];
  for (const file of mdFiles) {
    const content = await readFile(path.join(fixturesDir, file), "utf8");
    const route = FIXTURE_URL_MAP[file] ?? `/${slugify(file.replace(/\.md$/, ""))}`;
    const url = `${FIXTURE_BASE_URL}${route}`;
    const slug = file.replace(/\.md$/, "");
    pages.push({
      url,
      slug,
      title: extractH1(content),
      markdown: content,
    });
  }

  return pages;
}

export { FIXTURE_BASE_URL };
