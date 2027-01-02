"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { STORAGE_KEY, usePro } from "../../../pro/licensing/usePro";
import { isAdsEnabled } from "@/lib/feature-flags";
import { getCarbonScriptUrl } from "@/lib/ads-config";

const CREATIVE_TIMEOUT_MS = 5_000;

export function isCarbonPreviewHost(hostname: string): boolean {
  // Workers Builds also publishes branch and commit URLs for this project.
  return (
    hostname === "json-viewer-preview.jarethuang.workers.dev" ||
    /^[a-z0-9-]+-json-viewer(?:-preview)?\.jarethuang\.workers\.dev$/.test(hostname)
  );
}

const previewImage = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="130" height="100"><rect width="130" height="100" fill="#28545e"/><text x="12" y="45" fill="white" font-size="13">Carbon preview</text><text x="12" y="65" fill="white" font-size="11">Mock creative</text></svg>'
)}`;

function PreviewCreative() {
  return (
    <div id="carbonads">
      <div id="carbon-responsive">
        <div className="carbon-responsive-wrap">
          <span className="carbon-img">
            <Image
              src={previewImage}
              width={130}
              height={100}
              alt="Mock creative"
              unoptimized
            />
          </span>
          <span className="carbon-text">
            Developer tools for building, testing, and shipping your next project.
          </span>
        </div>
        <span className="carbon-poweredby">Mock ad · ads via Carbon</span>
      </div>
    </div>
  );
}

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

function FreeCarbonAd({
  src,
  onUnfilledChange,
}: {
  src: string | null;
  onUnfilledChange?: (unfilled: boolean) => void;
}) {
  const { isPro } = usePro();
  const [restored, setRestored] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => setRestored(true), []);
  const eligible = restored && !isPro && !hasSavedProLicense();

  useEffect(() => {
    if (!eligible) return;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let snappedToEditor = false;
    let frame = 0;
    const syncSnapPosition = () => {
      if (window.innerWidth !== width || window.innerHeight !== height) return;
      const maxScroll = document.documentElement.scrollHeight - height;
      snappedToEditor =
        width < 1024 &&
        maxScroll > 0 &&
        Math.abs(window.scrollY - maxScroll) <= 1;
    };
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      cancelAnimationFrame(frame);
      if (snappedToEditor && width < 1024) {
        // Keep the editor snapped when browser chrome or orientation changes
        // the viewport and the browser restores an intermediate scroll offset.
        frame = requestAnimationFrame(() => {
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "instant",
          });
          syncSnapPosition();
        });
      } else {
        syncSnapPosition();
      }
    };
    window.addEventListener("scroll", syncSnapPosition, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", syncSnapPosition);
      window.removeEventListener("resize", resize);
    };
  }, [eligible]);

  useEffect(() => {
    if (!eligible || !src) return;
    const container = host.current;
    let stopWatching: (() => void) | undefined;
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
      // A successful script response can still leave an empty slot.
      const checkCreative = () => {
        const text = container.querySelector("#carbonads .carbon-text");
        if (!text?.textContent?.trim()) return false;
        stopWatching?.();
        onUnfilledChange?.(false);
        return true;
      };
      const markUnfilled = () => {
        clearTimeout(deadline);
        if (!checkCreative()) onUnfilledChange?.(true);
      };
      // Keep watching after the deadline so a late creative can reclaim the
      // desktop rail without inserting or requesting a second tag.
      const observer = new MutationObserver(checkCreative);
      observer.observe(container, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      const deadline = setTimeout(markUnfilled, CREATIVE_TIMEOUT_MS);
      script.addEventListener("error", markUnfilled, { once: true });
      stopWatching = () => {
        clearTimeout(deadline);
        observer.disconnect();
        script.removeEventListener("error", markUnfilled);
      };
      container.appendChild(script);
    }, 0);
    return () => {
      clearTimeout(timer);
      stopWatching?.();
      container?.replaceChildren();
      onUnfilledChange?.(false);
    };
  }, [eligible, onUnfilledChange, src]);

  if (!eligible) return null;
  return (
    <aside className="carbon-ad" aria-label="Advertisement">
      <span className="carbon-ad-label">Advertisement</span>
      <div ref={host}>{src === null && <PreviewCreative />}</div>
    </aside>
  );
}

export default function CarbonAd({
  preview = false,
  onUnfilledChange,
}: {
  preview?: boolean;
  onUnfilledChange?: (unfilled: boolean) => void;
}) {
  if (preview) return <FreeCarbonAd src={null} />;
  const src = getCarbonScriptUrl();
  return isAdsEnabled() && src ? (
    <FreeCarbonAd src={src} onUnfilledChange={onUnfilledChange} />
  ) : null;
}
