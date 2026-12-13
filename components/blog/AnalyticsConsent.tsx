"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ANALYTICS_BANNER_OPEN_EVENT,
  ANALYTICS_CONSENT_CHANGE_EVENT,
  getOutboundLinkInfo,
  getStoredAnalyticsConsent,
  sanitizeGaMeasurementId,
  setStoredAnalyticsConsent,
  trackAnalyticsEvent,
  type AnalyticsConsentChoice,
} from "../../lib/analytics/ga4";

function subscribeConsentStore(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(ANALYTICS_CONSENT_CHANGE_EVENT, onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(ANALYTICS_CONSENT_CHANGE_EVENT, onStorage);
  };
}

function getServerConsentSnapshot(): AnalyticsConsentChoice {
  return null;
}

export function AnalyticsConsent({
  measurementId,
  enableTracking = true,
}: {
  measurementId?: string;
  enableTracking?: boolean;
}) {
  const cleanId = sanitizeGaMeasurementId(measurementId);
  const pathname = usePathname();
  const consent = useSyncExternalStore(
    subscribeConsentStore,
    getStoredAnalyticsConsent,
    getServerConsentSnapshot,
  );

  const [isReopened, setIsReopened] = useState(false);
  const [gaReady, setGaReady] = useState(false);
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    const onOpen = () => {
      setIsReopened(true);
    };
    window.addEventListener(ANALYTICS_BANNER_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(ANALYTICS_BANNER_OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!enableTracking || !cleanId || typeof window === "undefined") return;
    const win = window as unknown as Record<string, unknown>;
    win.__ATA_GA_MEASUREMENT_ID = cleanId;
    win[`ga-disable-${cleanId}`] = consent !== "granted";

    if (consent !== "granted") {
      lastTrackedRef.current = null;
    }
  }, [cleanId, consent, enableTracking]);

  const sendExplicitPageView = useCallback(
    (path: string) => {
      if (!enableTracking || !cleanId || consent !== "granted") return;
      const key = `${cleanId}:${path}`;
      if (lastTrackedRef.current === key) return;
      if (trackAnalyticsEvent("page_view", { page_path: path })) {
        lastTrackedRef.current = key;
      }
    },
    [cleanId, consent, enableTracking],
  );

  useEffect(() => {
    if (!gaReady || consent !== "granted" || !enableTracking) return;
    sendExplicitPageView(pathname);
  }, [consent, enableTracking, gaReady, pathname, sendExplicitPageView]);

  useEffect(() => {
    if (!enableTracking || !cleanId || consent !== "granted") return;

    function handleClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      const outbound = getOutboundLinkInfo(href, window.location.origin);
      if (!outbound) return;

      trackAnalyticsEvent("outbound_click", {
        link_domain: outbound.link_domain,
        page_path: pathname,
      });
    }

    const mainEl = document.getElementById("main-content");
    if (!mainEl) return;
    mainEl.addEventListener("click", handleClick);
    return () => {
      mainEl.removeEventListener("click", handleClick);
    };
  }, [cleanId, consent, enableTracking, pathname]);

  function handleChoice(choice: "granted" | "denied") {
    setStoredAnalyticsConsent(choice, cleanId);
    if (choice === "denied") {
      setGaReady(false);
      lastTrackedRef.current = null;
    }
    setIsReopened(false);
  }

  const shouldLoadGa = Boolean(enableTracking && cleanId && consent === "granted");
  const showBanner = consent === null || isReopened;

  return (
    <>
      {shouldLoadGa && cleanId ? (
        <>
          <Script
            id="ga4-script"
            src={`https://www.googletagmanager.com/gtag/js?id=${cleanId}`}
            strategy="afterInteractive"
          />
          <Script
            id="ga4-config"
            strategy="afterInteractive"
            onReady={() => {
              setGaReady(true);
              sendExplicitPageView(pathname);
            }}
          >
            {`window['ga-disable-${cleanId}'] = false;
window.dataLayer = window.dataLayer || [];
window.gtag = window.gtag || function gtag(){window.dataLayer.push(arguments);};
window.gtag('js', new Date());
window.gtag('config', '${cleanId}', { send_page_view: false });`}
          </Script>
        </>
      ) : null}

      {showBanner ? (
        <aside
          aria-label="Analytics consent"
          className="fixed inset-x-0 bottom-4 z-50 mx-auto max-w-2xl px-4"
        >
          <div className="rounded-2xl border border-white/15 bg-[#0B0F1A] p-4 text-white shadow-xl sm:flex sm:items-center sm:justify-between sm:gap-5">
            <div className="text-xs leading-5 text-slate-200">
              <p className="font-semibold text-white">
                Analytics preferences
              </p>
              <p className="mt-1">
                With your permission, we use privacy-focused analytics to count
                blog visits without collecting emails.{" "}
                <Link
                  href="/privacy"
                  className="text-[#22C55E] underline underline-offset-2 hover:text-[#84CC16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
            <div className="mt-3 flex shrink-0 items-center gap-2 sm:mt-0">
              <button
                type="button"
                onClick={() => handleChoice("denied")}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => handleChoice("granted")}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#22C55E] px-4 py-2 text-xs font-semibold text-[#0B0F1A] transition-colors hover:bg-[#84CC16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
              >
                Accept
              </button>
            </div>
          </div>
        </aside>
      ) : null}
    </>
  );
}
