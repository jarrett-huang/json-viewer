"use client";

import { useEffect, useState } from "react";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const DISMISSED = "jsonviewer.install.dismissed.v1";

export async function registerServiceWorker() {
  if (
    process.env.NODE_ENV !== "production" ||
    !window.isSecureContext ||
    !("serviceWorker" in navigator)
  )
    return;
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    return registration;
  } catch {
    // Offline first visits and restricted browsers must not interrupt editing.
  }
}

export default function Pwa() {
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    void registerServiceWorker().then((value) => {
      if (!disposed) registration = value;
    });
    const update = () => {
      if (document.visibilityState === "visible")
        void registration?.update().catch(() => {});
    };
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      if (window.matchMedia("(display-mode: standalone)").matches) return;
      try {
        if (localStorage.getItem(DISMISSED)) return;
      } catch {
        return;
      }
      setInstall(event as InstallPrompt);
    };
    const installed = () => setInstall(null);
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installed);
    document.addEventListener("visibilitychange", update);
    return () => {
      disposed = true;
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installed);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const dismiss = () => {
    setInstall(null);
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      /* Optional preference. */
    }
  };
  if (!install) return null;

  return (
    <aside
      aria-label="Install JSON Viewer"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-3 rounded-surface border border-slate-200 bg-[#fdfeff] px-4 py-2 text-[14px] text-slate-600 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
    >
      <button
        type="button"
        className="rounded-control px-1 py-1 hover:text-slate-950 dark:hover:text-white"
        onClick={async () => {
          dismiss();
          try {
            await install.prompt();
            await install.userChoice;
          } catch {
            /* Browser cancelled. */
          }
        }}
      >
        Install JSON Viewer
      </button>
      <button
        type="button"
        aria-label="Dismiss install suggestion"
        className="rounded-control px-1 py-1 text-[12px] opacity-70 hover:opacity-100"
        onClick={dismiss}
      >
        Dismiss
      </button>
    </aside>
  );
}
