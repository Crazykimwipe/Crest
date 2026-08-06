監督のマージ前レビューで、時系列の責任配分に不具合が見つかりました。
同じ `T3 profile` / `feat/t3-profile` で最小修復してください。
修復2回目なので Terra + effort xhigh です。

## 不具合

現実装は `brakeIndices()` の `Set<chunkIndex>` で直接ブレーキを判定します。
同じ `chunkIndex` が同一イベント列で複数回 `chunk_shown` され、1回だけ brake された場合、
その index のすべての表示を braked と扱います。その結果、ブレーキ1件なのに
ラダーが複数段降格し、EWMA も複数回下界観測として更新されます。

`blameByIndex` も同様に index へ集約したクレジットを同じ index の全 shown 出現へ
繰り返し適用するため、再表示時に責任配分を過大計上します。

## 必須修正

- `ReadEvent` の配列順を使い、各 brake をその直前の有効な `chunk_shown` 出現へ結び付ける
- BLAME_DECAY の「現在 / 1つ前 / 2つ前」は、index の数値差ではなく、
  表示された有効な `chunk_shown` 出現の時系列で決める
- 同じ index が再表示されても、ブレーキ1件でラダーは厳密に1段だけ降格する
- 同じ index の再表示で SGD クレジットを重複・過大計上しない
- 既存の通常ケースで 1.0 / 0.5 / 0.25 の責任比率を維持する

## 必須追加テスト

1. `automatized` の同じ chunk index を2回表示し、2回目だけブレーキしたとき、
   最終 state が `stable` であり `seen` まで落ちない
2. 同じ index の再表示を含むイベント列で、1回の brake のクレジットが
   各 shown 出現へ重複適用されない
3. 非対称 EWMA について、次も明示的に固定する
   - ノーブレーキで `plannedMs > previous` のとき上げずに据え置く
   - ブレーキで `plannedMs < previous` のとき下げずに据え置く

## 規律

- 設計、公開署名、既存定数値、`ReadEvent` は変えない
- 触ってよいのは `packages/engine/src/model/profile.ts` と
  `packages/engine/tests/model.test.ts` の2ファイルのみ
- テストを緩めない。既存58テストを維持し、追加テストを通す
- 依存追加、他タスク、main へのマージは禁止
- pnpm 9.12.0 を固定して `pnpm lint` と `pnpm test` を通す
- 修復コミットを作り、`.codex/out/T3.md` を更新する

新たな設計判断が必要なら `QUESTION:` で止まってください。
