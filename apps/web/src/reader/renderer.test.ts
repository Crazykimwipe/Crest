import { describe, expect, it } from "vitest";
import { createDomReaderRenderer } from "./renderer.js";
import type { ReaderChunk } from "./loop.js";

class FakeElement {
  ownerDocument!: FakeDocument;
  children: FakeElement[] = [];
  style: Record<string, string> = {};
  className = "";
  lang = "";
  textWrites = 0;
  private content: string | null = null;

  get textContent(): string | null {
    return this.content;
  }

  set textContent(value: string | null) {
    this.content = value;
    this.textWrites += 1;
  }

  append(...children: FakeElement[]): void {
    this.children.push(...children);
  }

  replaceChildren(...children: FakeElement[]): void {
    this.children = children;
  }
}

class FakeDocument {
  elementsCreated = 0;

  createElement(): FakeElement {
    const element = new FakeElement();
    element.ownerDocument = this;
    this.elementsCreated += 1;
    return element;
  }
}

function createRoot(): { document: FakeDocument; root: FakeElement } {
  const document = new FakeDocument();
  return { document, root: document.createElement() };
}

const chunks: readonly ReaderChunk[] = [
  { text: "Read", plannedMs: 100, startsClause: true },
  { text: "日本語を", plannedMs: 100, startsClause: true },
  { text: "PWAで読む", plannedMs: 100 },
  { text: "again", plannedMs: 100, startsClause: true },
];

describe("createDomReaderRenderer", () => {
  it("prepares a reusable span pool in three fixed layers", () => {
    const { document, root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);

    renderer.initialize(chunks, "ja", false);

    expect(root.lang).toBe("ja");
    expect(root.children).toHaveLength(3);
    const spans = root.children.flatMap((layer) => layer.children);
    expect(spans).toHaveLength(3);
    expect(document.elementsCreated).toBe(7);
    expect(spans.map((span) => span.textContent)).toEqual(["", "", ""]);
  });

  it("reuses prepared nodes and changes only transform and opacity while rendering", () => {
    const { document, root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);
    renderer.initialize(chunks, "ja", false);
    const layersBefore = [...root.children];
    const spansBefore = root.children.flatMap((layer) => [...layer.children]);
    const elementCount = document.elementsCreated;

    renderer.render(0, 0, "cruise", 1);
    expect(spansBefore.map((span) => span.textContent)).toEqual(["", "Read", "日本語を"]);
    renderer.render(1, 0.25, "cruise", 1);
    expect(spansBefore.map((span) => span.textContent)).toEqual(["Read", "日本語を", "PWAで読む"]);
    const writesAtIndexOne = spansBefore.map((span) => span.textWrites);
    renderer.render(1, 0.75, "held", 1);
    expect(spansBefore.map((span) => span.textWrites)).toEqual(writesAtIndexOne);
    renderer.render(3, 0, "cruise", 1);
    expect(spansBefore.map((span) => span.textContent)).toEqual(["PWAで読む", "again", ""]);

    expect(document.elementsCreated).toBe(elementCount);
    expect(root.children).toEqual(layersBefore);
    const spansAfter = root.children.flatMap((layer) => layer.children);
    expect(spansAfter).toHaveLength(3);
    for (let index = 0; index < spansBefore.length; index += 1) {
      expect(spansAfter[index]).toBe(spansBefore[index]);
    }
    for (const layer of root.children) {
      expect(Object.keys(layer.style).sort()).toEqual(["opacity", "transform"]);
      for (const span of layer.children) {
        expect(Object.keys(span.style)).toEqual(["opacity"]);
      }
    }
  });

  it("removes movement when reduced motion is requested", () => {
    const { root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);
    renderer.initialize(chunks, "en", true);

    renderer.render(1, 0.5, "cruise", 1);

    expect(root.children.map((layer) => layer.style.transform)).toEqual([
      "translate3d(0, 0, 0)",
      "translate3d(0, 0, 0)",
      "translate3d(0, 0, 0)",
    ]);
    expect(root.children.map((layer) => layer.style.opacity).sort()).toEqual(["0", "0", "1"]);
  });

  it("gives an immediate opacity-only brake response with reduced motion", () => {
    const { root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);
    renderer.initialize(chunks, "ja", true);

    renderer.render(1, 0, "braked", 1);

    expect(root.children.map((layer) => layer.style.transform)).toEqual([
      "translate3d(0, 0, 0)",
      "translate3d(0, 0, 0)",
      "translate3d(0, 0, 0)",
    ]);
    expect(root.children.map((layer) => layer.style.opacity).sort()).toEqual(["0.1", "0.1", "0.72"]);
  });

  it("drifts the current chunk upward and lets a brake settle through prebuilt transforms", () => {
    const { root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);
    renderer.initialize(chunks, "en", false);

    renderer.render(1, 0, "cruise", 1);
    const startTransform = root.children[1]?.style.transform;
    const startOpacity = Number(root.children[1]?.style.opacity);
    renderer.render(1, 0.75, "cruise", 1);
    const driftTransform = root.children[1]?.style.transform;
    const driftOpacity = Number(root.children[1]?.style.opacity);

    expect(driftTransform).not.toBe(startTransform);
    expect(driftOpacity).toBeLessThan(startOpacity);

    renderer.render(1, 0, "braked", 1);
    const pressedTransform = root.children[1]?.style.transform;
    for (let frame = 0; frame < 6; frame += 1) renderer.render(1, 0, "braked", 1);

    expect(pressedTransform).toContain("0.18rem");
    expect(root.children[1]?.style.transform).toBe(startTransform);
  });

  it.each([false, true])("keeps all three held layers at distinct positions (reduced motion: %s)", (reducedMotion) => {
    const { root } = createRoot();
    const renderer = createDomReaderRenderer(root as unknown as HTMLElement);
    renderer.initialize(chunks, "ja", reducedMotion);

    renderer.render(1, 0.5, "held", 1);

    const transforms = root.children.map((layer) => layer.style.transform);
    expect(new Set(transforms).size).toBe(3);
    expect(root.children.map((layer) => layer.style.opacity)).toEqual(["0.55", "1", "0.55"]);
  });
});
