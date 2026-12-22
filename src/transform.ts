import type {
  Dwell3dProject,
  ExtractedData,
  ExtractionMethod,
  NavItem,
  ScrapedPage,
  SectionCoverage,
  SiteData,
  StatInfo,
} from "./types.js";
import { slugify } from "./url.js";

const PLACEHOLDER_EMAIL = "[PLACEHOLDER] sales@your-developer-domain.com";
const PLACEHOLDER_PHONE = "[PLACEHOLDER] +000 00 000 0000";
const PLACEHOLDER_ADDRESS = "[PLACEHOLDER] Add sales gallery street address";
const PLACEHOLDER_HOURS = "[PLACEHOLDER] Daily, 9:00 AM – 6:00 PM";

function extractHours(pages: ScrapedPage[]): string {
  const ordered = [...pages].sort((a, b) => {
    const aScore = /contact/i.test(a.url + a.slug) ? 0 : 1;
    const bScore = /contact/i.test(b.url + b.slug) ? 0 : 1;
    return aScore - bScore;
  });

  for (const page of ordered) {
    const match = page.markdown.match(
      /(?:^|\n)\s*[-*•]?\s*\*{0,2}(?:opening\s+|office\s+|sales\s+gallery\s+)?hours\*{0,2}:\*{0,2}\s*([^\n]+)/i,
    );
    if (match) {
      const cleaned = match[1].replace(/[*_`]/g, "").trim();
      if (cleaned.length >= 4 && cleaned.length <= 80) {
        return cleaned;
      }
    }
  }
  return "";
}

function deriveBrandFallbackFromUrl(sourceUrl: string): string {
  try {
    const host = new URL(sourceUrl).hostname.replace(/^www\./i, "");
    const first = host.split(".")[0] ?? "Developer";
    return first
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch {
    return "[PLACEHOLDER] Developer Name";
  }
}

export function buildSiteData(
  extracted: ExtractedData,
  pages: ScrapedPage[],
  sourceUrl: string,
  extractionMethod: ExtractionMethod,
): SiteData {
  let placeholdersPresent = false;
  const markPlaceholder = (value: string): string => {
    placeholdersPresent = true;
    return value;
  };

  const brandName =
    extracted.brandName.trim() ||
    markPlaceholder(deriveBrandFallbackFromUrl(sourceUrl));
  const tagline =
    extracted.tagline.trim() ||
    markPlaceholder("[PLACEHOLDER] Contemporary residential architecture and crafted living.");
  const description =
    extracted.heroSummary?.trim() ||
    tagline ||
    markPlaceholder("[PLACEHOLDER] Add a short developer overview paragraph.");

  const projects: Dwell3dProject[] =
    extracted.projects.length > 0
      ? extracted.projects.map((p, index) => {
          const name = p.name?.trim() || markPlaceholder(`[PLACEHOLDER] Project ${index + 1}`);
          const slug = slugify(name);
          return {
            slug,
            name,
            location: p.location?.trim() || markPlaceholder("[PLACEHOLDER] Location TBA"),
            status: p.status?.trim() || markPlaceholder("[PLACEHOLDER] Status TBA"),
            priceFrom: p.priceFrom?.trim() || markPlaceholder("[PLACEHOLDER] Price on request"),
            beds: p.beds?.trim() || markPlaceholder("[PLACEHOLDER] Unit mix TBA"),
            description:
              p.description?.trim() ||
              markPlaceholder("[PLACEHOLDER] Add a concise project overview."),
            image: markPlaceholder(`/images/projects/${slug}.jpg`),
          };
        })
      : [
          {
            slug: "featured-residence",
            name: markPlaceholder("[PLACEHOLDER] Featured Residence"),
            location: markPlaceholder("[PLACEHOLDER] Location TBA"),
            status: markPlaceholder("[PLACEHOLDER] Pre-Launch"),
            priceFrom: markPlaceholder("[PLACEHOLDER] Price on request"),
            beds: markPlaceholder("[PLACEHOLDER] 1–3 Beds"),
            description: markPlaceholder(
              "[PLACEHOLDER] No projects were detected automatically. Populate your portfolio entries here.",
            ),
            image: markPlaceholder("/images/projects/featured-residence.jpg"),
          },
        ];

  const amenities =
    extracted.amenities.length > 0
      ? extracted.amenities
      : [
          markPlaceholder("[PLACEHOLDER] Swimming pool"),
          markPlaceholder("[PLACEHOLDER] Fitness studio"),
          markPlaceholder("[PLACEHOLDER] Landscaped gardens"),
        ];

  const stats: StatInfo[] =
    extracted.stats && extracted.stats.length > 0
      ? extracted.stats
      : [
          {
            value: String(projects.length),
            label: extracted.projects.length > 0 ? "Detected developments" : "[PLACEHOLDER] Developments",
          },
          {
            value: markPlaceholder("[PLACEHOLDER] XX"),
            label: "Years of delivery",
          },
          {
            value: markPlaceholder("[PLACEHOLDER] X,XXX+"),
            label: "Homes delivered",
          },
        ];

  const hours = extractHours(pages);
  const contact = {
    email: extracted.contact.email?.trim() || markPlaceholder(PLACEHOLDER_EMAIL),
    phone: extracted.contact.phone?.trim() || markPlaceholder(PLACEHOLDER_PHONE),
    address: extracted.contact.address?.trim() || markPlaceholder(PLACEHOLDER_ADDRESS),
    hours: hours || markPlaceholder(PLACEHOLDER_HOURS),
    enquiryHeading: `Enquire with ${brandName.replace(/^\[PLACEHOLDER\]\s*/, "")}`,
  };

  const nav: NavItem[] = [
    { label: "Projects", href: "#projects" },
    { label: "Amenities", href: "#amenities" },
    { label: "About", href: "#about" },
    { label: "Contact", href: "#contact" },
  ];

  return {
    brand: {
      name: brandName,
      tagline,
      logoText: brandName.replace(/^\[PLACEHOLDER\]\s*/, "").toUpperCase(),
      description,
    },
    nav,
    hero: {
      eyebrow: extracted.projects[0]?.location?.trim() || "Residential Developments",
      headline: brandName,
      subheadline: tagline,
      primaryCta: { label: "Explore Projects", href: "#projects" },
      secondaryCta: { label: "Register Interest", href: "#contact" },
      backgroundImage: markPlaceholder("/images/hero.jpg"),
    },
    projects,
    amenities,
    stats,
    contact,
    _meta: {
      sourceUrl,
      extractionMethod,
      generatedAt: new Date().toISOString(),
      pagesAnalyzed: pages.length,
      placeholdersPresent,
    },
  };
}

export function evaluateSectionCoverage(
  pages: ScrapedPage[],
  siteData: SiteData,
): SectionCoverage[] {
  const combinedUrls = pages.map((p) => p.url.toLowerCase()).join("\n");
  const combinedText = pages.map((p) => p.markdown.toLowerCase()).join("\n");

  const hasProjectsPage = /project|development|residence|property/.test(combinedUrls);
  const hasRealProjects = siteData.projects.some(
    (p) => !p.name.startsWith("[PLACEHOLDER]"),
  );

  const hasAboutPage = /about|studio|story|company/.test(combinedUrls);
  const hasAboutCopy = /\b(founded|established|our philosophy|our story|track record)\b/.test(
    combinedText,
  );

  const hasAmenitiesPage = /amenit/.test(combinedUrls);
  const hasRealAmenities = siteData.amenities.some(
    (a) => !a.startsWith("[PLACEHOLDER]"),
  );

  const hasContactPage = /contact|enquir|inquir/.test(combinedUrls);
  const hasRealContact =
    !siteData.contact.email.startsWith("[PLACEHOLDER]") ||
    !siteData.contact.phone.startsWith("[PLACEHOLDER]");

  const hasEnquiryCue =
    /\b(register interest|book a viewing|enquire|enquiry|inquire|schedule a consultation|request a brochure|expression of interest)\b/.test(
      combinedText,
    );

  return [
    {
      section: "Projects / Portfolio",
      found: hasProjectsPage || hasRealProjects,
      evidence: hasProjectsPage
        ? `Dedicated page(s) found; ${siteData.projects.filter((p) => !p.name.startsWith("[PLACEHOLDER]")).length} project(s) extracted`
        : hasRealProjects
          ? "No dedicated projects URL, but project info found in content"
          : "Missing",
    },
    {
      section: "About / Track Record",
      found: hasAboutPage || hasAboutCopy,
      evidence: hasAboutPage
        ? "Dedicated about page found"
        : hasAboutCopy
          ? "Company story mentions found inline"
          : "Missing",
    },
    {
      section: "Amenities",
      found: hasAmenitiesPage || hasRealAmenities,
      evidence: hasAmenitiesPage
        ? `Dedicated amenities page found; ${siteData.amenities.length} item(s)`
        : hasRealAmenities
          ? `${siteData.amenities.filter((a) => !a.startsWith("[PLACEHOLDER]")).length} amenity item(s) detected on scraped pages`
          : "Missing",
    },
    {
      section: "Contact",
      found: hasContactPage || hasRealContact,
      evidence: hasContactPage
        ? "Dedicated contact page found"
        : hasRealContact
          ? "Contact details detected inline"
          : "Missing",
    },
    {
      section: "Enquiry / Lead Capture",
      found: hasEnquiryCue,
      evidence: hasEnquiryCue
        ? "Enquiry or registration call-to-action detected"
        : "No clear enquiry / viewing CTA detected in scraped markdown",
    },
  ];
}

export function detectContentGaps(
  pages: ScrapedPage[],
  siteData: SiteData,
  coverage: SectionCoverage[],
): string[] {
  const gaps: string[] = [];
  const combinedText = pages.map((p) => p.markdown.toLowerCase()).join("\n");

  for (const item of coverage) {
    if (!item.found) {
      gaps.push(`Missing core section: **${item.section}**.`);
    }
  }

  const missingPrices = siteData.projects.filter((p) =>
    p.priceFrom.startsWith("[PLACEHOLDER]"),
  ).length;
  if (missingPrices > 0) {
    gaps.push(
      `${missingPrices} of ${siteData.projects.length} project(s) lack a starting price ("from ..." indicator).`,
    );
  }

  const missingBeds = siteData.projects.filter((p) =>
    p.beds.startsWith("[PLACEHOLDER]"),
  ).length;
  if (missingBeds > 0) {
    gaps.push(
      `${missingBeds} of ${siteData.projects.length} project(s) lack bedroom / unit-mix details.`,
    );
  }

  const missingStatus = siteData.projects.filter((p) =>
    p.status.startsWith("[PLACEHOLDER]"),
  ).length;
  if (missingStatus > 0) {
    gaps.push(
      `${missingStatus} of ${siteData.projects.length} project(s) do not clearly state sales or construction status.`,
    );
  }

  if (siteData.contact.email.startsWith("[PLACEHOLDER]")) {
    gaps.push("No public email address detected.");
  }
  if (siteData.contact.phone.startsWith("[PLACEHOLDER]")) {
    gaps.push("No public phone number detected.");
  }
  if (siteData.contact.address.startsWith("[PLACEHOLDER]")) {
    gaps.push("No physical sales gallery or office address detected.");
  }

  if (!/floor\s*plan|brochure|pdf/.test(combinedText)) {
    gaps.push("No downloadable floor plans or project brochures referenced.");
  }
  if (!/payment plan|handover|completion|q[1-4]\s*20\d{2}/.test(combinedText)) {
    gaps.push("Limited buyer decision data (handover timeline / payment plans missing on several pages).");
  }
  if (!/virtual tour|3d|walk-?through|interactive/.test(combinedText)) {
    gaps.push("No interactive 3D tour or spatial walk-through highlighted.");
  }

  return gaps;
}
