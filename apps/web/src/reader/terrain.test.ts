import { describe, expect, it } from "vitest";
import type { TerrainPoint } from "@crest/engine";
import { createTerrainStripRenderer } from "./terrain.js";

class FakeStyle {
  transform = "";
  writes = 0;

  setTransform(value: string): void {
    this.transform = value;
    this.writes += 1;
  }
}

class FakeElement {
  ownerDocument!: FakeDocument;
  children: FakeElement[] = [];
  className = "";
  attributes: Record<string, string> = {};
  textWrites = 0;
  private content = "";
  style = new Proxy(new FakeStyle(), {
    set(target, property, value): boolean {
      if (property === "transform") target.setTransform(String(value));
      else Reflect.set(target, property, value);
      return true;
    },
  });

  get textContent(): string {
    return this.content;
  }

  set textContent(value: string) {
    this.content = value;
    this.textWrites += 1;
  }

  append(...children: FakeElement[]): void {
    this.children.push(...children);
  }

  replaceChildren(...children: FakeElement[]): void {
    this.children = children;
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
}

function textOf(element: FakeElement | undefined): string {
  if (element === undefined) return "";
  return element.textContent + element.children.map((child) => textOf(child)).join("");
}

function descendantsWithClass(element: FakeElement | undefined, className: string): FakeElement[] {
  if (element === undefined) return [];
  const matches = element.className === className ? [element] : [];
  return matches.concat(element.children.flatMap((child) => descendantsWithClass(child, className)));
}

function chunks(...plannedMs: number[]): { text: string; plannedMs: number }[] {
  return plannedMs.map((duration, index) => ({ text: `chunk-${index}`, plannedMs: duration }));
}

class FakeDocument {
  elementsCreated = 0;

  createElement(): FakeElement {
    return this.create();
  }

  createElementNS(): FakeElement {
    return this.create();
  }

  private create(): FakeElement {
    const element = new FakeElement();
    element.ownerDocument = this;
    this.elementsCreated += 1;
    return element;
  }
}

function point(chunkIndex: number, t0: number): TerrainPoint {
  return {
    chunkIndex,
    t0,
    features: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
    hasUnknownWord: false,
  };
}

function createRoot(): { document: FakeDocument; root: FakeElement } {
  const document = new FakeDocument();
  return { document, root: document.createElement() };
}

describe("createTerrainStripRenderer", () => {
  it("builds the terrain paths and marker once, then reuses every node", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    renderer.initialize(
      [point(0, 200), point(1, 800), point(2, 300)],
      chunks(200, 800, 300),
      false,
    );
    const nodesBefore = document.elementsCreated;
    const [overview, focus, status] = root.children;
    const [svg, marker] = overview?.children ?? [];
    const [focusTrack, focusMarker] = focus?.children ?? [];

    expect(svg?.children).toHaveLength(2);
    expect(svg?.children[0]?.attributes.d).toMatch(/^M0,48 L/);
    expect(svg?.children[1]?.attributes.d).toContain("L640.00,4.00");
    expect(marker?.className).toBe("reader-terrain-marker");

    renderer.render(0, 0, 1);
    renderer.render(1, 0.5, 1);
    const writesAtOne = marker?.style.writes;
    const focusWritesAtOne = focusTrack?.style.writes;
    const digitWritesAtOne = descendantsWithClass(status, "reader-terrain-digit")
      .map((digit) => digit.textWrites);
    renderer.render(1, 0.5, 1);
    expect(descendantsWithClass(status, "reader-terrain-digit").map((digit) => digit.textWrites))
      .toEqual(digitWritesAtOne);
    renderer.render(2, 1, 1);

    expect(document.elementsCreated).toBe(nodesBefore);
    expect(root.children).toEqual([overview, focus, status]);
    expect(writesAtOne).toBe(2);
    expect(focusWritesAtOne).toBe(2);
    expect(marker?.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(focusMarker?.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(Object.keys(marker?.style ?? {}).sort()).toEqual(["transform", "writes"]);
    expect(textOf(root.children[2])).toBe("進捗 100%残り 0:00");
  });

  it("updates progress and speed-adjusted remaining time in existing text nodes", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    renderer.initialize(
      [point(0, 200), point(1, 800), point(2, 300)],
      chunks(200, 800, 300),
      false,
    );
    const created = document.elementsCreated;

    renderer.render(0, 0, 1);
    expect(textOf(root.children[2])).toBe("進捗 0%残り 0:02");
    renderer.render(1, 0.5, 1);
    expect(textOf(root.children[2])).toBe("進捗 50%残り 0:01");
    renderer.render(1, 0.5, 0.5);
    expect(textOf(root.children[2])).toBe("進捗 50%残り 0:02");
    expect(document.elementsCreated).toBe(created);
  });

  it("marks reduced motion so chunk changes jump without a transition", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300), point(1, 300)], chunks(300, 300), true);
    renderer.render(1, 0, 1);

    expect(root.children[0]?.children[1]?.className)
      .toBe("reader-terrain-marker reader-terrain-marker--reduced");
    expect(root.children[1]?.children[0]?.className)
      .toBe("reader-terrain-focus-track reader-terrain-focus-track--reduced");
    expect(root.children[0]?.children[1]?.style.transform).toBe("translate3d(100%, 0, 0)");
  });

  it("handles an empty terrain without creating a marker position", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([], [], false);
    const created = document.elementsCreated;
    renderer.render(0, 0, 1);

    expect(document.elementsCreated).toBe(created);
    expect(root.children[0]?.children[1]?.style.transform).toBe("translate3d(0%, 0, 0)");
    expect(textOf(root.children[2])).toBe("進捗 100%残り 0:00");
  });

  it("centres the marker for a single terrain point", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300)], chunks(300), false);
    renderer.render(0, 0, 1);

    expect(root.children[0]?.children[1]?.style.transform).toBe("translate3d(50%, 0, 0)");
  });

  it("keeps the full route visible while centring a 21-chunk window around the current point", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    const terrain = Array.from({ length: 41 }, (_, index) => point(index, 200 + index * 10));

    renderer.initialize(terrain, chunks(...terrain.map((item) => item.t0)), false);
    const overviewMarker = root.children[0]?.children[1];
    const focusTrack = root.children[1]?.children[0];
    const focusMarker = root.children[1]?.children[1];

    renderer.render(0, 0, 1);
    expect(overviewMarker?.style.transform).toBe("translate3d(0%, 0, 0)");
    expect(focusTrack?.style.transform).toBe("translate3d(0%, 0, 0) scaleX(2)");
    expect(focusMarker?.style.transform).toBe("translate3d(0%, 0, 0)");

    renderer.render(20, 0, 1);
    expect(overviewMarker?.style.transform).toBe("translate3d(50%, 0, 0)");
    expect(focusTrack?.style.transform).toBe("translate3d(-50%, 0, 0) scaleX(2)");
    expect(focusMarker?.style.transform).toBe("translate3d(50%, 0, 0)");

    renderer.render(40, 0, 1);
    expect(overviewMarker?.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(focusTrack?.style.transform).toBe("translate3d(-100%, 0, 0) scaleX(2)");
    expect(focusMarker?.style.transform).toBe("translate3d(100%, 0, 0)");
  });
});
