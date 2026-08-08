import type { ReaderChunk, ReaderRenderer, ReaderState } from "./loop.js";

/*
  層の縦間隔はフォントサイズに比例させる。固定 rem にすると、
  画面幅で伸びる font-size(clamp with vw)に行の高さが追いつき、
  隣の層と重なる。--chunk-size は .reader-viewport で定義。
*/
const NORMAL_TRANSFORMS = [
  "translate3d(0, calc(var(--chunk-size) * -1.85), 0)",
  "translate3d(0, 0, 0)",
  "translate3d(0, calc(var(--chunk-size) * 1.85), 0)",
] as const;
const HELD_TRANSFORMS = [
  "translate3d(0, calc(var(--chunk-size) * -2.15), 0)",
  "translate3d(0, 0, 0)",
  "translate3d(0, calc(var(--chunk-size) * 2.15), 0)",
] as const;
const REDUCED_TRANSFORM = "translate3d(0, 0, 0)";
const NORMAL_OPACITIES = ["0.2", "1", "0.2"] as const;
const BRAKED_OPACITIES = ["0.1", "0.72", "0.1"] as const;
const HELD_OPACITIES = ["0.55", "1", "0.55"] as const;
const REDUCED_OPACITIES = ["0", "1", "0"] as const;

interface Layer {
  element: HTMLDivElement;
  span: HTMLSpanElement;
}

/** The sole reader module that creates or mutates DOM nodes. */
export function createDomReaderRenderer(root: HTMLElement): ReaderRenderer {
  const layers: Layer[] = [];
  let chunks: readonly ReaderChunk[] = [];
  let windowIndex = -1;
  let reducedMotion = false;

  const updateWindow = (index: number): void => {
    if (windowIndex === index) return;
    windowIndex = index;
    for (let layerIndex = 0; layerIndex < 3; layerIndex += 1) {
      const layer = layers[layerIndex];
      if (layer !== undefined) {
        layer.span.textContent = chunks[index + layerIndex - 1]?.text ?? "";
      }
    }
  };

  return {
    initialize(sourceChunks: readonly ReaderChunk[], lang: "en" | "ja", shouldReduceMotion: boolean): void {
      root.replaceChildren();
      root.lang = lang;
      chunks = sourceChunks;
      windowIndex = -1;
      reducedMotion = shouldReduceMotion;
      layers.length = 0;

      for (let layerIndex = 0; layerIndex < 3; layerIndex += 1) {
        const element = root.ownerDocument.createElement("div");
        element.className = "reader-layer";
        const span = root.ownerDocument.createElement("span");
        span.className = "reader-chunk";
        span.textContent = "";
        span.style.opacity = "1";
        element.append(span);
        layers.push({ element, span });
        root.append(element);
      }
    },
    render(index: number, _progress: number, state: ReaderState): void {
      updateWindow(index);
      const held = state === "held";
      const braked = state === "braked";
      for (let layerIndex = 0; layerIndex < 3; layerIndex += 1) {
        const layer = layers[layerIndex];
        if (layer === undefined) continue;
        const visualIndex = layerIndex;
        layer.element.style.transform = reducedMotion
          ? REDUCED_TRANSFORM
          : held ? HELD_TRANSFORMS[visualIndex]! : NORMAL_TRANSFORMS[visualIndex]!;
        layer.element.style.opacity = held
          ? HELD_OPACITIES[visualIndex]!
          : braked
            ? BRAKED_OPACITIES[visualIndex]!
            : reducedMotion ? REDUCED_OPACITIES[visualIndex]! : NORMAL_OPACITIES[visualIndex]!;
      }
    },
    destroy(): void {
      root.replaceChildren();
      chunks = [];
      windowIndex = -1;
      layers.length = 0;
    },
  };
}
