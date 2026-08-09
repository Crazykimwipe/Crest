import { describe, expect, it, vi } from "vitest";
import { bindVisualViewport } from "./visualViewport.js";

class FakeVisualViewport extends EventTarget {
  height = 844;
  offsetTop = 0;
}

describe("bindVisualViewport", () => {
  it("syncs the visible height and offset and follows keyboard-sized changes", () => {
    const viewport = new FakeVisualViewport();
    const values = new Map<string, string>();
    const root = {
      style: {
        setProperty: vi.fn((name: string, value: string) => values.set(name, value)),
        removeProperty: vi.fn((name: string) => values.delete(name)),
      },
    };

    const binding = bindVisualViewport(root, viewport);
    expect(values.get("--crest-visible-viewport-height")).toBe("844px");
    expect(values.get("--crest-visible-viewport-top")).toBe("0px");

    viewport.height = 431.4;
    viewport.offsetTop = 96.6;
    viewport.dispatchEvent(new Event("resize"));
    expect(values.get("--crest-visible-viewport-height")).toBe("431px");
    expect(values.get("--crest-visible-viewport-top")).toBe("97px");

    binding.destroy();
    expect(values.size).toBe(0);
    viewport.height = 500;
    viewport.dispatchEvent(new Event("resize"));
    expect(values.size).toBe(0);
  });
});
