import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App.js";

describe("App home", () => {
  it("explains the reading experience before asking for text", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html).toContain('id="home-title"');
    expect(html).toContain("文章を、");
    expect(html).toContain("理解できる");
    expect(html).toContain("速さで。");
    expect(html).toContain("意味のまとまり");
    expect(html).toContain("速すぎたら画面を押す");
  });

  it("uses a visible input label and names both reading routes", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html).toContain('for="reading-text"');
    expect(html).toContain('id="reading-text"');
    expect(html).toContain('aria-describedby="reading-text-help"');
    expect(html).toContain("約40秒のサンプルを読む");
    expect(html).toContain("この文章を読む");
    expect(html).toContain("キーボードを閉じる");
  });
});
