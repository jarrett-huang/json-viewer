import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from "lz-string";
import { shouldSyncJsonTextToUrl } from "./jsonPerformanceUtils";

export const JSON_QUERY_PARAM = "json";
// Cloudflare accepts URLs up to 16 KiB. Reserve room for origin/path/other params.
export const MAX_SHARE_URL_LENGTH = 15 * 1024;
export const MAX_QUERY_PARAM_LENGTH = 14 * 1024;

export function decodeJsonQueryParam(param: string | null): string | undefined {
  return param ? decompressFromEncodedURIComponent(param) ?? undefined : undefined;
}

export function encodeJsonQueryParam(
  text: string,
  maxLength: number = MAX_QUERY_PARAM_LENGTH,
): string | undefined {
  if (!shouldSyncJsonTextToUrl(text)) {
    return undefined;
  }

  const encodedText = compressToEncodedURIComponent(text);
  if (new URLSearchParams({ [JSON_QUERY_PARAM]: encodedText }).toString().length > maxLength) {
    return undefined;
  }

  return encodedText;
}

export function buildUrlWithQueryParam(url: string, key: string, value: string): string | undefined {
  const urlObject = new URL(url);
  urlObject.searchParams.set(key, value);
  return urlObject.href.length <= MAX_SHARE_URL_LENGTH ? urlObject.href : undefined;
}

export function buildUrlWithoutQueryParam(url: string, key: string): string {
  const urlObject = new URL(url);
  urlObject.searchParams.delete(key);
  return urlObject.href;
}
