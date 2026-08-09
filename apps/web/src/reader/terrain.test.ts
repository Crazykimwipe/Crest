import { describe, expect, it } from "vitest";
import type { TerrainPoint } from "@crest/engine";
import { createTerrainStripRenderer } from "./terrain.js";

class FakeStyle {
  transform = "";
  opacity = "";
  width = "";
  transformWrites = 0;
  opacityWrites = 0;
  widthWrites = 0;

  setTransform(value: string): void {
    this.transform = value;
    this.transformWrites += 1;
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
      else if (property === "opacity") {
        target.opacity = String(value);
        target.opacityWrites += 1;
      } else if (property === "width") {
        target.width = String(value);
        target.widthWrites += 1;
      }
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
    if (name === "class") this.className = value;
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

function totalTextWrites(element: FakeElement | undefined): number {
  if (element === undefined) return 0;
  return element.textWrites + element.children.reduce((sum, child) => sum + totalTextWrites(child), 0);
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
  it("builds one flowing ridge and explains its current point and meaning", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    const terrain = Array.from({ length: 41 }, (_, index) =>
      point(index, index % 8 === 0 ? 1_000 : 200 + ((index * 83) % 420)));
    renderer.initialize(terrain, chunks(...terrain.map((item) => item.t0)), false);
    const nodesBefore = document.elementsCreated;
    const [viewport, status] = root.children;
    const [completedTrack, futureCover, outlineTrack, marker] = viewport?.children ?? [];
    const outlineSvg = outlineTrack?.children[0];

    expect(root.children).toHaveLength(2);
    expect(viewport?.className).toBe("reader-terrain-viewport");
    expect(completedTrack?.className).toContain("reader-terrain-track--completed");
    expect(futureCover?.className).toBe("reader-terrain-future-cover");
    expect(outlineTrack?.className).toContain("reader-terrain-track--outline");
    expect(marker?.className).toBe("reader-terrain-current");
    expect(outlineSvg?.children[0]?.attributes.d).toMatch(/^M/);
    expect(descendantsWithClass(outlineSvg, "reader-terrain-peak")).toHaveLength(11);
    expect(descendantsWithClass(root, "reader-terrain-label")).toHaveLength(1);
    expect(textOf(descendantsWithClass(root, "reader-terrain-label")[0])).toContain("山が高いほど");
    expect(textOf(marker)).toContain("いま");
    expect(descendantsWithClass(root, "reader-terrain-progress")).toHaveLength(1);
    expect(textOf(status)).toContain("進み具合 ");
    expect(status?.attributes["aria-hidden"]).toBe("true");
    expect(status?.attributes["role"]).toBeUndefined();

    renderer.render(0, 0, 1, "cruise");
    const startTransform = outlineTrack?.style.transform;
    expect(startTransform).toMatch(/^translate3d\(15\.75%/);
    expect(completedTrack?.style.transform).toBe(startTransform);
    expect(marker?.style.transform).toBe("translate3d(0, 0, 0)");

    renderer.render(20, 0.5, 1, "cruise");
    const writesAtMiddle = outlineTrack?.style.transformWrites;
    renderer.render(20, 0.5, 1, "cruise");
    expect(outlineTrack?.style.transformWrites).toBe(writesAtMiddle);
    renderer.render(40, 1, 1, "finished");

    expect(document.elementsCreated).toBe(nodesBefore);
    expect(root.children).toEqual([viewport, status]);
    expect(outlineTrack?.style.transform).toMatch(/^translate3d\(-84\.25%/);
    expect(completedTrack?.style.transform).toBe(outlineTrack?.style.transform);
  });

  it("marks exactly the heaviest quarter when terrain heights are tied", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    const terrain = Array.from({ length: 12 }, (_, index) => point(index, 300));

    renderer.initialize(terrain, chunks(...terrain.map((item) => item.t0)), false);

    const outlineSvg = root.children[0]?.children[2]?.children[0];
    expect(descendantsWithClass(outlineSvg, "reader-terrain-peak")).toHaveLength(3);
  });

  it("updates speed-adjusted remaining time using only prebuilt digit transforms", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    renderer.initialize(
      [point(0, 200), point(1, 800), point(2, 300)],
      chunks(200, 800, 300),
      false,
    );
    const created = document.elementsCreated;
    const textWrites = totalTextWrites(root);
    const status = root.children[1];
    const reels = descendantsWithClass(status, "reader-terrain-digit-reel");

    renderer.render(0, 0, 1, "cruise");
    const transformsAtNormalSpeed = reels.map((reel) => reel.style.transform);
    renderer.render(1, 0.5, 1, "cruise");
    const transformsHalfway = reels.map((reel) => reel.style.transform);
    renderer.render(1, 0.5, 0.5, "cruise");
    const transformsAtHalfSpeed = reels.map((reel) => reel.style.transform);

    expect(textOf(status)).toContain("あと ");
    expect(textOf(status)).toContain("いまの速さ ");
    expect(reels).toHaveLength(11);
    expect(transformsHalfway).not.toEqual(transformsAtNormalSpeed);
    expect(transformsAtHalfSpeed).not.toEqual(transformsHalfway);
    expect(document.elementsCreated).toBe(created);
    expect(totalTextWrites(root)).toBe(textWrites);
  });

  it("shows an explicit speed change without allocating or rewriting text", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    renderer.initialize([point(0, 30_000)], chunks(30_000), false);
    const created = document.elementsCreated;
    const textWrites = totalTextWrites(root);
    const reels = descendantsWithClass(root.children[1], "reader-terrain-digit-reel");

    renderer.render(0, 0, 1, "cruise");
    const speedAtOne = reels.slice(0, 3).map((reel) => reel.style.transform);
    renderer.render(0, 0, 1.12, "cruise");
    const speedAtOneTwelve = reels.slice(0, 3).map((reel) => reel.style.transform);

    expect(speedAtOneTwelve).not.toEqual(speedAtOne);
    expect(document.elementsCreated).toBe(created);
    expect(totalTextWrites(root)).toBe(textWrites);
  });

  it("keeps the ridge still and moves only the current point when motion is reduced", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300), point(1, 300)], chunks(300, 300), true);
    renderer.render(1, 0, 1, "braked");

    const [completedTrack, futureCover, outlineTrack, marker] = root.children[0]?.children ?? [];
    expect(completedTrack?.style.transform).toBe("");
    expect(outlineTrack?.style.transform).toBe("");
    expect(futureCover?.className).toContain("reader-terrain-future-cover--reduced");
    expect(futureCover?.style.transform).toBe("translate3d(100%, 0, 0)");
    expect(marker?.className).toContain("reader-terrain-current--reduced");
    expect(marker?.style.transform).toBe("translate3d(100%, 0, 0)");
  });

  it("handles an empty terrain without creating a marker position", () => {
    const { document, root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([], [], false);
    const created = document.elementsCreated;
    renderer.render(0, 0, 1, "cruise");

    expect(document.elementsCreated).toBe(created);
    expect(root.children[0]?.children[3]?.style.transform).toBe("translate3d(0, 0, 0)");
    expect(textOf(root.children[1])).toContain("あと ");
  });

  it("centres the marker for a single terrain point", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);

    renderer.initialize([point(0, 300)], chunks(300), false);
    renderer.render(0, 0, 1, "cruise");

    expect(root.children[0]?.children[3]?.style.transform).toBe("translate3d(0, 0, 0)");
  });

  it("pulls the fixed current point backward on brake and settles without moving the path", () => {
    const { root } = createRoot();
    const renderer = createTerrainStripRenderer(root as unknown as HTMLElement);
    renderer.initialize([point(0, 200), point(1, 800), point(2, 300)], chunks(200, 800, 300), false);
    const [, , outlineTrack, marker] = root.children[0]?.children ?? [];

    renderer.render(1, 0, 1, "cruise");
    const trackTransform = outlineTrack?.style.transform;
    renderer.render(1, 0, 1, "braked");
    expect(marker?.style.transform).toBe("translate3d(-8px, 0, 0)");
    for (let frame = 0; frame < 6; frame += 1) renderer.render(1, 0, 1, "braked");

    expect(marker?.style.transform).toBe("translate3d(0, 0, 0)");
    expect(outlineTrack?.style.transform).toBe(trackTransform);
  });
});
