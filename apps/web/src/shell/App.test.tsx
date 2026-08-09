import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App.js";

describe("App home", () => {
  it("explains the reading experience before asking for text", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html).toContain('id="home-title"');
    expect(html).toContain("読む速さは、");
    expect(html).toContain("ひとつじゃない。");
    expect(html).toContain("意味のまとまり");
    expect(html).toContain("追いつけない瞬間に、画面を押すだけ");
  });

  it("uses a visible input label and names both reading routes", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html).toContain('for="reading-text"');
    expect(html).toContain('id="reading-text"');
    expect(html).toContain('aria-describedby="reading-text-help reading-text-status"');
    expect(html).toContain("サンプル文章を読む");
    expect(html).toContain("この文章を読む");
    expect(html).toContain("キーボードを閉じる");
  });

  it("turns the home into one integrated product story without duplicating the reader form", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/id="reading-text"/g)).toHaveLength(1);
    expect(html).toContain("読む速さは、");
    expect(html).toContain("読むことだけに、");
    expect(html).toContain("集中する。");
    expect(html).toContain("山が高いほど、");
    expect(html).toContain("長く見せる。");
    expect(html).toContain("理解したふりを、");
    expect(html).toContain("アプリにさせない。");
    expect(html).toContain("貼り付けた文章はサーバーへ送信しません");
    expect(html).toContain("読解力や読書速度への効果は、まだ測定していません");
    expect(html).toContain("次に読む文章で、");
    expect(html).toContain("試してみる。");
    expect(html).toContain("現在地のマーカー");
    expect(html).toContain('class="phrase-nowrap"');
    expect(html).not.toContain("40秒");
    expect(html).not.toContain("青いマーカー");
  });

  it("offers a user-initiated clipboard route without promising URL extraction", () => {
    const html = renderToStaticMarkup(<App initialTheme="blue" />);

    expect(html).toContain("クリップボードから読み込む");
    expect(html).not.toContain("URLから読み込む");
  });
});
