/** What a site's robots.txt lets us open. */
export interface Robots {
  /** `path` includes the query string. */
  allows(path: string): boolean;
  /** The pause the site asks for between requests, at most 10 seconds. */
  delayMs: number;
}

const MAX_DELAY_S = 10;
/** `*` matches anything and a final `$` means "ends here". Checked piece by piece: as a pattern, a rule with six stars took 21 seconds. */
const matches = (rule: string, path: string): boolean => {
  const end = rule.endsWith("$"), pieces = (end ? rule.slice(0, -1) : rule).split("*");
  const [first = "", ...rest] = pieces;
  if (!path.startsWith(first)) return false;
  let at = first.length;
  for (const [i, piece] of rest.entries()) {
    if (end && i === rest.length - 1) return path.length - piece.length >= at && path.endsWith(piece);
    const found = path.indexOf(piece, at);
    if (found < 0) return false;
    at = found + piece.length;
  }
  return !end || at === path.length;
};
const MAX_RULES = 5_000;

/**
 * Reads robots.txt the way RFC 9309 describes: rules for `name` win over rules for everyone, the longest matching rule
 * decides, and "Allow" wins a tie. Anything it does not understand is ignored.
 */
export const parseRobots = (text: string, name: string): Robots => {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[]; delay: number }[] = [];
  let naming = false;
  for (const line of text.split(/\r?\n/)) {
    const [, key, said] = /^([a-z-]+)\s{0,9}:(.*)$/i.exec((line.split("#")[0] ?? "").trim()) ?? [];
    if (key === undefined || said === undefined) continue;
    const value = said.trim();
    const field = key.toLowerCase();
    if (field === "user-agent") {
      if (!naming) groups.push({ agents: [], rules: [], delay: 0 });
      // Some sites add a version, as in "ExampleBot/1.0".
      groups.at(-1)?.agents.push(value.toLowerCase().split("/")[0] ?? "");
      naming = true;
      continue;
    }
    const group = groups.at(-1);
    if (!group || !["allow", "disallow", "crawl-delay"].includes(field)) continue;
    naming = false;
    if (field === "crawl-delay") group.delay = Number(value) || 0;
    else if (value !== "") group.rules.push({ allow: field === "allow", path: value });
  }
  const forUs = groups.filter((g) => g.agents.includes(name));
  const used = forUs.length > 0 ? forUs : groups.filter((g) => g.agents.includes("*"));
  const rules = used.flatMap((g) => g.rules).slice(0, MAX_RULES).toSorted((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return {
    allows: (path) => rules.find((r) => matches(r.path, path))?.allow ?? true,
    delayMs: Math.min(MAX_DELAY_S, Math.max(0, ...used.map((g) => g.delay))) * 1_000,
  };
};
