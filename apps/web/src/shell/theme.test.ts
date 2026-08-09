import { describe, expect, it } from "vitest";
import { applyTheme, resolveInitialTheme } from "./theme.js";

describe("resolveInitialTheme", () => {
  it("defaults to dark when nothing is known", () => {
    expect(resolveInitialTheme(false, null)).toBe("dark");
  });

  it("follows an explicit stored choice over OS preference", () => {
    expect(resolveInitialTheme(false, "warm")).toBe("warm");
    expect(resolveInitialTheme(false, "blue")).toBe("blue");
    expect(resolveInitialTheme(true, "dark")).toBe("dark");
  });

  it("migrates the old light theme to warm", () => {
    expect(resolveInitialTheme(false, "light")).toBe("warm");
  });

  it("falls back to OS preference when nothing is stored", () => {
    expect(resolveInitialTheme(true, null)).toBe("warm");
  });

  it("ignores garbage stored values", () => {
    expect(resolveInitialTheme(true, "sepia")).toBe("warm");
  });
});

describe("applyTheme", () => {
  it("sets the theme dataset attribute on the given root", () => {
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyTheme(root, "blue");
    expect(root.dataset["theme"]).toBe("blue");
  });
});
