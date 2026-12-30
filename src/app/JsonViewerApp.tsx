"use client";

import JsonViewer from "@/components/json-viewer/JsonViewer";
import NavBar from "@/components/nav-bar/NavBar";
import CarbonAd from "@/components/ads/CarbonAd";
import { isAdsEnabled } from "@/lib/feature-flags";
import "@/components/ads/CarbonAd.css";
import DonationBanner from "@/components/donation-banner/DonationBanner";
import { Suspense, useState } from "react";
import { ReactNotificationOptions } from "react-notifications-component";
import Notification from "@/components/notification/Notification";

export default function JsonViewerApp() {
  const [notification, createNotification] = useState<
    ReactNotificationOptions | undefined
  >(undefined);

  return (
    <>
      <NavBar createNotification={createNotification} />
      {!isAdsEnabled() && <DonationBanner />}
      <div className="editor-workspace">
        <Suspense fallback={<div className="flex-1" />}>
          <JsonViewer createNotification={createNotification}></JsonViewer>
        </Suspense>
        <CarbonAd />
      </div>
      <Notification notification={notification}></Notification>
    </>
  );
}
