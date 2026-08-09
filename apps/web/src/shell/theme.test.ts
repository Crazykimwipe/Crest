import { describe, expect, it, vi } from "vitest";
import { applyTheme, resolveInitialTheme } from "./theme.js";

describe("resolveInitialTheme", () => {
  it("defaults to blue when nothing is stored", () => {
    expect(resolveInitialTheme(null)).toBe("blue");
  });

  it("preserves every explicit stored theme", () => {
    expect(resolveInitialTheme("warm")).toBe("warm");
    expect(resolveInitialTheme("blue")).toBe("blue");
    expect(resolveInitialTheme("dark")).toBe("dark");
  });

  it("migrates the old light theme to warm", () => {
    expect(resolveInitialTheme("light")).toBe("warm");
  });

  it("falls back to blue for an invalid stored value", () => {
    expect(resolveInitialTheme("sepia")).toBe("blue");
  });
});

describe("applyTheme", () => {
  it.each([
    ["blue", "#F7FAFF"],
    ["warm", "#F6F3EA"],
    ["dark", "#0B0D10"],
  ] as const)("applies %s and keeps the browser chrome in sync", (theme, color) => {
    const meta = { setAttribute: vi.fn() };
    const root = {
      dataset: {} as Record<string, string>,
      ownerDocument: { querySelector: () => meta },
    } as unknown as HTMLElement;

    applyTheme(root, theme);

    expect(root.dataset["theme"]).toBe(theme);
    expect(meta.setAttribute).toHaveBeenCalledWith("content", color);
  });
});
