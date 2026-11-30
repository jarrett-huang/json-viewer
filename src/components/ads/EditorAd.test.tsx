import { act, render, screen } from "@testing-library/react";
import Script from "next/script";
import EditorAd from "./EditorAd";
import { STORAGE_KEY } from "../../../pro/licensing/usePro";
import { ETHICAL_ADS_PUBLISHER_ID, ETHICAL_ADS_SCRIPT_URL } from "@/lib/ads-config";

jest.mock("next/script", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

const originalFlag = process.env.NEXT_PUBLIC_ADS_ENABLED;
const script = jest.mocked(Script);

beforeEach(() => {
  localStorage.clear();
  script.mockClear();
  process.env.NEXT_PUBLIC_ADS_ENABLED = "true";
});
afterEach(() => {
  localStorage.clear();
  if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_ADS_ENABLED;
  else process.env.NEXT_PUBLIC_ADS_ENABLED = originalFlag;
  delete (window as Window & { ethicalads?: unknown }).ethicalads;
});

function saveProLicense() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ key: "test-license", valid: true, checkedAt: Date.now() })
  );
}

test.each([undefined, "false"])("disabled flag (%s) renders and loads nothing", (value) => {
  if (value === undefined) delete process.env.NEXT_PUBLIC_ADS_ENABLED;
  else process.env.NEXT_PUBLIC_ADS_ENABLED = value;
  const { container } = render(<EditorAd />);
  expect(container).toBeEmptyDOMElement();
  expect(script).not.toHaveBeenCalled();
});

test("a saved Pro license never mounts the script or slot, including during restoration", () => {
  saveProLicense();
  const { container } = render(<EditorAd />);
  expect(container).toBeEmptyDOMElement();
  expect(script).not.toHaveBeenCalled();
});

test("enabled free tier renders one disclosed EthicalAds placement above the footer", () => {
  render(<EditorAd />);
  const ad = screen.getByRole("complementary", { name: "Advertisement" });
  expect(screen.getByText("Sponsored")).toBeVisible();
  expect(ad.querySelectorAll("[data-ea-publisher]")).toHaveLength(1);
  expect(ad.querySelector("[data-ea-publisher]")).toHaveAttribute(
    "data-ea-publisher", ETHICAL_ADS_PUBLISHER_ID
  );
  expect(ad.nextElementSibling).toBe(screen.getByRole("contentinfo"));
  expect(script.mock.calls[0][0]).toMatchObject({
    src: ETHICAL_ADS_SCRIPT_URL,
    strategy: "afterInteractive",
  });
  const load = jest.fn();
  const prototype = { detectKeywords: jest.fn(() => ["private-content"]) };
  Object.assign(window, { ethicalads: { load, Placement: { prototype } } });
  act(() => script.mock.calls[0][0].onReady?.());
  expect(prototype.detectKeywords()).toEqual([]);
  expect(load).toHaveBeenCalledTimes(1);
});

test("becoming Pro removes the slot and ignores a late script load", () => {
  render(<EditorAd />);
  const onReady = script.mock.calls[0][0].onReady;
  const load = jest.fn();
  Object.assign(window, { ethicalads: { load } });
  act(() => {
    saveProLicense();
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  });
  expect(screen.queryByRole("complementary", { name: "Advertisement" })).toBeNull();
  act(() => onReady?.());
  expect(load).not.toHaveBeenCalled();
});
