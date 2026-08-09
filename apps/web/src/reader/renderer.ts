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
/*
  長押しは「文脈を開く」操作。前後の不透明度が 0.2 -> 0.55 と約3倍になるため、
  間隔もそれに見合って広げないと「濃くなったのに離れていない」状態になり、
  3層が重なって見える。通常 1.85 に対して十分に広い値を取る。
*/
const HELD_TRANSFORMS = [
  "translate3d(0, calc(var(--chunk-size) * -2.8), 0)",
  "translate3d(0, 0, 0)",
  "translate3d(0, calc(var(--chunk-size) * 2.8), 0)",
] as const;
const REDUCED_TRANSFORM = "translate3d(0, 0, 0)";
const DRIFT_STEP_COUNT = 20;
const CURRENT_DRIFT_TRANSFORMS = Array.from({ length: DRIFT_STEP_COUNT + 1 }, (_, step) => {
  const amount = Number((-0.12 * (step / DRIFT_STEP_COUNT)).toFixed(4));
  return `translate3d(0, calc(var(--chunk-size) * ${amount}), 0)`;
});
const CURRENT_DRIFT_OPACITIES = Array.from({ length: DRIFT_STEP_COUNT + 1 }, (_, step) =>
  String(Number((1 - 0.14 * (step / DRIFT_STEP_COUNT)).toFixed(3))));
const BRAKE_TRANSFORMS = [
  "translate3d(0, 0.18rem, 0)",
  "translate3d(0, 0.11rem, 0)",
  "translate3d(0, -0.035rem, 0)",
  "translate3d(0, 0.018rem, 0)",
  "translate3d(0, -0.008rem, 0)",
  CURRENT_DRIFT_TRANSFORMS[0]!,
] as const;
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
  let brakeFrame = 0;
  let lastState: ReaderState = "idle";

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
      brakeFrame = 0;
      lastState = "idle";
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
    render(index: number, progress: number, state: ReaderState): void {
      updateWindow(index);
      const held = state === "held";
      const braked = state === "braked";
      if (braked) {
        brakeFrame = lastState === "braked" ? Math.min(BRAKE_TRANSFORMS.length - 1, brakeFrame + 1) : 0;
      } else {
        brakeFrame = 0;
      }
      const driftStep = Math.min(
        DRIFT_STEP_COUNT,
        Math.max(0, Math.floor(Math.max(0, Math.min(1, progress)) * DRIFT_STEP_COUNT)),
      );
      for (let layerIndex = 0; layerIndex < 3; layerIndex += 1) {
        const layer = layers[layerIndex];
        if (layer === undefined) continue;
        const visualIndex = layerIndex;
        layer.element.style.transform = held
          ? HELD_TRANSFORMS[visualIndex]!
          : reducedMotion
            ? REDUCED_TRANSFORM
            : braked && visualIndex === 1
              ? BRAKE_TRANSFORMS[brakeFrame]!
              : visualIndex === 1
                ? CURRENT_DRIFT_TRANSFORMS[driftStep]!
                : NORMAL_TRANSFORMS[visualIndex]!;
        layer.element.style.opacity = held
          ? HELD_OPACITIES[visualIndex]!
          : braked
            ? BRAKED_OPACITIES[visualIndex]!
            : reducedMotion
              ? REDUCED_OPACITIES[visualIndex]!
              : visualIndex === 1
                ? CURRENT_DRIFT_OPACITIES[driftStep]!
                : NORMAL_OPACITIES[visualIndex]!;
      }
      lastState = state;
    },
    destroy(): void {
      root.replaceChildren();
      chunks = [];
      windowIndex = -1;
      brakeFrame = 0;
      lastState = "idle";
      layers.length = 0;
    },
  };
}
