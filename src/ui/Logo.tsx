import { useState } from "react";
import type { Logos } from "../core/logos";

const initials = (name: string): string =>
  name.replace(/\(.*?\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** The company's own logo from this site's files, or its initials. Decorative: the name is always written beside it. */
export const Logo = ({ company, logos }: { company: string; logos: Logos }) => {
  const [broken, setBroken] = useState(false);
  const logo = Object.hasOwn(logos, company) ? logos[company] : undefined;
  if (!logo || logo.wide || broken) return <span className="logo initials" aria-hidden="true">{initials(company)}</span>;
  return <span className={`logo ${logo.kind}`}><img src={`/logos/${logo.file}`} alt="" width={58} height={58} loading="lazy" decoding="async" onError={() => setBroken(true)} /></span>;
};
