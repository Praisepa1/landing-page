/**
 * Pure consent & privacy-safe GA4 event helpers.
 * No Next.js imports so `node --test` can import directly.
 */

export const ANALYTICS_CONSENT_STORAGE_KEY = "ata_analytics_consent";
export const ANALYTICS_CONSENT_CHANGE_EVENT = "ata:analytics-consent-changed";
export const ANALYTICS_BANNER_OPEN_EVENT = "ata:open-analytics-consent";

export type AnalyticsConsentChoice = "granted" | "denied" | null;

export type AnalyticsEventName =
  | "page_view"
  | "newsletter_signup"
  | "outbound_click";

const GA_MEASUREMENT_ID_REGEX = /^G-[A-Z0-9]{4,20}$/i;
const BLOCKED_PII_KEYS = new Set([
  "email",
  "email_address",
  "user_id",
  "phone",
  "name",
  "full_name",
  "ip",
]);

interface AnalyticsWindow extends Window {
  __ATA_GA_MEASUREMENT_ID?: string;
  gtag?: (
    command: "event" | "config" | "js",
    targetOrName: string | Date,
    params?: Record<string, string | number | boolean>,
  ) => void;
  [key: string]: unknown;
}

export function sanitizeGaMeasurementId(rawId?: string): string | null {
  if (typeof rawId !== "string") return null;
  const trimmed = rawId.trim();
  if (!GA_MEASUREMENT_ID_REGEX.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function getOutboundLinkInfo(
  href: string,
  currentOrigin: string,
): { link_domain: string } | null {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.origin === currentOrigin) {
      return null;
    }
    return { link_domain: parsed.hostname.toLowerCase() };
  } catch {
    return null;
  }
}

export function getStoredAnalyticsConsent(): AnalyticsConsentChoice {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (value === "granted" || value === "denied") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

function expireGaCookies(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const cookies = document.cookie ? document.cookie.split(";") : [];
  const hostname = window.location.hostname;
  const domainParts = hostname.split(".");
  const candidateDomains = new Set<string>([""]);

  if (domainParts.length >= 2) {
    candidateDomains.add(hostname);
    candidateDomains.add(`.${hostname}`);
    candidateDomains.add(`.${domainParts.slice(-2).join(".")}`);
  }

  for (const rawCookie of cookies) {
    const name = rawCookie.split("=")[0]?.trim();
    if (!name || (!name.startsWith("_ga") && !name.startsWith("_gid"))) {
      continue;
    }
    for (const domain of candidateDomains) {
      const domainAttr = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainAttr}`;
    }
  }
}

export function setStoredAnalyticsConsent(
  choice: "granted" | "denied",
  measurementId?: string | null,
): void {
  if (typeof window === "undefined") return;
  const win = window as unknown as AnalyticsWindow;

  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, choice);
  } catch {
    // Ignore storage quota or private browsing errors
  }

  const cleanId =
    sanitizeGaMeasurementId(measurementId ?? undefined) ??
    sanitizeGaMeasurementId(win.__ATA_GA_MEASUREMENT_ID);

  if (cleanId) {
    win[`ga-disable-${cleanId}`] = choice === "denied";
  }

  if (choice === "denied") {
    expireGaCookies();
  }

  window.dispatchEvent(new Event(ANALYTICS_CONSENT_CHANGE_EVENT));
}

export function openAnalyticsConsentBanner(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ANALYTICS_BANNER_OPEN_EVENT));
}

export function sanitizeAnalyticsParams(
  params?: Record<string, string | number | boolean | undefined>,
): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};
  if (!params) return safe;

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (BLOCKED_PII_KEYS.has(key.toLowerCase())) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      safe[key] = value;
    }
  }
  return safe;
}

/**
 * Single gated entry point for all GA4 custom and page_view events.
 * Never fires unless localStorage consent is explicitly "granted".
 */
export function trackAnalyticsEvent(
  eventName: AnalyticsEventName,
  params?: Record<string, string | number | boolean | undefined>,
): boolean {
  if (typeof window === "undefined") return false;
  if (getStoredAnalyticsConsent() !== "granted") return false;

  const win = window as unknown as AnalyticsWindow;
  const cleanId = sanitizeGaMeasurementId(win.__ATA_GA_MEASUREMENT_ID);
  if (!cleanId) return false;
  if (win[`ga-disable-${cleanId}`] === true) return false;
  if (typeof win.gtag !== "function") return false;

  win.gtag("event", eventName, sanitizeAnalyticsParams(params));
  return true;
}
