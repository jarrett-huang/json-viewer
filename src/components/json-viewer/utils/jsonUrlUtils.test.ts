import {
  MAX_SHARE_URL_LENGTH,
  buildUrlWithQueryParam,
  buildUrlWithoutQueryParam,
  decodeJsonQueryParam,
  encodeJsonQueryParam,
} from "./jsonUrlUtils";
import { MAX_URL_SYNC_SOURCE_LENGTH } from "./jsonPerformanceUtils";

describe("jsonUrlUtils", () => {
  test("encodeJsonQueryParam encodes text and decodeJsonQueryParam restores it", () => {
    const source = '{"hello":"world"}';
    const encoded = encodeJsonQueryParam(source);

    expect(encoded).toBeDefined();
    expect(decodeJsonQueryParam(encoded ?? null)).toBe(source);
  });

  test("encodeJsonQueryParam returns undefined for empty text", () => {
    expect(encodeJsonQueryParam("")).toBeUndefined();
  });

  test("encodeJsonQueryParam returns undefined when encoded text exceeds max length", () => {
    expect(encodeJsonQueryParam("a", 0)).toBeUndefined();
  });

  test("encodeJsonQueryParam skips raw text above the URL sync threshold", () => {
    expect(
      encodeJsonQueryParam("a".repeat(MAX_URL_SYNC_SOURCE_LENGTH + 1))
    ).toBeUndefined();
  });

  test("buildUrlWithQueryParam inserts query param", () => {
    const url = buildUrlWithQueryParam("https://example.com/path?x=1", "json", "abc");
    expect(url).toBe("https://example.com/path?x=1&json=abc");
  });

  test("buildUrlWithoutQueryParam removes query param", () => {
    const url = buildUrlWithoutQueryParam("https://example.com/path?x=1&json=abc", "json");
    expect(url).toBe("https://example.com/path?x=1");
  });
});

// LZ-string's URI alphabet contains '+', which URLSearchParams percent-encodes.
test("budgets serialized query bytes rather than compressed characters", () => {
  const text = Array.from({ length: 1000 }, (_, i) => Math.sin(i).toString(36)).join("");
  const encoded = encodeJsonQueryParam(text, 100_000)!;
  expect(encoded).toContain("+");
  expect(encodeJsonQueryParam(text, encoded.length)).toBeUndefined();
});

test("bounds the final URL including origin, other parameters and escaping", () => {
  const base = "https://json-viewer-preview.example.workers.dev/?theme=dark";
  const value = "+".repeat(5000);
  const url = buildUrlWithQueryParam(base, "json", value)!;
  expect(url.length).toBeLessThanOrEqual(MAX_SHARE_URL_LENGTH);
  expect(new URL(url).searchParams.get("json")).toBe(value);
  expect(buildUrlWithQueryParam(base + "x".repeat(1000), "json", value)).toBeUndefined();
  expect(buildUrlWithQueryParam(base, "json", "+".repeat(5500))).toBeUndefined();
});
