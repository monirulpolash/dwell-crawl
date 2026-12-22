import Firecrawl from "@mendable/firecrawl-js";
import type { ExtractedData, ScrapedPage } from "./types.js";
import { urlToSlug } from "./url.js";

const EXTRACTION_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    brandName: {
      type: "string",
      description: "Name of the property developer brand.",
    },
    tagline: {
      type: "string",
      description: "Short positioning line or brand tagline from the homepage.",
    },
    contact: {
      type: "object",
      properties: {
        email: { type: "string" },
        phone: { type: "string" },
        address: { type: "string" },
      },
    },
    projects: {
      type: "array",
      description: "Real estate developments or residential projects listed on the site.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          location: { type: "string" },
          status: { type: "string" },
          priceFrom: { type: "string" },
          beds: { type: "string" },
          description: { type: "string" },
        },
        required: ["name"],
      },
    },
    amenities: {
      type: "array",
      description: "Shared lifestyle, wellness, or building amenities offered across projects.",
      items: { type: "string" },
    },
  },
  required: ["brandName", "projects", "amenities"],
};

export interface FirecrawlExtractionOutcome {
  data: ExtractedData | null;
  reason?: string;
}

export function createFirecrawlClient(apiKey: string): Firecrawl {
  return new Firecrawl({ apiKey });
}

export async function mapSiteUrls(
  client: Firecrawl,
  startUrl: string,
  maxPages: number,
): Promise<string[]> {
  const limit = Math.min(Math.max(maxPages * 8, 60), 500);
  const result = await client.map(startUrl, {
    limit,
    includeSubdomains: false,
    ignoreQueryParameters: true,
  });

  const links = Array.isArray(result.links) ? result.links : [];
  return links
    .map((item) => item?.url)
    .filter((u): u is string => typeof u === "string" && u.length > 0);
}

export async function scrapeSelectedPages(
  client: Firecrawl,
  urls: string[],
  onProgress?: (index: number, total: number, url: string, ok: boolean, err?: string) => void,
): Promise<ScrapedPage[]> {
  const pages: ScrapedPage[] = [];
  const usedSlugs = new Set<string>();

  for (let i = 0; i < urls.length; i += 1) {
    const url = urls[i];
    try {
      const doc = await client.scrape(url, {
        formats: ["markdown"],
        onlyMainContent: true,
      });
      const markdown = typeof doc.markdown === "string" ? doc.markdown.trim() : "";
      if (!markdown) {
        onProgress?.(i + 1, urls.length, url, false, "Empty markdown returned");
        continue;
      }

      const title =
        typeof doc.metadata?.title === "string"
          ? doc.metadata.title.trim()
          : markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();

      pages.push({
        url,
        slug: urlToSlug(url, usedSlugs),
        title,
        markdown,
      });
      onProgress?.(i + 1, urls.length, url, true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      onProgress?.(i + 1, urls.length, url, false, message);
    }
  }

  return pages;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function coerceExtractedData(raw: unknown): ExtractedData | null {
  if (!isRecord(raw)) return null;

  const brandName = asString(raw.brandName);
  const tagline = asString(raw.tagline);

  const contactRaw = isRecord(raw.contact) ? raw.contact : {};
  const contact = {
    email: asString(contactRaw.email),
    phone: asString(contactRaw.phone),
    address: asString(contactRaw.address),
  };

  const projectsRaw = Array.isArray(raw.projects) ? raw.projects : [];
  const projects = projectsRaw
    .filter(isRecord)
    .map((p) => ({
      name: asString(p.name),
      location: asString(p.location),
      status: asString(p.status),
      priceFrom: asString(p.priceFrom),
      beds: asString(p.beds),
      description: asString(p.description),
    }))
    .filter((p) => p.name.length > 0);

  const amenitiesRaw = Array.isArray(raw.amenities) ? raw.amenities : [];
  const amenities = amenitiesRaw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  const hasUsefulContent =
    brandName.length > 0 ||
    projects.length > 0 ||
    amenities.length > 0 ||
    contact.email.length > 0 ||
    contact.phone.length > 0;

  if (!hasUsefulContent) {
    return null;
  }

  return {
    brandName,
    tagline,
    contact,
    projects,
    amenities,
  };
}

export async function extractWithFirecrawl(
  client: Firecrawl,
  urls: string[],
): Promise<FirecrawlExtractionOutcome> {
  try {
    const response = await client.extract({
      urls,
      prompt:
        "Extract the property developer brand name, tagline, contact details (email, phone, address), all real estate projects/developments (name, location, status, starting price, bedroom range, concise description), and shared amenities list. Only include facts explicitly stated on the pages.",
      schema: EXTRACTION_SCHEMA,
      timeout: 120,
    });

    if (response.success === false || response.status === "failed") {
      return {
        data: null,
        reason: response.error || `Firecrawl extract status: ${response.status ?? "failed"}`,
      };
    }

    const coerced = coerceExtractedData(response.data);
    if (!coerced) {
      return {
        data: null,
        reason: "Firecrawl extract returned empty or incomplete structured data.",
      };
    }

    return { data: coerced };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      data: null,
      reason: `Firecrawl extract failed: ${message}`,
    };
  }
}
