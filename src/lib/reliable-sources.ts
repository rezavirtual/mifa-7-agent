/**
 * Strict allowlist of reliable official, government, and established Singapore
 * automotive/news domains for live internet fallback and daily SG updates.
 */
export const RELIABLE_SG_DOMAINS: string[] = [
  // Official distributor & manufacturer
  "cyclecarriage.com",
  "cms-assets.cyclecarriage.com",
  "saicmaxus.co.uk",
  "saicmaxus.com",
  // Official Singapore government & major EV charging operators
  "lta.gov.sg",
  "onemotoring.lta.gov.sg",
  "spgroup.com.sg",
  "chargeplus.com",
  "cdgengie.com",
  // Established Singapore automotive & mainstream news publications
  "sgcarmart.com",
  "oneshift.com",
  "carbuyer.com.sg",
  "motorist.sg",
  "straitstimes.com",
  "channelnewsasia.com",
  "businesstimes.com.sg",
  "torque.com.sg",
  "autoapp.sg",
  // Verified reference
  "en.wikipedia.org",
  "manuals.plus",
];

export function isReliableSourceUrl(rawUrl: string): boolean {
  try {
    const { hostname, protocol } = new URL(rawUrl);
    if (protocol !== "https:" && protocol !== "http:") return false;
    const host = hostname.toLowerCase().replace(/^www\./, "");
    return RELIABLE_SG_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

export function getSourceDomainLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "Verified Source";
  }
}
