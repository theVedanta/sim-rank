const TRACKING = new Set([
  "fbclid", "gclid", "dclid", "gbraid", "wbraid", "msclkid", "twclid", "igshid", "igsh",
  "mc_cid", "mc_eid", "_ga", "_gl", "yclid", "ref", "ref_src", "ref_url", "source", "si", "s", "t",
]);

/** Normalize a user-supplied URL: https default, lowercase host, no hash,
 *  no tracking params, sorted query, no trailing slash. Throws on bad input. */
export function normalizeUrl(input: string): string {
  let raw = input.trim();
  if (!raw) throw new Error("Paste a link.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("That doesn't look like a link.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http and https links.");
  if (!u.hostname.includes(".")) throw new Error("That doesn't look like a public site.");
  u.hostname = u.hostname.toLowerCase();
  u.hash = "";
  u.username = "";
  u.password = "";
  const kept = [...u.searchParams.entries()]
    .filter(([k]) => !k.toLowerCase().startsWith("utm_") && !TRACKING.has(k.toLowerCase()))
    .sort(([a], [b]) => a.localeCompare(b));
  u.search = new URLSearchParams(kept).toString();
  let out = u.toString();
  // strip trailing slash(es) on the path (before any query)
  out = out.replace(/\/+(\?|$)/, "$1");
  return out;
}

const NOISE = /\b(simulator|simulation|sim|campus|3d|game|virtual|tour|walk|explore|online|the|university of|univ\.?)\b/gi;

function titleCase(s: string) {
  return s.replace(/\b([a-z])([a-z]*)/gi, (_, a: string, b: string) =>
    b.length <= 1 && a === a.toUpperCase() ? a + b : a.toUpperCase() + b.toLowerCase(),
  );
}

/** Best-effort school name from a page title, else from the hostname. */
export function guessSchool(title: string | null, url: string): string {
  const fromTitle = (title ?? "")
    .split(/\s[|\-–—:·]\s/)[0]
    .replace(NOISE, " ")
    .replace(/[^\p{L}\p{N}&.' ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (fromTitle.length >= 2 && fromTitle.length <= 40) {
    return /[a-z]/.test(fromTitle) ? fromTitle : fromTitle.length <= 5 ? fromTitle : titleCase(fromTitle);
  }
  const host = new URL(url).hostname.replace(/^www\./, "").split(".")[0];
  const bare = host.replace(/[-_]?(simulator|simulation|sim|campus|game)[-_]?/gi, " ").replace(/[-_]/g, " ").trim();
  return bare ? titleCase(bare) : "";
}

/** Twitter/X handle from a twitter:creator / twitter:site value or an x.com link. */
export function cleanHandle(input: string | null | undefined): string | null {
  if (!input) return null;
  const m = input.trim().match(/^(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com\/)?@?([A-Za-z0-9_]{1,15})\/?$/);
  return m ? m[1] : null;
}
