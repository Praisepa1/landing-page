import Link from "next/link";

function buildPageHref(
  basePath: string,
  page: number,
  extraParams?: Record<string, string>,
): string {
  const params = new URLSearchParams();
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v) params.set(k, v);
    }
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function Pagination({
  basePath,
  currentPage,
  totalPages,
  extraParams,
}: {
  basePath: string;
  currentPage: number;
  totalPages: number;
  extraParams?: Record<string, string>;
}) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  return (
    <nav
      aria-label="Pagination"
      className="mt-12 flex flex-wrap items-center justify-center gap-2"
    >
      {currentPage > 1 ? (
        <Link
          href={buildPageHref(basePath, currentPage - 1, extraParams)}
          rel="prev"
          className="inline-flex min-h-[40px] items-center rounded-lg border border-[#E7E8ED] bg-white px-3.5 py-2 text-sm font-medium text-[#12141C] hover:border-[#22C55E] hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
        >
          Previous
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="inline-flex min-h-[40px] items-center rounded-lg border border-[#E7E8ED] bg-[#F7F8FB] px-3.5 py-2 text-sm font-medium text-slate-400"
        >
          Previous
        </span>
      )}

      <ul className="flex flex-wrap items-center gap-1.5">
        {pages.map((page) => {
          const isCurrent = page === currentPage;
          return (
            <li key={page}>
              <Link
                href={buildPageHref(basePath, page, extraParams)}
                aria-current={isCurrent ? "page" : undefined}
                aria-label={`Page ${page}`}
                className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] ${
                  isCurrent
                    ? "bg-[#0B0F1A] text-white"
                    : "border border-[#E7E8ED] bg-white text-[#12141C] hover:border-[#22C55E] hover:text-[#16A34A]"
                }`}
              >
                {page}
              </Link>
            </li>
          );
        })}
      </ul>

      {currentPage < totalPages ? (
        <Link
          href={buildPageHref(basePath, currentPage + 1, extraParams)}
          rel="next"
          className="inline-flex min-h-[40px] items-center rounded-lg border border-[#E7E8ED] bg-white px-3.5 py-2 text-sm font-medium text-[#12141C] hover:border-[#22C55E] hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
        >
          Next
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="inline-flex min-h-[40px] items-center rounded-lg border border-[#E7E8ED] bg-[#F7F8FB] px-3.5 py-2 text-sm font-medium text-slate-400"
        >
          Next
        </span>
      )}
    </nav>
  );
}
