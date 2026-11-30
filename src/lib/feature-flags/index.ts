export function isProEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PRO_ENABLED === "true";
}

export function isAdsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
}
