"use client";

import { useEffect, useRef, useState } from "react";
import { STORAGE_KEY, usePro } from "../../../pro/licensing/usePro";
import { isAdsEnabled } from "@/lib/feature-flags";
import { getCarbonScriptUrl } from "@/lib/ads-config";

// Suppress ads for cached valid licenses even while an expired cache revalidates.
// Storage failure is also ad-free: we cannot establish free-tier eligibility.
function hasSavedProLicense(): boolean {
  try {
    return (
      JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")?.valid === true
    );
  } catch {
    return true;
  }
}

function FreeCarbonAd({ src }: { src: string }) {
  const { isPro } = usePro();
  const [restored, setRestored] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => setRestored(true), []);
  const eligible = restored && !isPro && !hasSavedProLicense();

  useEffect(() => {
    if (!eligible) return;
    const container = host.current;
    // Defer insertion until after license restoration and cancel Strict Mode's
    // throwaway effect. Use Carbon's script ID inside its placement container;
    // next/script would move it away from the tag's expected insertion point.
    const timer = setTimeout(() => {
      if (!container?.isConnected || hasSavedProLicense()) return;
      if (document.getElementById("_carbonads_js")) return;
      const script = document.createElement("script");
      script.id = "_carbonads_js";
      script.src = src;
      script.async = true;
      container.appendChild(script);
    }, 0);
    return () => {
      clearTimeout(timer);
      container?.replaceChildren();
    };
  }, [eligible, src]);

  if (!eligible) return null;
  return (
    <aside className="carbon-ad" aria-label="Advertisement">
      <span className="carbon-ad-label">Advertisement</span>
      <div ref={host} />
    </aside>
  );
}

export default function CarbonAd() {
  const src = getCarbonScriptUrl();
  return isAdsEnabled() && src ? <FreeCarbonAd src={src} /> : null;
}
