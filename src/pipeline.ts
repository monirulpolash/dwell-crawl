import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateRedesignBrief } from "./brief.js";
import {
  createFirecrawlClient,
  extractWithFirecrawl,
  mapSiteUrls,
  scrapeSelectedPages,
} from "./firecrawl.js";
import { FIXTURE_BASE_URL, loadFixturePages } from "./fixtures.js";
import { extractWithHeuristics } from "./heuristic.js";
import {
  buildSiteData,
  detectContentGaps,
  evaluateSectionCoverage,
} from "./transform.js";
import type {
  CliOptions,
  ExtractedData,
  ExtractionMethod,
  PipelineSummary,
  ScrapedPage,
} from "./types.js";
import { normalizeStartUrl, selectRelevantUrls } from "./url.js";

export async function runPipeline(
  options: CliOptions,
  apiKey?: string,
): Promise<PipelineSummary> {
  const outDir = options.outDir;
  const rawDir = path.join(outDir, "raw");
  const siteDataPath = path.join(outDir, "site-data.json");
  const briefPath = path.join(outDir, "redesign-brief.md");

  let sourceUrl: string;
  let pagesMapped = 0;
  let pagesSelected = 0;
  let pages: ScrapedPage[] = [];
  let extracted: ExtractedData;
  let extractionMethod: ExtractionMethod;
  let methodNote: string | undefined;

  if (options.demo) {
    sourceUrl = FIXTURE_BASE_URL;
    console.log("> Running dwell-crawl in --demo mode (offline fixtures)");
    pages = await loadFixturePages();
    pagesMapped = pages.length;
    pagesSelected = pages.length;
    console.log(`  [1/4] Loaded ${pages.length} fixture pages (Varela Developments)`);

    extracted = extractWithHeuristics(pages);
    extractionMethod = "heuristic-demo";
    console.log(
      `  [2/4] Parsed structured data heuristically (${extracted.projects.length} projects, ${extracted.amenities.length} amenities)`,
    );
  } else {
    if (!options.url) {
      throw new Error("Missing <url> argument. Pass a URL or run with --demo.");
    }
    if (!apiKey) {
      throw new Error("FIRECRAWL_API_KEY is required for live mode.");
    }

    sourceUrl = normalizeStartUrl(options.url);
    const client = createFirecrawlClient(apiKey);

    console.log(`> Starting dwell-crawl for ${sourceUrl}`);
    console.log("  [1/5] Mapping site URLs with Firecrawl...");
    const mappedUrls = await mapSiteUrls(client, sourceUrl, options.maxPages);
    pagesMapped = mappedUrls.length;
    console.log(`        Mapped ${pagesMapped} URL(s)`);

    const selectedUrls = selectRelevantUrls(mappedUrls, sourceUrl, options.maxPages);
    pagesSelected = selectedUrls.length;
    console.log(
      `  [2/5] Selected ${pagesSelected} relevant page(s) (cap: ${options.maxPages})`,
    );

    console.log("  [3/5] Scraping selected pages to markdown...");
    pages = await scrapeSelectedPages(
      client,
      selectedUrls,
      (index, total, url, ok, err) => {
        const status = ok ? "ok" : `skipped (${err ?? "error"})`;
        console.log(`        (${index}/${total}) ${url} — ${status}`);
      },
    );

    if (pages.length === 0) {
      throw new Error("Failed to scrape any markdown content from the selected URLs.");
    }
    console.log(`        Scraped ${pages.length} page(s) successfully`);

    console.log("  [4/5] Extracting structured data with Firecrawl...");
    const extractOutcome = await extractWithFirecrawl(
      client,
      pages.map((p) => p.url),
    );

    if (extractOutcome.data) {
      extracted = extractOutcome.data;
      // Supplement missing stats/heroSummary via lightweight heuristic pass
      const heuristic = extractWithHeuristics(pages);
      if (!extracted.stats || extracted.stats.length === 0) {
        extracted.stats = heuristic.stats;
      }
      if (!extracted.heroSummary) {
        extracted.heroSummary = heuristic.heroSummary;
      }
      extractionMethod = "firecrawl-extract";
      console.log(
        `        Extracted ${extracted.projects.length} project(s), ${extracted.amenities.length} amenity item(s)`,
      );
    } else {
      methodNote = extractOutcome.reason;
      console.log(`        ${extractOutcome.reason ?? "Extract unavailable."} Falling back to heuristic parser.`);
      extracted = extractWithHeuristics(pages);
      extractionMethod = "heuristic-fallback";
      console.log(
        `        Heuristic fallback found ${extracted.projects.length} project(s), ${extracted.amenities.length} amenity item(s)`,
      );
    }
  }

  const siteData = buildSiteData(extracted, pages, sourceUrl, extractionMethod);
  const coverage = evaluateSectionCoverage(pages, siteData);
  const gaps = detectContentGaps(pages, siteData, coverage);
  const briefMarkdown = generateRedesignBrief({
    sourceUrl,
    pagesMapped,
    pages,
    siteData,
    coverage,
    gaps,
    extractionMethod,
    methodNote,
  });

  const writeStepLabel = options.demo ? "[3/4]" : "[5/5]";
  console.log(`  ${writeStepLabel} Writing outputs to ${outDir}`);
  await mkdir(rawDir, { recursive: true });

  await Promise.all([
    writeFile(siteDataPath, `${JSON.stringify(siteData, null, 2)}\n`, "utf8"),
    writeFile(briefPath, briefMarkdown, "utf8"),
    ...pages.map((page) =>
      writeFile(path.join(rawDir, `${page.slug}.md`), page.markdown, "utf8"),
    ),
  ]);

  if (options.demo) {
    console.log("  [4/4] Done.");
  }

  return {
    sourceUrl,
    outDir,
    siteDataPath,
    briefPath,
    rawDir,
    pagesMapped,
    pagesSelected,
    pagesScraped: pages.length,
    projectsFound: siteData.projects.filter((p) => !p.name.startsWith("[PLACEHOLDER]")).length,
    amenitiesFound: siteData.amenities.filter((a) => !a.startsWith("[PLACEHOLDER]")).length,
    extractionMethod,
    methodNote,
  };
}
