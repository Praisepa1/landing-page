"use client";

import { openAnalyticsConsentBanner } from "../../lib/analytics/ga4";

export function AnalyticsPreferencesButton() {
  return (
    <button
      type="button"
      onClick={() => openAnalyticsConsentBanner()}
      className="cursor-pointer transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
    >
      Analytics preferences
    </button>
  );
}
