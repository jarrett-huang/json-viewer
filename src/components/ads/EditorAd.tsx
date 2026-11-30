"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { usePro } from "../../../pro/licensing/usePro";
import { isAdsEnabled } from "@/lib/feature-flags";
import { ETHICAL_ADS_PUBLISHER_ID, ETHICAL_ADS_SCRIPT_URL } from "@/lib/ads-config";
import Copyright from "@/components/copyright/Copyright";
import "./EditorAd.css";

function FreeEditorAd() {
  const { isPro } = usePro();
  const [licenseRestored, setLicenseRestored] = useState(false);
  const placement = useRef<HTMLDivElement>(null);

  // usePro restores local storage in its mount effect. Never mount the script
  // using its initial false value, which also occurs for saved Pro licenses.
  useEffect(() => setLicenseRestored(true), []);

  if (!licenseRestored || isPro) return null;

  return (
    <>
      <aside className="editor-ad" aria-label="Advertisement">
        <span className="editor-ad-disclosure">Sponsored</span>
        <div
          ref={placement}
          id="ethicalads-below-editor"
          className="flat adaptive-css"
          data-ea-publisher={ETHICAL_ADS_PUBLISHER_ID}
          data-ea-type="text"
          data-ea-manual="true"
          data-ea-keywords="json|developer-tools"
        />
      </aside>
      <Copyright />
      <Script
        id="ethicalads-client"
        src={ETHICAL_ADS_SCRIPT_URL}
        strategy="afterInteractive"
        onReady={() => {
          // Manual loading also supports returning to this route with Next's
          // cached script. A late load after becoming Pro must do nothing.
          if (!placement.current?.isConnected) return;
          const client = (window as Window & {
            ethicalads?: {
              load: () => void;
              Placement: { prototype: { detectKeywords: () => string[] } };
            };
          }).ethicalads;
          if (!client?.Placement) return;
          // The standard client scans main.textContent for targeting keywords.
          // JSON content is private: use only the static keywords above, never
          // derive targeting from anything pasted into the editor/tree.
          client.Placement.prototype.detectKeywords = () => [];
          client.load();
        }}
      />
    </>
  );
}

export default function EditorAd() {
  // Keep the entire integration (including license work) absent when disabled.
  return isAdsEnabled() ? <FreeEditorAd /> : null;
}
