// Copy both values from the approved Carbon dashboard tag. Missing credentials
// fail closed, even with the ads flag enabled. There is no fallback account.
export function getCarbonScriptUrl(): string | null {
  const serve = process.env.NEXT_PUBLIC_CARBON_ZONE_ID?.trim();
  const placement = process.env.NEXT_PUBLIC_CARBON_PLACEMENT?.trim();
  if (!serve || !placement) return null;
  return `https://cdn.carbonads.com/carbon.js?${new URLSearchParams({
    serve,
    placement,
    format: "cover",
  })}`;
}
