"use client";

import JsonViewer from "@/components/json-viewer/JsonViewer";
import NavBar from "@/components/nav-bar/NavBar";
import CarbonAd, { isCarbonPreviewHost } from "@/components/ads/CarbonAd";
import { isAdsEnabled } from "@/lib/feature-flags";
import "@/components/ads/CarbonAd.css";
import DonationBanner from "@/components/donation-banner/DonationBanner";
import { Suspense, useEffect, useState } from "react";
import { ReactNotificationOptions } from "react-notifications-component";
import Notification from "@/components/notification/Notification";

export default function JsonViewerApp() {
  const [notification, createNotification] = useState<
    ReactNotificationOptions | undefined
  >(undefined);
  const [preview, setPreview] = useState<boolean | null>(null);
  const [carbonUnfilled, setCarbonUnfilled] = useState(false);
  useEffect(() => setPreview(isCarbonPreviewHost(window.location.hostname)), []);

  return (
    <>
      <NavBar createNotification={createNotification} />
      {!isAdsEnabled() && !preview && <DonationBanner />}
      {carbonUnfilled && (
        <div className="carbon-fallback-banner">
          <DonationBanner />
        </div>
      )}
      <div
        className="editor-workspace"
        data-carbon-unfilled={carbonUnfilled || undefined}
      >
        {preview !== null && (
          <CarbonAd preview={preview} onUnfilledChange={setCarbonUnfilled} />
        )}
        <Suspense fallback={<div className="flex-1" />}>
          <JsonViewer createNotification={createNotification}></JsonViewer>
        </Suspense>
      </div>
      <Notification notification={notification}></Notification>
    </>
  );
}
