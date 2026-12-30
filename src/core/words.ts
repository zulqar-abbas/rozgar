import areaData from "./data/areas.json";
import type { Job } from "./schema";

export type LevelWord = "intern" | "fresher" | "junior" | "mid" | "senior" | "lead";
/** What a word or phrase in a search can mean. `search.ts` decides how well a job fits each one. */
export type Meaning =
  | { kind: "skill"; skill: string }
  /** A kind of work. `fields` belong to it, `near` are close relatives that rank lower. */
  | { kind: "role"; label: string; title: RegExp; fields?: readonly string[]; near?: readonly string[]; skill?: string }
  /** "developer", "engineer", "programmer": the same kind of job under different names. */
  | { kind: "maker"; word: string }
  | { kind: "city"; city: string }
  | { kind: "area"; label: string; keys: readonly string[] }
  | { kind: "mode"; mode: "remote" | "hybrid" | "onsite" }
  | { kind: "level"; level: LevelWord }
  | { kind: "days"; days: number }
  | { kind: "shift"; shift: "Night" | "Evening" | "Day" }
  | { kind: "paid" }
  | { kind: "company"; label: string; names: ReadonlySet<string> }
  | { kind: "years"; years: number }
  | { kind: "pay"; min: number }
  | { kind: "word"; word: string; prefix: boolean };

/** Other ways to write a skill. A skill not listed here is found by its own name. An empty list means a role below covers it better. */
const SKILL_WORDS: Readonly<Record<string, string>> = {
  "Node.js": "node|nodejs|node js", Express: "express|expressjs|express js", NestJS: "nest|nestjs|nest js", "Next.js": "next|nextjs|next js", React: "react|reactjs|react js",
  "React Native": "react native|reactnative", Angular: "angular|angularjs|angular js", "Vue.js": "vue|vuejs|vue js|nuxt|nuxtjs", JavaScript: "javascript|js|java script", TypeScript: "typescript|ts|type script",
  "HTML/CSS": "html|css|html5|css3|html css", WordPress: "wordpress|word press|wp", WooCommerce: "woocommerce|woo commerce", ".NET": ".net|dotnet|dot net|asp.net|.net core|asp.net core|net core|mvc", "C#": "c#|csharp|c sharp", "C++": "c++|cpp",
  Go: "go|golang|go lang", Ruby: "ruby|rails|ruby on rails|ror", "REST APIs": "rest|rest api|rest apis|restful|api|apis", Microservices: "microservices|microservice|micro services", FastAPI: "fastapi|fast api", CodeIgniter: "codeigniter|code igniter",
  Spring: "spring|spring boot|springboot", Unity: "unity|unity3d|unity 3d", "Unreal Engine": "unreal|unreal engine", PostgreSQL: "postgresql|postgres|psql", "SQL Server": "sql server|mssql|ms sql|t sql", MongoDB: "mongodb|mongo|mongo db", Elasticsearch: "elasticsearch|elastic search|elastic",
  "Power BI": "power bi|powerbi", Excel: "excel|ms excel", AWS: "aws|amazon web services", "Google Cloud": "gcp|google cloud", Kubernetes: "kubernetes|k8s", "CI/CD": "ci cd|cicd", Git: "git|github|gitlab",
  DevOps: "", Networking: "", Cybersecurity: "", AI: "", "Machine Learning": "", "Data Science": "", Recruitment: "", Accounting: "", "Customer Support": "",
  "LLM / GenAI": "llm|llms|genai|gen ai|generative ai|openai|chatgpt", RAG: "rag", "AI Agents": "ai agent|ai agents|agentic|agentic ai", "LangChain / LangGraph": "langchain|langgraph", "n8n / Automation": "n8n|zapier|make.com|workflow automation",
  "Manual Testing": "manual testing|manual qa", "Test Automation": "test automation|automation testing|automation tester|qa automation", "UI/UX": "ui ux|uiux|ux ui|ui|ux|user experience", "Premiere Pro": "premiere|premiere pro", "Video Editing": "video editing|video editor", "3D": "3d",
  "AutoCAD / BIM": "autocad|auto cad|revit|bim", "Dynamics 365": "dynamics 365|dynamics|d365|ms dynamics", GoHighLevel: "gohighlevel|go high level|ghl|highlevel", SharePoint: "sharepoint|share point", "Power Platform": "power platform|power apps|powerapps",
  Blockchain: "blockchain|web3|solidity|crypto", Embedded: "embedded|embedded systems|firmware", "Google Ads": "google ads|ppc|adwords", "Meta Ads": "meta ads|facebook ads", "Content Writing": "content writing|content writer|copywriting|copywriter", "Lead Generation": "lead generation|lead gen",
  "Amazon Marketplace": "amazon|amazon fba", "B2B Sales": "b2b|b2b sales", "Medical Billing": "medical billing|medical coding|rcm", "Agile/Scrum": "agile|scrum",
};

/**
 * Kinds of work where a skill is part of the daily job. A frontend post that asks for React is a React job even when the
 * title does not say so; a sales post that mentions React is not.
 */
const HOME: readonly (readonly [fields: readonly string[], skills: readonly string[]])[] = [
  [["Frontend", "Full-stack"], ["React", "Next.js", "Angular", "Vue.js", "Svelte", "JavaScript", "TypeScript", "HTML/CSS", "Tailwind"]],
  [["Backend", "Full-stack"], ["Node.js", "Express", "NestJS", "PHP", "Laravel", "CodeIgniter", "Python", "Django", "Flask", "FastAPI", "Java", "Spring", ".NET", "C#", "Go", "Rust", "Ruby", "Scala", "Elixir", "GraphQL", "REST APIs", "Microservices", "PostgreSQL", "MySQL", "SQL Server", "MongoDB", "Redis"]],
  [["Mobile"], ["React Native", "Flutter", "Android", "iOS", "Swift", "Kotlin", "Firebase"]],
  [["Web / WordPress / Shopify"], ["WordPress", "Shopify", "WooCommerce", "Magento", "Webflow", "PHP", "HTML/CSS", "JavaScript"]],
  [["AI / Machine Learning"], ["Python", "LLM / GenAI", "RAG", "AI Agents", "LangChain / LangGraph", "PyTorch", "TensorFlow", "Computer Vision", "NLP", "n8n / Automation"]],
  [["Data & Analytics"], ["Python", "SQL", "Power BI", "Tableau", "ETL", "Excel", "Snowflake", "Databricks", "Spark", "Airflow", "dbt", "Kafka"]],
  [["DevOps / Cloud"], ["AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Terraform", "CI/CD", "Linux", "Jenkins"]],
  [["QA / Testing"], ["Manual Testing", "Test Automation", "Selenium", "Playwright", "Cypress", "Postman", "Appium", "Jira"]],
  [["Design & Creative"], ["Figma", "UI/UX", "Photoshop", "Illustrator", "After Effects", "Premiere Pro", "Video Editing"]],
  [["Game / 3D"], ["Unity", "Unreal Engine", "Blender", "3D", "C#", "C++"]],
  [["ERP / CRM / Low-code"], ["Odoo", "SAP", "Salesforce", "Dynamics 365", "ERPNext", "ServiceNow", "Zoho", "HubSpot", "GoHighLevel", "SharePoint", "Power Platform", "NetSuite", "Oracle"]],
  [["Marketing & Content"], ["SEO", "Google Ads", "Meta Ads", "Social Media", "Content Writing", "Email Marketing"]],
  [["Sales & Business Development"], ["Lead Generation", "Cold Calling", "B2B Sales", "Upwork", "HubSpot"]],
];
const homes = new Map<string, Set<string>>();
for (const [fields, skills] of HOME) for (const s of skills) homes.set(s, new Set([...(homes.get(s) ?? []), ...fields]));
export const isHome = (skill: string, field: string): boolean => homes.get(skill)?.has(field) ?? false;
/** Skills a title promises without naming them. */
const STACKS: readonly (readonly [RegExp, readonly string[]])[] = [[/\bmern\b/i, ["React", "Node.js", "MongoDB", "Express"]], [/\bmean\b/i, ["Angular", "Node.js", "MongoDB", "Express"]], [/\bmevn\b/i, ["Vue.js", "Node.js", "MongoDB", "Express"]]];
export const impliedBy = (title: string): readonly string[] => STACKS.flatMap(([re, skills]) => (re.test(title) ? skills : []));

const TECH = ["Software Engineering", "Full-stack", "Backend", "Frontend"] as const;
type Role = readonly [words: string, label: string, title: RegExp, fields?: readonly string[], near?: readonly string[], skill?: string];
/** Kinds of work people search for. Specific jobs ("data analyst") match titles first and the wider field second. */
const ROLES: readonly Role[] = [
  ["full stack|fullstack", "Full-stack", /full[- ]?stack|\bm(er|ea|ev)n\b/i, ["Full-stack"]],
  ["mern|mern stack", "MERN", /\bmern\b/i, [], ["Full-stack"]],
  ["frontend|front end", "Frontend", /front[- ]?end/i, ["Frontend"], ["Full-stack"]],
  ["backend|back end", "Backend", /back[- ]?end/i, ["Backend"], ["Full-stack"]],
  ["software|software house", "Software", /software/i, TECH, ["Mobile", "Web / WordPress / Shopify"]],
  ["web|website", "Web", /\bweb/i, ["Web / WordPress / Shopify"], ["Full-stack", "Frontend"]],
  ["mobile|mobile app|app", "Mobile", /\bmobile\b|\bapps?\b|android|\bios\b/i, ["Mobile"]],
  ["ai|artificial intelligence|ai ml", "AI", /\bai\b|artificial|\bgen ?ai\b|\bllms?\b|agentic|machine learning|\bml\b/i, ["AI / Machine Learning"], [], "AI"],
  ["ml|machine learning|deep learning", "Machine Learning", /\bml\b|machine learning|deep learning/i, [], ["AI / Machine Learning"], "Machine Learning"],
  ["data science|data scientist", "Data Science", /data scien/i, [], [], "Data Science"],
  ["data", "Data", /\bdata\b/i, ["Data & Analytics"]],
  ["data entry|data entry operator", "Data entry", /data entry/i, [], ["Admin & Operations"]],
  ["data analyst|data analysis|data analytics", "Data analyst", /data analy|analyst.*\bdata\b/i, [], ["Data & Analytics"]],
  ["data engineer|data engineering", "Data engineer", /data .*engineer|engineer.*\bdata\b|\betl\b/i, [], ["Data & Analytics"]],
  ["business intelligence|bi", "BI", /\bbi\b|business intelligence/i, [], ["Data & Analytics"], "Power BI"],
  ["devops|dev ops|sre|site reliability|devsecops", "DevOps", /dev\w*ops|\bsre\b|site reliab/i, ["DevOps / Cloud"], [], "DevOps"],
  ["cloud", "Cloud", /\bcloud\b/i, ["DevOps / Cloud"]],
  ["qa|sqa|tester|testing|test engineer|quality assurance|software tester|software testing|software quality assurance|sdet", "QA", /\bs?qa\b|\btest|quality assurance|\bsdet\b/i, ["QA / Testing"]],
  ["cybersecurity|cyber security|cyber|security|infosec|information security|soc analyst|penetration testing|penetration tester|pentester|ethical hacker", "Cybersecurity", /security|penetration|\bsoc\b|hacker/i, ["Cybersecurity"], [], "Cybersecurity"],
  ["game|gaming|game development", "Games", /\bgam(e|es|ing)\b|unity|unreal/i, ["Game / 3D"]],
  ["animator|animation", "Animation", /animat|\bmotion\b/i, [], ["Game / 3D"]],
  ["design|designer|designing", "Design", /design/i, ["Design & Creative"]],
  ["graphic designer|graphics designer|graphic design|graphics design|graphics", "Graphic design", /graphic/i, [], ["Design & Creative"]],
  ["marketing|marketer|digital marketing|digital marketer", "Marketing", /market/i, ["Marketing & Content"]],
  ["sales", "Sales", /sales/i, ["Sales & Business Development"]],
  ["business development|bd|bde|bdr|sdr|business developer", "Business development", /business dev|\bbd[emra]?\b|\bsdr\b/i, [], ["Sales & Business Development"]],
  ["hr|human resource|human resources", "HR", /\bhr\b|human resource|people op/i, ["HR & Recruitment"]],
  ["recruiter|recruitment|recruiting|talent acquisition", "Recruitment", /recruit|talent/i, [], ["HR & Recruitment"], "Recruitment"],
  ["finance|financial", "Finance", /financ/i, ["Finance & Accounts"]],
  ["accountant|accounting|accounts", "Accounts", /accountan|accounts?\b(?! (manager|executive))/i, [], ["Finance & Accounts"], "Accounting"],
  ["customer support|customer service|customer success|call center|call centre|csr", "Customer support", /customer|call cent|\bcsr\b/i, ["Customer Support"], [], "Customer Support"],
  ["it support|it officer|it executive|it administrator|it admin|it manager|system administrator|system admin|sysadmin|desktop support|helpdesk|help desk", "IT support", /\bit\b (support|officer|exec|admin|manager)|system.? admin|desktop|help ?desk/i, ["IT Support / Networking"]],
  ["network|networking|network engineer|network administrator", "Networking", /network/i, [], ["IT Support / Networking"], "Networking"],
  ["admin|administration", "Admin", /\badmin/i, [], ["Admin & Operations"]],
  ["operations", "Operations", /operation/i, [], ["Admin & Operations"]],
  ["erp", "ERP", /\berp\b/i, ["ERP / CRM / Low-code"]],
  ["crm", "CRM", /\bcrm\b/i, [], ["ERP / CRM / Low-code"]],
  ["project manager|project management", "Project manager", /project manag|program manag|\bpmo\b/i, [], ["Product / Project"]],
  ["product manager|product management", "Product manager", /product manag/i, [], ["Product / Project"]],
  ["product owner", "Product owner", /product owner/i, [], ["Product / Project"]],
  ["scrum master", "Scrum master", /scrum master/i, [], ["Product / Project"]],
  ["business analyst", "Business analyst", /business (system )?analyst/i, [], ["Product / Project"]],
  ["virtual assistant|va", "Virtual assistant", /virtual assistant|\bva\b/i],
];

type Simple = readonly [words: string, meaning: Meaning];
const SIMPLE: readonly Simple[] = [
  ["remote|remotely|work from home|working from home|wfh|from home|home based|online", { kind: "mode", mode: "remote" }],
  ["hybrid", { kind: "mode", mode: "hybrid" }], ["onsite|on site|in office|office based", { kind: "mode", mode: "onsite" }],
  ["intern|internship|trainee|internee", { kind: "level", level: "intern" }],
  ["fresh|fresher|fresh graduate|fresh grad|fresh graduates|graduate|no experience|without experience|entry level|beginner", { kind: "level", level: "fresher" }],
  ["junior|jr", { kind: "level", level: "junior" }], ["mid level|mid|intermediate", { kind: "level", level: "mid" }], ["senior|sr", { kind: "level", level: "senior" }], ["lead|team lead|tech lead|technical lead", { kind: "level", level: "lead" }],
  ["night shift|night|us shift|us hours|us timing", { kind: "shift", shift: "Night" }], ["evening shift|evening|uk shift|uk hours|uk timing", { kind: "shift", shift: "Evening" }], ["day shift|morning shift|morning", { kind: "shift", shift: "Day" }],
  ["today", { kind: "days", days: 1 }], ["yesterday", { kind: "days", days: 2 }], ["this week|last week|past week", { kind: "days", days: 7 }], ["new|newest|latest|recent", { kind: "days", days: 14 }], ["this month|last month|past month", { kind: "days", days: 31 }],
  ["paid", { kind: "paid" }],
  ...["developer", "engineer", "programmer", "coder", "dev"].map((word): Simple => [word, { kind: "maker", word }]),
];

const CITY_WORDS: Readonly<Record<string, string>> = { Lahore: "lahore|lhr", Karachi: "karachi|khi", Islamabad: "islamabad|isb|isl", Rawalpindi: "rawalpindi|pindi|rwp" };
/** Names people use for an area that differ from the name on the list. */
const AREA_WORDS: Readonly<Record<string, string>> = {
  "Lahore/Johar Town": "johar", "Lahore/Allama Iqbal Town": "iqbal town", "Lahore/Arfa Tower / Ferozepur Road": "arfa|arfa tower|arfa technology park|ferozepur|ferozpur road|ferozepur road|firozpur road", "Lahore/Canal Road": "canal", "Lahore/Thokar Niaz Baig": "thokar",
  "Lahore/Cantt": "cantonment|cavalry|cavalry ground", "Lahore/Barki Road": "barki|bedian road|paragon", "Lahore/Khayaban-e-Amin": "khayaban e amin", "Lahore/PIA Society": "pia road", "Lahore/Mall Road / Davis Road": "mall road|davis road",
  "Karachi/Shahrah-e-Faisal": "shahrah e faisal|shahra e faisal|sharah e faisal|sharae faisal|shara e faisal|sharea faisal", "Karachi/Gulshan-e-Iqbal": "gulshan|gulshan e iqbal", "Karachi/Gulistan-e-Johar": "johar|gulistan e johar", "Karachi/KCHS / Shaheed-e-Millat": "kchs|shaheed e millat", "Karachi/SITE Area": "site area",
  "Islamabad/NSTP / H-12": "nstp|nust|h12", "Islamabad/Gulberg Greens": "gulberg",
};
/** Words that add nothing to a job search. They are skipped, never required. */
const FILLER = new Set(("a an the in at on of for to with and near around from by is are am i im me my we you want need needs looking look find show search give any some all best top good great job jobs work working vacancy vacancies opening openings position positions post posts hiring role roles career careers opportunity opportunities company companies "
  + "experience experienced exp salary pay package pkr rs rupees month monthly per above over minimum min atleast least more than plus based located location area city pakistan pakistani it house houses level urgent urgently required available last past within since ago k thousand lac lacs lakh lakhs year years yr yrs saal day days full time fulltime who which that please as shift").split(" "));

const singular = (w: string): string => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** One word as every lookup expects it: lower case, "node.js" as "nodejs", "150,000" as "150000". */
export const clean = (word: string): string => word.toLowerCase().replace(/[’']s?$/, "").replace(/(?<=\d),(?=\d)/g, "").replace(/\.js$/, "js").replace(/(?<=\w)\.$/, "");
/** Splits text into words with their positions. A minus directly before a word is kept, because it means "not". */
export const tokenize = (text: string): { raw: string; norm: string; start: number; end: number }[] =>
  [...text.matchAll(/(?<=^|[\s(,])-(?=[\p{L}.])|\||\d{1,3}(?:,\d{2,3})+\p{L}*\+?|\.?[\p{L}\p{N}]+(?:[.’'][\p{L}\p{N}]+)*[+#]*/gu)].map((m) => ({ raw: m[0], norm: clean(m[0]), start: m.index, end: m.index + m[0].length }));
const key = (phrase: string): string => tokenize(phrase).map((t) => t.norm).join(" ");
const COMPANY_TAIL = /^(technologies|technology|solutions|solution|pvt|private|ltd|limited|llc|inc|co|group|software|systems|services|global|international|pakistan|labs|tech|digital|studio|consultancy)$/;

export interface Vocabulary {
  /** The site's own name for a skill written any common way ("nodejs", "postgres", "ML"), or null. */
  skill(text: string): string | null;
  /** The site's own name for a kind of work ("fullstack", "devops", "QA"), or null. */
  field(text: string): string | null;
  /** The meaning of a phrase of already cleaned words, or null. */
  meaning(phrase: string): Meaning | null;
  company(phrase: string, words: number): Meaning | null;
  isFiller(word: string): boolean;
  /** Seen in any job or known phrase. */
  knows(word: string): boolean;
  startsAny(prefix: string): boolean;
  /** The city a half-typed word is clearly becoming, or null. */
  city(prefix: string): string | null;
  /** The known word someone most likely meant, or null when nothing is close enough. */
  correct(word: string): string | null;
}

/** Edits between two words, counting swapped neighbours as one. Stops caring above `max`. */
const distance = (a: string, b: string, max: number): number => {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((last[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (last[j - 1] ?? 0) + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, (before[j - 2] ?? 0) + 1);
      row.push(v);
    }
    if (Math.min(...row) > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length] ?? max + 1;
};
/** True when `short` is `long` with letters missing, the commonest typing mistake. */
const skipped = (short: string, long: string): boolean => { let i = 0; for (const c of long) if (c === short[i]) i++; return i === short.length; };

/** Everything the search knows: skills, kinds of work, places and the companies and words in the current list. Built once per dataset. */
export const buildVocabulary = (jobs: readonly Job[], skillNames: readonly string[]): Vocabulary => {
  const phrases = new Map<string, Meaning>();
  const add = (words: string, meaning: Meaning): void => { for (const w of words.split("|")) if (w) phrases.set(key(w), meaning); };
  for (const skill of skillNames) add(SKILL_WORDS[skill] ?? skill, { kind: "skill", skill });
  for (const [words, label, title, fields, near, skill] of ROLES) add(words, { kind: "role", label, title, ...(fields ? { fields } : {}), ...(near ? { near } : {}), ...(skill ? { skill } : {}) });
  for (const [words, meaning] of SIMPLE) add(words, meaning);
  for (const city of new Set(jobs.flatMap((j) => j.cities))) add(CITY_WORDS[city] ?? city, { kind: "city", city });

  // Several areas can share a name: "DHA" is every phase in every city, "Gulberg" is in Lahore and in Islamabad.
  const areas = new Map<string, Set<string>>();
  const area = (name: string, id: string): void => { const k = key(name); if (k) areas.set(k, (areas.get(k) ?? new Set()).add(id)); };
  const known = new Set([...jobs.flatMap((j) => j.offices.map((o) => `${o.city}/${o.area}`)), ...Object.entries(areaData).flatMap(([c, list]) => list.map((a) => `${c}/${a.name}`))]);
  for (const id of known) {
    const name = id.slice(id.indexOf("/") + 1);
    for (const part of name.split(" / ")) area(part, id);
    for (const word of (AREA_WORDS[id] ?? "").split("|")) area(word, id);
    const sector = /^([A-Z])-(\d+)$/.exec(name);
    if (sector) area(`${sector[1]}${sector[2]}`, id);
    const phase = /^DHA Phase (\d+)$/.exec(name);
    if (phase) { area("DHA", id); area(`DHA ${phase[1]}`, id); area(`Phase ${phase[1]}`, id); }
    if (/ (Town|Society)$/.test(name) && /^(Bahria|Wapda|Valencia|PCSIR|Nespak|EME)/.test(name)) area(name.replace(/ \w+$/, ""), id);
  }
  for (const [k, ids] of areas) if (!phrases.has(k)) phrases.set(k, { kind: "area", keys: [...ids], label: k === "dha" ? "DHA" : [...ids].map((i) => i.slice(i.indexOf("/") + 1)).toSorted((a, b) => a.length - b.length)[0] ?? k });

  const words = new Map<string, number>();
  const see = (text: string): void => { for (const t of new Set(tokenize(text).map((x) => x.norm))) words.set(t, (words.get(t) ?? 0) + 1); };
  const companies = new Map<string, Set<string>>();
  /** A few companies are named after a place ("Arfa Tower", "Bahria Town Karachi"). People who type that mean the place. */
  const isPlace = (name: string): boolean => {
    const place = (p: string): boolean => { const k = phrases.get(p)?.kind; return k === "area" || k === "city"; };
    const cut = name.lastIndexOf(" ");
    return place(name) || (cut > 0 && place(name.slice(0, cut)) && place(name.slice(cut + 1)));
  };
  const titleWords = new Map<string, number>();
  for (const j of jobs) {
    see(`${j.title} ${j.company} ${[...j.tags, ...j.skills].join(" ")} ${j.field} ${j.level} ${j.cities.join(" ")} ${j.offices.map((o) => o.area).join(" ")}`);
    for (const t of new Set(tokenize(j.title).map((x) => x.norm))) titleWords.set(t, (titleWords.get(t) ?? 0) + 1);
    const parts = tokenize(j.company.replace(/\(.*?\)/g, " ")).map((t) => t.norm);
    const names = [parts.join(" ")];
    while (parts.length > 1 && COMPANY_TAIL.test(parts.at(-1) ?? "")) { parts.pop(); names.push(parts.join(" ")); }
    for (const n of names) if (n && !isPlace(n)) companies.set(n, (companies.get(n) ?? new Set()).add(j.company));
  }
  const phraseWords = new Set([...phrases.keys()].flatMap((k) => k.split(" ")));
  const targets = [...new Set([...phraseWords, ...[...words].filter(([, n]) => n > 2).map(([w]) => w)])].filter((w) => w.length > 3 && /^\p{L}+$/u.test(w));
  const all = [...new Set([...phraseWords, ...words.keys()])];
  const cityWords = [...phrases].filter(([k, m]) => m.kind === "city" && !k.includes(" ")).map(([k]) => k);
  const remembered = new Map<string, string | null>();

  const lookup = (text: string): Meaning | undefined => phrases.get(key(text));
  const fields = new Map([...new Set(jobs.map((j) => j.field))].map((f) => [f.toLowerCase(), f]));
  return {
    skill: (text) => {
      const exact = skillNames.find((s) => s.toLowerCase() === text.trim().toLowerCase());
      if (exact) return exact;
      const m = lookup(text);
      return m?.kind === "skill" ? m.skill : m?.kind === "role" ? m.skill ?? null : null;
    },
    field: (text) => {
      const exact = fields.get(text.trim().toLowerCase());
      if (exact) return exact;
      const m = lookup(text);
      return m?.kind === "role" ? (m.fields?.[0] ?? m.near?.[0] ?? null) : null;
    },
    meaning: (phrase) => phrases.get(phrase) ?? phrases.get(phrase.split(" ").map(singular).join(" ")) ?? null,
    company: (phrase, count) => {
      const names = companies.get(phrase);
      // One ordinary word is not enough to be a company: "motive" is, "network" is not.
      if (!names || (count === 1 && (phrases.has(phrase) || FILLER.has(phrase) || phrase.length < 3 || (titleWords.get(phrase) ?? 0) > 2))) return null;
      return { kind: "company", names, label: names.size === 1 ? [...names][0] ?? phrase : phrase };
    },
    isFiller: (w) => FILLER.has(w),
    knows: (w) => FILLER.has(w) || phraseWords.has(w) || words.has(w) || phraseWords.has(singular(w)) || words.has(singular(w)),
    city: (p) => (p.length < 4 ? null : cityWords.find((w) => w.startsWith(p)) ?? null),
    startsAny: (p) => all.some((w) => w.startsWith(p)),
    correct: (w) => {
      const kept = remembered.get(w);
      if (kept !== undefined) return kept;
      const max = w.length >= 8 ? 2 : 1;
      let best: { word: string; d: number; swap: number; n: number } | null = null;
      if (w.length >= 4 && /^\p{L}+$/u.test(w)) {
        for (const word of targets) {
          if (Math.abs(word.length - w.length) > max) continue;
          const d = distance(w, word, max);
          if (d > max) continue;
          const c = { word, d, swap: skipped(w, word) ? 0 : 1, n: (words.get(word) ?? 0) + (phraseWords.has(word) ? 1 : 0) };
          if (!best || c.d < best.d || (c.d === best.d && (c.swap < best.swap || (c.swap === best.swap && c.n > best.n)))) best = c;
        }
      }
      if (remembered.size > 500) remembered.clear();
      remembered.set(w, best?.word ?? null);
      return best?.word ?? null;
    },
  };
};
