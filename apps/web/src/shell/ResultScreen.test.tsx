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
        theme="blue"
        onThemeChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain('<h1 id="result-title" class="result-heading"');
    expect(html).toContain('aria-labelledby="result-title"');
    expect(html.match(/result-stat--primary/g)).toHaveLength(3);
    expect(html.match(/result-stat--supporting/g)).toHaveLength(2);
  });
});
