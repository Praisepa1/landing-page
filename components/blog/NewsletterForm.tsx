"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { trackAnalyticsEvent } from "../../lib/analytics/ga4";

export function NewsletterForm({
  source = "blog",
}: {
  source?: "blog" | "article";
}) {
  const headingId = useId();
  const emailInputId = useId();
  const statusId = useId();

  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setStatusMessage(null);
    setIsError(false);

    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website, source }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (response.ok && payload.ok) {
        trackAnalyticsEvent("newsletter_signup", { source });
        setStatusMessage(
          payload.message ??
            "Thanks for subscribing! We'll send new articles and updates to your inbox.",
        );
        setIsError(false);
        setEmail("");
      } else {
        setStatusMessage(
          payload.error ?? "Please enter a valid email address.",
        );
        setIsError(true);
      }
    } catch {
      setStatusMessage("Network error. Please try again in a moment.");
      setIsError(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-3xl bg-[#0B0F1A] p-8 text-white shadow-lg sm:p-10"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-md">
          <p className="text-xs font-semibold tracking-wider text-[#22C55E] uppercase">
            Weekly Tech Dispatch
          </p>
          <h2
            id={headingId}
            className="mt-2 font-[family-name:var(--font-poppins)] text-2xl font-bold tracking-tight text-white"
          >
            Get new engineering articles in your inbox
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            Practical guides on AI systems, tech careers, and developer
            hardware. No spam.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="relative flex w-full max-w-md flex-col gap-3"
          noValidate
        >
          {/* Honeypot field: hidden from users and assistive tech */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[9999px] h-px w-px overflow-hidden opacity-0"
          >
            <label htmlFor={`${emailInputId}-website`}>Website</label>
            <input
              id={`${emailInputId}-website`}
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor={emailInputId} className="sr-only">
              Email address
            </label>
            <input
              id={emailInputId}
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby={statusMessage ? statusId : undefined}
              placeholder="you@example.com"
              className="min-h-[44px] flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[#22C55E] px-6 py-2.5 text-sm font-semibold text-[#0B0F1A] transition-colors hover:bg-[#84CC16] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              {submitting ? "Subscribing..." : "Subscribe"}
            </button>
          </div>

          <p className="text-xs leading-5 text-slate-300">
            By subscribing, you agree to receive newsletter emails from Atrick
            Tech Academy. Read our{" "}
            <Link
              href="/privacy"
              className="font-medium text-[#22C55E] underline underline-offset-2 hover:text-[#84CC16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              Privacy Policy
            </Link>
            .
          </p>

          {statusMessage ? (
            <p
              id={statusId}
              role={isError ? "alert" : "status"}
              aria-live="polite"
              className={`text-sm font-medium ${
                isError ? "text-rose-300" : "text-[#84CC16]"
              }`}
            >
              {statusMessage}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
