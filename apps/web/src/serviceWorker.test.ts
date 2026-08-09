import { describe, expect, it, vi } from "vitest";
import { configureServiceWorker } from "./serviceWorker.js";

describe("configureServiceWorker", () => {
  it("registers the offline worker in production", () => {
    const register = vi.fn(() => Promise.resolve());
    const getRegistrations = vi.fn(() => Promise.resolve([]));

    configureServiceWorker({ register, getRegistrations }, true);

    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(getRegistrations).not.toHaveBeenCalled();
  });

  it("removes stale workers in development instead of caching Vite modules", async () => {
    const unregister = vi.fn(() => Promise.resolve(true));
    const register = vi.fn(() => Promise.resolve());
    const getRegistrations = vi.fn(() => Promise.resolve([{ unregister }]));

    configureServiceWorker({ register, getRegistrations }, false);
    await vi.waitFor(() => expect(unregister).toHaveBeenCalledOnce());

    expect(register).not.toHaveBeenCalled();
  });
});
