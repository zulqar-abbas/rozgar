import { z } from "zod";
import { officeSchema } from "../../src/core/schema";

const webAddress = z.url({ protocol: /^https?$/ });
/** One company in `data/companies.json`. `careers` holds its own careers pages and its boards on hiring systems. */
export const companySchema = z.object({
  name: z.string().min(1),
  website: webAddress.nullable(),
  careers: z.array(webAddress),
  /** Cities in Pakistan where it is known to have an office. */
  cities: z.array(z.string()),
  offices: z.array(officeSchema.omit({ basis: true })),
  /** Where its head office is, when that is not Pakistan. */
  foreignHq: z.string().nullable(),
});
export type Company = z.infer<typeof companySchema>;

/** A job as a page or hiring system shows it, before any fact is read from it. All text is untrusted. */
export interface Posting {
  title: string;
  url: string;
  /** The place exactly as written, or "". */
  location: string;
  /** YYYY-MM-DD or "". */
  posted: string;
  closes: string;
  /** What the hiring system says about remote work, when it says anything. */
  remote: "remote" | "hybrid" | "onsite" | null;
  /** The job's own text. */
  text: string;
  /** Everything on the page, which can name a place the job text leaves out. */
  page: string;
  /** `system`: read from a hiring system. `page`: read from the company's own site. */
  from: "system" | "page";
  /** Places Google may show the job to, from the page's own markup. */
  applicants: string;
  /** What the careers page prints next to the title. */
  beside: string;
  /** The employer the page itself names, or "". */
  employer: string;
  /** The day the page itself says it was last changed, or "". */
  changed: string;
}
