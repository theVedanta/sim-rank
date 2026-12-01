import "server-only";

const UA = "CampusSimRank/1.0 (https://campus-sim-rank.vercel.app)";

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(4000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

type Search = { query?: { search?: { title: string }[] } };
type Props = { query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> } };
type Entity = { entities?: Record<string, { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }> };

/** School name → official website domain, via Wikipedia search → Wikidata P856. */
export async function lookupSchoolDomain(school: string): Promise<string | null> {
  const name = school.trim();
  if (name.length < 2) return null;
  const q = /universit|college|institute|school/i.test(name) ? name : `${name} university`;

  const search = await getJson<Search>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&srsearch=${encodeURIComponent(q)}`,
  );
  const title = search?.query?.search?.[0]?.title;
  if (!title || !/universit|college|institute|school|polytechnic/i.test(title)) return null;

  const props = await getJson<Props>(
    `https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&titles=${encodeURIComponent(title)}`,
  );
  const qid = Object.values(props?.query?.pages ?? {})[0]?.pageprops?.wikibase_item;
  if (!qid) return null;

  const entity = await getJson<Entity>(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
  const site = entity?.entities?.[qid]?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
  if (typeof site !== "string") return null;
  try {
    return new URL(site).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function logoUrl(domain: string) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}
