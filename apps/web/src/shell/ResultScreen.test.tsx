import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReadEvent } from "@crest/engine";
import { ResultScreen } from "./ResultScreen.js";

const events: readonly ReadEvent[] = [
  { t: 0, type: "session_start", textId: "result-test", speed: 1 },
  { t: 0, type: "chunk_shown", chunkIndex: 0, plannedMs: 1_000, speed: 1 },
  { t: 1_000, type: "session_end", chunkIndex: 0 },
];

describe("ResultScreen", () => {
  it("exposes a named result section and keeps only the three core metrics prominent", () => {
    const html = renderToStaticMarkup(
      <ResultScreen
        terrain={[]}
        events={events}
        automatizedCount={2}
        previousMetrics={null}
        completed={true}
        theme="blue"
        onThemeChange={vi.fn()}
        onReplay={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain('<h1 id="result-title" class="result-heading"');
    expect(html).toContain("読み切りました");
    expect(html).toContain("次の文章の開始速度を調整しました");
    expect(html).toContain('aria-labelledby="result-title"');
    expect(html.match(/result-stat--primary/g)).toHaveLength(3);
    expect(html.match(/result-stat--supporting/g)).toHaveLength(2);
    expect(html).toContain("同じ文章をもう一度読む");
    expect(html).toContain("別の文章を読む");
  });

  it("does not claim that an interrupted session changed the next starting speed", () => {
    const html = renderToStaticMarkup(
      <ResultScreen
        terrain={[]}
        events={events}
        automatizedCount={0}
        previousMetrics={{ finalSpeed: 1.5, chunksPerMinute: 60 }}
        completed={false}
        theme="blue"
        onThemeChange={vi.fn()}
        onReplay={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain("ここまでの反応を記録しました");
    expect(html).toContain("開始速度を変えていません");
    expect(html).not.toContain("前回比");
    expect(html).toContain("最初からもう一度読む");
  });

  it("uses truthful copy when a completed session contains no brake", () => {
    const html = renderToStaticMarkup(
      <ResultScreen
        terrain={[]}
        events={events}
        automatizedCount={0}
        previousMetrics={null}
        completed={true}
        theme="blue"
        onThemeChange={vi.fn()}
        onReplay={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain("今回の読み方をもとに");
    expect(html).not.toContain("押した位置をもとに");
    expect(html).toContain("ゆっくりにした回数");
  });
});
