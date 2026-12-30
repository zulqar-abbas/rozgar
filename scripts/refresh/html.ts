/** Small readers for web pages. Pages are untrusted text: nothing here runs or renders them. */

const NAMED: Readonly<Record<string, string>> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", hellip: "…",
  copy: "©", reg: "®", trade: "™", laquo: "«", raquo: "»", pound: "£", euro: "€", times: "×", eacute: "é", rarr: "→", check: "✓", zwnj: "", shy: "",
};
/** `&amp;` and friends back to characters. */
export const decode = (text: string): string => text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, code: string) => {
  if (!code.startsWith("#")) return NAMED[code.toLowerCase()] ?? all;
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
});

/** Lower case for A to Z only. `toLowerCase` makes some letters longer (the Turkish "İ"), and then every later position is wrong. */
export const lower = (text: string): string => text.replace(/[A-Z]+/g, (s) => s.toLowerCase());

/** Longer pages are cut: a job page has a few thousand characters of text, and every pattern later runs over all of it. */
const MAX_TEXT = 200_000;
const HIDDEN = new Set(["script", "style", "noscript", "svg"]);
const BREAKS = /^(br|\/p|\/li|\/h\d|\/div|\/tr)$/;
/**
 * The visible text of a page or a piece of HTML, one line per block. Walks the page once from start to end instead of using
 * patterns, because a page made of thousands of unfinished tags would keep a pattern busy for minutes.
 */
export const textOf = (html: string): string => {
  const low = lower(html), parts: string[] = [];
  let at = 0, length = 0;
  while (at < html.length && length < MAX_TEXT * 2) {
    const tag = html.indexOf("<", at), text = html.slice(at, tag < 0 ? html.length : tag);
    parts.push(text.replace(/[\r\n]/g, "\n"));
    length += text.length;
    if (tag < 0) break;
    if (low.startsWith("<!--", tag)) { const end = html.indexOf("-->", tag + 4); if (end < 0) break; at = end + 3; parts.push(" "); continue; }
    if (!/[a-z/!?]/.test(low[tag + 1] ?? "")) { parts.push("<"); at = tag + 1; continue; }
    const end = html.indexOf(">", tag);
    if (end < 0) break;
    const name = /^\/?[a-z][a-z0-9]{0,15}/.exec(low.slice(tag + 1, tag + 18))?.[0] ?? "";
    at = end + 1;
    if (HIDDEN.has(name) && html[end - 1] !== "/") { const close = low.indexOf(`</${name}`, at); if (close < 0) break; at = close; continue; }
    parts.push(BREAKS.test(name) ? "\n" : " ");
  }
  return decode(parts.join("")).split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim()).filter(Boolean).join("\n").slice(0, MAX_TEXT);
};

/** Every `<name …>inner</name>` on a page, in one pass. `opening` is the opening tag. */
export function* elements(html: string, name: string): Generator<{ opening: string; inner: string }> {
  const low = lower(html), open = `<${name}`, close = `</${name}`;
  for (let at = low.indexOf(open); at >= 0; at = low.indexOf(open, at + open.length)) {
    if (/[a-z0-9-]/.test(low[at + open.length] ?? "")) continue;
    const end = low.indexOf(">", at), stop = end < 0 ? -1 : low.indexOf(close, end);
    if (stop < 0) return;
    yield { opening: html.slice(at, Math.min(end + 1, at + 4_000)), inner: html.slice(end + 1, stop) };
    at = stop - open.length;
  }
}
export const firstText = (html: string, name: string): string => { for (const { inner } of elements(html, name)) return textOf(inner).replace(/\n/g, " "); return ""; };

/** The posting date a page marks for search engines outside its JSON data, or "". */
export const markedDate = (html: string): string => {
  const m = /datePosted["'][^>]{0,200}?(?:content|datetime)=["'](20\d\d-\d\d-\d\d)|(?:content|datetime)=["'](20\d\d-\d\d-\d\d)[^>]{0,200}datePosted["']/.exec(html);
  return m?.[1] ?? m?.[2] ?? "";
};

export interface Link { url: string; text: string }
const MAX_LINKS = 3_000;
/** Every web link on a page, made absolute, without its `#` part. */
export const linksOf = (html: string, base: string): Link[] => {
  const out: Link[] = [];
  for (const { opening, inner } of elements(html, "a")) {
    const target = decode(/\shref\s{0,3}=\s{0,3}["']?([^"'\s>]+)/i.exec(opening)?.[1] ?? "");
    if (target === "" || /^(mailto|tel|javascript|data|#)/i.test(target)) continue;
    try { out.push({ url: new URL(target, base).href.split("#")[0] ?? "", text: textOf(inner.slice(0, 5_000)).replace(/\s+/g, " ").slice(0, 160) }); }
    catch { /* A malformed link on someone's page: nothing to follow. */ }
    if (out.length >= MAX_LINKS) break;
  }
  return out;
};

export type Json = Record<string, unknown>;
export const isJson = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
/** A text field from untrusted JSON, or "". Numbers are written out. */
export const str = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" ? String(value) : "");
export const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isJson) : []);
/** Parsed JSON, or null when the text is something else. */
export const parseJson = (text: string): unknown => { try { return JSON.parse(text) as unknown; } catch { return null; } };

/** The schema.org job descriptions that many sites put in a page for Google. */
export const jobPostings = (html: string): Json[] => {
  const out: Json[] = [];
  const visit = (value: unknown, depth = 0): void => {
    if (depth > 30) return;
    if (Array.isArray(value)) value.forEach((v) => visit(v, depth + 1));
    else if (isJson(value)) {
      const type = value["@type"];
      if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) out.push(value); else Object.values(value).forEach((v) => visit(v, depth + 1));
    }
  };
  for (const { opening, inner } of elements(html, "script")) {
    if (!/application\/ld\+json/i.test(opening)) continue;
    // Raw line breaks inside strings are common on these pages and not valid JSON.
    visit(parseJson(inner.trim()) ?? parseJson(inner.trim().replace(/[\u0000-\u001f]+/g, " ")));
  }
  return out;
};
/** The places named inside a schema.org location, as plain text. */
export const placesIn = (location: unknown): string =>
  [...new Set([...JSON.stringify(location ?? "").matchAll(/"(?:addressLocality|addressRegion|addressCountry|name)":"([^"]+)"/g)].map((m) => m[1] ?? ""))].join(" ");
