import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Pwa, { registerServiceWorker } from "./Pwa";

describe("PWA", () => {
  const originalEnv = process.env.NODE_ENV;
  beforeEach(() => {
    localStorage.clear();

    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: jest.fn().mockResolvedValue({}) },
    });
  });
  afterEach(() => {
    Object.defineProperty(process.env, "NODE_ENV", { value: originalEnv });
  });
  it("guards registration outside production, insecure contexts and unsupported browsers", async () => {
    await registerServiceWorker();
    expect(navigator.serviceWorker.register).not.toHaveBeenCalled();
    Object.defineProperty(process.env, "NODE_ENV", { value: "production" });
    Object.defineProperty(window, "isSecureContext", { value: false });
    await registerServiceWorker();
    expect(navigator.serviceWorker.register).not.toHaveBeenCalled();
    Object.defineProperty(window, "isSecureContext", { value: true });
    await registerServiceWorker();
    expect(navigator.serviceWorker.register).toHaveBeenCalledWith("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    (navigator.serviceWorker.register as jest.Mock).mockRejectedValue(
      new Error("restricted")
    );
    await expect(registerServiceWorker()).resolves.toBeUndefined();
    delete (navigator as Partial<Navigator>).serviceWorker;
    await expect(registerServiceWorker()).resolves.toBeUndefined();
  });
  it("only offers installation after the browser event and remembers dismissal", () => {
    const view = render(<Pwa />);
    expect(
      screen.queryByRole("button", { name: "Install JSON Viewer" })
    ).not.toBeInTheDocument();
    fireEvent(window, new Event("beforeinstallprompt", { cancelable: true }));
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss install suggestion" })
    );
    view.unmount();
    render(<Pwa />);
    fireEvent(window, new Event("beforeinstallprompt", { cancelable: true }));
    expect(
      screen.queryByRole("button", { name: "Install JSON Viewer" })
    ).not.toBeInTheDocument();
  });
  it("opens the native prompt only on click", async () => {
    render(<Pwa />);
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      {
        prompt: jest.fn().mockResolvedValue(undefined),
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      }
    );
    fireEvent(window, event);
    expect(event.prompt).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Install JSON Viewer" })
    );
    await waitFor(() => expect(event.prompt).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem("jsonviewer.install.dismissed.v1")).toBe("1");
  });
});
