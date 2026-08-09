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
  style = new Proxy(new FakeStyle(), {
    set(target, property, value): boolean {
      if (property === "transform") target.setTransform(String(value));
      else Reflect.set(target, property, value);
      return true;
    },
  });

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
    renderer.initialize([point(0, 200), point(1, 800), point(2, 300)], false);
    const nodesBefore = document.elementsCreated;
    const [svg, marker] = root.children;

    expect(svg?.children).toHaveLength(2);
    expect(svg?.children[0]?.attributes.d).toMatch(/^M0,48 L/);
    expect(svg?.children[1]?.attributes.d).toContain("L640.00,4.00");
    expect(marker?.className).toBe("reader-terrain-marker");

    renderer.render(0);
    renderer.render(1);
    const writesAtOne = marker?.style.writes;
    renderer.render(1);
    renderer.render(2);

    expect(document.elementsCreated).toBe(nodesBefore);
    expect(root.children).toEqual([svg, marker]);
    expect(writesAtOne).toBe(2);
    expect(marker?.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(Object.keys(marker?.style ?? {}).sort()).toEqual(["transform", "writes"]);
  });

  it("marks reduced motion so chunk changes jump without a transition", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300), point(1, 300)], true);
    renderer.render(1);

    expect(root.children[1]?.className).toBe("reader-terrain-marker reader-terrain-marker--reduced");
    expect(root.children[1]?.style.transform).toBe("translate3d(100%, 0, 0)");
  });

  it("handles an empty terrain without creating a marker position", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([], false);
    const created = document.elementsCreated;
    renderer.render(0);

    expect(document.elementsCreated).toBe(created);
    expect(root.children[1]?.style.transform).toBe("translate3d(0%, 0, 0)");
  });

  it("centres the marker for a single terrain point", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300)], false);
    renderer.render(0);

    expect(root.children[1]?.style.transform).toBe("translate3d(50%, 0, 0)");
  });
});
