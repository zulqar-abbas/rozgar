/** Reads pay, only when the job states it. Pure function. A number is dropped when it is more likely a budget, a bonus or an age. */
import type { Pay } from "../../src/core/schema";

const NUMBER = String.raw`(\d{1,3}(?:,\d{2,3})+|\d{2,7}(?:\.\d{1,2})?)\s*(k\b|lakhs?|lacs?)?(?:\.00)?`;
const CURRENCY = String.raw`(?:pkr|rs\.?|\$|usd)?`;
const RANGE = new RegExp(String.raw`${NUMBER}\s*(?:/-)?\s*${CURRENCY}\s*(?:-|–|—|to|and|~)\s*${CURRENCY}\s*${NUMBER}`, "i");
const ONE = new RegExp(String.raw`(up ?to|upto|max(?:imum)?|starting (?:from|at)|from|min(?:imum)?)?\s*${CURRENCY}\s*${NUMBER}`, "i");
const ABOUT_PAY = /\b(salary|pay|paid|compensation|remuneration|stipend|package|pkr|rs\.?|rupees|per month|monthly|\/month|per hour|\/hr|hourly|per annum|per year)\b|₨/i;
const NOT_PAY = /allowance|insurance|bonus|revenue|fund|commission only|medical|loan|target|budget|quota|deal|raise|valuation|worth|clients?|project|from \$|starting (from|at) \$|\ba month\b.*(seo|care|hosting)|turnover|sales of|earn(ing)? potential|up to \$\d+m|million|billion|\$[\d.]+ ?[mb]\b|experience\s*\*|spend|gift|voucher|provident|eobi|fine|penalt|limited-time|marketing done/i;
const HEADING = /^\W*(salary|compensation|pay|stipend|salary range|package)\W*$/i;
/** Amounts outside these are something else, or a typing mistake we should not repeat. */
const LIKELY: Readonly<Record<Pay["currency"], Record<Pay["period"], readonly [number, number]>>> = {
  PKR: { month: [8_000, 2_500_000], hour: [200, 20_000], year: [100_000, 30_000_000] },
  USD: { month: [250, 25_000], hour: [2, 250], year: [5_000, 400_000] },
};

const amount = (digits: string, unit: string | undefined): number => {
  const u = (unit ?? "").toLowerCase();
  return Math.trunc(Number(digits.replaceAll(",", "")) * (u === "k" ? 1_000 : /^la[ck]/.test(u) ? 100_000 : 1));
};

const readLine = (line: string): Pay | null => {
  if (!ABOUT_PAY.test(line) || NOT_PAY.test(line) || !/\d{2}/.test(line)) return null;
  const dollars = /\$|\busd\b/i.test(line), rupees = /\bpkr\b|\brs\.?|rupees|₨/i.test(line);
  const salary = /salary|compensation|stipend|remuneration|\bpay\b|package/i.test(line);
  if ((!rupees && !dollars && !salary) || (/working hours|A\$|C\$|AU\$/.test(line) && !rupees && !salary)) return null;
  let min: number | null, max: number | null;
  const range = RANGE.exec(line);
  if (range) [min, max] = [amount(range[1] ?? "", range[2] ?? range[4]), amount(range[3] ?? "", range[4])];
  else {
    const start = line.search(/salary|compensation|stipend|pay\b|pkr|rs\.?|\$|package/i);
    const [, bound = "", digits, unit] = ONE.exec(start >= 0 ? line.slice(start) : line) ?? [];
    if (digits === undefined) return null;
    const value = amount(digits, unit), least = bound !== "" || /\d\s*\+/.test(line) || line.includes(`${digits}k+`);
    [min, max] = /^(up|max)/i.test(bound) ? [null, value] : [value, least ? null : value];
  }
  const stated = [min, max].filter((v) => v !== null);
  if (stated.includes(0)) return null;
  const currency = dollars && !rupees ? "USD" : "PKR";
  const said = /hour|\/hr/i.test(line) ? "hour" : /annum|per year|\/year|annual|yearly|\/yr/i.test(line) ? "year" : "month";
  const hourly = said === "hour" && !dollars && !/per hour|\/hr|\/hour|hourly/i.test(line) ? "month" : said;
  // "$60,000" with no period is a year's pay.
  const period = currency === "USD" && hourly === "month" && Math.min(...stated) >= 20_000 ? "year" : hourly;
  const [low, high] = LIKELY[currency][period];
  if (stated.some((v) => v < low || v > high) || (min !== null && max !== null && (min > max || max > min * 8))) return null;
  return { min, max, currency, period };
};

/** `text` is the part of the page about this job. The first line that clearly states pay wins. */
export const payOf = (text: string): Pay | null => {
  const lines = text.split(/\n|(?<=[a-z)])\.\s/).map((l) => l.trim());
  for (const [i, line] of lines.entries()) {
    const joined = HEADING.test(line) && lines[i + 1] ? `${line}: ${lines[i + 1]}` : line;
    const short = joined.length > 900 ? /.{0,60}(salary|compensation|pkr|rs\.?\s?\d|pay:).{0,90}/i.exec(joined)?.[0] ?? "" : joined;
    const pay = readLine(short);
    if (pay) return pay;
  }
  return null;
};
