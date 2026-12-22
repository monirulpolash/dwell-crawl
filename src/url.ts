const RELEVANT_PATH_RE = /project|development|residence|property|about|contact|amenit/i;

export function normalizeStartUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("URL cannot be empty.");
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(`Invalid URL: "${raw}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}". Use http:// or https://.`);
  }

  parsed.hash = "";
  return parsed.toString();
}

export function normalizeCandidateUrl(raw: string, baseOrigin: string): string | null {
  try {
    const parsed = new URL(raw, baseOrigin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    parsed.hash = "";
    // Remove trailing slash except for root path to deduplicate cleanly
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isHomepageUrl(url: string, homepageUrl: string): boolean {
  try {
    const a = new URL(url);
    const b = new URL(homepageUrl);
    const normPath = (p: string) => (p.replace(/\/+$/, "") || "/").toLowerCase();
    return a.origin.toLowerCase() === b.origin.toLowerCase() && normPath(a.pathname) === normPath(b.pathname);
  } catch {
    return false;
  }
}

export function selectRelevantUrls(
  discoveredUrls: string[],
  startUrl: string,
  maxPages: number,
): string[] {
  const homepage = new URL(startUrl);
  homepage.hash = "";
  homepage.search = "";
  const homepageStr = homepage.toString().replace(/\/+$/, "") || homepage.toString();
  const baseOrigin = homepage.origin;

  const seen = new Set<string>();
  const matched: string[] = [];

  const canonicalHome = normalizeCandidateUrl(homepageStr, baseOrigin) ?? startUrl;
  seen.add(canonicalHome);

  for (const raw of discoveredUrls) {
    const normalized = normalizeCandidateUrl(raw, baseOrigin);
    if (!normalized) continue;

    // Skip non-HTML asset links
    if (/\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|xml|json|zip|mp4|mov|woff2?)$/i.test(normalized)) {
      continue;
    }

    if (seen.has(normalized)) continue;
    seen.add(normalized);

    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      continue;
    }

    // Keep to the same host (ignoring leading www. differences)
    const stripWww = (h: string) => h.toLowerCase().replace(/^www\./, "");
    if (stripWww(parsed.hostname) !== stripWww(homepage.hostname)) {
      continue;
    }

    if (isHomepageUrl(normalized, canonicalHome)) {
      continue;
    }

    if (RELEVANT_PATH_RE.test(parsed.pathname + parsed.search)) {
      matched.push(normalized);
    }
  }

  // Prioritize shorter, cleaner paths first (index pages before deeply nested ones)
  matched.sort((a, b) => {
    const pathA = new URL(a).pathname.split("/").filter(Boolean).length;
    const pathB = new URL(b).pathname.split("/").filter(Boolean).length;
    if (pathA !== pathB) return pathA - pathB;
    return a.length - b.length;
  });

  // Always include homepage first, capped at maxPages
  return [canonicalHome, ...matched].slice(0, Math.max(1, maxPages));
}

export function slugify(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "page";
}

export function urlToSlug(url: string, usedSlugs: Set<string>): string {
  let base = "home";
  try {
    const parsed = new URL(url);
    const trimmedPath = parsed.pathname.replace(/^\/+|\/+$/g, "");
    base = trimmedPath ? slugify(trimmedPath.replace(/\//g, "-")) : "home";
  } catch {
    base = slugify(url);
  }

  let candidate = base;
  let counter = 2;
  while (usedSlugs.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  usedSlugs.add(candidate);
  return candidate;
}
