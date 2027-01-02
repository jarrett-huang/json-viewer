import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import CarbonAd, { isCarbonPreviewHost } from "./CarbonAd";
import { STORAGE_KEY } from "../../../pro/licensing/usePro";

const originalEnv = { ...process.env };
beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  process.env.NEXT_PUBLIC_ADS_ENABLED = "true";
  process.env.NEXT_PUBLIC_CARBON_ZONE_ID = "test-only-serve";
  process.env.NEXT_PUBLIC_CARBON_PLACEMENT = "test-only-placement";
});
afterEach(() => {
  jest.useRealTimers();
  localStorage.clear();
  process.env = { ...originalEnv };
});
function scripts() {
  return document.querySelectorAll('script[src*="carbonads.com"]');
}
function savePro(checkedAt = Date.now()) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ key: "test-license", valid: true, checkedAt })
  );
}
test.each([
  ["json-viewer-preview.jarethuang.workers.dev", true],
  ["feat-mobile-ad-above-tabs-json-viewer.jarethuang.workers.dev", true],
  ["821e838f-json-viewer.jarethuang.workers.dev", true],
  ["jsonviewer.io", false],
  ["json-viewer.jarethuang.workers.dev", false],
  ["unrelated.workers.dev", false],
  ["localhost", false],
])("Carbon mock host %s is allowed: %s", (hostname, allowed) => {
  expect(isCarbonPreviewHost(hostname)).toBe(allowed);
});
test("preview shows one mock and loads no script even with ads enabled", () => {
  render(<CarbonAd preview />);
  act(() => jest.advanceTimersByTime(0));
  expect(
    screen.getAllByRole("complementary", { name: "Advertisement" })
  ).toHaveLength(1);
  expect(screen.getByText("Mock ad · ads via Carbon")).toBeVisible();
  expect(scripts()).toHaveLength(0);
});
test("preview mock is suppressed for saved Pro", () => {
  savePro();
  render(<CarbonAd preview />);
  act(() => jest.advanceTimersByTime(0));
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(scripts()).toHaveLength(0);
});

test.each([undefined, "", "false", "TRUE", "1"])(
  "flag %s loads nothing",
  (flag) => {
    if (flag === undefined) delete process.env.NEXT_PUBLIC_ADS_ENABLED;
    else process.env.NEXT_PUBLIC_ADS_ENABLED = flag;
    const { container } = render(<CarbonAd />);
    act(() => jest.advanceTimersByTime(0));
    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  }
);
test.each(["NEXT_PUBLIC_CARBON_ZONE_ID", "NEXT_PUBLIC_CARBON_PLACEMENT"])(
  "missing %s fails closed",
  (name) => {
    delete process.env[name];
    const { container } = render(<CarbonAd />);
    act(() => jest.advanceTimersByTime(0));
    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  }
);
test.each([0, 2 * 24 * 60 * 60_000])(
  "saved Pro (age %s) never inserts ad code",
  async (age) => {
    savePro(Date.now() - age);
    const { container } = render(<CarbonAd />);
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  }
);
test("free tier inserts one async tag in the slot, including Strict Mode and rerenders", () => {
  const { rerender, unmount } = render(
    <StrictMode>
      <CarbonAd />
    </StrictMode>
  );
  act(() => jest.advanceTimersByTime(0));
  const ad = screen.getByRole("complementary", { name: "Advertisement" });
  expect(scripts()).toHaveLength(1);
  const script = ad.querySelector("script")!;
  expect(script.id).toBe("_carbonads_js");
  expect(script.async).toBe(true);
  const url = new URL(script.src);
  expect(url.origin).toBe("https://cdn.carbonads.com");
  expect(url.searchParams.get("serve")).toBe("test-only-serve");
  expect(url.searchParams.get("placement")).toBe("test-only-placement");
  expect(url.searchParams.get("format")).toBe("cover");
  rerender(
    <StrictMode>
      <CarbonAd />
    </StrictMode>
  );
  act(() => jest.advanceTimersByTime(0));
  expect(scripts()).toHaveLength(1);
  unmount();
  expect(scripts()).toHaveLength(0);
});
test("becoming Pro before deferred insertion prevents a request", () => {
  render(<CarbonAd />);
  act(() => {
    savePro();
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  });
  act(() => jest.advanceTimersByTime(0));
  expect(scripts()).toHaveLength(0);
  expect(screen.queryByRole("complementary")).toBeNull();
});
test("becoming Pro removes an existing slot and script", () => {
  render(<CarbonAd />);
  act(() => jest.advanceTimersByTime(0));
  expect(scripts()).toHaveLength(1);
  act(() => {
    savePro();
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  });
  expect(scripts()).toHaveLength(0);
  expect(screen.queryByRole("complementary")).toBeNull();
});

test.each([
  { arrival: "before", late: false },
  { arrival: "after", late: true },
])("a creative arriving $arrival the deadline wins", async ({ late }) => {
  const onUnfilledChange = jest.fn();
  render(<CarbonAd onUnfilledChange={onUnfilledChange} />);
  act(() => jest.advanceTimersByTime(0));
  const creative = document.createElement("div");
  creative.id = "carbonads";
  const text = document.createElement("span");
  text.className = "carbon-text";
  creative.append(text);
  await act(async () => scripts()[0].after(creative));
  act(() => jest.advanceTimersByTime(4_999));
  expect(onUnfilledChange).not.toHaveBeenCalled();
  if (late) {
    act(() => jest.advanceTimersByTime(1));
    expect(onUnfilledChange).toHaveBeenLastCalledWith(true);
  }
  await act(async () => {
    text.textContent = "Creative copy";
  });
  expect(onUnfilledChange).toHaveBeenLastCalledWith(false);
  onUnfilledChange.mockClear();
  act(() => jest.advanceTimersByTime(5_000));
  expect(onUnfilledChange).not.toHaveBeenCalled();
  expect(scripts()).toHaveLength(1);
});
