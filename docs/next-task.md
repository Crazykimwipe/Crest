# 次のタスク: Worker 障害の修正と、地形の常時表示

このファイルは新しい Codex スレッドへの引き継ぎ書。着手前に必ず
`AGENTS.md`、`docs/design-spec.md`、`docs/journal.md`、`.codex/queue.md` を読むこと。

---

## 現在地

`main` は `64729f8`。lint 緑 / engine 63 + web 69 = 132 tests 緑 / build 緑。

engine(分割・地形・学習)は完成しテスト済み。読書ループも動く。
読了画面と学習ループの配線も実装済み。**ただし実機で「読む」を押すと
Worker 層で失敗し、読書画面に到達できない。**

---

## A. 最優先 — 「読む」が失敗する不具合を直す

### 症状

ホーム画面に英文を貼って「読む」を押すと、読書画面へ遷移せず
「読み込みに失敗しました」が出る(直前のコミットで実際の例外文が
後ろに付くようになった。**まずそれを読むこと**)。

### 判明していること

**engine 側は無実。** 同じ英文を `prepareReaderChunks()` に直接通すと
9 チャンクが正常に生成される(`segment` → `buildTerrain` →
`toReaderChunks` はすべて正常)。したがって原因は **Worker の境界**に
限定される。ユニットテストは全部緑なので、テストで再現しない層にある。

### 疑うべき箇所(この順で)

1. **Worker のモジュール読み込み失敗**
   `apps/web/src/workers/createEngineWorker.ts` は
   `new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" })`。
   Vite dev でこの worker が import に失敗していないか。
   ブラウザの devtools の Console と Network(worker のリクエスト)を必ず見る。
   `apps/web/src/frequency/table.ts` は `./en-seed` / `./ja-seed` を
   **拡張子なし**で import している(他は `.js` 付き)。ここが解決できているか。

2. **postMessage の構造化複製で落ちていないか**
   `PreparedResponse` は `chunks: Chunk[]` を含み、`Chunk.atoms[].breakCost` は
   **`Infinity` を取りうる**。構造化複製自体は Infinity を通すはずだが、
   経路のどこかで JSON 化されていれば `null` に化けて壊れる。
   `Chunk` 全体を送る必要が本当にあるかも再検討してよい
   (`updateProfile` が実際に使うのは `chunk.key` だけ。
   `atoms` を落とした軽量な型を送る方が安全かつ軽い)。

3. **`self.onmessage` が型どおりに呼ばれているか**
   `event.data.type !== "prepare"` で早期 return しているため、
   想定外の形のメッセージが来ると**何も返さず永久に pending** になる。
   これは «失敗» ではなく «無反応» なので、症状が違えばここではない。

### 完了の定義

- 実機(Chrome, `pnpm --filter @crest/web dev`)で、日本語・英語の両方の
  文章を貼って「読む」を押すと読書画面に遷移し、チャンクが流れる
- 原因と対処を `docs/journal.md` に記録する
- **再発を検出できるテストを足す**。Worker 本体は jsdom で動かしにくいので、
  最低限「`engine.worker.ts` が export する型どおりのメッセージを
  `requestPreparedChunks` が処理できる」ことと、
  「`Infinity` を含む `Chunk` を往復させても壊れない」ことを検証すること

---

## B. 読書中の地形ストリップ(design-spec §3.3 / §5)

地形はこのプロダクトの signature。現在は**読了画面にしか出ていない**。
読書中にも常時見えるようにする。

### 要件

- 読書画面の下端に高さ 48px 程度の地形ストリップを置く
- `apps/web/src/shell/terrainPath.ts` の `buildTerrainGeometry()` を再利用する
  (稜線・塗り・ブレーキ痕のパス生成は実装済み)
- 現在地を縦線マーカーで示す。チャンクが進むたびに位置が動く
- **読書ループの規律を破らないこと**(AGENTS.md 4〜5):
  - 読書ループ内で allocation しない。パスは開始時に一度だけ生成し、
    毎フレーム作り直さない
  - 変更してよいのは `transform` と `opacity` のみ。
    マーカーの移動は `transform: translate3d(...)` で行う
  - レイアウト読み取り(`offsetWidth` 等)をしない
- 描画は `apps/web/src/reader/` 側の命令的コードに置く。React で毎フレーム
  再描画しないこと
- `prefers-reduced-motion` ではマーカーの移動を瞬間移動にする

### 完了の定義

- 読書中、下端に地形と現在地が見える
- 地形ストリップの生成・更新にユニットテストがある
  (`renderer.test.ts` と同じ要領で、DOM を偽物にして
   「毎フレーム node を作っていないこと」を検証すること)

---

## C. 読了画面の地形が意味のある形になっているか確認する

`ResultScreen` は実装済みだが、**実データで一度も目視確認されていない**。

- 実際に長めの文章を読み切って、稜線が平坦になりすぎていないか、
  ブレーキ痕が読み取れる位置にあるかを確認する
- 平坦すぎる場合、原因は `buildTerrain` の特徴量の効きが弱いか、
  移動平均の窓(`SMOOTHING_WINDOW = 3`)が強すぎるか。
  **engine の式は変更せず**、まず描画側の正規化(`terrainPath.ts` の
  min/max 正規化)で改善できないか検討する
- 変更した場合は理由を journal に書く

---

## 守ること(抜粋、詳細は AGENTS.md)

- `packages/engine` は依存ゼロ・DOM 非依存・データ非同梱。今回は engine を
  変更する必要はないはず。変更が要ると判断したら、実装せず理由を添えて止まる
- 依存パッケージを追加しない
- **日英両方のテスト**(AGENTS.md 規約9)。Latin 混在日本語(「PWAを使う」)も含める
- 色は3つまで(背景・本文・アクセント)。ライト/ダーク両方で守る
- ブレーキを失敗として表現しない
- `pnpm lint` と `pnpm test` が両方緑で完了

## 検証コマンド

```
pnpm install
pnpm lint
pnpm test
pnpm build
pnpm --filter @crest/web dev   # 実機確認はこれ
```

pnpm が PATH にない場合は AGENTS.md の「環境メモ(Windows)」を参照。
`pnpm --version` が 9.12.0 であることを先に確認すること。
