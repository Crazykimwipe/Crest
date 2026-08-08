import { describe, expect, it } from "vitest";
import { applyTheme, resolveInitialTheme, toggleTheme } from "./theme.js";

describe("resolveInitialTheme", () => {
  it("defaults to dark when nothing is known", () => {
    expect(resolveInitialTheme(false, null)).toBe("dark");
  });

  it("follows an explicit stored choice over OS preference", () => {
    expect(resolveInitialTheme(false, "light")).toBe("light");
    expect(resolveInitialTheme(true, "dark")).toBe("dark");
  });

  it("falls back to OS preference when nothing is stored", () => {
    expect(resolveInitialTheme(true, null)).toBe("light");
  });

  it("ignores garbage stored values", () => {
    expect(resolveInitialTheme(true, "sepia")).toBe("light");
  });
});

describe("toggleTheme", () => {
  it("flips between dark and light", () => {
    expect(toggleTheme("dark")).toBe("light");
    expect(toggleTheme("light")).toBe("dark");
  });
});

describe("applyTheme", () => {
  it("sets the theme dataset attribute on the given root", () => {
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyTheme(root, "light");
    expect(root.dataset["theme"]).toBe("light");
  });
});
