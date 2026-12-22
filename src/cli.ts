#!/usr/bin/env node
import { getUsageText, parseArgs } from "./args.js";
import { runPipeline } from "./pipeline.js";

async function main(): Promise<void> {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${message}\n`);
    console.error(getUsageText());
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    console.log(getUsageText());
    return;
  }

  if (!options.demo && !options.url) {
    console.error("Error: Please provide a developer website URL, or run with --demo.\n");
    console.error(getUsageText());
    process.exitCode = 1;
    return;
  }

  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!options.demo && !apiKey) {
    console.error(
      [
        "Error: FIRECRAWL_API_KEY is not set.",
        "",
        "Live mode requires a Firecrawl API key. Get one at https://firecrawl.dev",
        "Then export it before running dwell-crawl:",
        "  export FIRECRAWL_API_KEY=fc-your-api-key",
        "",
        "To try dwell-crawl offline with bundled fixtures instead, run:",
        "  dwell-crawl --demo",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  try {
    const summary = await runPipeline(options, apiKey);
    console.log("");
    console.log("Summary");
    console.log("-------");
    console.log(`  Source URL:       ${summary.sourceUrl}`);
    console.log(`  Pages mapped:     ${summary.pagesMapped}`);
    console.log(`  Pages scraped:    ${summary.pagesScraped}`);
    console.log(`  Projects found:   ${summary.projectsFound}`);
    console.log(`  Amenities found:  ${summary.amenitiesFound}`);
    console.log(`  Extraction mode:  ${summary.extractionMethod}`);
    console.log("");
    console.log("Outputs");
    console.log("-------");
    console.log(`  site-data.json:     ${summary.siteDataPath}`);
    console.log(`  redesign-brief.md:  ${summary.briefPath}`);
    console.log(`  raw markdown dir:   ${summary.rawDir}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`\nError: ${message}`);
    process.exitCode = 1;
  }
}

void main();
