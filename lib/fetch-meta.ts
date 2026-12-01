import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { cleanHandle, normalizeUrl } from "./url";

export type PageMeta = {
  finalUrl: string;
  title: string | null;
  ogImage: string | null;
  handle: string | null;
};

export class DeadLinkError extends Error {}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 CampusSimRankBot/1.0";
const MAX_BYTES = 512 * 1024;
const MAX_HOPS = 5;

function isPrivate(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function assertPublicHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new DeadLinkError("That link isn't public.");
  }
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((r) => r.address);
  if (ips.length === 0) throw new DeadLinkError("That domain doesn't resolve.");
  if (ips.some(isPrivate)) throw new DeadLinkError("That link isn't public.");
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ").trim();
}

function metaContent(html: string, key: string): string | null {
  const k = key.replace(/[:]/g, "\\:");
  const a = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i").exec(html);
  const b = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, "i").exec(html);
  const v = (a ?? b)?.[1];
  return v ? decode(v) : null;
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Fetch a page (following redirects, public hosts only), reject dead links,
 *  and pull <title>, og:image and a twitter:creator handle. */
export async function fetchPageMeta(inputUrl: string): Promise<PageMeta> {
  let url = normalizeUrl(inputUrl);
  let res: Response | null = null;

  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    await assertPublicHost(new URL(url).hostname);
    try {
      res = await fetch(url, {
        redirect: "manual",
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
    } catch {
      throw new DeadLinkError("That link didn't load.");
    }
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url).toString();
      continue;
    }
    break;
  }

  if (!res || (res.status >= 300 && res.status < 400)) throw new DeadLinkError("Too many redirects.");
  // 401/403/429: alive behind a bot wall; keep the link, skip the metadata.
  if ([401, 403, 429].includes(res.status)) {
    return { finalUrl: normalizeUrl(url), title: null, ogImage: null, handle: null };
  }
  if (res.status >= 400) throw new DeadLinkError(`That link returned ${res.status}.`);

  const type = res.headers.get("content-type") ?? "";
  const html = type.includes("html") ? await readCapped(res) : "";
  if (/DEPLOYMENT_NOT_FOUND|404: NOT_FOUND|This deployment cannot be found/i.test(html.slice(0, 4000))) {
    throw new DeadLinkError("That deployment is gone.");
  }

  const rawTitle = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  const title = (rawTitle ? decode(rawTitle) : null) || metaContent(html, "og:title");
  let ogImage = metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
  if (ogImage) {
    try {
      const abs = new URL(ogImage, url);
      ogImage = abs.protocol === "https:" || abs.protocol === "http:" ? abs.toString() : null;
    } catch {
      ogImage = null;
    }
  }
  const handle = cleanHandle(metaContent(html, "twitter:creator")) ?? null;

  return { finalUrl: normalizeUrl(url), title: title?.slice(0, 200) || null, ogImage, handle };
}
