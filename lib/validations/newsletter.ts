import { z } from "zod";

export const NEWSLETTER_MAX_BODY_BYTES = 4096;

export const NEWSLETTER_SUCCESS_MESSAGE =
  "Thanks for subscribing! We'll send new articles and updates to your inbox.";

export const newsletterInputSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .max(254, "Email address must be 254 characters or fewer.")
    .toLowerCase()
    .pipe(z.email("Please enter a valid email address.")),
  website: z.string().max(200).optional().default(""),
  source: z.enum(["blog", "article"]).optional().default("blog"),
});

export type ValidatedNewsletterInput = z.infer<typeof newsletterInputSchema>;
