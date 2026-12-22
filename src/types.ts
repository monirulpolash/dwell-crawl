export type ExtractionMethod =
  | "firecrawl-extract"
  | "heuristic-fallback"
  | "heuristic-demo";

export interface CliOptions {
  url?: string;
  outDir: string;
  maxPages: number;
  demo: boolean;
  help: boolean;
}

export interface ScrapedPage {
  url: string;
  slug: string;
  title?: string;
  markdown: string;
}

export interface ContactInfo {
  email: string;
  phone: string;
  address: string;
}

export interface ProjectInfo {
  name: string;
  location: string;
  status: string;
  priceFrom: string;
  beds: string;
  description: string;
}

export interface StatInfo {
  label: string;
  value: string;
}

export interface ExtractedData {
  brandName: string;
  tagline: string;
  contact: Partial<ContactInfo>;
  projects: Partial<ProjectInfo>[];
  amenities: string[];
  stats?: StatInfo[];
  heroSummary?: string;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface Dwell3dProject {
  slug: string;
  name: string;
  location: string;
  status: string;
  priceFrom: string;
  beds: string;
  description: string;
  image: string;
}

export interface SiteData {
  brand: {
    name: string;
    tagline: string;
    logoText: string;
    description: string;
  };
  nav: NavItem[];
  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: { label: string; href: string };
    secondaryCta: { label: string; href: string };
    backgroundImage: string;
  };
  projects: Dwell3dProject[];
  amenities: string[];
  stats: StatInfo[];
  contact: {
    email: string;
    phone: string;
    address: string;
    hours: string;
    enquiryHeading: string;
  };
  _meta: {
    sourceUrl: string;
    extractionMethod: ExtractionMethod;
    generatedAt: string;
    pagesAnalyzed: number;
    placeholdersPresent: boolean;
  };
}

export interface SectionCoverage {
  section: string;
  found: boolean;
  evidence: string;
}

export interface PipelineSummary {
  sourceUrl: string;
  outDir: string;
  siteDataPath: string;
  briefPath: string;
  rawDir: string;
  pagesMapped: number;
  pagesSelected: number;
  pagesScraped: number;
  projectsFound: number;
  amenitiesFound: number;
  extractionMethod: ExtractionMethod;
  methodNote?: string;
}
