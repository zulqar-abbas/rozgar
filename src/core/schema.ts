import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** No spaces or angle brackets: job links are written as `<url>` in the Markdown files that AI agents read. */
const httpUrl = z.url({ protocol: /^https?$/ }).refine((u) => !/[\s<>]/.test(u), "must not contain spaces or angle brackets");

export const paySchema = z.object({
  min: z.number().int().positive().nullable(),
  max: z.number().int().positive().nullable(),
  currency: z.enum(["PKR", "USD"]),
  period: z.enum(["month", "hour", "year"]),
});

export const officeSchema = z.object({
  city: z.string().min(1),
  area: z.string().min(1),
  /** `job`: written on the job itself. `company`: taken from the company's registered address, so it can be out of date. */
  basis: z.enum(["job", "company"]),
});

export const jobSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(2),
  company: z.string().min(1),
  cities: z.array(z.string()),
  offices: z.array(officeSchema),
  cityBasis: z.string(),
  workMode: z.enum(["onsite", "hybrid", "remote", "unknown"]),
  /** `yes`: remote and the post names Pakistan or a Pakistani city. `unclear`: remote, but it does not say who can apply. */
  remoteFromPakistan: z.enum(["yes", "possible", "unclear", "no"]),
  level: z.string(),
  yearsMin: z.number().int().nonnegative().nullable(),
  yearsMax: z.number().int().nonnegative().nullable(),
  field: z.string(),
  /** Skills named in the job title. Weighted higher than `skills` when matching. */
  tags: z.array(z.string()),
  /** Skills mentioned in the job text. Mentioned is not the same as required. */
  skills: z.array(z.string()),
  pay: paySchema.nullable(),
  education: z.string().nullable(),
  shift: z.string().nullable(),
  viaRecruiter: z.boolean(),
  unpaid: z.boolean(),
  posted: isoDate.nullable(),
  closes: isoDate.nullable(),
  trust: z.enum(["strong", "good", "fair"]),
  confirmedOn: z.enum(["company", "board"]),
  source: z.string(),
  url: httpUrl,
  boardUrl: httpUrl.nullable(),
  website: httpUrl.nullable(),
  foreignHq: z.string().nullable(),
});

export const datasetSchema = z.object({ checkedOn: isoDate, jobs: z.array(jobSchema) });

/** One job as shown on the site, in the JSON files and by the MCP server. */
export type Job = z.infer<typeof jobSchema>;
export type Pay = z.infer<typeof paySchema>;
export type Office = z.infer<typeof officeSchema>;
/** The whole published list plus the day it was checked. */
export type Dataset = z.infer<typeof datasetSchema>;

/**
 * True while a job can still be applied for. `today` is passed in (YYYY-MM-DD) so the
 * result is testable; the closing day itself still counts as open.
 * Used by the site, the build script and the server functions, so all three hide the same jobs.
 */
export const isOpen = (job: Pick<Job, "closes">, today: string): boolean =>
  job.closes === null || job.closes >= today;

/** Today's date in Pakistan as YYYY-MM-DD. Closing dates are Pakistani dates, so UTC would hide jobs five hours late. */
export const todayInPakistan = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Every skill on a job, title skills first, without repeats. */
export const allSkills = (job: Pick<Job, "tags" | "skills">): string[] => [...new Set([...job.tags, ...job.skills])];
