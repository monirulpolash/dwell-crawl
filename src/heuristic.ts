import type {
  ContactInfo,
  ExtractedData,
  ProjectInfo,
  ScrapedPage,
  StatInfo,
} from "./types.js";

const AMENITY_KEYWORDS = [
  "infinity pool",
  "lap pool",
  "swimming pool",
  "rooftop pool",
  "wellness spa",
  "spa",
  "sauna",
  "steam room",
  "fitness studio",
  "fitness center",
  "fitness centre",
  "gym",
  "yoga deck",
  "courtyard gardens",
  "landscaped gardens",
  "podium gardens",
  "concierge",
  "valet parking",
  "underground parking",
  "ev charging",
  "residents' lounge",
  "sky lounge",
  "co-working",
  "coworking",
  "cinema room",
  "children's splash park",
  "play terrace",
  "kids play",
  "retail promenade",
  "security",
  "smart home",
];

const PRICE_RE =
  /(?:from\s+)?(?:AED|USD|EUR|GBP|CAD|AUD|SGD|SAR|QAR|£|\$|€)\s?\d[\d,.]*(?:\s?[KMB]|(?:\s?(?:million|billion|thousand)))?/i;

const BEDS_RE =
  /\b(?:Studio(?:\s*[–-]\s*\d+)?\s*Beds?|\d+\s*(?:[–-]|to)\s*\d+\s*(?:Bedrooms?|Beds?)|\d+\+?\s*(?:Bedrooms?|Beds?))\b/i;

const STATUS_RE =
  /\b(Selling Now|Pre-Launch|Under Construction|Completed|Off-Plan|Ready to Move|Sold Out|Coming Soon|Handover Soon)\b/i;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}/;

const NON_PROJECT_HEADING_RE =
  /^(our developments?|featured developments?|projects?|residences?|about|contact|our philosophy|track record|sustainability|by the numbers|signature amenities|amenities|get in touch|sales gallery|media\s*&\s*partnerships|residence highlights|payment plan|register interest|overview|highlights|faq|location|gallery|enquire|inquire|floor plans?|masterplan)/i;

interface MarkdownSection {
  level: number;
  heading: string;
  body: string;
}

function splitSections(markdown: string): MarkdownSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: MarkdownSection[] = [];
  let current: MarkdownSection | null = null;

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (headingMatch) {
      if (current) {
        current.body = current.body.trim();
        sections.push(current);
      }
      current = {
        level: headingMatch[1].length,
        heading: cleanInlineMarkdown(headingMatch[2]),
        body: "",
      };
    } else if (current) {
      current.body += `${line}\n`;
    }
  }

  if (current) {
    current.body = current.body.trim();
    sections.push(current);
  }

  return sections;
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractBullets(body: string): string[] {
  const bullets: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(/^\s*[-*•]\s+(.+)$/);
    if (match) {
      bullets.push(cleanInlineMarkdown(match[1]));
    }
  }
  return bullets;
}

function extractParagraphs(body: string): string[] {
  const blocks = body.split(/\r?\n\s*\r?\n/);
  const paragraphs: string[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;
    // Skip pure bullet lists, headings, tables, images
    if (lines.every((l) => /^([-*•#|>]|!\[)/.test(l))) continue;
    const text = cleanInlineMarkdown(
      lines.filter((l) => !/^([-*•#|>]|!\[)/.test(l)).join(" "),
    );
    if (text.length >= 15) {
      paragraphs.push(text);
    }
  }

  return paragraphs;
}

function extractLabeledFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const bullet of extractBullets(body)) {
    const match = bullet.match(/^([A-Za-z][A-Za-z\s/&]{1,24}):\s*(.+)$/);
    if (match) {
      fields[match[1].toLowerCase().trim()] = match[2].trim();
    }
  }
  return fields;
}

function isHomePage(page: ScrapedPage): boolean {
  if (page.slug === "home") return true;
  try {
    const p = new URL(page.url).pathname.replace(/\/+$/, "");
    return p === "";
  } catch {
    return false;
  }
}

function isProjectDetailPage(page: ScrapedPage): boolean {
  try {
    const segments = new URL(page.url).pathname.split("/").filter(Boolean);
    return (
      segments.length >= 2 &&
      /project|development|residence|property/i.test(segments[0])
    );
  } catch {
    return false;
  }
}

function isProjectIndexPage(page: ScrapedPage): boolean {
  try {
    const segments = new URL(page.url).pathname.split("/").filter(Boolean);
    return (
      segments.length === 1 &&
      /project|development|residence|property/i.test(segments[0])
    );
  } catch {
    return false;
  }
}

function extractBrandAndHero(pages: ScrapedPage[]): {
  brandName: string;
  tagline: string;
  heroSummary: string;
} {
  const home = pages.find(isHomePage) ?? pages[0];
  let brandName = "";
  let tagline = "";
  let heroSummary = "";

  if (home) {
    const sections = splitSections(home.markdown);
    const h1 = sections.find((s) => s.level === 1);
    if (h1) {
      brandName = h1.heading
        .replace(/^welcome to\s+/i, "")
        .replace(/\s*[|–-]\s*home.*$/i, "")
        .trim();
      const paragraphs = extractParagraphs(h1.body);
      if (paragraphs.length > 0) tagline = paragraphs[0];
      if (paragraphs.length > 1) heroSummary = paragraphs[1];
    }
  }

  if (!brandName) {
    for (const page of pages) {
      const h1 = splitSections(page.markdown).find((s) => s.level === 1);
      if (!h1) continue;
      const cleaned = h1.heading
        .replace(/^(about|contact|welcome to)\s+/i, "")
        .trim();
      if (cleaned && !NON_PROJECT_HEADING_RE.test(cleaned)) {
        brandName = cleaned;
        break;
      }
    }
  }

  return { brandName, tagline, heroSummary };
}

function extractContact(pages: ScrapedPage[]): Partial<ContactInfo> {
  const contact: Partial<ContactInfo> = {};

  // Prefer contact page first so sales gallery address takes priority
  const ordered = [...pages].sort((a, b) => {
    const aScore = /contact/i.test(a.url + a.slug) ? 0 : 1;
    const bScore = /contact/i.test(b.url + b.slug) ? 0 : 1;
    return aScore - bScore;
  });

  for (const page of ordered) {
    const sections = splitSections(page.markdown);
    for (const section of sections) {
      const fields = extractLabeledFields(section.body);
      if (!contact.address && fields.address) {
        contact.address = fields.address;
      }
      if (!contact.email && fields.email) {
        contact.email = fields.email.match(EMAIL_RE)?.[0] ?? fields.email;
      }
      if (!contact.phone && (fields.phone || fields.telephone || fields.tel)) {
        const raw = fields.phone || fields.telephone || fields.tel;
        contact.phone = raw.match(PHONE_RE)?.[0] ?? raw;
      }
    }

    if (!contact.email) {
      const emailMatch = page.markdown.match(EMAIL_RE);
      if (emailMatch) contact.email = emailMatch[0];
    }
    if (!contact.phone) {
      const phoneMatch = page.markdown.match(PHONE_RE);
      if (phoneMatch && phoneMatch[0].replace(/\D/g, "").length >= 7) {
        contact.phone = phoneMatch[0].trim();
      }
    }
  }

  return contact;
}

function mergeProject(
  target: Partial<ProjectInfo>,
  incoming: Partial<ProjectInfo>,
): Partial<ProjectInfo> {
  return {
    name: target.name || incoming.name,
    location: target.location || incoming.location,
    status: target.status || incoming.status,
    priceFrom: target.priceFrom || incoming.priceFrom,
    beds: target.beds || incoming.beds,
    description:
      (incoming.description?.length ?? 0) > (target.description?.length ?? 0)
        ? incoming.description
        : target.description || incoming.description,
  };
}

function extractProjectFromBlock(name: string, body: string): Partial<ProjectInfo> | null {
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 80 || NON_PROJECT_HEADING_RE.test(cleanName)) {
    return null;
  }

  const fields = extractLabeledFields(body);
  const paragraphs = extractParagraphs(body);

  const location = fields.location || fields.district || fields.area || "";
  const status = fields.status || body.match(STATUS_RE)?.[1] || "";
  const priceFrom =
    fields.price ||
    fields["price from"] ||
    fields["starting price"] ||
    body.match(PRICE_RE)?.[0]?.trim() ||
    "";
  const beds =
    fields.bedrooms ||
    fields.beds ||
    fields["unit types"] ||
    body.match(BEDS_RE)?.[0]?.trim() ||
    "";
  const description = paragraphs[0] || "";

  // Only accept if at least one real-estate metadata cue is present
  const signalCount = [location, status, priceFrom, beds, description].filter(
    Boolean,
  ).length;
  if (signalCount < 2) {
    return null;
  }

  return {
    name: cleanName,
    location,
    status,
    priceFrom,
    beds,
    description,
  };
}

function extractProjects(pages: ScrapedPage[]): Partial<ProjectInfo>[] {
  const projectMap = new Map<string, Partial<ProjectInfo>>();

  const upsert = (proj: Partial<ProjectInfo>) => {
    if (!proj.name) return;
    const key = proj.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const existing = projectMap.get(key);
    projectMap.set(key, existing ? mergeProject(existing, proj) : proj);
  };

  // Pass 1: Project index pages (e.g. /projects)
  for (const page of pages) {
    if (!isProjectIndexPage(page) && !isHomePage(page)) continue;
    const sections = splitSections(page.markdown);

    if (isProjectIndexPage(page)) {
      for (const section of sections) {
        if (section.level !== 2 && section.level !== 3) continue;
        const proj = extractProjectFromBlock(section.heading, section.body);
        if (proj) upsert(proj);
      }
    }

    // Also parse "**Project Name** — description" bullets inside "Featured Developments"
    for (const section of sections) {
      if (!/featured|developments?|projects?/i.test(section.heading)) continue;
      for (const line of section.body.split(/\r?\n/)) {
        const bulletMatch = line.match(/^\s*[-*•]\s+\*\*([^*]+)\*\*\s*[—–-]\s*(.+)$/);
        if (bulletMatch) {
          const name = bulletMatch[1].trim();
          const desc = cleanInlineMarkdown(bulletMatch[2]);
          if (!NON_PROJECT_HEADING_RE.test(name)) {
            upsert({ name, description: desc });
          }
        }
      }
    }
  }

  // Pass 2: Individual project detail pages (e.g. /projects/solis-residences)
  for (const page of pages) {
    if (!isProjectDetailPage(page)) continue;
    const sections = splitSections(page.markdown);
    const h1 = sections.find((s) => s.level === 1);
    if (!h1) continue;
    const proj = extractProjectFromBlock(h1.heading, h1.body);
    if (proj) upsert(proj);
  }

  // Pass 3: Fallback scan if nothing matched dedicated URL patterns
  if (projectMap.size === 0) {
    for (const page of pages) {
      const sections = splitSections(page.markdown);
      for (const section of sections) {
        if (section.level !== 2) continue;
        const hasSignal =
          PRICE_RE.test(section.body) ||
          BEDS_RE.test(section.body) ||
          STATUS_RE.test(section.body);
        if (!hasSignal) continue;
        const proj = extractProjectFromBlock(section.heading, section.body);
        if (proj) upsert(proj);
      }
    }
  }

  return Array.from(projectMap.values());
}

function extractAmenities(pages: ScrapedPage[]): string[] {
  const seen = new Set<string>();
  const amenities: string[] = [];

  const add = (item: string) => {
    const cleaned = item.replace(/[.;,]+$/, "").trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 90) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    amenities.push(cleaned);
  };

  // Explicit amenity sections first
  for (const page of pages) {
    const sections = splitSections(page.markdown);
    for (const section of sections) {
      if (!/amenit/i.test(section.heading)) continue;
      for (const bullet of extractBullets(section.body)) {
        add(bullet);
      }
    }
  }

  // Fallback keyword scan if no explicit amenity bullets were found
  if (amenities.length === 0) {
    const corpus = pages.map((p) => p.markdown.toLowerCase()).join("\n");
    for (const keyword of AMENITY_KEYWORDS) {
      if (corpus.includes(keyword)) {
        add(keyword.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    }
  }

  return amenities;
}

function extractStats(pages: ScrapedPage[]): StatInfo[] {
  const stats: StatInfo[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const sections = splitSections(page.markdown);
    for (const section of sections) {
      if (!/numbers|track record|stats|impact|portfolio at a glance/i.test(section.heading)) {
        continue;
      }
      for (const bullet of extractBullets(section.body)) {
        const match = bullet.match(/^(\d[\d,.\s]*[+%]?)\s+(.+)$/);
        if (!match) continue;
        const value = match[1].trim();
        const label = match[2].trim();
        const key = `${value}|${label.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        stats.push({ value, label });
      }
    }
  }

  return stats;
}

export function extractWithHeuristics(pages: ScrapedPage[]): ExtractedData {
  const { brandName, tagline, heroSummary } = extractBrandAndHero(pages);
  const contact = extractContact(pages);
  const projects = extractProjects(pages);
  const amenities = extractAmenities(pages);
  const stats = extractStats(pages);

  return {
    brandName,
    tagline,
    heroSummary,
    contact,
    projects,
    amenities,
    stats,
  };
}
