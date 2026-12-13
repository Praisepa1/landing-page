export function BlogSearchForm({
  initialQuery = "",
  variant = "light",
}: {
  initialQuery?: string;
  variant?: "dark" | "light";
}) {
  const isDark = variant === "dark";

  return (
    <form
      role="search"
      action="/blog/search"
      method="get"
      className="flex w-full max-w-lg items-center gap-2"
    >
      <label htmlFor="blog-search-input" className="sr-only">
        Search articles
      </label>
      <input
        key={initialQuery}
        id="blog-search-input"
        name="q"
        type="search"
        defaultValue={initialQuery}
        maxLength={200}
        placeholder="Search AI, career, or hardware guides..."
        className={`min-h-[44px] flex-1 rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E] ${
          isDark
            ? "border-white/20 bg-white/10 text-white placeholder:text-slate-300"
            : "border-[#E7E8ED] bg-white text-[#12141C] placeholder:text-[#5B5F6B]"
        }`}
      />
      <button
        type="submit"
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[#22C55E] px-5 py-2 text-sm font-semibold text-[#0B0F1A] transition-colors hover:bg-[#16A34A] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
      >
        Search
      </button>
    </form>
  );
}
