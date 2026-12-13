/**
 * Strict URL validation helpers for TipTap links, blog-media images, and video embeds.
 * Pure TypeScript (no @/ aliases, no next/* imports) so `node --test` runs directly.
 */

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

export function hasControlCharsOrBackslash(value: string): boolean {
  return CONTROL_CHAR_REGEX.test(value) || value.includes("\\");
}

export function getAllowedBlogMediaPrefix(
  supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
): string | null {
  const raw = supabaseUrl?.trim();
  if (!raw || hasControlCharsOrBackslash(raw)) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    return `${parsed.origin}/storage/v1/object/public/blog-media/`;
  } catch {
    return null;
  }
}

export function isAllowedBlogMediaUrl(
  rawUrl: string,
  supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
): boolean {
  if (typeof rawUrl !== "string" || hasControlCharsOrBackslash(rawUrl)) {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return false;

  const prefix = getAllowedBlogMediaPrefix(supabaseUrl);
  if (!prefix) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;

    const expected = new URL(prefix);
    if (parsed.origin !== expected.origin) return false;
    if (!parsed.pathname.startsWith(expected.pathname)) return false;

    const objectPath = parsed.pathname.slice(expected.pathname.length);
    if (!objectPath) return false;

    // Reject path traversal segments (plain or percent-encoded)
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerPath.includes("..") ||
      lowerPath.includes("%2e") ||
      lowerPath.includes("%2f") ||
      lowerPath.includes("%5c")
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function isAllowedLinkUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || hasControlCharsOrBackslash(rawUrl)) {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  // Reject protocol-relative URLs such as //evil.com
  if (trimmed.startsWith("//")) return false;

  // Allow safe root-relative internal paths like /blog/post or /register/register.html
  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(trimmed, "https://internal.invalid");
      return (
        parsed.origin === "https://internal.invalid" &&
        parsed.pathname.startsWith("/") &&
        !parsed.pathname.startsWith("//")
      );
    } catch {
      return false;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "http:" &&
      parsed.protocol !== "https:" &&
      parsed.protocol !== "mailto:"
    ) {
      return false;
    }

    if (parsed.protocol === "mailto:") {
      return parsed.pathname.includes("@") && parsed.pathname.length >= 3;
    }

    return (
      Boolean(parsed.hostname) && !parsed.username && !parsed.password
    );
  } catch {
    return false;
  }
}

export function isInternalLink(
  href: string,
  siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  const normalizedSiteUrl = siteUrl?.trim();
  if (!normalizedSiteUrl) return false;

  try {
    const linkParsed = new URL(trimmed);
    const siteParsed = new URL(normalizedSiteUrl);
    return (
      (linkParsed.protocol === "http:" || linkParsed.protocol === "https:") &&
      linkParsed.origin === siteParsed.origin
    );
  } catch {
    return false;
  }
}

export function isAllowedCanonicalUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || hasControlCharsOrBackslash(rawUrl)) {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return false;

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
