import { z } from "zod";

/**
 * `data/logos.json`: company name to logo file. `solid` fills its own square, `light` needs a dark background,
 * `plain` sits on white. `wide` is a wordmark that is unreadable in a small square, so lists show initials instead.
 */
export const logosSchema = z.record(z.string(), z.object({ file: z.string().regex(/^[a-z0-9-]+\.webp$/), kind: z.enum(["solid", "light", "plain"]), wide: z.boolean() }));
export type Logos = z.infer<typeof logosSchema>;
