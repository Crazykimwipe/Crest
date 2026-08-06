import { useEffect, useRef } from "react";
import { bindReaderInput } from "../reader/input.js";
import { createReaderLoop } from "../reader/loop.js";
import type { ReaderChunk, ReaderFrameDriver } from "../reader/loop.js";
import { createDomReaderRenderer } from "../reader/renderer.js";
import { createEngineWorker } from "../workers/createEngineWorker.js";

const DEMO_CHUNKS: readonly ReaderChunk[] = [
  { text: "文章を", plannedMs: 760, startsClause: true },
  { text: "意味のまとまりで", plannedMs: 1_050 },
  { text: "流していく。", plannedMs: 920 },
  { text: "PWAを使うときも", plannedMs: 1_080, startsClause: true },
  { text: "速すぎたら", plannedMs: 850 },
  { text: "押すだけ。", plannedMs: 820 },
];

/** React owns only the reader mount and teardown lifecycle. */
export function App(): JSX.Element {
  const interactionRoot = useRef<HTMLElement>(null);
  const readerRoot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const surface = readerRoot.current;
    const inputTarget = interactionRoot.current;
    if (surface === null || inputTarget === null) return;

    const worker = createEngineWorker();
    const renderer = createDomReaderRenderer(surface);
    const frameDriver: ReaderFrameDriver = {
      request: (callback) => requestAnimationFrame(callback),
      cancel: (handle) => cancelAnimationFrame(handle),
    };
    const loop = createReaderLoop({
      textId: "t6-demo-ja",
      lang: "ja",
      chunks: DEMO_CHUNKS,
      startSpeed: 1,
      reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    }, renderer, frameDriver);
    const input = bindReaderInput(inputTarget, loop, {
      now: () => performance.now(),
      setTimer: (callback, delayMs) => setTimeout(callback, delayMs),
      clearTimer: (handle) => clearTimeout(handle as number),
      vibrate: (durationMs) => {
        if (typeof navigator.vibrate === "function") navigator.vibrate(durationMs);
      },
    });

    surface.focus();
    loop.start(performance.now());

    return () => {
      input.destroy();
      loop.destroy();
      worker.terminate();
    };
  }, []);

  return (
    <main ref={interactionRoot} className="reader-shell">
      <div className="reader-heading" aria-hidden="true">CREST</div>
      <div
        ref={readerRoot}
        className="reader-viewport"
        tabIndex={0}
        role="region"
        aria-label="適応型リーダー"
      />
      <p className="reader-instruction">押すとブレーキ · 長押しで文脈を開く</p>
    </main>
  );
}
