import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Password is required."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export type ParseLoginResult =
  | { success: true; data: LoginInput }
  | { success: false; error: string };

export function parseLoginInput(input: {
  email: unknown;
  password: unknown;
}): ParseLoginResult {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      error: firstIssue?.message ?? "Invalid login details.",
    };
  }
  return { success: true, data: parsed.data };
}
