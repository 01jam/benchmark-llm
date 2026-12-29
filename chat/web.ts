// I due strumenti per il web: cercare (SearXNG) e leggere una pagina.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export const TOOLS = [
  { type: "function", function: { name: "web_search", description: "Cerca sul web. Restituisce titolo, indirizzo ed estratto dei primi risultati.",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "open_page", description: "Legge il testo di una pagina web. Se è lunga, `from` indica da quale carattere continuare.",
    parameters: { type: "object", properties: { url: { type: "string" }, from: { type: "integer" } }, required: ["url"] } } },
];
const PAGE = 12_000, MAX_BYTES = 3_000_000;

// Il modello sceglie gli indirizzi, anche leggendo pagine altrui: la rete interna resta fuori portata.
const internal = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["224.0.0.0", 3]] as const) internal.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) internal.addSubnet(net, bits, "ipv6");
async function checkPublic(url: URL): Promise<void> {
  if (!/^https?:$/.test(url.protocol) || url.port) throw new Error("indirizzo non ammesso");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const found = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
  if (found.some((a) => internal.check(a.address, a.family === 6 ? "ipv6" : "ipv4"))) throw new Error("indirizzo interno: non ammesso");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù", Egrave: "È", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", euro: "€", deg: "°" };
export const toText = (html: string): string => html
  .replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|nav|footer|form|iframe|template|head)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<\/(p|div|li|h[1-6]|tr|section|article|pre)>|<br\s*\/?>/gi, "\n").replace(/<\/t[dh]>/gi, " | ").replace(/<[^>]+>/g, "")
  .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => e[0] !== "#" ? ENTITIES[e] ?? all
    : String.fromCodePoint(Math.min(0x10ffff, /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) || 32))
  .replace(/[ \t\r\f\v\u00a0]+/g, " ").replace(/ ?\n\s*/g, "\n").trim();

/** I collegamenti allo stesso sito, così il modello naviga invece di indovinare gli indirizzi. */
function siteLinks(html: string, page: URL): string {
  const found = new Map<string, string>();
  for (const [, href, inner] of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = URL.parse(href, page), label = toText(inner).replace(/\s+/g, " ").slice(0, 60);
    if (url && url.host === page.host && url.href !== page.href && label.length > 2 && !/\.(pdf|jpe?g|png|zip)$/i.test(url.pathname) && !found.has(url.href)) found.set(url.href, label);
    if (found.size === 40) break;
  }
  return found.size ? `\n\nCollegamenti nel sito:\n${[...found].map(([u, l]) => `- ${l}: ${u}`).join("\n")}` : "";
}

async function open(start: string, from = 0): Promise<string> {
  let url = new URL(start), res: Response;
  for (let hop = 0; ; hop++) {
    await checkPublic(url);
    res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "Mozilla/5.0 (compatible; open_page)", "accept-language": "it,en;q=0.7" } });
    const next = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!next) break;
    if (hop === 5) throw new Error("troppi rinvii");
    url = new URL(next, url);
  }
  if (!res.ok) throw new Error(`la pagina risponde ${res.status}: non indovinare altri indirizzi, usa quelli trovati nelle ricerche o nei collegamenti delle pagine aperte`);
  const type = res.headers.get("content-type") ?? "";
  if (/pdf/.test(type)) throw new Error("è un PDF, non leggibile: cerca lo stesso dato in una pagina web");
  if (!/text\/|json|xml/.test(type)) throw new Error(`formato non leggibile: ${type}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const c of res.body!) { chunks.push(c); if ((size += c.length) > MAX_BYTES) break; }
  const raw = new TextDecoder(/charset=["']?([\w-]+)/i.exec(type)?.[1] ?? "utf-8").decode(Buffer.concat(chunks));
  const text = /html/.test(type) ? toText(raw) : raw;
  if (!text) throw new Error("la pagina non contiene testo leggibile");
  const rest = text.length - from - PAGE, links = from === 0 && /html/.test(type) ? siteLinks(raw, url) : "";
  return text.slice(from, from + PAGE) + links + (rest > 0 ? `\n[continua: altri ${rest} caratteri, usa from=${from + PAGE}]` : "");
}

async function search(base: string, query: string): Promise<string> {
  const res = await fetch(`${base}/search?${new URLSearchParams({ q: query, format: "json", language: "it" })}`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`la ricerca risponde ${res.status}`);
  const { results } = await res.json() as { results: { title: string; url: string; content?: string; publishedDate?: string }[] };
  return results.slice(0, 8).map((r, i) => `${i + 1}. ${r.title}${r.publishedDate ? ` (${r.publishedDate.slice(0, 10)})` : ""}\n${r.url}\n${r.content ?? ""}`).join("\n\n") || "Nessun risultato.";
}

/** Esegue una chiamata del modello; un errore torna come testo, così il modello può cambiare strada. */
export async function call(searx: string, name: string, args: string): Promise<{ text: string; ok: boolean }> {
  try {
    const a = JSON.parse(args);
    if (name === "web_search") return { text: await search(searx, String(a.query)), ok: true };
    if (name === "open_page") return { text: await open(String(a.url), Math.max(0, Number(a.from) || 0)), ok: true };
    throw new Error(`strumento sconosciuto: ${name}`);
  } catch (e) { return { text: `Errore: ${(e as Error).message}`, ok: false }; }
}
